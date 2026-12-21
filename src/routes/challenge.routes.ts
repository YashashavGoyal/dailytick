import { FastifyInstance } from 'fastify';
import { ChallengeController } from '../controllers/challenge.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

export async function challengeRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', authenticate);

  fastify.post('/', ChallengeController.createChallenge);
  fastify.get('/', ChallengeController.getChallenges);
  fastify.put('/:id', ChallengeController.updateChallenge);
  fastify.delete('/:id', ChallengeController.deleteChallenge);
}

export const challengeRoutesConfig = {
  prefix: '/api/v2/challenges',
};
