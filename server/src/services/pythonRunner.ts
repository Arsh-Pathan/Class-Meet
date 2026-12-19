import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SANDBOX_SCRIPT = path.join(__dirname, 'py_sandbox.py');

const INPUT_MARKER = '\x00CM_INPUT:';
const EXECUTION_TIMEOUT_MS = 30_000;
const MAX_OUTPUT_BYTES = 64 * 1024;
const MAX_CODE_CHARS = 30_000;

export interface PythonCallbacks {
  onStdout: (chunk: string) => void;
  onStderr: (chunk: string) => void;
  onInputRequest: (prompt: string) => void;
  onExit: (info: { code: number | null; timedOut: boolean; stopped: boolean; durationMs: number }) => void;
}

interface ActiveRun {
  child: ChildProcessWithoutNullStreams;
  tempDir: string;
  timer: NodeJS.Timeout;
  stopped: boolean;
  timedOut: boolean;
  outputBytes: number;
  truncated: boolean;
  stdoutBuffer: string;
  startedAt: number;
  cleaned: boolean;
}

interface QueuedRun {
  socketId: string;
  code: string;
  callbacks: PythonCallbacks;
  enqueuedAt: number;
}

export class PythonExecutionManager {
  private runs = new Map<string, ActiveRun>();
  private queue: QueuedRun[] = [];
  private readonly maxConcurrent = config.pythonMaxConcurrent;
  private readonly maxQueue = config.pythonMaxQueue;

  public getStats(): { active: number; queued: number; maxConcurrent: number } {
    return {
      active: this.runs.size,
      queued: this.queue.length,
      maxConcurrent: this.maxConcurrent,
    };
  }

  public run(socketId: string, code: string, callbacks: PythonCallbacks): void {
    // Replace any already-queued or running job from this same socket
    this.removeFromQueue(socketId);
    this.stop(socketId);

    if (typeof code !== 'string' || code.trim().length === 0) {
      callbacks.onStderr('No code to run. Write a Python program and press Run.\n');
      callbacks.onExit({ code: 1, timedOut: false, stopped: false, durationMs: 0 });
      return;
    }

    if (code.length > MAX_CODE_CHARS) {
      callbacks.onStderr(`Program is too large (limit: ${MAX_CODE_CHARS.toLocaleString()} characters).\n`);
      callbacks.onExit({ code: 1, timedOut: false, stopped: false, durationMs: 0 });
      return;
    }

    if (this.runs.size >= this.maxConcurrent) {
      if (this.queue.length >= this.maxQueue) {
        callbacks.onStderr('Python runner is busy right now. Please try again in a few seconds.\n');
        callbacks.onExit({ code: 1, timedOut: false, stopped: false, durationMs: 0 });
        return;
      }
      const position = this.queue.length + 1;
      this.queue.push({ socketId, code, callbacks, enqueuedAt: Date.now() });
      callbacks.onStdout(`[Queued #${position} — running shortly...]\n`);
      return;
    }

    this.spawnRun(socketId, code, callbacks);
  }

  private removeFromQueue(socketId: string): boolean {
    const idx = this.queue.findIndex((item) => item.socketId === socketId);
    if (idx === -1) return false;
    this.queue.splice(idx, 1);
    return true;
  }

  private drainQueue(): void {
    while (this.runs.size < this.maxConcurrent && this.queue.length > 0) {
      const next = this.queue.shift()!;
      this.spawnRun(next.socketId, next.code, next.callbacks);
    }
  }

