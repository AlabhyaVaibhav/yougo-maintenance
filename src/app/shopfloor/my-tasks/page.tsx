import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';

export default async function MyTasksPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: tasks } = await supabase
    .from('job_card_tasks')
    .select('id, description, status')
    .eq('assigned_to', user!.id)
    .order('updated_at', { ascending: false });

  return (
    <ul className="flex flex-col gap-2">
      {(tasks ?? []).map((t) => (
        <li key={t.id} className="border p-2">
          <Link href={`/shopfloor/my-tasks/${t.id}`}>
            {t.description} — {t.status}
          </Link>
        </li>
      ))}
    </ul>
  );
}
