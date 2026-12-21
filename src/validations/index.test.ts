import { describe, it, expect } from 'vitest';
import {
  registerUserSchema,
  loginUserSchema,
  createTaskSchema,
  taskFilterSchema,
  printFormatSchema,
} from './index.js';

describe('Validation schemas', () => {
  it('parses string booleans accurately in taskFilterSchema and printFormatSchema', () => {
    const filterFalse = taskFilterSchema.parse({ isImportant: 'false', isUrgent: '0' });
    expect(filterFalse.isImportant).toBe(false);
    expect(filterFalse.isUrgent).toBe(false);

    const filterTrue = taskFilterSchema.parse({ isImportant: 'true', isUrgent: '1' });
    expect(filterTrue.isImportant).toBe(true);
    expect(filterTrue.isUrgent).toBe(true);

    const printFalse = printFormatSchema.parse({ format: 'simple', includeCompleted: 'false' });
    expect(printFalse.includeCompleted).toBe(false);

    const printTrue = printFormatSchema.parse({ format: 'eisenhower', includeCompleted: 'true' });
    expect(printTrue.includeCompleted).toBe(true);
  });

  it('normalizes email to trimmed lowercase on register and login', () => {
    const reg = registerUserSchema.parse({
      email: '  Alex.Smith@Example.COM ',
      username: 'alex_smith',
      password: 'password123',
    });
    expect(reg.email).toBe('alex.smith@example.com');

    const login = loginUserSchema.parse({
      email: '  ALEX.SMITH@EXAMPLE.COM ',
      password: 'password123',
    });
    expect(login.email).toBe('alex.smith@example.com');
  });

  it('rejects whitespace-only task titles', () => {
    const result = createTaskSchema.safeParse({ title: '   ' });
    expect(result.success).toBe(false);
  });
});
