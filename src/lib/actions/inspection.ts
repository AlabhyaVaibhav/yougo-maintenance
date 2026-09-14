'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CHECKLIST_ITEMS } from '@/lib/domain/checklist';

export async function createInspection(formData: FormData) {
  const intakeId = String(formData.get('intakeId'));
  const notes = String(formData.get('notes') ?? '');

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: inspection, error } = await supabase
    .from('inspections')
    .insert({ intake_id: intakeId, inspector_id: user!.id, notes })
    .select('id')
    .single();
  if (error) throw error;

  const checklistRows = CHECKLIST_ITEMS.map((item) => ({
    inspection_id: inspection.id,
    item_name: item,
    status: (formData.get(`checklist_${item}`) === 'issue' ? 'issue' : 'ok') as 'ok' | 'issue',
    notes: String(formData.get(`checklist_notes_${item}`) ?? ''),
  }));
  const { error: checklistError } = await supabase.from('inspection_checklist_items').insert(checklistRows);
  if (checklistError) throw checklistError;

  const photos = formData.getAll('photos') as File[];
  for (const photo of photos) {
    if (photo.size === 0) continue;
    const path = `${inspection.id}/${crypto.randomUUID()}-${photo.name}`;
    const { error: uploadError } = await supabase.storage.from('inspection-photos').upload(path, photo);
    if (uploadError) throw uploadError;

    // The inspection-photos bucket is private, so we store the storage path
    // here and resolve it to a short-lived signed URL at read time instead
    // of a getPublicUrl() result, which would not actually be fetchable.
    const { error: photoRowError } = await supabase
      .from('inspection_photos')
      .insert({ inspection_id: inspection.id, url: path });
    if (photoRowError) throw photoRowError;
  }

  redirect('/shopfloor/scan');
}
