# Chess Master ♟️

A full-stack, real-time online chess platform built with a **FastAPI + python-socketio + PostgreSQL + Redis + Stockfish 17.1** modular monolith backend and a **SolidJS + Chessground + chess.js + Tailwind v4 + DaisyUI v5** frontend.

## Workspace Layout

```text
chess_master/
├── docker-compose.yml        # Local PostgreSQL 16, Redis 7, Backend (+ optional Frontend profile)
├── docs/                     # System architecture & deployment guides (Railway+Vercel & VPS k3s+Traefik)
├── chess_game_backend/       # Poetry-managed FastAPI + Socket.IO + Stockfish backend (own README & docs/)
├── chess_frontend/           # pnpm-managed SolidJS web SPA (own README & docs/)
└── chess_mobile/             # pnpm-managed Expo / React Native mobile app (own README & docs/)
```

---

## Quick Start (Local Development)

### Start All Servers with Docker Compose (Backend + Web + Expo Mobile)

To test on a **physical phone with Expo Go** on the same Wi-Fi network, pass your computer's LAN IP via `HOST_LAN_IP` (or save it in a root `.env` copied from `.env.example`):

```bash
# Find your LAN IP and launch PostgreSQL, Redis, Backend (:8000), Web (:3000), and Expo Mobile (:8081)
HOST_LAN_IP=$(hostname -I | awk '{print $1}') docker compose up --build -d

# Display the Expo QR code to scan with Expo Go on your phone
docker compose logs -f mobile
```

- **Web App UI:** `http://localhost:3000` (or `http://<HOST_LAN_IP>:3000`)
- **Backend API & Swagger Docs:** `http://localhost:8000/docs`
- **Expo Metro (Phone QR):** `exp://<HOST_LAN_IP>:8081` (`docker compose logs -f mobile`)
- **Health / Readiness:** `http://localhost:8000/health` and `http://localhost:8000/ready`

### Optional: Native Hot-Reload Frontend Dev Server

If you prefer running the SolidJS web dev server natively with Vite HMR:
```bash
docker compose up -d postgres redis backend
pnpm --dir chess_frontend dev
```

---

## Documentation Index

### System & Deployment (`docs/`)
- [docs/system-architecture.md](docs/system-architecture.md) — End-to-end architecture, real-time flows, security model, and scaling guide.
- [docs/deployment-railway-vercel.md](docs/deployment-railway-vercel.md) — Cloud deployment on **Railway + Vercel** (plus \$0/month free-tier alternatives).
- [docs/deployment-vps-k3s-traefik.md](docs/deployment-vps-k3s-traefik.md) — Self-hosted VPS deployment with **k3s + Traefik + cert-manager (Let's Encrypt)** and full Kubernetes manifests.

### Subproject Documentation
- **Backend:** [chess_game_backend/README.md](chess_game_backend/README.md) · [Architecture](chess_game_backend/docs/architecture.md) · [API & Socket.IO](chess_game_backend/docs/api-and-realtime.md) · [Chess Engine & Stockfish](chess_game_backend/docs/chess-engine-and-stockfish.md)
- **Web Frontend:** [chess_frontend/README.md](chess_frontend/README.md) · [Architecture](chess_frontend/docs/architecture.md) · [Chess UI & State](chess_frontend/docs/chess-ui-and-state.md) · [Testing & Deployment](chess_frontend/docs/testing-and-deployment.md)
- **Mobile Frontend (Expo):** [chess_mobile/README.md](chess_mobile/README.md) · [Architecture](chess_mobile/docs/architecture.md)
