import { FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { ChallengeService } from '../services/challenge.service.js';
import { createChallengeSchema, updateChallengeSchema } from '../validations/index.js';

const uuidSchema = z.string().uuid('Invalid challenge ID format');

interface ChallengeParams {
  id: string;
}

interface ChallengeQuery {
  date?: string;
}

export class ChallengeController {
  static async createChallenge(request: FastifyRequest, reply: FastifyReply) {
    const userId = request.userId;
    if (!userId) {
      return reply.status(401).send({ success: false, error: 'Unauthorized' });
    }

    const parseResult = createChallengeSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: 'Validation failed',
        details: parseResult.error.format(),
      });
    }

    try {
      const challenge = await ChallengeService.createChallenge(userId, parseResult.data);
      return reply.status(201).send({ success: true, data: challenge });
    } catch (error: any) {
      return reply.status(400).send({
        success: false,
        error: error.message || 'Failed to create challenge',
      });
    }
  }

  static async getChallenges(
    request: FastifyRequest<{ Querystring: ChallengeQuery }>,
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

    try {
      const data = await ChallengeService.getChallenges(userId, dateStr);
      return reply.status(200).send({ success: true, data });
    } catch (error: any) {
      return reply.status(500).send({
        success: false,
        error: error.message || 'Failed to retrieve challenges',
      });
    }
  }

  static async updateChallenge(
    request: FastifyRequest<{ Params: ChallengeParams }>,
    reply: FastifyReply
  ) {
    const userId = request.userId;
    if (!userId) {
      return reply.status(401).send({ success: false, error: 'Unauthorized' });
    }

    const { id } = request.params;
    if (!uuidSchema.safeParse(id).success) {
      return reply.status(400).send({ success: false, error: 'Invalid challenge ID format' });
    }

    const parseResult = updateChallengeSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: 'Validation failed',
        details: parseResult.error.format(),
      });
    }

    try {
      const challenge = await ChallengeService.updateChallenge(id, userId, parseResult.data);
      return reply.status(200).send({ success: true, data: challenge });
    } catch (error: any) {
      return reply.status(404).send({
        success: false,
        error: error.message || 'Failed to update challenge',
      });
    }
  }

  static async deleteChallenge(
    request: FastifyRequest<{ Params: ChallengeParams }>,
    reply: FastifyReply
  ) {
    const userId = request.userId;
    if (!userId) {
      return reply.status(401).send({ success: false, error: 'Unauthorized' });
    }

    const { id } = request.params;
    if (!uuidSchema.safeParse(id).success) {
      return reply.status(400).send({ success: false, error: 'Invalid challenge ID format' });
    }

    try {
      await ChallengeService.deleteChallenge(id, userId);
      return reply.status(200).send({ success: true, message: 'Challenge deleted successfully' });
    } catch (error: any) {
      return reply.status(404).send({
        success: false,
        error: error.message || 'Failed to delete challenge',
      });
    }
  }
}
