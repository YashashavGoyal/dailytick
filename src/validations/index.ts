import { z } from 'zod';

// ----------------------------------------------------
// Auth Input Validation Schemas
// ----------------------------------------------------
export const registerUserSchema = z.object({
  email: z.string().email('Invalid email address'),
  username: z
    .string()
    .min(3, 'Username must be at least 3 characters')
    .max(50, 'Username cannot exceed 50 characters')
    .regex(/^[a-zA-Z0-9_-]+$/, 'Username can only contain alphanumeric characters, underscores, and hyphens'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  firstName: z.string().nullable().optional(),
  lastName: z.string().nullable().optional(),
});

export const loginUserSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

// ----------------------------------------------------
// Task Input Validation Schemas
// ----------------------------------------------------
export const createTaskSchema = z.object({
  title: z.string().min(1, 'Task title is required').max(255, 'Title cannot exceed 255 characters'),
  description: z.string().nullable().optional(),
  isImportant: z.boolean().default(false),
  isUrgent: z.boolean().default(false),
  status: z.enum(['todo', 'in_progress', 'completed']).default('todo'),
  priority: z.number().int().min(1).max(5).default(3),
  dueDate: z.coerce.date().nullable().optional(),
  tags: z.array(z.string()).default([]),
  estimatedTime: z.number().int().positive().nullable().optional(),
  actualTime: z.number().int().positive().nullable().optional(),
});

export const updateTaskSchema = createTaskSchema.partial().extend({
  completedAt: z.coerce.date().nullable().optional(),
});

export const taskFilterSchema = z.object({
  status: z.enum(['todo', 'in_progress', 'completed']).optional(),
  isImportant: z.coerce.boolean().optional(),
  isUrgent: z.coerce.boolean().optional(),
  priority: z.coerce.number().int().min(1).max(5).optional(),
  tab: z.enum(['all', 'urgent', 'matrix', 'efficiency']).optional(),
  search: z.string().optional(),
});

// ----------------------------------------------------
// Eisenhower Matrix & Print Validations
// ----------------------------------------------------
export const EisenhowerCategory = z.enum(['do', 'decide', 'delegate', 'delete']);
export type EisenhowerCategoryType = z.infer<typeof EisenhowerCategory>;

export const printFormatSchema = z.object({
  format: z.enum(['simple', 'eisenhower']).default('simple'),
  includeCompleted: z.coerce.boolean().default(false),
});
