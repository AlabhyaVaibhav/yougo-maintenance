import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { deriveJobCardStatus } from '@/lib/domain/jobCard';

export default async function JobCardsPage() {
  const supabase = await createClient();
  const { data: jobCards } = await supabase
    .from('job_cards')
    .select('id, status, created_at, intakes(vehicles(registration_number)), job_card_tasks(status)')
    .order('created_at', { ascending: false });

  return (
    <ul className="flex flex-col gap-2">
      {(jobCards ?? []).map((jc: any) => {
        const displayStatus = jc.status === 'closed' ? 'closed' : deriveJobCardStatus(jc.job_card_tasks);
        return (
          <li key={jc.id} className="border p-2">
            <Link href={`/dashboard/job-cards/${jc.id}`}>
              {jc.intakes.vehicles.registration_number} — {displayStatus}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
