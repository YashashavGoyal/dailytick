import { eq, and, or, ne, lte, asc, desc, ilike, SQL } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { tasks, type Task, type NewTask } from '../../db/schema.js';
import type { TaskInput, TaskUpdateInput, TaskFilters } from '../types/index.js';

export class TaskRepository {
  static async create(userId: string, data: TaskInput): Promise<Task> {
    const newTask: NewTask = {
      userId,
      title: data.title,
      description: data.description ?? null,
      isImportant: data.isImportant ?? false,
      isUrgent: data.isUrgent ?? false,
      status: data.status ?? 'todo',
      priority: data.priority ?? 3,
      dueDate: data.dueDate ?? null,
      plannedDate: data.plannedDate ?? null,
      recurrence: data.recurrence ?? 'none',
      tags: data.tags ?? [],
      estimatedTime: data.estimatedTime ?? null,
      actualTime: data.actualTime ?? null,
      completedAt: data.status === 'completed' ? new Date() : null,
    };

    const [task] = await db.insert(tasks).values(newTask).returning();
    return task;
  }

  static async findById(id: string, userId: string): Promise<Task | undefined> {
    const [task] = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
      .limit(1);

    return task;
  }

  static async findMany(userId: string, filters?: TaskFilters): Promise<Task[]> {
    const conditions: SQL[] = [eq(tasks.userId, userId)];

    if (filters?.status) {
      conditions.push(eq(tasks.status, filters.status));
    }

    if (filters?.isImportant !== undefined) {
      conditions.push(eq(tasks.isImportant, filters.isImportant));
    }

    if (filters?.isUrgent !== undefined) {
      conditions.push(eq(tasks.isUrgent, filters.isUrgent));
    }

    if (filters?.priority !== undefined) {
      conditions.push(eq(tasks.priority, filters.priority));
    }

    if (filters?.plannedDate) {
      conditions.push(eq(tasks.plannedDate, filters.plannedDate));
    }

    if (filters?.search) {
      conditions.push(ilike(tasks.title, `%${filters.search}%`));
    }

    return await db
      .select()
      .from(tasks)
      .where(and(...conditions))
      .orderBy(desc(tasks.createdAt));
  }

  static async findUrgent(userId: string): Promise<Task[]> {
    // Urgent tasks: pending tasks marked urgent OR overdue/due within the next 3 days
    const upcomingWindow = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    return await db
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.userId, userId),
          ne(tasks.status, 'completed'),
          or(eq(tasks.isUrgent, true), lte(tasks.dueDate, upcomingWindow))
        )
      )
      .orderBy(desc(tasks.isUrgent), asc(tasks.priority), asc(tasks.dueDate), desc(tasks.createdAt));
  }

  static async update(
    id: string,
    userId: string,
    data: TaskUpdateInput
  ): Promise<Task | undefined> {
    const existing = await this.findById(id, userId);
    if (!existing) {
      return undefined;
    }

    const updateData: Partial<NewTask> = {
      ...data,
      updatedAt: new Date(),
    };

    // Only set completedAt when transitioning into completed; clear when moving back to pending
    if (data.status === 'completed' && !data.completedAt) {
      if (existing.status !== 'completed' || !existing.completedAt) {
        updateData.completedAt = new Date();
      }
    } else if (data.status && data.status !== 'completed') {
      updateData.completedAt = null;
    }

    const [task] = await db
      .update(tasks)
      .set(updateData)
      .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
      .returning();

    return task;
  }

  static async delete(id: string, userId: string): Promise<boolean> {
    const result = await db
      .delete(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, userId)));

    return result.rowCount !== null && result.rowCount > 0;
  }

  static async findAllByUser(userId: string): Promise<Task[]> {
    return await db
      .select()
      .from(tasks)
      .where(eq(tasks.userId, userId))
      .orderBy(desc(tasks.createdAt));
  }
}
