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
  
  // Dates & Planning
  dueDate: timestamp('due_date'),
  completedAt: timestamp('completed_at'),
  plannedDate: text('planned_date'), // YYYY-MM-DD for "Today's Plan"
  recurrence: text('recurrence', { enum: ['none', 'daily', 'weekdays', 'weekly'] }).default('none').notNull(),
  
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

// Daily Challenges table (1-day personal challenges)
export const dailyChallenges = pgTable('daily_challenges', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  description: text('description'),
  challengeDate: text('challenge_date').notNull(), // YYYY-MM-DD
  targetCount: integer('target_count').default(1).notNull(),
  currentCount: integer('current_count').default(0).notNull(),
  isCompleted: boolean('is_completed').default(false).notNull(),
  completedAt: timestamp('completed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Database types inferred from tables
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Task = typeof tasks.$inferSelect;
export type NewTask = typeof tasks.$inferInsert;
export type EfficiencyMetric = typeof efficiencyMetrics.$inferSelect;
export type NewEfficiencyMetric = typeof efficiencyMetrics.$inferInsert;
export type DailyChallenge = typeof dailyChallenges.$inferSelect;
export type NewDailyChallenge = typeof dailyChallenges.$inferInsert;