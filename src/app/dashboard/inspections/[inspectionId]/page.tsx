import { createClient } from '@/lib/supabase/server';
import { createJobCardWithTasks } from '@/lib/actions/jobCard';

export default async function InspectionDetailPage({
  params,
}: {
  params: Promise<{ inspectionId: string }>;
}) {
  const { inspectionId } = await params;
  const supabase = await createClient();

  const { data: inspection } = await supabase
    .from('inspections')
    .select('id, notes, intake_id, inspection_checklist_items(item_name, status, notes), inspection_photos(url)')
    .eq('id', inspectionId)
    .single();

  const { data: technicians } = await supabase.from('profiles').select('id, name').eq('role', 'technician');

  return (
    <div className="flex flex-col gap-6">
      <section>
        <h2 className="font-semibold">Checklist</h2>
        <ul>
          {inspection?.inspection_checklist_items.map((c: any) => (
            <li key={c.item_name}>
              {c.item_name}: {c.status} {c.notes && `— ${c.notes}`}
            </li>
          ))}
        </ul>
        <p>Notes: {inspection?.notes}</p>
      </section>

      <form action={createJobCardWithTasks} className="flex flex-col gap-3">
        <input type="hidden" name="intakeId" value={inspection?.intake_id} />
        <h2 className="font-semibold">Create Job Card</h2>
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex gap-2">
            <input name="taskDescription" placeholder="Task description" className="flex-1 border p-2" />
            <select name="taskAssignee" className="border p-2">
              <option value="">Assign to…</option>
              {technicians?.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        ))}
        <button type="submit" className="bg-black p-2 text-white">
          Create Job Card
        </button>
      </form>
    </div>
  );
}
