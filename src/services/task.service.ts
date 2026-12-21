import { TaskRepository } from '../repositories/task.repository.js';
import { ChallengeRepository } from '../repositories/challenge.repository.js';
import { EfficiencyRepository } from '../repositories/efficiency.repository.js';
import { getLocalDateKey } from './challenge.service.js';
import {
  type TaskInput,
  type TaskUpdateInput,
  type TaskFilters,
  type TaskOutput,
  type DailyChallengeOutput,
  type EisenhowerMatrix,
  type EfficiencyStats,
  type StreakStats,
  type HeatmapDay,
  type DailyTrendPoint,
  type PrintOptions,
  EisenhowerCategory,
} from '../types/index.js';

function addRecurrenceDays(base: Date, recurrence: 'daily' | 'weekdays' | 'weekly'): Date {
  const next = new Date(base);
  if (recurrence === 'daily') {
    next.setDate(next.getDate() + 1);
  } else if (recurrence === 'weekly') {
    next.setDate(next.getDate() + 7);
  } else if (recurrence === 'weekdays') {
    next.setDate(next.getDate() + 1);
    while (next.getDay() === 0 || next.getDay() === 6) {
      next.setDate(next.getDate() + 1);
    }
  }
  return next;
}

function buildStreakStats(
  completedTasks: TaskOutput[],
  challenges: DailyChallengeOutput[],
  now: Date,
  tzOffsetMinutes?: number
): StreakStats {
  const activityMap = new Map<string, number>();

  for (const t of completedTasks) {
    const dt = t.completedAt ? new Date(t.completedAt) : new Date(t.updatedAt);
    const key = getLocalDateKey(dt, tzOffsetMinutes);
    activityMap.set(key, (activityMap.get(key) || 0) + 1);
  }

  let todayCompletedChallenges = 0;
  const todayKey = getLocalDateKey(now, tzOffsetMinutes);

  for (const c of challenges) {
    if (c.isCompleted) {
      const key = c.completedAt ? getLocalDateKey(new Date(c.completedAt), tzOffsetMinutes) : c.challengeDate;
      activityMap.set(key, (activityMap.get(key) || 0) + 1);
      if (key === todayKey) todayCompletedChallenges++;
    }
  }

  const todayCompletedTasks = completedTasks.filter((t) => {
    const dt = t.completedAt ? new Date(t.completedAt) : new Date(t.updatedAt);
    return getLocalDateKey(dt, tzOffsetMinutes) === todayKey;
  }).length;

  // 30-day heatmap
  const [todayY, todayM, todayD] = todayKey.split('-').map(Number);
  const heatmap: HeatmapDay[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.UTC(todayY, todayM - 1, todayD - i));
    const key = d.toISOString().slice(0, 10);
    const count = activityMap.get(key) || 0;
    const level: 0 | 1 | 2 | 3 | 4 =
      count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 5 ? 3 : 4;
    heatmap.push({ date: key, count, level });
  }

  // Current streak (with 1 grace day in the last 7 days if yesterday was missed but day before wasn't)
  let currentStreak = 0;
  let graceDayUsed = false;
  let cursor = new Date(Date.UTC(todayY, todayM - 1, todayD));

  // If today has 0 activity so far, start checking from yesterday without breaking streak
  if ((activityMap.get(cursor.toISOString().slice(0, 10)) || 0) === 0) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  let missedInWindow = 0;
  for (let i = 0; i < 365; i++) {
    const key = cursor.toISOString().slice(0, 10);
    const count = activityMap.get(key) || 0;
    if (count > 0) {
      currentStreak++;
      missedInWindow = 0;
    } else if (!graceDayUsed && i > 0 && currentStreak > 0 && missedInWindow === 0) {
      // Allow 1 rest/grace day if there's an active day right before it
      const prev = new Date(cursor);
      prev.setUTCDate(prev.getUTCDate() - 1);
      if ((activityMap.get(prev.toISOString().slice(0, 10)) || 0) > 0) {
        graceDayUsed = true;
        missedInWindow = 1;
      } else {
        break;
      }
    } else {
      break;
    }
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  // Best streak across all recorded active days
  const sortedDates = Array.from(activityMap.keys()).sort();
  let bestStreak = 0;
  let run = 0;
  let prevTime: number | null = null;

  for (const dateStr of sortedDates) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const time = new Date(y, m - 1, d).getTime();
    if (prevTime !== null && Math.round((time - prevTime) / 86_400_000) === 1) {
      run++;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
    prevTime = time;
  }

  return {
    currentStreak,
    bestStreak: Math.max(bestStreak, currentStreak),
    totalActiveDays: activityMap.size,
    todayCompletedTasks,
    todayCompletedChallenges,
    graceDayUsed,
    heatmap,
  };
}

