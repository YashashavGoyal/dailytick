import { FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { TaskService } from '../services/task.service.js';
import {
  createTaskSchema,
  updateTaskSchema,
  taskFilterSchema,
  printFormatSchema,
} from '../validations/index.js';

const uuidSchema = z.string().uuid('Invalid task ID format');

interface TaskParams {
  id: string;
}

export class TaskController {
  static async createTask(request: FastifyRequest, reply: FastifyReply) {
    const userId = request.userId;
    if (!userId) {
      return reply.status(401).send({ success: false, error: 'Unauthorized' });
    }

    // Validate body with Zod in controller
    const parseResult = createTaskSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: 'Validation failed',
        details: parseResult.error.format(),
      });
    }

    try {
      const task = await TaskService.createTask(userId, parseResult.data);
      return reply.status(201).send({
        success: true,
        data: task,
      });
    } catch (error: any) {
      return reply.status(400).send({
        success: false,
        error: error.message || 'Failed to create task',
      });
    }
  }

  static async getTasks(request: FastifyRequest, reply: FastifyReply) {
    const userId = request.userId;
    if (!userId) {
      return reply.status(401).send({ success: false, error: 'Unauthorized' });
    }

    // Validate query filters with Zod in controller
    const parseResult = taskFilterSchema.safeParse(request.query);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: 'Invalid filter parameters',
        details: parseResult.error.format(),
      });
    }

    try {
      const tasks = await TaskService.getTasks(userId, parseResult.data);
      return reply.status(200).send({
        success: true,
        data: tasks,
      });
    } catch (error: any) {
      return reply.status(500).send({
        success: false,
        error: error.message || 'Failed to retrieve tasks',
      });
    }
  }

  static async getTaskById(
    request: FastifyRequest<{ Params: TaskParams }>,
    reply: FastifyReply
  ) {
    const userId = request.userId;
    if (!userId) {
      return reply.status(401).send({ success: false, error: 'Unauthorized' });
    }

    const { id } = request.params;
    if (!uuidSchema.safeParse(id).success) {
      return reply.status(400).send({ success: false, error: 'Invalid task ID format' });
    }
    try {
      const task = await TaskService.getTaskById(id, userId);
      return reply.status(200).send({
        success: true,
        data: task,
      });
    } catch (error: any) {
      return reply.status(404).send({
        success: false,
        error: error.message || 'Task not found',
      });
    }
  }

  static async getUrgentTasks(request: FastifyRequest, reply: FastifyReply) {
    const userId = request.userId;
    if (!userId) {
      return reply.status(401).send({ success: false, error: 'Unauthorized' });
    }

    try {
      const tasks = await TaskService.getUrgentTasks(userId);
      return reply.status(200).send({
        success: true,
        data: tasks,
      });
    } catch (error: any) {
      return reply.status(500).send({
        success: false,
        error: error.message || 'Failed to retrieve urgent tasks',
      });
    }
  }

  static async getTodayTasks(
    request: FastifyRequest<{ Querystring: { date?: string; tzOffset?: string } }>,
    reply: FastifyReply
  ) {
    const userId = request.userId;
    if (!userId) {
      return reply.status(401).send({ success: false, error: 'Unauthorized' });
    }

    const dateStr = request.query?.date;
    if (dateStr && !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return reply.status(400).send({ success: false, error: 'Invalid date format (YYYY-MM-DD)' });
    }

    const rawOffset = request.query?.tzOffset;
    const tzOffset = rawOffset !== undefined && Number.isFinite(Number(rawOffset))
      ? Number(rawOffset)
      : undefined;

    try {
      const tasks = await TaskService.getTodayTasks(userId, dateStr, tzOffset);
      return reply.status(200).send({
        success: true,
        data: tasks,
      });
    } catch (error: any) {
      return reply.status(500).send({
        success: false,
        error: error.message || 'Failed to retrieve today tasks',
      });
    }
  }

  static async getEisenhowerMatrix(request: FastifyRequest, reply: FastifyReply) {
    const userId = request.userId;
    if (!userId) {
      return reply.status(401).send({ success: false, error: 'Unauthorized' });
    }

    try {
      const matrix = await TaskService.getEisenhowerMatrix(userId);
      return reply.status(200).send({
        success: true,
        data: matrix,
      });
    } catch (error: any) {
      return reply.status(500).send({
        success: false,
        error: error.message || 'Failed to retrieve Eisenhower Matrix',
      });
    }
  }

  static async getEfficiencyStats(
    request: FastifyRequest<{ Querystring: { tzOffset?: string } }>,
    reply: FastifyReply
  ) {
    const userId = request.userId;
    if (!userId) {
      return reply.status(401).send({ success: false, error: 'Unauthorized' });
    }

    const rawOffset = request.query?.tzOffset;
    const tzOffset = rawOffset !== undefined && Number.isFinite(Number(rawOffset))
      ? Number(rawOffset)
      : undefined;

    try {
      const stats = await TaskService.getEfficiencyStats(userId, tzOffset);
      return reply.status(200).send({
        success: true,
        data: stats,
      });
    } catch (error: any) {
      return reply.status(500).send({
        success: false,
        error: error.message || 'Failed to retrieve efficiency statistics',
      });
    }
  }

  static async getPrintData(request: FastifyRequest, reply: FastifyReply) {
    const userId = request.userId;
    if (!userId) {
      return reply.status(401).send({ success: false, error: 'Unauthorized' });
    }

    // Validate print options with Zod in controller
    const parseResult = printFormatSchema.safeParse(request.query);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: 'Invalid print parameters',
        details: parseResult.error.format(),
      });
    }

    try {
      const printData = await TaskService.getPrintData(userId, parseResult.data);
      return reply.status(200).send({
        success: true,
        data: printData,
      });
    } catch (error: any) {
      return reply.status(500).send({
        success: false,
        error: error.message || 'Failed to generate print data',
      });
    }
  }

  static async updateTask(
    request: FastifyRequest<{ Params: TaskParams }>,
    reply: FastifyReply
  ) {
    const userId = request.userId;
    if (!userId) {
      return reply.status(401).send({ success: false, error: 'Unauthorized' });
    }

    const { id } = request.params;
    if (!uuidSchema.safeParse(id).success) {
      return reply.status(400).send({ success: false, error: 'Invalid task ID format' });
    }

    // Validate update body with Zod in controller
    const parseResult = updateTaskSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: 'Validation failed',
        details: parseResult.error.format(),
      });
    }

    try {
      const task = await TaskService.updateTask(id, userId, parseResult.data);
      return reply.status(200).send({
        success: true,
        data: task,
      });
    } catch (error: any) {
      return reply.status(404).send({
        success: false,
        error: error.message || 'Failed to update task',
      });
    }
  }

  static async deleteTask(
    request: FastifyRequest<{ Params: TaskParams }>,
    reply: FastifyReply
  ) {
    const userId = request.userId;
    if (!userId) {
      return reply.status(401).send({ success: false, error: 'Unauthorized' });
    }

    const { id } = request.params;
    if (!uuidSchema.safeParse(id).success) {
      return reply.status(400).send({ success: false, error: 'Invalid task ID format' });
    }
    try {
      await TaskService.deleteTask(id, userId);
      return reply.status(200).send({
        success: true,
        message: 'Task deleted successfully',
      });
    } catch (error: any) {
      return reply.status(404).send({
        success: false,
        error: error.message || 'Failed to delete task',
      });
    }
  }
}
