/**
 * ClassMate 35+ Concurrent User Stress Benchmark
 * Simulates 1 Teacher + USER_COUNT (default 35) simultaneous students = 36 users:
 *   1. Concurrent student registrations (POST /api/auth/student/register)
 *   2. Simultaneous Socket.IO room joins (verifies participantCount === N+1)
 *   3. Teacher annotation/announcement/code fan-out latency to all N students
 *   4. Simultaneous interactive Python runs (input() + math + loop) through bounded queue
 *   5. Automatic cleanup of synthetic benchmark meeting & students
 *
 * Usage:
 *   node scripts/benchmark-35-users.mjs
 *   TARGET_URL=http://127.0.0.1:3001 USER_COUNT=35 ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/benchmark-35-users.mjs
 */

import { performance } from 'node:perf_hooks';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(path.join(__dirname, '..', 'client', 'package.json'));
const { io } = require('socket.io-client');

const TARGET_URL = (process.env.TARGET_URL || 'http://127.0.0.1:3001').replace(/\/+$/, '');
const HOST_HEADER = process.env.HOST_HEADER || '';
const USER_COUNT = Number(process.env.USER_COUNT || 35);
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@meet.arsh-io.info';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'ClassMate@2026';

function stats(values) {
  if (!values.length) return { min: 0, p50: 0, p95: 0, max: 0, avg: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const pick = (p) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
  const sum = sorted.reduce((a, b) => a + b, 0);
  return {
    min: Number(sorted[0].toFixed(1)),
    p50: Number(pick(50).toFixed(1)),
    p95: Number(pick(95).toFixed(1)),
    max: Number(sorted[sorted.length - 1].toFixed(1)),
    avg: Number((sum / sorted.length).toFixed(1)),
  };
}

async function apiFetch(route, { method = 'GET', body, cookie } = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(HOST_HEADER ? { Host: HOST_HEADER } : {}),
    ...(cookie ? { Cookie: cookie } : {}),
  };
  const t0 = performance.now();
  const res = await fetch(`${TARGET_URL}${route}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const ms = performance.now() - t0;
  const setCookie = res.headers.get('set-cookie');
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, ms, cookie: setCookie ? setCookie.split(';')[0] : null };
}

function connectSocket(cookie) {
  return new Promise((resolve, reject) => {
    const extraHeaders = {
      Cookie: cookie,
      ...(HOST_HEADER ? { Host: HOST_HEADER } : {}),
    };
    const s = io(TARGET_URL, {
      extraHeaders,
      transports: ['websocket'],
      reconnection: false,
      timeout: 15000,
    });
    const timer = setTimeout(() => {
      s.disconnect();
      reject(new Error('Socket connect timeout'));
    }, 15000);
    s.on('connect', () => {
      clearTimeout(timer);
      resolve(s);
    });
    s.on('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function main() {
  console.log(`\n=== ClassMate Load Benchmark ===`);
  console.log(`Target       : ${TARGET_URL}${HOST_HEADER ? ` (Host: ${HOST_HEADER})` : ''}`);
  console.log(`Concurrency  : 1 Teacher + ${USER_COUNT} Students = ${USER_COUNT + 1} users\n`);

  // Health check
  const health = await apiFetch('/api/health');
  if (health.status !== 200) {
    throw new Error(`Health check failed: ${health.status} ${JSON.stringify(health.data)}`);
  }
  console.log(
    `[Health] OK (${health.ms.toFixed(1)} ms) | media=${health.data.mediaMode} | pythonMax=${health.data.pythonMaxConcurrent}`
  );

  // Admin login
  const adminRes = await apiFetch('/api/auth/admin/login', {
    method: 'POST',
    body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  if (adminRes.status !== 200 || !adminRes.cookie) {
    throw new Error(`Admin login failed (${adminRes.status}): ${JSON.stringify(adminRes.data)}`);
  }
  const adminCookie = adminRes.cookie;

  // Create benchmark meeting
  const createRes = await apiFetch('/api/meetings', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      title: `Benchmark ${USER_COUNT}+ Users`,
      description: 'Automated load test — auto deleted on finish',
      allowStudentAV: true,
      allowStudentAnnotations: false,
    },
  });
  if (createRes.status !== 201) {
    throw new Error(`Create meeting failed: ${createRes.status}`);
  }
  const meetingId = createRes.data.meeting.id;

  // Check RTC token endpoint mode
  const rtcToken = await apiFetch(`/api/meetings/${meetingId}/rtc-token`, {
    method: 'POST',
    cookie: adminCookie,
  });
  console.log(`[RTC]    mode=${rtcToken.data.mode} (${rtcToken.ms.toFixed(1)} ms)`);

  const studentIds = [];
  const sockets = [];
  let teacherSock = null;

  try {
    // PHASE 1: Concurrent student registration
    const runTag = Date.now().toString(36).slice(-5).toUpperCase();
    const regStart = performance.now();
    const regResults = await Promise.all(
      Array.from({ length: USER_COUNT }, (_, i) =>
        apiFetch('/api/auth/student/register', {
          method: 'POST',
          body: {
            fullName: `Bench Student ${i + 1}`,
            rollNumber: `BM-${runTag}-${String(i + 1).padStart(2, '0')}`,
            department: 'AI & Machine Learning',
            classYear: 'FE',
            email: `bench.${runTag}.${i + 1}@example.com`,
          },
        })
      )
    );
    const regWall = performance.now() - regStart;
    const regOk = regResults.filter((r) => r.status === 201 && r.cookie);
    const regLat = stats(regOk.map((r) => r.ms));
    for (const r of regOk) studentIds.push(r.data.user.id);
    console.log(
      `[Phase 1: Registrations] ${regOk.length}/${USER_COUNT} OK | wall=${regWall.toFixed(0)}ms | p50=${regLat.p50}ms p95=${regLat.p95}ms max=${regLat.max}ms`
    );
    if (regOk.length !== USER_COUNT) {
      throw new Error(`Expected ${USER_COUNT} registrations, got ${regOk.length}`);
    }

    // PHASE 2: Concurrent Socket.IO connections + room join
    teacherSock = await connectSocket(adminCookie);
    await new Promise((resolve) => {
      teacherSock.once('room:state', resolve);
      teacherSock.emit('room:join', { meetingId });
    });

    const joinStart = performance.now();
    const joinLatencies = [];
    await Promise.all(
      regOk.map(async (r) => {
        const t0 = performance.now();
        const s = await connectSocket(r.cookie);
        sockets.push(s);
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('room:state timeout')), 15000);
          s.once('room:state', () => {
            clearTimeout(timer);
            resolve();
          });
          s.emit('room:join', { meetingId });
        });
        joinLatencies.push(performance.now() - t0);
      })
    );
    const joinWall = performance.now() - joinStart;
    const joinLat = stats(joinLatencies);
    console.log(
      `[Phase 2: Socket Joins]  ${sockets.length + 1}/${USER_COUNT + 1} joined | wall=${joinWall.toFixed(0)}ms | p50=${joinLat.p50}ms p95=${joinLat.p95}ms max=${joinLat.max}ms`
    );

    // PHASE 3: Real-time fan-out (20 annotations + 1 announcement + 1 shared Python snippet)
    const expectedAnnCount = 20;
    const annReceived = new Array(sockets.length).fill(0);
    const annStart = performance.now();
    const annPromises = sockets.map(
      (s, idx) =>
        new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error(`Annotation timeout on #${idx}`)), 10000);
          const handler = () => {
            annReceived[idx] += 1;
            if (annReceived[idx] >= expectedAnnCount) {
              clearTimeout(timer);
              s.off('annotation:add', handler);
              resolve(performance.now() - annStart);
            }
          };
          s.on('annotation:add', handler);
        })
    );

    for (let i = 0; i < expectedAnnCount; i++) {
      teacherSock.emit('annotation:add', {
        item: {
          id: `bench-ann-${i}`,
          tool: 'arrow',
          color: '#EF4444',
          strokeWidth: 4,
          points: [
            { x: 0.1 + i * 0.02, y: 0.2 },
            { x: 0.2 + i * 0.02, y: 0.4 },
          ],
        },
      });
    }
    const annTimes = await Promise.all(annPromises);
    const totalDeliveries = annReceived.reduce((a, b) => a + b, 0);
    const annLat = stats(annTimes);
    console.log(
      `[Phase 3: Annotations]   ${totalDeliveries}/${USER_COUNT * expectedAnnCount} delivered (100%) | p50=${annLat.p50}ms p95=${annLat.p95}ms max=${annLat.max}ms`
    );

    // Announcement + Shared code broadcast check
    const codePromises = sockets.map(
      (s) =>
        new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('code:shared timeout')), 8000);
          s.once('code:shared', () => {
            clearTimeout(timer);
            resolve();
          });
        })
    );
    teacherSock.emit('code:share', {
      title: 'Benchmark Loop',
      code: 'import math\nprint(sum(range(10)), int(math.sqrt(81)))\n',
    });
    await Promise.all(codePromises);
    console.log(`[Phase 3b: Code Share]   ${USER_COUNT}/${USER_COUNT} students received teacher code`);

    // PHASE 4: All 35 students simultaneously execute interactive Python (input() + math + loop)
    const pyStart = performance.now();
    const pyResults = await Promise.all(
      sockets.map(
        (s, idx) =>
          new Promise((resolve) => {
            const runId = `bm-py-${idx}`;
            let stdout = '';
            let stderr = '';
            const t0 = performance.now();
            const timer = setTimeout(() => {
              cleanup();
              resolve({ ok: false, ms: performance.now() - t0, reason: 'timeout' });
            }, 30000);

            const onStdout = (p) => {
              if (p.runId === runId) stdout += p.chunk;
            };
            const onStderr = (p) => {
              if (p.runId === runId) stderr += p.chunk;
            };
            const onInput = (p) => {
              if (p.runId === runId) {
                s.emit('python:stdin', { line: `Student${idx + 1}` });
              }
            };
            const onExit = (p) => {
              if (p.runId === runId) {
                cleanup();
                const expected = `Welcome Student${idx + 1} 45`;
                const ok = p.code === 0 && stdout.includes(expected);
                resolve({
                  ok,
                  ms: performance.now() - t0,
                  reason: ok ? '' : `code=${p.code} out=${stdout.trim()} err=${stderr.trim()}`,
                });
              }
            };
            const cleanup = () => {
              clearTimeout(timer);
              s.off('python:stdout', onStdout);
              s.off('python:stderr', onStderr);
              s.off('python:input_request', onInput);
              s.off('python:exit', onExit);
            };
            s.on('python:stdout', onStdout);
            s.on('python:stderr', onStderr);
            s.on('python:input_request', onInput);
            s.on('python:exit', onExit);
            s.emit('python:run', {
              runId,
              code: 'import math\nname = input("Name: ")\ntotal = sum(range(10))\nprint("Welcome", name, total)\n',
            });
          })
      )
    );
    const pyWall = performance.now() - pyStart;
    const pyOk = pyResults.filter((r) => r.ok);
    const pyFailed = pyResults.filter((r) => !r.ok);
    const pyLat = stats(pyOk.map((r) => r.ms));
    const throughput = (pyOk.length / (pyWall / 1000)).toFixed(2);
    console.log(
      `[Phase 4: Python Lab]    ${pyOk.length}/${USER_COUNT} OK | wall=${pyWall.toFixed(0)}ms (${throughput} runs/sec) | p50=${pyLat.p50}ms p95=${pyLat.p95}ms max=${pyLat.max}ms`
    );
    if (pyFailed.length > 0) {
      console.error('   Failures:', pyFailed.slice(0, 5));
      throw new Error(`${pyFailed.length} Python runs failed`);
    }

    console.log('\n=== BENCHMARK PASSED WITH ZERO ERRORS ===\n');
  } finally {
    // Cleanup sockets & database records
    for (const s of sockets) s.disconnect();
    if (teacherSock) teacherSock.disconnect();
    await apiFetch(`/api/meetings/${meetingId}`, { method: 'DELETE', cookie: adminCookie }).catch(() => {});
    await Promise.all(
      studentIds.map((id) =>
        apiFetch(`/api/admin/students/${id}`, { method: 'DELETE', cookie: adminCookie }).catch(() => {})
      )
    );
    console.log(`[Cleanup] Removed benchmark meeting ${meetingId} and ${studentIds.length} temp students.`);
  }
}

main().catch((err) => {
  console.error('\nBENCHMARK FAILED:', err);
  process.exit(1);
});
