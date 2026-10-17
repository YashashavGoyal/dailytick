import { pgTable, uuid, text, timestamp, boolean, integer, jsonb } from 'drizzle-orm/pg-core';

// Users table
export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  firstName: text('first_name'),
  lastName: text('last_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Tasks table with Eisenhower Matrix categories
export const tasks = pgTable('tasks', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  description: text('description'),
  
  // Eisenhower Matrix categories
  isImportant: boolean('is_important').default(false).notNull(),
  isUrgent: boolean('is_urgent').default(false).notNull(),
  
  // Task status: todo, in_progress, completed
  status: text('status', { enum: ['todo', 'in_progress', 'completed'] }).default('todo').notNull(),
  priority: integer('priority').default(3).notNull(), // 1 = highest, 5 = lowest
  
  // Dates
  dueDate: timestamp('due_date'),
  completedAt: timestamp('completed_at'),
  
  // Metadata
  tags: jsonb('tags').$type<string[]>().default([]),
  estimatedTime: integer('estimated_time'), // in minutes
  actualTime: integer('actual_time'), // in minutes
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Efficiency analytics table
export const efficiencyMetrics = pgTable('efficiency_metrics', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  date: timestamp('date').notNull(),
  
  // Daily metrics
  tasksCompleted: integer('tasks_completed').default(0).notNull(),
  tasksCreated: integer('tasks_created').default(0).notNull(),
  totalTimeSpent: integer('total_time_spent').default(0).notNull(), // in minutes
  
  // Efficiency calculations
  completionRate: integer('completion_rate').default(0).notNull(), // percentage
  averageTaskTime: integer('average_task_time').default(0).notNull(), // in minutes
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Database types inferred from tables
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Task = typeof tasks.$inferSelect;
export type NewTask = typeof tasks.$inferInsert;
export type EfficiencyMetric = typeof efficiencyMetrics.$inferSelect;
export type NewEfficiencyMetric = typeof efficiencyMetrics.$inferInsert;