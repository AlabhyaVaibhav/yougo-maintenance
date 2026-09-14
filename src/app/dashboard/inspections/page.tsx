import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';

export default async function InspectionsPage() {
  const supabase = await createClient();
  const { data: inspections } = await supabase
    .from('inspections')
    .select('id, notes, created_at, intakes(vehicle_id, vehicles(registration_number, model))')
    .order('created_at', { ascending: false });

  return (
    <ul className="flex flex-col gap-2">
      {(inspections ?? []).map((i: any) => (
        <li key={i.id} className="border p-2">
          <Link href={`/dashboard/inspections/${i.id}`}>
            {i.intakes.vehicles.registration_number} — {i.intakes.vehicles.model} (
            {new Date(i.created_at).toLocaleString()})
          </Link>
        </li>
      ))}
    </ul>
  );
}
