import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import httpProxy from 'http-proxy';
import { Server } from 'socket.io';
import { config } from './config.js';
import { initDatabase } from './db/database.js';
import { attachUser, requireAuth } from './middleware/auth.js';
import { authRouter } from './routes/auth.js';
import { createMeetingsRouter } from './routes/meetings.js';
import { createAdminRouter } from './routes/admin.js';
import { RoomManager } from './socket/roomManager.js';
import { logger } from './utils/logger.js';

logger.init(config.logDir);
initDatabase();

const app = express();
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);

app.use(
  cors({
    origin: config.isProduction ? [config.appUrl] : true,
    credentials: true,
  })
);

app.use(cookieParser());

// Optional LiveKit SFU HTTP proxy (mounted BEFORE express.json so raw streams pass through)
const livekitProxy = config.livekitInternalUrl
  ? httpProxy.createProxyServer({
      target: config.livekitInternalUrl,
      ws: true,
      changeOrigin: true,
    })
  : null;

if (livekitProxy) {
  livekitProxy.on('error', (err, _req, res) => {
    logger.error('LiveKit proxy error', err);
    if (res && 'writeHead' in res && !res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Media server temporarily unavailable' }));
    }
  });

  app.use('/livekit', (req, res) => {
    livekitProxy.web(req, res, { target: config.livekitInternalUrl });
  });
}

app.use(express.json({ limit: '1mb' }));
app.use(attachUser);

let roomManager: RoomManager | null = null;
const getRoomManager = () => roomManager;

// CSky Standard Health Endpoint (DEPLOYMENT_VERIFICATION.md)
app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    status: 'ok',
    name: 'ClassMate',
    mediaMode: config.livekitApiKey && config.livekitInternalUrl ? 'livekit' : 'p2p',
    pythonBin: config.pythonBin,
    pythonMaxConcurrent: config.pythonMaxConcurrent,
    uptime: Math.round(process.uptime()),
  });
});

app.get('/api/rtc-config', requireAuth, (_req, res) => {
  res.json({ iceServers: config.iceServers });
});

app.use('/api/auth', authRouter);
app.use('/api/meetings', createMeetingsRouter(getRoomManager));
app.use('/api/admin', createAdminRouter(getRoomManager));

// Serve built React client in production
if (fs.existsSync(config.clientDistPath)) {
  app.use(express.static(config.clientDistPath));
  app.get('/{*splat}', (req, res, next) => {
    if (
      req.path.startsWith('/api/') ||
      req.path.startsWith('/socket.io/') ||
      req.path.startsWith('/livekit')
    ) {
      next();
      return;
    }
    res.sendFile(path.join(config.clientDistPath, 'index.html'));
  });
}

// Error handler
app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    logger.error('Unhandled server error', err);
    res.status(500).json({ error: 'Internal server error' });
  }
);

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: config.isProduction ? [config.appUrl] : true,
    credentials: true,
  },
  maxHttpBufferSize: 4 * 1024 * 1024,
  // Keep upgrade sockets alive when LiveKit proxy handles /livekit WebSockets
  destroyUpgrade: false,
});

if (livekitProxy) {
  server.on('upgrade', (req, socket, head) => {
    if (req.url && req.url.startsWith('/livekit')) {
      req.url = req.url.replace(/^\/livekit/, '') || '/';
      livekitProxy.ws(req, socket, head, { target: config.livekitInternalUrl });
    }
  });
}

roomManager = new RoomManager(io);

server.listen(config.port, '0.0.0.0', () => {
  logger.info(
    `ClassMate listening on :${config.port} | env=${config.nodeEnv} | media=${livekitProxy ? 'livekit' : 'p2p'} | python=${config.pythonBin} (max=${config.pythonMaxConcurrent}) | static=${fs.existsSync(config.clientDistPath)}`
  );
});
