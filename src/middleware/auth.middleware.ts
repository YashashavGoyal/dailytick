import { FastifyRequest, FastifyReply } from 'fastify';
import { AuthUtils } from '../utils/auth.js';

export async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  const token = AuthUtils.extractTokenFromHeader(request.headers.authorization);

  if (!token) {
    return reply.status(401).send({
      success: false,
      error: 'Authentication token is required',
    });
  }

  const payload = AuthUtils.verifyToken(token);
  if (!payload) {
    return reply.status(401).send({
      success: false,
      error: 'Invalid or expired token',
    });
  }

  request.userId = payload.userId;
}

export async function optionalAuthenticate(request: FastifyRequest, _reply: FastifyReply) {
  const token = AuthUtils.extractTokenFromHeader(request.headers.authorization);

  if (token) {
    const payload = AuthUtils.verifyToken(token);
    if (payload) {
      request.userId = payload.userId;
    }
  }
}