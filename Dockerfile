# ========================================================
# Stage 1: Build Stage
# ========================================================
FROM node:20-alpine AS builder

WORKDIR /app

# Install dependencies needed for compiling
COPY package.json package-lock.json ./
RUN npm ci

# Copy TypeScript configuration and source files
COPY tsconfig.json ./
COPY src ./src
COPY db ./db

# Compile TypeScript into dist/
RUN npm run build

# Remove development dependencies to keep the image slim
RUN npm prune --omit=dev

# ========================================================
# Stage 2: Production Runtime Stage
# ========================================================
FROM node:20-alpine AS runner

WORKDIR /app

# Set production environment defaults
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000

# Copy production node_modules from builder
COPY --from=builder --chown=node:node /app/node_modules ./node_modules

# Copy compiled JavaScript output from builder
COPY --from=builder --chown=node:node /app/dist ./dist

# Copy static frontend assets, HTML views, db migrations, and package.json
COPY --chown=node:node public ./public
COPY --chown=node:node views ./views
COPY --chown=node:node db/migration ./db/migration
COPY --chown=node:node package.json ./

# Switch to non-root node user for container security
USER node

# Expose server port
EXPOSE 3000

# Container healthcheck using Fastify /health endpoint
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/health || exit 1

# Start the Fastify application
CMD ["node", "dist/src/index.js"]
