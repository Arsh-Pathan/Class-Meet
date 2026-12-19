# ClassMate (`class-meet`) — Live Coding Classroom

A simple, self-hosted live programming classroom inspired by **Google Meet**, built for **DPES & AIML Club** Python lectures.  
**Domain:** https://meet.arsh-io.info  
**Powered by [Code Host](https://code-host.online)**

## Key Features
- **Modern Google-Meet-inspired Design**: Vibrant geometric camera+code emblem, familiar bottom control bar, clean blue-and-white visual theme, responsive across desktop, tablet, and mobile.
- **Scales to 30–100+ Concurrent Users**:
  - Self-hosted **LiveKit SFU** (`class-meet-livekit`) handles screen sharing & A/V fan-out so the teacher uploads **one single stream** regardless of whether 5 or 60 students are watching!
  - Bounded FIFO **Python execution queue** prevents CPU/RAM exhaustion if 35+ students press **Run** at the same time.
  - Automatic P2P WebRTC fallback when running locally without LiveKit.
- **Role-Based Access**:
  - **Teacher / Administrator** (`/admin/login` → `/admin`): Create & manage sessions, copy shareable links, view/export attendance CSV, manage registered students, start/end sessions.
  - **Students**: Open `/m/<meeting-id>`, register once (Name, Roll No, Department, Class/Year, optional Email), and join directly.
- **Real-Time Screen Sharing, Whiteboard & Live Annotations**: Select/Move, Laser Pointer, Freehand Pen, Arrow, Rectangle, Circle, Text Note, Colors, Thickness, Undo (`Ctrl+Z`), Clear All (`Ctrl+Shift+X`).
- **Integrated Sandboxed Python Lab**: CodeMirror 6 editor with syntax highlighting, formatting, beginner example presets, inline interactive `input()` console, Teacher "Share with Class" + "Live Broadcast", and private student workspace persisted per session.
- **CSky Infrastructure Standard Compliant**: `infra/docker-compose.yml`, explicit `PUID`/`PGID` fail-fast user mapping, `nginx-proxy` + `acme-companion` routing on external `proxy` network, standardized `/health` endpoint, startup-rotated 7-day retained logging in `/app/logs/service.log`, and GitHub Actions GHCR CI/CD.

## Quick Local Development
Prerequisites: **Node.js 22+** and **Python 3.10+**.

```bash
npm run install:all
cp .env.example .env
# Terminal 1 (API + Socket.IO on :3001)
npm run dev:server
# Terminal 2 (Vite dev server on :5173)
npm run dev:client
```

## Benchmarking 35+ Concurrent Users
```bash
node scripts/benchmark-35-users.mjs
# Or against production:
TARGET_URL=https://meet.arsh-io.info USER_COUNT=35 node scripts/benchmark-35-users.mjs
```

## Swapping the Code Host Icon
Replace `client/public/assets/codehost-icon.png` with a new icon anytime and rebuild/redeploy.

## Production Deployment (CSky VPS)
See [DEPLOYMENT.md](./DEPLOYMENT.md) for the complete `infra/` deployment and verification checklist.
