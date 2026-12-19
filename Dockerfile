# ==============================================================================
# ClassMate (class-meet) Production Dockerfile
# Multi-stage build: Node.js 22 + React/Vite frontend + Python 3 runtime
# Complies with CSky PERMISSIONS.md — container user is supplied via compose PUID/PGID
# ==============================================================================

FROM node:22-slim AS builder
WORKDIR /app

# Install server dependencies
COPY server/package*.json ./server/
RUN npm --prefix server ci

# Install client dependencies
COPY client/package*.json ./client/
RUN npm --prefix client ci

# Copy source code and build both client and server
COPY client ./client
COPY server ./server
RUN npm --prefix client run build && npm --prefix server run build

# --- Runtime Image ---
FROM node:22-slim AS runtime
WORKDIR /app

# Install Python 3 for the integrated sandboxed Python classroom compiler
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Install production server dependencies only
COPY server/package*.json ./server/
RUN npm --prefix server ci --omit=dev

# Copy compiled server + client dist
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/client/dist ./client/dist

# Ensure /app is world-readable/executable and mount targets exist for any PUID:PGID
RUN mkdir -p /app/data /app/logs && chmod -R a+rX /app && chmod 775 /app/data /app/logs

ENV NODE_ENV=production
ENV PORT=3001
ENV DB_PATH=/app/data/classmate.db
ENV LOG_DIR=/app/logs
ENV PYTHON_BIN=python3
ENV HOME=/tmp

EXPOSE 3001

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3001/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/dist/index.js"]
