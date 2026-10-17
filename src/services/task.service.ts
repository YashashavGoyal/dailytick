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

    const matrix: EisenhowerMatrix = {
      [EisenhowerCategory.DO]: [],
      [EisenhowerCategory.DECIDE]: [],
      [EisenhowerCategory.DELEGATE]: [],
      [EisenhowerCategory.DELETE]: [],
    };

    for (const task of allTasks) {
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

    const completedCount = completedTasks.length;
    const pendingCount = pendingTasks.length;

    const completionRate = totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;

    const urgentPendingCount = pendingTasks.filter(
      (t) => t.isUrgent || (t.dueDate !== null && new Date(t.dueDate) >= now)
    ).length;

    const importantPendingCount = pendingTasks.filter((t) => t.isImportant).length;

    const overdueTasksCount = pendingTasks.filter(
      (t) => t.dueDate !== null && new Date(t.dueDate) < now
    ).length;

    // Calculate average completion time in minutes for completed tasks
    let totalCompletionMinutes = 0;
    let timedCompletedTasksCount = 0;

    for (const task of completedTasks) {
      if (task.actualTime) {
        totalCompletionMinutes += task.actualTime;
        timedCompletedTasksCount++;
      } else if (task.completedAt && task.createdAt) {
        const diffMs = new Date(task.completedAt).getTime() - new Date(task.createdAt).getTime();
        const diffMinutes = Math.max(1, Math.round(diffMs / (1000 * 60)));
        totalCompletionMinutes += diffMinutes;
        timedCompletedTasksCount++;
      }
    }

    const averageCompletionTime =
      timedCompletedTasksCount > 0
        ? Math.round(totalCompletionMinutes / timedCompletedTasksCount)
        : 0;

    return {
      totalTasks,
      completedTasks: completedCount,
      pendingTasks: pendingCount,
      completionRate,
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
