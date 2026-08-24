'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function createJobCardWithTasks(formData: FormData) {
  const intakeId = String(formData.get('intakeId'));
  const descriptions = formData.getAll('taskDescription') as string[];
  const assignees = formData.getAll('taskAssignee') as string[];

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: jobCard, error } = await supabase
    .from('job_cards')
    .insert({ intake_id: intakeId, created_by: user!.id })
    .select('id')
    .single();
  if (error) throw error;

  const tasks = descriptions
    .map((description, i) => ({ description, assigned_to: assignees[i] }))
    .filter((t) => t.description.trim() !== '');

  const { error: tasksError } = await supabase
    .from('job_card_tasks')
    .insert(tasks.map((t) => ({ job_card_id: jobCard.id, description: t.description, assigned_to: t.assigned_to })));
  if (tasksError) throw tasksError;

  redirect(`/dashboard/job-cards/${jobCard.id}`);
}
