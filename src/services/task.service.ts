import { TaskRepository } from '../repositories/task.repository.js';
import {
  type TaskInput,
  type TaskUpdateInput,
  type TaskFilters,
  type TaskOutput,
  type EisenhowerMatrix,
  type EfficiencyStats,
  type PrintOptions,
  EisenhowerCategory,
} from '../types/index.js';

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

  static async getEfficiencyStats(userId: string): Promise<EfficiencyStats> {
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
    const updated = await TaskRepository.update(id, userId, data);
    if (!updated) {
      throw new Error('Task not found or unauthorized');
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
