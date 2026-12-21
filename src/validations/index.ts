import { z } from 'zod';

const queryBoolean = z.preprocess((val) => {
  if (typeof val === 'string') {
    const normalized = val.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return true;
    if (normalized === 'false' || normalized === '0') return false;
  }
  return val;
}, z.boolean());

// ----------------------------------------------------
// Auth Input Validation Schemas
// ----------------------------------------------------
export const registerUserSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(50, 'Username cannot exceed 50 characters')
    .regex(/^[a-zA-Z0-9_-]+$/, 'Username can only contain alphanumeric characters, underscores, and hyphens'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  firstName: z.string().trim().nullable().optional(),
  lastName: z.string().trim().nullable().optional(),
});

export const loginUserSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

// ----------------------------------------------------
// Task Input Validation Schemas
// ----------------------------------------------------
export const createTaskSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required').max(255, 'Title cannot exceed 255 characters'),
  description: z.string().nullable().optional(),
  isImportant: z.boolean().default(false),
  isUrgent: z.boolean().default(false),
  status: z.enum(['todo', 'in_progress', 'completed']).default('todo'),
  priority: z.number().int().min(1).max(5).default(3),
  dueDate: z.coerce.date().nullable().optional(),
  plannedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format (YYYY-MM-DD)').nullable().optional(),
  recurrence: z.enum(['none', 'daily', 'weekdays', 'weekly']).default('none'),
  tags: z.array(z.string()).default([]),
  estimatedTime: z.number().int().positive().nullable().optional(),
  actualTime: z.number().int().positive().nullable().optional(),
});

export const updateTaskSchema = createTaskSchema.partial().extend({
  completedAt: z.coerce.date().nullable().optional(),
});

export const taskFilterSchema = z.object({
  status: z.enum(['todo', 'in_progress', 'completed']).optional(),
  isImportant: queryBoolean.optional(),
  isUrgent: queryBoolean.optional(),
  priority: z.coerce.number().int().min(1).max(5).optional(),
  plannedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  tab: z.enum(['all', 'today', 'urgent', 'matrix', 'challenges', 'efficiency']).optional(),
  search: z.string().optional(),
});

// ----------------------------------------------------
// Daily Challenge Validation Schemas
// ----------------------------------------------------
export const createChallengeSchema = z.object({
  title: z.string().trim().min(1, 'Challenge title is required').max(255, 'Title cannot exceed 255 characters'),
  description: z.string().trim().nullable().optional(),
  challengeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format (YYYY-MM-DD)').optional(),
  targetCount: z.coerce.number().int().min(1).max(100).default(1),
});

export const updateChallengeSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  description: z.string().trim().nullable().optional(),
  targetCount: z.coerce.number().int().min(1).max(100).optional(),
  currentCount: z.coerce.number().int().min(0).max(100).optional(),
  isCompleted: z.boolean().optional(),
  increment: z.coerce.number().int().min(-100).max(100).optional(),
});

// ----------------------------------------------------
// Print Validations
// ----------------------------------------------------
export const printFormatSchema = z.object({
  format: z.enum(['simple', 'eisenhower']).default('simple'),
  includeCompleted: queryBoolean.default(false),
});
