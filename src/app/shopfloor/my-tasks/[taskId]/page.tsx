import { createClient } from '@/lib/supabase/server';
import { PostSubmitButton } from '@/components/PostSubmitButton';

const NEXT_STATUS: Record<string, string | null> = {
  pending: 'in_progress',
  in_progress: 'done',
  done: null,
};

export default async function TaskDetailPage({ params }: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await params;
  const supabase = await createClient();

  const { data: task } = await supabase
    .from('job_card_tasks')
    .select('id, description, status')
    .eq('id', taskId)
    .single();

  const nextStatus = task ? NEXT_STATUS[task.status] : null;

  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-semibold">{task?.description}</h2>
      <p>Status: {task?.status}</p>
      {nextStatus && (
        <form method="POST" action="/api/tasks/status">
          <input type="hidden" name="taskId" value={taskId} />
          <input type="hidden" name="currentStatus" value={task?.status} />
          <input type="hidden" name="newStatus" value={nextStatus} />
          <PostSubmitButton pendingLabel="Updating…" className="bg-black p-2 text-white">
            Mark as {nextStatus.replace('_', ' ')}
          </PostSubmitButton>
        </form>
      )}
    </div>
  );
}
