import { describe, it, expect } from 'vitest';
import {
  isValidTaskStatusTransition,
  taskTotalCost,
  jobCardTotalCost,
  allTasksDone,
  deriveJobCardStatus,
  canCloseJobCard,
} from './jobCard';

describe('isValidTaskStatusTransition', () => {
  it('allows forward transitions', () => {
    expect(isValidTaskStatusTransition('pending', 'in_progress')).toBe(true);
    expect(isValidTaskStatusTransition('in_progress', 'done')).toBe(true);
  });
  it('allows moving back a step', () => {
    expect(isValidTaskStatusTransition('in_progress', 'pending')).toBe(true);
  });
  it('rejects skipping a step', () => {
    expect(isValidTaskStatusTransition('pending', 'done')).toBe(false);
  });
  it('rejects no-op transitions', () => {
    expect(isValidTaskStatusTransition('pending', 'pending')).toBe(false);
  });
});

describe('cost totals', () => {
  it('sums parts and labor for one task', () => {
    expect(taskTotalCost({ parts_cost: 150.5, labor_cost: 200 })).toBe(350.5);
  });
  it('sums total cost across all tasks', () => {
    const tasks = [
      { parts_cost: 100, labor_cost: 50 },
      { parts_cost: 20.25, labor_cost: 10 },
    ];
    expect(jobCardTotalCost(tasks)).toBe(180.25);
  });
});

describe('allTasksDone', () => {
  it('is false for an empty task list', () => {
    expect(allTasksDone([])).toBe(false);
  });
  it('is false when any task is not done', () => {
    expect(allTasksDone([{ status: 'done' }, { status: 'pending' }])).toBe(false);
  });
  it('is true when every task is done', () => {
    expect(allTasksDone([{ status: 'done' }, { status: 'done' }])).toBe(true);
  });
});

describe('deriveJobCardStatus', () => {
  it('is open with no tasks', () => {
    expect(deriveJobCardStatus([])).toBe('open');
  });
  it('is open when all tasks are still pending', () => {
    expect(deriveJobCardStatus([{ status: 'pending' }])).toBe('open');
  });
  it('is in_progress when some task has started', () => {
    expect(deriveJobCardStatus([{ status: 'pending' }, { status: 'in_progress' }])).toBe('in_progress');
  });
  it('is completed when every task is done', () => {
    expect(deriveJobCardStatus([{ status: 'done' }, { status: 'done' }])).toBe('completed');
  });
});

describe('canCloseJobCard', () => {
  it('is false if already closed', () => {
    expect(canCloseJobCard('closed', [{ status: 'done' }])).toBe(false);
  });
  it('is false if tasks remain unfinished', () => {
    expect(canCloseJobCard('in_progress', [{ status: 'done' }, { status: 'pending' }])).toBe(false);
  });
  it('is true if every task is done and not already closed', () => {
    expect(canCloseJobCard('completed', [{ status: 'done' }])).toBe(true);
  });
});
