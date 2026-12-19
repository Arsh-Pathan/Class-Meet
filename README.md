<div align="center">
  <img src="./client/public/favicon.svg" alt="ClassMate Logo" width="84" height="84" />

  <h1>ClassMate (`class-meet`)</h1>
  <p><strong>A simple, self-hosted live Python coding classroom inspired by Google Meet</strong></p>

  <p>
    Built for <strong>DPES &amp; AI &amp; ML Club</strong> live lectures &nbsp;•&nbsp;
    <a href="https://meet.arsh-io.info"><strong>meet.arsh-io.info</strong></a> &nbsp;•&nbsp;
    Powered by
    <a href="https://code-host.online">
      <img src="./client/public/assets/codehost-icon.png" alt="Code Host" width="16" height="16" valign="middle" />
      <strong>Code Host</strong>
    </a>
  </p>

  <p>
    <img src="./client/public/assets/dpes-logo.png" alt="DPES Logo" height="36" />
    &nbsp;&nbsp;&nbsp;
    <img src="./client/public/assets/aiml-club-logo.png" alt="AI & ML Club Logo" height="40" />
  </p>
</div>

---

## Preview

### Home Page
![ClassMate Home Page](./docs/assets/home-preview.jpg)

### Live Classroom &amp; Integrated Python Lab
![ClassMate Meeting Room and Python Lab](./docs/assets/meeting-python-lab.png)

---

## Key Features
- **Clean Google-Meet-Inspired Interface**: Modern geometric camera+code emblem, unified light blue-and-white theme, illustrated student & teacher avatars, familiar 3-zone bottom control bar, subtle Web Audio notification sounds, and full mobile responsiveness.
- **Scales to 30–100+ Concurrent Users**:
  - Self-hosted **LiveKit SFU** (`class-meet-livekit`) handles HD screen sharing (1080p simulcast, `contentHint: 'detail'`) & A/V fan-out so the teacher uploads **one single stream** regardless of class size.
  - Bounded FIFO **Python execution queue** prevents CPU/RAM exhaustion when 35+ students press **Run** simultaneously.
  - Automatic **P2P WebRTC fallback** when running locally without LiveKit.
- **Resilient Auto-Reconnect**: Automatic Socket.IO & LiveKit reconnection (with fresh token & ICE restart) survives Wi-Fi drops, hotspot switches, and IP changes for both teacher and students — without duplicate ghost tiles.
- **Waiting Room & Role-Based Access**:
  - **Teacher / Administrator** (`/admin/login` → `/admin`): Create & manage sessions, copy shareable links, live participant polling, view/export attendance CSV, start/end sessions, Mute All students, toggle student mic/cam/annotations.
  - **Students**: Open `/m/<meeting-id>`, wait in the **Waiting Room** lobby until the teacher starts, register once (Full Name, Roll No like `A1`/`B12`, Department: Computer Engineering / ENTC / Information Technology / Automobile Engineering, Class/Year, optional Email), and join directly.
- **Infinite Whiteboard, Live Annotations & Pop-Out Controls**:
  - True **infinite pan & zoom whiteboard** (`Space + Drag` / Pan tool / Mouse wheel / Reset) with direct **`Ctrl+V` clipboard image paste**, drag-and-drop, and image upload + move & corner-handle resize.
  - Annotation tools: Select/Move/Resize, Pan, Laser Pointer, Freehand Pen, Arrow, Rectangle, Circle, Text Note, Colors, Thickness, Undo (`Ctrl+Z`), Clear All (`Ctrl+Shift+X`), plus an **always-on-top Pop-Out Toolbar** (Document Picture-in-Picture API).
- **Integrated Sandboxed Python Lab (Split or Full-Page)**: CodeMirror 6 editor with Google Light Studio syntax highlighting, formatting, inline interactive `input()` console, **Open in new page** (`/lab` & `/m/<meeting-id>/lab`), Teacher **Share with Class** + **Live Sync**, and private student workspace persisted per session.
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
