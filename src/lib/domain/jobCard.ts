export type TaskStatus = 'pending' | 'in_progress' | 'done';
export type JobCardStatus = 'open' | 'in_progress' | 'completed' | 'closed';

export interface TaskCost {
  parts_cost: number;
  labor_cost: number;
}

export interface TaskLike {
  status: TaskStatus;
}

const TASK_STATUS_ORDER: TaskStatus[] = ['pending', 'in_progress', 'done'];

export function isValidTaskStatusTransition(from: TaskStatus, to: TaskStatus): boolean {
  if (from === to) return false;
  const fromIndex = TASK_STATUS_ORDER.indexOf(from);
  const toIndex = TASK_STATUS_ORDER.indexOf(to);
  return Math.abs(toIndex - fromIndex) === 1;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function taskTotalCost(task: TaskCost): number {
  return round2(task.parts_cost + task.labor_cost);
}

export function jobCardTotalCost(tasks: TaskCost[]): number {
  return round2(tasks.reduce((sum, t) => sum + taskTotalCost(t), 0));
}

export function allTasksDone(tasks: TaskLike[]): boolean {
  return tasks.length > 0 && tasks.every((t) => t.status === 'done');
}

export function deriveJobCardStatus(tasks: TaskLike[]): 'open' | 'in_progress' | 'completed' {
  if (tasks.length === 0) return 'open';
  if (allTasksDone(tasks)) return 'completed';
  if (tasks.some((t) => t.status !== 'pending')) return 'in_progress';
  return 'open';
}

export function canCloseJobCard(currentStatus: JobCardStatus, tasks: TaskLike[]): boolean {
  if (currentStatus === 'closed') return false;
  return allTasksDone(tasks);
}
