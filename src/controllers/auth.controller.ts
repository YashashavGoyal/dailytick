import { FastifyRequest, FastifyReply } from 'fastify';
import { AuthService } from '../services/auth.service.js';
import { registerUserSchema, loginUserSchema } from '../validations/index.js';

export class AuthController {
  static async register(request: FastifyRequest, reply: FastifyReply) {
    // Validate request body using Zod in controller
    const parseResult = registerUserSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: 'Validation failed',
        details: parseResult.error.format(),
      });
    }

    try {
      const result = await AuthService.register(parseResult.data);
      return reply.status(201).send({
        success: true,
        data: result,
      });
    } catch (error: any) {
      return reply.status(400).send({
        success: false,
        error: error.message || 'Registration failed',
      });
    }
  }

  static async login(request: FastifyRequest, reply: FastifyReply) {
    // Validate request body using Zod in controller
    const parseResult = loginUserSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: 'Validation failed',
        details: parseResult.error.format(),
      });
    }

    try {
      const result = await AuthService.login(parseResult.data);
      return reply.status(200).send({
        success: true,
        data: result,
      });
    } catch (error: any) {
      return reply.status(401).send({
        success: false,
        error: error.message || 'Login failed',
      });
    }
  }

  static async getCurrentUser(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = request.userId;
      if (!userId) {
        return reply.status(401).send({
          success: false,
          error: 'Not authenticated',
        });
      }

      const user = await AuthService.getCurrentUser(userId);
      return reply.status(200).send({
        success: true,
        data: { user },
      });
    } catch (error: any) {
      return reply.status(404).send({
        success: false,
        error: error.message || 'User not found',
      });
    }
  }
}