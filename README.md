# Chess Master ♟️

A full-stack, real-time online chess platform built with a **FastAPI + python-socketio + PostgreSQL + Redis + Stockfish 17.1** modular monolith backend and a **SolidJS + Chessground + chess.js + Tailwind v4 + DaisyUI v5** frontend.

## Workspace Layout

```text
chess_master/
├── docker-compose.yml        # Local PostgreSQL 16, Redis 7, Backend (+ optional Frontend profile)
├── docs/                     # System architecture & deployment guides (Railway+Vercel & VPS k3s+Traefik)
├── chess_game_backend/       # Poetry-managed FastAPI + Socket.IO + Stockfish backend (own README & docs/)
└── chess_frontend/           # pnpm-managed SolidJS SPA (own README & docs/)
```

---

## Quick Start (Local Development)

### Recommended Dev Mode (Docker Backend + Hot-Reload Frontend)

```bash
# 1. Start PostgreSQL, Redis, and FastAPI/Socket.IO/Stockfish backend (port 8000)
docker compose up --build -d

# 2. Start SolidJS frontend dev server (port 3000)
pnpm --dir chess_frontend install
pnpm --dir chess_frontend dev
```

- **App UI:** http://localhost:3000
- **Backend API & Swagger Docs:** http://localhost:8000/docs
- **Health / Readiness:** http://localhost:8000/health and http://localhost:8000/ready

### Full Containerized Mode (No Host Node or Python Needed)

```bash
docker compose --profile full up --build -d
```

Starts PostgreSQL, Redis, Backend (`:8000`), and the production Nginx Frontend (`:3000`).

---

## Documentation Index

### System & Deployment (`docs/`)
- [docs/system-architecture.md](docs/system-architecture.md) — End-to-end architecture, real-time flows, security model, and scaling guide.
- [docs/deployment-railway-vercel.md](docs/deployment-railway-vercel.md) — Cloud deployment on **Railway + Vercel** (plus \$0/month free-tier alternatives).
- [docs/deployment-vps-k3s-traefik.md](docs/deployment-vps-k3s-traefik.md) — Self-hosted VPS deployment with **k3s + Traefik + cert-manager (Let's Encrypt)** and full Kubernetes manifests.

### Subproject Documentation
- **Backend:** [chess_game_backend/README.md](chess_game_backend/README.md) · [Architecture](chess_game_backend/docs/architecture.md) · [API & Socket.IO](chess_game_backend/docs/api-and-realtime.md) · [Chess Engine & Stockfish](chess_game_backend/docs/chess-engine-and-stockfish.md)
- **Frontend:** [chess_frontend/README.md](chess_frontend/README.md) · [Architecture](chess_frontend/docs/architecture.md) · [Chess UI & State](chess_frontend/docs/chess-ui-and-state.md) · [Testing & Deployment](chess_frontend/docs/testing-and-deployment.md)
