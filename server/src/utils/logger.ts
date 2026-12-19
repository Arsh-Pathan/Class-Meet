import fs from 'node:fs';
import path from 'node:path';

export type LogLevel = 'INFO' | 'WARN' | 'ERROR';

const SERVICE_NAME = 'class-meet';
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function formatTimestamp(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function formatArchiveTimestamp(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
}

class ServiceLogger {
  private logFilePath: string | null = null;
  private initialized = false;

  public init(logDir: string): void {
    if (this.initialized) return;
    this.initialized = true;
    try {
      fs.mkdirSync(logDir, { recursive: true });
      const activePath = path.join(logDir, 'service.log');

      // Archive previous session log on startup (per CSky LOGGING_STANDARD.md)
      if (fs.existsSync(activePath)) {
        const stat = fs.statSync(activePath);
        if (stat.size > 0) {
          const archivedName = `service-${formatArchiveTimestamp(stat.mtime)}.log`;
          let target = path.join(logDir, archivedName);
          if (fs.existsSync(target)) {
            target = path.join(logDir, `service-${formatArchiveTimestamp(new Date())}.log`);
          }
          fs.renameSync(activePath, target);
        }
      }

      // Enforce 7-day retention on archived logs
      const now = Date.now();
      for (const entry of fs.readdirSync(logDir)) {
        if (!entry.startsWith('service-') || !entry.endsWith('.log')) continue;
        const full = path.join(logDir, entry);
        try {
          const st = fs.statSync(full);
          if (now - st.mtimeMs > RETENTION_MS) {
            fs.unlinkSync(full);
          }
        } catch {
          // ignore cleanup failures
        }
      }

      this.logFilePath = activePath;
    } catch (err) {
      // Fall back to console-only logging if filesystem is read-only
      const line = `[${formatTimestamp(new Date())}] [WARN] [${SERVICE_NAME}] - File logging unavailable: ${err instanceof Error ? err.message : String(err)}`;
      process.stderr.write(line + '\n');
    }
  }

  private write(level: LogLevel, message: string): void {
    const line = `[${formatTimestamp(new Date())}] [${level}] [${SERVICE_NAME}] - ${message}`;
    if (level === 'ERROR') {
      process.stderr.write(line + '\n');
    } else {
      process.stdout.write(line + '\n');
    }
    if (this.logFilePath) {
      try {
        fs.appendFileSync(this.logFilePath, line + '\n', 'utf8');
      } catch {
        // never crash service on log append error
      }
    }
  }

  public info(message: string): void {
    this.write('INFO', message);
  }

  public warn(message: string): void {
    this.write('WARN', message);
  }

  public error(message: string, err?: unknown): void {
    const suffix = err
      ? ` (${err instanceof Error ? err.message : String(err)})`
      : '';
    this.write('ERROR', `${message}${suffix}`);
  }
}

export const logger = new ServiceLogger();
