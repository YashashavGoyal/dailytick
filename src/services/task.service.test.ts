import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TaskService } from './task.service.js';
import { TaskRepository } from '../repositories/task.repository.js';
import type { TaskOutput } from '../types/index.js';

vi.mock('../repositories/task.repository.js', () => ({
  TaskRepository: {
    findAllByUser: vi.fn(),
    findUrgent: vi.fn(),
    findById: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
  },
}));

function makeTask(overrides: Partial<TaskOutput> = {}): TaskOutput {
  const now = new Date();
  return {
    id: '00000000-0000-0000-0000-000000000001',
    userId: 'user-1',
    title: 'Sample Task',
    description: null,
    isImportant: false,
    isUrgent: false,
    status: 'todo',
    priority: 3,
    dueDate: null,
    completedAt: null,
    plannedDate: null,
    recurrence: 'none',
    tags: [],
    estimatedTime: null,
    actualTime: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('TaskService.getEfficiencyStats', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns zeroed metrics when user has no tasks', async () => {
    vi.mocked(TaskRepository.findAllByUser).mockResolvedValue([]);

    const stats = await TaskService.getEfficiencyStats('user-1');

    expect(stats.totalTasks).toBe(0);
    expect(stats.efficiencyScore).toBe(0);
    expect(stats.completionRate).toBe(0);
    expect(stats.onTimeRate).toBe(0);
    expect(stats.averageCompletionTime).toBe(0);
  });

  it('scores high-impact on-time completion higher than low-impact late completion', async () => {
    const now = Date.now();
    const future = new Date(now + 86_400_000);
    const past = new Date(now - 86_400_000);

    // Scenario A: Q1 P1 task completed on time
    vi.mocked(TaskRepository.findAllByUser).mockResolvedValue([
      makeTask({
        id: '1',
        isImportant: true,
        isUrgent: true,
        priority: 1,
        status: 'completed',
        dueDate: future,
        completedAt: new Date(now),
        actualTime: 30,
      }),
      makeTask({
        id: '2',
        isImportant: false,
        isUrgent: false,
        priority: 5,
        status: 'todo',
      }),
    ]);

    const highImpactStats = await TaskService.getEfficiencyStats('user-1');

    // Scenario B: Q4 P5 task completed late while Q1 P1 task is overdue
    vi.mocked(TaskRepository.findAllByUser).mockResolvedValue([
      makeTask({
        id: '1',
        isImportant: true,
        isUrgent: true,
        priority: 1,
        status: 'todo',
        dueDate: past,
      }),
      makeTask({
        id: '2',
        isImportant: false,
        isUrgent: false,
        priority: 5,
        status: 'completed',
        dueDate: past,
        completedAt: new Date(now),
      }),
    ]);

    const lowImpactStats = await TaskService.getEfficiencyStats('user-1');

    expect(highImpactStats.completionRate).toBe(50);
    expect(lowImpactStats.completionRate).toBe(50);
    expect(highImpactStats.efficiencyScore).toBeGreaterThan(lowImpactStats.efficiencyScore);
    expect(highImpactStats.onTimeRate).toBe(100);
    expect(lowImpactStats.onTimeRate).toBe(0);
    expect(highImpactStats.highImpactCompleted).toBe(1);
    expect(highImpactStats.averageCompletionTime).toBe(30);
    expect(lowImpactStats.overdueTasksCount).toBe(1);
    expect(lowImpactStats.urgentPendingCount).toBe(1);
  });

  it('sorts pending tasks before completed tasks in getEisenhowerMatrix and filters print data', async () => {
    const tenDaysLater = new Date(Date.now() + 10 * 86_400_000);
    vi.mocked(TaskRepository.findAllByUser).mockResolvedValue([
      makeTask({ id: 'done-q1', isImportant: true, isUrgent: true, status: 'completed' }),
      makeTask({ id: 'todo-q1', isImportant: true, isUrgent: true, status: 'todo' }),
      makeTask({ id: 'far-q2', isImportant: true, isUrgent: false, status: 'todo', dueDate: tenDaysLater }),
    ]);

    const matrix = await TaskService.getEisenhowerMatrix('user-1');
    expect(matrix.do.map((t) => t.id)).toEqual(['todo-q1', 'done-q1']);

    const printPending = await TaskService.getPrintData('user-1', {
      format: 'simple',
      includeCompleted: false,
    });
    expect(printPending.totalTasks).toBe(2);

    const stats = await TaskService.getEfficiencyStats('user-1');
    expect(stats.urgentPendingCount).toBe(1); // far-q2 (>3 days) is not counted as urgent
    expect(stats.streak).toBeDefined();
    expect(stats.streak.heatmap).toHaveLength(30);
    expect(stats.dailyTrend).toHaveLength(7);
  });

  it('spawns next recurring task once and skips duplicate if already scheduled', async () => {
    const existing = makeTask({
      id: 'rec-1',
      title: 'Daily Standup',
      status: 'todo',
      recurrence: 'daily',
      plannedDate: '2026-12-21',
    });
    const completed = { ...existing, status: 'completed' as const, completedAt: new Date() };

    vi.mocked(TaskRepository.findById).mockResolvedValue(existing);
    vi.mocked(TaskRepository.update).mockResolvedValue(completed);
    vi.mocked(TaskRepository.findMany).mockResolvedValue([]);

    await TaskService.updateTask('rec-1', 'user-1', { status: 'completed' });
    expect(TaskRepository.create).toHaveBeenCalledTimes(1);

    // Second completion toggle when next day's task already exists
    vi.mocked(TaskRepository.findMany).mockResolvedValue([
      makeTask({ title: 'Daily Standup', recurrence: 'daily', plannedDate: '2026-12-22', status: 'todo' }),
    ]);

    await TaskService.updateTask('rec-1', 'user-1', { status: 'completed' });
    expect(TaskRepository.create).toHaveBeenCalledTimes(1);
  });
});
