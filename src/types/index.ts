import { z } from 'zod';
import {
  registerUserSchema,
  loginUserSchema,
  createTaskSchema,
  updateTaskSchema,
  taskFilterSchema,
  printFormatSchema,
  createChallengeSchema,
  updateChallengeSchema,
} from '../validations/index.js';
import type { User, Task, DailyChallenge } from '../../db/schema.js';

// Extend FastifyRequest with userId
declare module 'fastify' {
  interface FastifyRequest {
    userId?: string;
  }
}

// Database select outputs derived directly from Drizzle schema
export type UserOutput = Omit<User, 'passwordHash'>;
export type TaskOutput = Task;
export type DailyChallengeOutput = DailyChallenge;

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

export interface HeatmapDay {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface StreakStats {
  currentStreak: number;
  bestStreak: number;
  totalActiveDays: number;
  todayCompletedTasks: number;
  todayCompletedChallenges: number;
  graceDayUsed: boolean;
  heatmap: HeatmapDay[];
}

export interface DailyTrendPoint {
  date: string;
  tasksCompleted: number;
  tasksCreated: number;
  completionRate: number;
  totalTimeSpent: number;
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
  todayCompletedTasks: number;
  todayCreatedTasks: number;
  estimationAccuracy: number | null;
  streak: StreakStats;
  dailyTrend: DailyTrendPoint[];
}

// Daily Challenge types
export type ChallengeInput = z.infer<typeof createChallengeSchema>;
export type ChallengeUpdateInput = z.infer<typeof updateChallengeSchema>;

// Print format types
export type PrintOptions = z.infer<typeof printFormatSchema>;