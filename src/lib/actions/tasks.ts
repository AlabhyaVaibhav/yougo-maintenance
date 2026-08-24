'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isValidTaskStatusTransition, type TaskStatus } from '@/lib/domain/jobCard';

export async function updateTaskStatus(formData: FormData) {
  const taskId = String(formData.get('taskId'));
  const currentStatus = String(formData.get('currentStatus')) as TaskStatus;
  const newStatus = String(formData.get('newStatus')) as TaskStatus;

  if (!isValidTaskStatusTransition(currentStatus, newStatus)) {
    throw new Error(`Cannot move task from ${currentStatus} to ${newStatus}`);
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('update_own_task_status', {
    p_task_id: taskId,
    p_status: newStatus,
  });
  if (error) throw error;

  redirect('/shopfloor/my-tasks');
}
