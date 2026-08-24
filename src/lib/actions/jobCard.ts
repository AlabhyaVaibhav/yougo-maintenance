'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { allTasksDone } from '@/lib/domain/jobCard';

export async function createJobCardWithTasks(formData: FormData) {
  const intakeId = String(formData.get('intakeId'));
  const descriptions = formData.getAll('taskDescription') as string[];
  const assignees = formData.getAll('taskAssignee') as string[];

  const tasks = descriptions
    .map((description, i) => ({ description, assigned_to: assignees[i] }))
    .filter((t) => t.description.trim() !== '');

  if (tasks.length === 0 || tasks.some((t) => !t.assigned_to || t.assigned_to.trim() === '')) {
    throw new Error('Every task needs both a description and an assigned technician.');
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: jobCard, error } = await supabase
    .from('job_cards')
    .insert({ intake_id: intakeId, created_by: user!.id })
    .select('id')
    .single();
  if (error) throw error;

  const { error: tasksError } = await supabase
    .from('job_card_tasks')
    .insert(tasks.map((t) => ({ job_card_id: jobCard.id, description: t.description, assigned_to: t.assigned_to })));
  if (tasksError) throw tasksError;

  redirect(`/dashboard/job-cards/${jobCard.id}`);
}

export async function updateTaskCost(formData: FormData) {
  const taskId = String(formData.get('taskId'));
  const jobCardId = String(formData.get('jobCardId'));
  const partsCost = Number(formData.get('partsCost'));
  const laborCost = Number(formData.get('laborCost'));

  const supabase = await createClient();
  const { error } = await supabase
    .from('job_card_tasks')
    .update({ parts_cost: partsCost, labor_cost: laborCost })
    .eq('id', taskId);
  if (error) throw error;

  revalidatePath(`/dashboard/job-cards/${jobCardId}`);
}

export async function closeJobCard(formData: FormData) {
  const jobCardId = String(formData.get('jobCardId'));
  const supabase = await createClient();

  const { data: tasks, error: tasksError } = await supabase
    .from('job_card_tasks')
    .select('status')
    .eq('job_card_id', jobCardId);
  if (tasksError) throw tasksError;

  if (!allTasksDone(tasks ?? [])) {
    throw new Error('Cannot close a job card with unfinished tasks');
  }

  const { error } = await supabase.from('job_cards').update({ status: 'closed' }).eq('id', jobCardId);
  if (error) throw error;

  revalidatePath(`/dashboard/job-cards/${jobCardId}`);
}
