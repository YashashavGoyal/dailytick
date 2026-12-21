import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import path from 'path';
import fs from 'fs';
import { env } from './config/env.js';
import { testConnection, closeDatabaseConnection } from '../db/index.js';
import { authRoutes, authRoutesConfig } from './routes/auth.routes.js';
import { taskRoutes, taskRoutesConfig } from './routes/task.routes.js';
import { challengeRoutes, challengeRoutesConfig } from './routes/challenge.routes.js';

// Create Fastify instance with native logger
export const fastify = Fastify({
  logger: {
    level: env.NODE_ENV === 'production' ? 'info' : 'debug',
  },
});

// Health check endpoint
fastify.get('/health', async (request) => {
  const dbConnected = await testConnection();
  if (!dbConnected) {
    request.log.warn('Health check reported disconnected database');
  }
  return {
    status: dbConnected ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    database: dbConnected ? 'connected' : 'disconnected',
    environment: env.NODE_ENV,
  };
});

// Register API routes
fastify.register(authRoutes, authRoutesConfig);
fastify.register(taskRoutes, taskRoutesConfig);
fastify.register(challengeRoutes, challengeRoutesConfig);

// Serve static files from root public directory
fastify.register(fastifyStatic, {
  root: path.resolve('public'),
  prefix: '/public/',
});

// Serve frontend index.html
fastify.get('/', async (_request, reply) => {
  const indexPath = path.resolve('views', 'index.html');
  if (fs.existsSync(indexPath)) {
    return reply.type('text/html').send(fs.createReadStream(indexPath));
  }
  return reply.status(404).send('View not found');
});

// Handle 404 errors
fastify.setNotFoundHandler((request, reply) => {
  reply.status(404).send({
    error: 'Not Found',
    message: `Route ${request.method} ${request.url} not found`,
  });
});

// Global Error handler
fastify.setErrorHandler((error, _request, reply) => {
  fastify.log.error(error);

  const statusCode = (error as any).statusCode || 500;
  const message = env.NODE_ENV === 'production'
    ? 'Internal Server Error'
    : (error as any).message;

  reply.status(statusCode).send({
    error: 'Internal Server Error',
    message,
  });
});

// Start server
export const start = async () => {
  try {
    await fastify.listen({ port: env.PORT, host: env.HOST });
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

// Graceful shutdown handling with database cleanup
const gracefulShutdown = async (signal: string) => {
  fastify.log.info(`${signal} received, shutting down gracefully`);
  try {
    await fastify.close();
    await closeDatabaseConnection();
    process.exit(0);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

if (env.NODE_ENV !== 'test') {
  start();
}