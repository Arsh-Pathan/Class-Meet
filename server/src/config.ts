import dotenv from 'dotenv';
import crypto from 'node:crypto';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });
dotenv.config();

function detectPythonBinary(): string {
  const configured = process.env.PYTHON_BIN?.trim();
  if (configured) return configured;

  const candidates = process.platform === 'win32'
    ? ['python', 'python3', 'py']
    : ['python3', 'python'];

  for (const bin of candidates) {
    try {
      const resolved = execFileSync(
        bin,
        ['-c', 'import sys; print(sys.executable)'],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 4000 }
      ).trim();
      if (resolved) return resolved;
      return bin;
    } catch {
      // try next candidate
    }
  }
  return process.platform === 'win32' ? 'python' : 'python3';
}

function parseIceServers(): RTCIceServerConfig[] {
  const raw = process.env.ICE_SERVERS_JSON?.trim();
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    } catch {
      // fallback to defaults
    }
  }
  return [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];
}

export interface RTCIceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

const isProduction = process.env.NODE_ENV === 'production';

let jwtSecret = process.env.JWT_SECRET?.trim() || '';
if (!jwtSecret || jwtSecret.includes('change-this-to-a-long-random-secret')) {
  jwtSecret = jwtSecret || crypto.randomBytes(48).toString('hex');
}

const dbPathRaw = process.env.DB_PATH?.trim() || './data/classmate.db';
const dbPath = path.isAbsolute(dbPathRaw)
  ? dbPathRaw
  : path.resolve(ROOT_DIR, dbPathRaw);

const logDirRaw = process.env.LOG_DIR?.trim() || './data/logs';
const logDir = path.isAbsolute(logDirRaw)
  ? logDirRaw
  : path.resolve(ROOT_DIR, logDirRaw);

export const config = {
  rootDir: ROOT_DIR,
  port: Number(process.env.PORT || 3001),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  appUrl: (process.env.APP_URL || 'https://meet.arsh-io.info').replace(/\/+$/, ''),
  jwtSecret,
  cookieName: 'cm_session',
  adminName: process.env.ADMIN_NAME?.trim() || 'Prof. Arsh Pathan',
  adminEmail: (process.env.ADMIN_EMAIL?.trim() || 'admin@meet.arsh-io.info').toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || 'ClassMate@2026',
  dbPath,
  logDir,
  pythonBin: detectPythonBinary(),
  pythonMaxConcurrent: Math.max(2, Number(process.env.PYTHON_MAX_CONCURRENT || 8)),
  pythonMaxQueue: Math.max(10, Number(process.env.PYTHON_MAX_QUEUE || 60)),
  livekitApiKey: process.env.LIVEKIT_API_KEY?.trim() || '',
  livekitApiSecret: process.env.LIVEKIT_API_SECRET?.trim() || '',
  livekitInternalUrl: (process.env.LIVEKIT_INTERNAL_URL?.trim() || '').replace(/\/+$/, ''),
  iceServers: parseIceServers(),
  clientDistPath: path.join(ROOT_DIR, 'client', 'dist'),
};
