import { z } from 'zod';
import {
  registerUserSchema,
  loginUserSchema,
  createTaskSchema,
  updateTaskSchema,
  taskFilterSchema,
  printFormatSchema,
} from '../validations/index.js';
import type { User, Task } from '../../db/schema.js';

// Extend FastifyRequest with userId
declare module 'fastify' {
  interface FastifyRequest {
    userId?: string;
  }
}

// Database select outputs derived directly from Drizzle schema
export type UserOutput = Omit<User, 'passwordHash'>;
export type TaskOutput = Task;

// Auth types
export type RegisterInput = z.infer<typeof registerUserSchema>;
export type LoginInput = z.infer<typeof loginUserSchema>;

export interface AuthResponse {
  user: UserOutput;
  token: string;
}

// Task types
export type TaskInput = z.infer<typeof createTaskSchema>;
export type TaskUpdateInput = z.infer<typeof updateTaskSchema>;
export type TaskFilters = z.infer<typeof taskFilterSchema>;

// Eisenhower Matrix categories
export enum EisenhowerCategory {
  DO = 'do', // Important & Urgent (Do First)
  DECIDE = 'decide', // Important & Not Urgent (Schedule)
  DELEGATE = 'delegate', // Urgent & Not Important (Delegate)
  DELETE = 'delete', // Not Important & Not Urgent (Eliminate)
}

export interface EisenhowerMatrix {
  [EisenhowerCategory.DO]: TaskOutput[];
  [EisenhowerCategory.DECIDE]: TaskOutput[];
  [EisenhowerCategory.DELEGATE]: TaskOutput[];
  [EisenhowerCategory.DELETE]: TaskOutput[];
}

// Efficiency analytics types
export interface EfficiencyStats {
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  inProgressTasks: number;
  completionRate: number;
  efficiencyScore: number;
  onTimeRate: number;
  highImpactCompleted: number;
  averageCompletionTime: number; // in minutes
  urgentPendingCount: number;
  importantPendingCount: number;
  overdueTasksCount: number;
}

// Print format types
export type PrintOptions = z.infer<typeof printFormatSchema>;