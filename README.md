<div align="center">
  <img src="./client/public/favicon.svg" alt="ClassMate Logo" width="88" height="88" />

  <h1>ClassMate</h1>
  <p><strong>A simple, self-hosted live Python coding classroom inspired by Google Meet</strong></p>

  <p>
    <a href="https://meet.arsh-io.info"><strong>Live Demo</strong></a> &nbsp;•&nbsp;
    <a href="#features">Features</a> &nbsp;•&nbsp;
    <a href="#quick-start">Quick Start</a> &nbsp;•&nbsp;
    <a href="./DEPLOYMENT.md">Deployment</a> &nbsp;•&nbsp;
    Powered by
    <a href="https://code-host.online">
      <img src="./client/public/assets/codehost-icon.png" alt="Code Host" width="15" height="15" valign="middle" />
      <strong>Code Host</strong>
    </a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/React-19-1A73E8?style=flat-square&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/Node.js-22-1E8E3E?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 22" />
    <img src="https://img.shields.io/badge/LiveKit-SFU-0F172A?style=flat-square" alt="LiveKit SFU" />
    <img src="https://img.shields.io/badge/Python-3.11-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python 3" />
    <img src="https://img.shields.io/badge/Docker-Self--Hosted-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker" />
  </p>
</div>

---

## Preview

| Home Page | Live Classroom &amp; Integrated Python Lab |
| :---: | :---: |
| ![ClassMate Home Page](./docs/assets/home-preview.png) | ![ClassMate Meeting Room and Python Lab](./docs/assets/meeting-python-lab.png) |

---

## Features

- **Google-Meet-Inspired Classroom UI**: Clean blue-and-white theme, familiar 3-zone bottom control bar, illustrated student avatars, single-letter teacher avatar, subtle Web Audio notification chimes, and mobile-first responsive layout.
- **Scales to 30–100+ Concurrent Users**:
  - Self-hosted **LiveKit SFU** (`class-meet-livekit`) handles HD screen sharing (1080p simulcast, `contentHint: 'detail'`, 3 Mbps) & A/V fan-out so the teacher uploads **one single stream** regardless of class size.
  - Bounded FIFO **Python execution queue** prevents CPU/RAM exhaustion when 35+ students press **Run** at the same time.
  - Automatic **P2P WebRTC fallback** when running locally without LiveKit.
- **Resilient Auto-Reconnect**: Automatic Socket.IO & LiveKit reconnection (fresh token fetch + backoff retry + P2P ICE restart) survives Wi-Fi drops, hotspot switches, and IP changes with zero duplicate ghost tiles.
- **Waiting Room & Teacher Controls**:
  - Students wait in a live **Waiting Room** lobby until the teacher starts the session.
  - **Teacher / Admin** (`/admin/login` → `/admin`): Create & manage sessions, copy shareable links, live polling counts, attendance CSV export, **Mute All Students**, toggle student mic/cam/annotations.
  - **Simple Student Registration**: Full name, `DIV+ROLL` format (e.g. `A1`, `B12`), department (`Computer Engineering`, `ENTC`, `Information Technology`, `Automobile Engineering`), class/year, and optional email.
- **Infinite Whiteboard & Live Annotations**:
  - True **infinite pan & zoom canvas** (`Space + Drag`, Pan tool, mouse wheel `25%–300%`, zoom/reset HUD) with **teacher viewport sync**.
  - Direct **`Ctrl+V` clipboard image paste**, drag-and-drop, and image upload with move & corner-handle resize — draw arrows/circles right on top of pasted screenshots.
  - Always-on-top **Pop-Out Annotation Toolbar** via the Document Picture-in-Picture API (with popup fallback).
- **Integrated Sandboxed Python Lab (Split or Full-Page)**:
  - CodeMirror 6 editor with Google Light Studio syntax highlighting, code formatting, inline interactive `input()` console, Teacher **Share with Class** & **Live Sync**, and per-session `localStorage` persistence.
  - **Open in new page** button opens the full-page editor at `/lab` or `/m/:meetingId/lab`.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl + Enter` | Run Python code in Python Lab |
| `Ctrl + Z` | Undo last annotation |
| `Ctrl + Shift + X` | Clear all annotations |
| `Delete` / `Backspace` | Delete selected annotation |
| `Space + Drag` | Pan infinite whiteboard |
| `Ctrl + V` | Paste screenshot directly onto whiteboard |
| `Mouse Wheel` | Zoom infinite whiteboard (`25%–300%`) |

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, Vite 6, TypeScript, Tailwind CSS v4, CodeMirror 6, `livekit-client` |
| **Backend** | Node.js 22, Express 5, Socket.IO, built-in `node:sqlite`, `http-proxy` |
| **Media** | Self-hosted LiveKit SFU + automatic P2P WebRTC fallback |
| **Python Sandbox** | Isolated Python 3 runner with audit hooks, timeout, output cap, FIFO queue |
| **Deployment** | Docker Compose (`infra/`), `nginx-proxy` + `acme-companion`, GitHub Actions CI/CD |

---

## Quick Start

Prerequisites: **Node.js 22+** and **Python 3.10+**.

```bash
# Install root, server, and client dependencies
npm run install:all

# Configure environment variables
cp .env.example .env

# Terminal 1 — API + Socket.IO server (:3001)
npm run dev:server

# Terminal 2 — Vite dev server (:5173)
npm run dev:client
```

## Benchmarking 35+ Concurrent Users

```bash
node scripts/benchmark-35-users.mjs
# Or against production:
TARGET_URL=https://meet.arsh-io.info USER_COUNT=35 node scripts/benchmark-35-users.mjs
```

## Project Structure

```text
ClassMeet/
├── client/          # React 19 + Vite + Tailwind v4 frontend
├── server/          # Express 5 + Socket.IO + SQLite + Python sandbox
├── infra/           # Docker Compose & LiveKit production config
├── docs/assets/     # README preview screenshots
├── scripts/         # 35+ user concurrency benchmark script
└── deploy/          # VPS update helper script
```

## Production Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for the complete self-hosted Docker deployment and verification checklist.

---

<div align="center">
  <sub>Powered by <a href="https://code-host.online"><strong>Code Host</strong></a> &nbsp;•&nbsp; Live at <a href="https://meet.arsh-io.info">meet.arsh-io.info</a></sub>
</div>
