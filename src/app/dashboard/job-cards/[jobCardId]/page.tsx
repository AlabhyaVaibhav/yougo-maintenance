import { createClient } from '@/lib/supabase/server';
import { updateTaskCost, closeJobCard } from '@/lib/actions/jobCard';
import { canCloseJobCard, jobCardTotalCost, deriveJobCardStatus } from '@/lib/domain/jobCard';
import { SubmitButton } from '@/components/SubmitButton';

export default async function JobCardDetailPage({
  params,
}: {
  params: Promise<{ jobCardId: string }>;
}) {
  const { jobCardId } = await params;
  const supabase = await createClient();

  const { data: jobCard } = await supabase.from('job_cards').select('id, status').eq('id', jobCardId).single();
  const { data: tasks } = await supabase
    .from('job_card_tasks')
    .select('id, description, status, parts_cost, labor_cost, profiles(name)')
    .eq('job_card_id', jobCardId);

  const taskList = tasks ?? [];
  const canClose = jobCard ? canCloseJobCard(jobCard.status, taskList) : false;
  const displayStatus = jobCard?.status === 'closed' ? 'closed' : deriveJobCardStatus(taskList);

  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-semibold">Job Card — {displayStatus}</h2>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className="border p-2 text-left">Task</th>
            <th className="border p-2 text-left">Assigned to</th>
            <th className="border p-2 text-left">Status</th>
            <th className="border p-2 text-left">Parts cost</th>
            <th className="border p-2 text-left">Labor cost</th>
          </tr>
        </thead>
        <tbody>
          {taskList.map((t: any) => (
            <tr key={t.id}>
              <td className="border p-2">{t.description}</td>
              <td className="border p-2">{t.profiles.name}</td>
              <td className="border p-2">{t.status}</td>
              <td className="border p-2" colSpan={2}>
                <form action={updateTaskCost} className="flex gap-2">
                  <input type="hidden" name="taskId" value={t.id} />
                  <input type="hidden" name="jobCardId" value={jobCardId} />
                  <input name="partsCost" type="number" step="0.01" defaultValue={t.parts_cost} className="w-24 border p-1" />
                  <input name="laborCost" type="number" step="0.01" defaultValue={t.labor_cost} className="w-24 border p-1" />
                  <SubmitButton pendingLabel="Saving…">Save</SubmitButton>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="font-semibold">Total: ₹{jobCardTotalCost(taskList)}</p>
      {canClose && (
        <form action={closeJobCard}>
          <input type="hidden" name="jobCardId" value={jobCardId} />
          <SubmitButton pendingLabel="Closing…" className="bg-black p-2 text-white">
            Close Job Card
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