export class TaskService {
  static async createTask(userId: string, data: TaskInput): Promise<TaskOutput> {
    return await TaskRepository.create(userId, data);
  }

  static async getTasks(userId: string, filters?: TaskFilters): Promise<TaskOutput[]> {
    return await TaskRepository.findMany(userId, filters);
  }

  static async getTaskById(id: string, userId: string): Promise<TaskOutput> {
    const task = await TaskRepository.findById(id, userId);
    if (!task) {
      throw new Error('Task not found');
    }
    return task;
  }

  static async getUrgentTasks(userId: string): Promise<TaskOutput[]> {
    return await TaskRepository.findUrgent(userId);
  }

  static async getTodayTasks(
    userId: string,
    todayStr?: string,
    tzOffsetMinutes?: number
  ): Promise<TaskOutput[]> {
    const allTasks = await TaskRepository.findAllByUser(userId);
    const now = new Date();
    const targetDate = todayStr || getLocalDateKey(now, tzOffsetMinutes);
    const [y, m, d] = targetDate.split('-').map(Number);
    const offsetMs = (typeof tzOffsetMinutes === 'number' && Number.isFinite(tzOffsetMinutes)
      ? tzOffsetMinutes
      : now.getTimezoneOffset()) * 60_000;
    const endOfToday = new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999) + offsetMs);

    return allTasks.filter((t) => {
      if (t.status === 'completed') {
        const doneDate = t.completedAt ? getLocalDateKey(new Date(t.completedAt), tzOffsetMinutes) : null;
        return doneDate === targetDate || t.plannedDate === targetDate;
      }
      if (t.plannedDate === targetDate) return true;
      if (t.dueDate && new Date(t.dueDate) <= endOfToday) return true;
      return false;
    });
  }

  static async getEisenhowerMatrix(userId: string): Promise<EisenhowerMatrix> {
    const allTasks = await TaskRepository.findAllByUser(userId);
    // Keep pending tasks above completed tasks in each quadrant
    const sortedTasks = [...allTasks].sort((a, b) => {
      const aDone = a.status === 'completed' ? 1 : 0;
      const bDone = b.status === 'completed' ? 1 : 0;
      return aDone - bDone;
    });

    const matrix: EisenhowerMatrix = {
      [EisenhowerCategory.DO]: [],
      [EisenhowerCategory.DECIDE]: [],
      [EisenhowerCategory.DELEGATE]: [],
      [EisenhowerCategory.DELETE]: [],
    };

    for (const task of sortedTasks) {
      if (task.isImportant && task.isUrgent) {
        matrix[EisenhowerCategory.DO].push(task);
      } else if (task.isImportant && !task.isUrgent) {
        matrix[EisenhowerCategory.DECIDE].push(task);
      } else if (!task.isImportant && task.isUrgent) {
        matrix[EisenhowerCategory.DELEGATE].push(task);
      } else {
        matrix[EisenhowerCategory.DELETE].push(task);
      }
    }

    return matrix;
  }

  static async getEfficiencyStats(userId: string, tzOffsetMinutes?: number): Promise<EfficiencyStats> {
    const allTasks = await TaskRepository.findAllByUser(userId);
    const now = new Date();

    const totalTasks = allTasks.length;
    const completedTasks = allTasks.filter((t) => t.status === 'completed');
    const pendingTasks = allTasks.filter((t) => t.status !== 'completed');
    const inProgressTasks = pendingTasks.filter((t) => t.status === 'in_progress').length;

    const completedCount = completedTasks.length;
    const pendingCount = pendingTasks.length;

    const completionRate = totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;

    // Consistent with findUrgent: pending tasks that are urgent or overdue/due within 3 days
    const upcomingWindow = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    const urgentPendingCount = pendingTasks.filter(
      (t) => t.isUrgent || (t.dueDate !== null && new Date(t.dueDate) <= upcomingWindow)
    ).length;

    const importantPendingCount = pendingTasks.filter((t) => t.isImportant).length;

    const overdueTasksCount = pendingTasks.filter(
      (t) => t.dueDate !== null && new Date(t.dueDate) < now
    ).length;

    // Priority & Eisenhower impact weighting (Q1/high-priority tasks carry more weight)
    const getTaskWeight = (t: TaskOutput) => {
      const importanceBonus = t.isImportant ? 2 : 0;
      const urgencyBonus = t.isUrgent ? 1 : 0;
      const priorityBonus = Math.max(0, 3 - t.priority) * 0.5;
      return 1 + importanceBonus + urgencyBonus + priorityBonus;
    };

    const totalWeight = allTasks.reduce((sum, t) => sum + getTaskWeight(t), 0);
    const completedWeight = completedTasks.reduce((sum, t) => sum + getTaskWeight(t), 0);
    const weightedCompletionRate = totalWeight > 0 ? (completedWeight / totalWeight) * 100 : 0;

    // On-time delivery rate among completed tasks that had a deadline
    const completedWithDue = completedTasks.filter((t) => t.dueDate !== null);
    const onTimeCompleted = completedWithDue.filter((t) => {
      const finishedAt = t.completedAt ? new Date(t.completedAt) : new Date(t.updatedAt);
      return finishedAt <= new Date(t.dueDate!);
    }).length;

    const hasDueDates = completedWithDue.length > 0;
    const onTimeRate = hasDueDates
      ? Math.round((onTimeCompleted / completedWithDue.length) * 100)
      : completedCount > 0
        ? 100
        : 0;

    const highImpactCompleted = completedTasks.filter(
      (t) => t.isImportant || t.priority <= 2
    ).length;

    // Composite Efficiency Score (0-100):
    // 55% weighted completion (impact), 25% on-time delivery, 20% backlog health (low overdue + active momentum)
    let efficiencyScore = 0;
    if (totalTasks > 0) {
      const overduePenaltyRatio = pendingCount > 0 ? overdueTasksCount / totalTasks : 0;
      const momentumBase = Math.max(0, 100 - overduePenaltyRatio * 150);
      const inProgressBonus = inProgressTasks > 0 && completedCount === 0 ? 15 : 0;
      const deliveryComponent = hasDueDates ? onTimeRate : weightedCompletionRate;

      const rawScore =
        weightedCompletionRate * 0.55 +
        deliveryComponent * 0.25 +
        Math.min(100, momentumBase + inProgressBonus) * 0.2;

      efficiencyScore = Math.max(0, Math.min(100, Math.round(rawScore)));
    }

    // Average completion time in minutes: prefer recorded actualTime; fall back to wall-clock duration
    const tasksWithActualTime = completedTasks.filter((t) => t.actualTime && t.actualTime > 0);
    let averageCompletionTime = 0;

    if (tasksWithActualTime.length > 0) {
      const totalActual = tasksWithActualTime.reduce((sum, t) => sum + (t.actualTime || 0), 0);
      averageCompletionTime = Math.round(totalActual / tasksWithActualTime.length);
    } else {
      let totalCompletionMinutes = 0;
      let timedCompletedTasksCount = 0;

      for (const task of completedTasks) {
        if (task.completedAt && task.createdAt) {
          const diffMs = new Date(task.completedAt).getTime() - new Date(task.createdAt).getTime();
          const diffMinutes = Math.max(1, Math.round(diffMs / (1000 * 60)));
          totalCompletionMinutes += diffMinutes;
          timedCompletedTasksCount++;
        }
      }

      averageCompletionTime =
        timedCompletedTasksCount > 0
          ? Math.round(totalCompletionMinutes / timedCompletedTasksCount)
          : 0;
    }

    // Estimation accuracy (for completed tasks having both estimatedTime and actualTime)
    const tasksWithBothTimes = completedTasks.filter(
      (t) => t.estimatedTime && t.estimatedTime > 0 && t.actualTime && t.actualTime > 0
    );
    let estimationAccuracy: number | null = null;
    if (tasksWithBothTimes.length > 0) {
      const totalAcc = tasksWithBothTimes.reduce((sum, t) => {
        const est = t.estimatedTime!;
        const act = t.actualTime!;
        const acc = Math.max(0, 100 - (Math.abs(act - est) / est) * 100);
        return sum + acc;
      }, 0);
      estimationAccuracy = Math.round(totalAcc / tasksWithBothTimes.length);
    }

    // Streak & 30-day activity heatmap (tasks + daily challenges)
    let challenges: DailyChallengeOutput[] = [];
    try {
      challenges = await ChallengeRepository.findAllByUser(userId);
    } catch {
      challenges = [];
    }
    const streak = buildStreakStats(completedTasks, challenges, now, tzOffsetMinutes);

    // Today's counts & 7-day trend
    const todayKey = getLocalDateKey(now, tzOffsetMinutes);
    const todayCreatedTasks = allTasks.filter(
      (t) => getLocalDateKey(new Date(t.createdAt), tzOffsetMinutes) === todayKey
    ).length;

    const todayTotalTimeSpent = completedTasks
      .filter((t) => {
        const dt = t.completedAt ? new Date(t.completedAt) : new Date(t.updatedAt);
        return getLocalDateKey(dt, tzOffsetMinutes) === todayKey;
      })
      .reduce((sum, t) => sum + (t.actualTime || t.estimatedTime || 0), 0);

    // Persist today's snapshot in efficiency_metrics
    try {
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      await EfficiencyRepository.upsertDailyMetric(userId, todayStart, {
        tasksCompleted: streak.todayCompletedTasks,
        tasksCreated: todayCreatedTasks,
        totalTimeSpent: todayTotalTimeSpent,
        completionRate: efficiencyScore,
        averageTaskTime: averageCompletionTime,
      });
    } catch {
      // Non-fatal if efficiency_metrics table is unavailable or mocked in tests
    }

    const [trendY, trendM, trendD] = todayKey.split('-').map(Number);
    const dailyTrend: DailyTrendPoint[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.UTC(trendY, trendM - 1, trendD - i));
      const key = d.toISOString().slice(0, 10);
      const dayCompleted = completedTasks.filter((t) => {
        const dt = t.completedAt ? new Date(t.completedAt) : new Date(t.updatedAt);
        return getLocalDateKey(dt, tzOffsetMinutes) === key;
      });
      const dayCreated = allTasks.filter(
        (t) => getLocalDateKey(new Date(t.createdAt), tzOffsetMinutes) === key
      ).length;
      const dayTime = dayCompleted.reduce(
        (sum, t) => sum + (t.actualTime || t.estimatedTime || 0),
        0
      );
      dailyTrend.push({
        date: key,
        tasksCompleted: dayCompleted.length,
        tasksCreated: dayCreated,
        completionRate: dayCreated > 0 ? Math.min(100, Math.round((dayCompleted.length / dayCreated) * 100)) : dayCompleted.length > 0 ? 100 : 0,
        totalTimeSpent: dayTime,
      });
    }

    return {
      totalTasks,
      completedTasks: completedCount,
      pendingTasks: pendingCount,
      inProgressTasks,
      completionRate,
      efficiencyScore,
      onTimeRate,
      highImpactCompleted,
      averageCompletionTime,
      urgentPendingCount,
      importantPendingCount,
      overdueTasksCount,
      todayCompletedTasks: streak.todayCompletedTasks,
      todayCreatedTasks,
      estimationAccuracy,
      streak,
      dailyTrend,
    };
  }

  static async getPrintData(userId: string, options: PrintOptions) {
    const allTasks = await TaskRepository.findAllByUser(userId);
    const filteredTasks = options.includeCompleted
      ? allTasks
      : allTasks.filter((t) => t.status !== 'completed');

    if (options.format === 'eisenhower') {
      const matrix: EisenhowerMatrix = {
        [EisenhowerCategory.DO]: [],
        [EisenhowerCategory.DECIDE]: [],
        [EisenhowerCategory.DELEGATE]: [],
        [EisenhowerCategory.DELETE]: [],
      };

      for (const task of filteredTasks) {
        if (task.isImportant && task.isUrgent) {
          matrix[EisenhowerCategory.DO].push(task);
        } else if (task.isImportant && !task.isUrgent) {
          matrix[EisenhowerCategory.DECIDE].push(task);
        } else if (!task.isImportant && task.isUrgent) {
          matrix[EisenhowerCategory.DELEGATE].push(task);
        } else {
          matrix[EisenhowerCategory.DELETE].push(task);
        }
      }

      return {
        format: 'eisenhower',
        totalTasks: filteredTasks.length,
        matrix,
      };
    }

    return {
      format: 'simple',
      totalTasks: filteredTasks.length,
      tasks: filteredTasks,
    };
  }

  static async updateTask(
    id: string,
    userId: string,
    data: TaskUpdateInput
  ): Promise<TaskOutput> {
    const existing = await TaskRepository.findById(id, userId);
    if (!existing) {
      throw new Error('Task not found or unauthorized');
    }

    const updated = await TaskRepository.update(id, userId, data);
    if (!updated) {
      throw new Error('Task not found or unauthorized');
    }

    // Spawn next occurrence when a recurring task transitions to completed
    if (
      data.status === 'completed' &&
      existing.status !== 'completed' &&
      updated.recurrence !== 'none'
    ) {
      const nextDueDate = updated.dueDate
        ? addRecurrenceDays(new Date(updated.dueDate), updated.recurrence)
        : null;
      const basePlanned = updated.plannedDate
        ? new Date(`${updated.plannedDate}T00:00:00`)
        : new Date();
      const nextPlannedDate = getLocalDateKey(
        addRecurrenceDays(basePlanned, updated.recurrence)
      );

      // Avoid duplicate spawn if user unchecks and re-completes a recurring task
      const existingNext = await TaskRepository.findMany(userId, {
        plannedDate: nextPlannedDate,
        status: 'todo',
      });
      const alreadySpawned = existingNext.some(
        (t) => t.title === updated.title && t.recurrence === updated.recurrence
      );

      if (!alreadySpawned) {
        await TaskRepository.create(userId, {
          title: updated.title,
          description: updated.description,
          isImportant: updated.isImportant,
          isUrgent: updated.isUrgent,
          status: 'todo',
          priority: updated.priority,
          dueDate: nextDueDate,
          plannedDate: nextPlannedDate,
          recurrence: updated.recurrence,
          tags: updated.tags ?? [],
          estimatedTime: updated.estimatedTime,
          actualTime: null,
        });
      }
    }

    return updated;
  }

  static async deleteTask(id: string, userId: string): Promise<boolean> {
    const deleted = await TaskRepository.delete(id, userId);
    if (!deleted) {
      throw new Error('Task not found or unauthorized');
    }
    return true;
  }
}