  private spawnRun(socketId: string, code: string, callbacks: PythonCallbacks): void {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'classmate-py-'));
    const codeFile = path.join(tempDir, 'main.py');
    fs.writeFileSync(codeFile, code, 'utf8');

    const startedAt = Date.now();
    let child: ChildProcessWithoutNullStreams;

    try {
      child = spawn(config.pythonBin, ['-u', '-I', SANDBOX_SCRIPT, codeFile], {
        cwd: tempDir,
        env: {
          PYTHONIOENCODING: 'utf-8',
          PYTHONUNBUFFERED: '1',
          PATH: process.env.PATH || '',
          SYSTEMROOT: process.env.SYSTEMROOT || '',
        },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (err) {
      this.cleanupTempDir(tempDir);
      callbacks.onStderr(
        `Unable to start Python interpreter (${config.pythonBin}): ${err instanceof Error ? err.message : String(err)}\n`
      );
      callbacks.onExit({ code: 1, timedOut: false, stopped: false, durationMs: Date.now() - startedAt });
      this.drainQueue();
      return;
    }

    const activeRun: ActiveRun = {
      child,
      tempDir,
      timer: setTimeout(() => {
        activeRun.timedOut = true;
        this.killProcess(activeRun.child);
      }, EXECUTION_TIMEOUT_MS),
      stopped: false,
      timedOut: false,
      outputBytes: 0,
      truncated: false,
      stdoutBuffer: '',
      startedAt,
      cleaned: false,
    };

    this.runs.set(socketId, activeRun);

    const emitBounded = (kind: 'stdout' | 'stderr', text: string) => {
      if (!text || activeRun.truncated) return;
      const bytes = Buffer.byteLength(text, 'utf8');
      if (activeRun.outputBytes + bytes > MAX_OUTPUT_BYTES) {
        const remaining = Math.max(0, MAX_OUTPUT_BYTES - activeRun.outputBytes);
        if (remaining > 0) {
          const slice = text.slice(0, remaining);
          if (kind === 'stdout') callbacks.onStdout(slice);
          else callbacks.onStderr(slice);
        }
        activeRun.truncated = true;
        callbacks.onStderr('\n[Output limit of 64 KB reached — stopping program]\n');
        this.killProcess(activeRun.child);
        return;
      }
      activeRun.outputBytes += bytes;
      if (kind === 'stdout') callbacks.onStdout(text);
      else callbacks.onStderr(text);
    };

    const flushStdoutBuffer = (force = false) => {
      while (activeRun.stdoutBuffer.length > 0) {
        const markerIdx = activeRun.stdoutBuffer.indexOf(INPUT_MARKER);
        if (markerIdx === -1) {
          if (!force && activeRun.stdoutBuffer.includes('\x00')) {
            const nullIdx = activeRun.stdoutBuffer.indexOf('\x00');
            if (nullIdx > 0) {
              emitBounded('stdout', activeRun.stdoutBuffer.slice(0, nullIdx));
              activeRun.stdoutBuffer = activeRun.stdoutBuffer.slice(nullIdx);
            }
            break;
          }
          emitBounded('stdout', activeRun.stdoutBuffer);
          activeRun.stdoutBuffer = '';
          break;
        }

        if (markerIdx > 0) {
          emitBounded('stdout', activeRun.stdoutBuffer.slice(0, markerIdx));
          activeRun.stdoutBuffer = activeRun.stdoutBuffer.slice(markerIdx);
        }

        const nlIdx = activeRun.stdoutBuffer.indexOf('\n');
        if (nlIdx === -1) {
          if (force) {
            activeRun.stdoutBuffer = '';
          }
          break;
        }

        const markerPayload = activeRun.stdoutBuffer.slice(INPUT_MARKER.length, nlIdx);
        activeRun.stdoutBuffer = activeRun.stdoutBuffer.slice(nlIdx + 1);
        let prompt = '';
        try {
          const parsed = JSON.parse(markerPayload);
          prompt = typeof parsed?.prompt === 'string' ? parsed.prompt : '';
        } catch {
          prompt = '';
        }
        callbacks.onInputRequest(prompt);
      }
    };

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      activeRun.stdoutBuffer += chunk;
      flushStdoutBuffer(false);
    });

    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      emitBounded('stderr', chunk);
    });

    const finalize = (exitCode: number | null) => {
      if (activeRun.cleaned) return;
      activeRun.cleaned = true;
      clearTimeout(activeRun.timer);
      flushStdoutBuffer(true);
      if (this.runs.get(socketId) === activeRun) {
        this.runs.delete(socketId);
      }
      this.cleanupTempDir(activeRun.tempDir);
      callbacks.onExit({
        code: exitCode,
        timedOut: activeRun.timedOut,
        stopped: activeRun.stopped,
        durationMs: Date.now() - activeRun.startedAt,
      });
      this.drainQueue();
    };

    child.on('error', (err) => {
      callbacks.onStderr(`Execution error: ${err.message}\n`);
      finalize(1);
    });

    child.on('close', (exitCode) => {
      finalize(exitCode);
    });
  }

  public sendInput(socketId: string, line: string): boolean {
    const active = this.runs.get(socketId);
    if (!active || active.cleaned || !active.child.stdin.writable) {
      return false;
    }
    const cleanLine = String(line ?? '').replace(/[\r\n]+/g, ' ').slice(0, 4096);
    try {
      active.child.stdin.write(`${cleanLine}\n`);
      return true;
    } catch {
      return false;
    }
  }

  public stop(socketId: string): boolean {
    const wasQueued = this.removeFromQueue(socketId);
    const active = this.runs.get(socketId);
    if (!active || active.cleaned) return wasQueued;
    active.stopped = true;
    this.killProcess(active.child);
    return true;
  }

  public cleanupSocket(socketId: string): void {
    this.stop(socketId);
  }

  private killProcess(child: ChildProcessWithoutNullStreams): void {
    try {
      if (!child.killed) {
        child.kill('SIGKILL');
      }
    } catch {
      try {
        child.kill();
      } catch {
        // ignore
      }
    }
  }

  private cleanupTempDir(dir: string): void {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup errors
    }
  }
}
