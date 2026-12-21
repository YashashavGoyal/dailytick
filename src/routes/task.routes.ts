import { FastifyInstance } from 'fastify';
import { TaskController } from '../controllers/task.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

export async function taskRoutes(fastify: FastifyInstance) {
  // Apply authentication middleware to all task routes
  fastify.addHook('preHandler', authenticate);

  // Task CRUD routes
  fastify.post('/', TaskController.createTask);
  fastify.get('/', TaskController.getTasks);
  fastify.get('/today', TaskController.getTodayTasks);
  fastify.get('/urgent', TaskController.getUrgentTasks);
  fastify.get('/matrix', TaskController.getEisenhowerMatrix);
  fastify.get('/efficiency', TaskController.getEfficiencyStats);
  fastify.get('/print', TaskController.getPrintData);

  fastify.get('/:id', TaskController.getTaskById);
  fastify.put('/:id', TaskController.updateTask);
  fastify.delete('/:id', TaskController.deleteTask);
}

export const taskRoutesConfig = {
  prefix: '/api/v2/tasks',
};
