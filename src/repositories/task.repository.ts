import { eq, and, or, isNotNull, desc, ilike, SQL } from 'drizzle-orm';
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
    // Urgent tasks: marked urgent OR has a due date assigned
    return await db
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.userId, userId),
          or(eq(tasks.isUrgent, true), isNotNull(tasks.dueDate))
        )
      )
      .orderBy(desc(tasks.priority), desc(tasks.createdAt));
  }

  static async update(
    id: string,
    userId: string,
    data: TaskUpdateInput
  ): Promise<Task | undefined> {
    const updateData: Partial<NewTask> = {
      ...data,
      updatedAt: new Date(),
    };

    // Automatically set or clear completedAt timestamp based on status transition
    if (data.status === 'completed' && !data.completedAt) {
      updateData.completedAt = new Date();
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
