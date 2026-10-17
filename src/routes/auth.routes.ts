import { FastifyInstance } from 'fastify';
import { AuthController } from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

export async function authRoutes(fastify: FastifyInstance) {
  // Public routes (validation handled cleanly in controller via Zod)
  fastify.post('/register', AuthController.register);
  fastify.post('/login', AuthController.login);

  // Protected routes
  fastify.get('/me', { preHandler: authenticate }, AuthController.getCurrentUser);
}

// Export route configuration
export const authRoutesConfig = {
  prefix: '/api/v2/auth',
};