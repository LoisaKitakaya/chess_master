# Chess Master Frontend (`chess_frontend`)

Modern **SolidJS 1.9 + TypeScript (strict) + Tailwind CSS v4 + DaisyUI v5** single-page application for **Chess Master**, featuring **Chessground**, **chess.js**, **Socket.IO**, **Chart.js** analytics, and **DOMPurify**-sanitized tutorials.

## Features

- **Quick-Play Pairing & Guest Mode:** Lichess-style time control grid (`1+0`, `2+1`, `3+0`, `3+2`, `5+0`, `10+0`, `15+10`, instant Stockfish, and 1-click Play-a-Friend invite link) with instant guest sessions and 1-click account claiming.
- **Interactive Chess Arena:** Drag-and-drop and click-to-move via `chessground`, legal destination dots via `chess.js`, pawn promotion picker, live server-synced clocks with sub-20s tenths, captured pieces & material diff, interactive move list with keyboard `←`/`→` scrubbing, Web Audio move/capture/check/castle/game-over cues, draw/resign/abort/rematch controls, and live PvP chat.
- **Public PGN Game Replay (`/game/replay/:id`):** Step through any finished match with keyboard controls, Auto-Play, Flip Board, Elo delta breakdown, and Copy FEN / PGN.
- **Analytics & Theming:** Player stat cards + Chart.js visualizations (Pie, Bar, PolarArea) and 35 DaisyUI v5 themes.
- **Performance & Resilience:** Route-level `lazy()` code splitting, `<AppErrorBoundary>`, Vitest unit tests, and a hardened multi-stage non-root Nginx `Dockerfile`.

---

## Running Locally

### Prerequisites
- Node.js `24+` and `pnpm` `12+`
- Backend running on `http://localhost:8000` (from parent folder: `docker compose up --build -d`)

### Start Frontend Dev Server

```bash
cd chess_frontend
cp .env.example .env
pnpm install
pnpm dev
```

Open **http://localhost:3000** in your browser.

### Run Full Stack in Docker (Including Containerized Frontend)

From the parent workspace directory (`chess_master/`):

```bash
docker compose --profile full up --build -d
```

- Frontend (Nginx container): **http://localhost:3000**
- Backend (FastAPI + Socket.IO + Stockfish): **http://localhost:8000**

---

## Environment Variables

See `.env.example`:

| Variable | Default | Description |
|---|---|---|
| `VITE_API_URL` | `http://localhost:8000` | Base URL for REST `/api/v1` requests |
| `VITE_SOCKET_URL` | `http://localhost:8000` | Base URL for Socket.IO WebSocket connections |

> **Note:** Vite embeds `VITE_*` variables at **build time**. When building the Docker image for production, pass them via `--build-arg VITE_API_URL=... --build-arg VITE_SOCKET_URL=...`.

---

## Scripts & Verification

```bash
pnpm dev        # Start Vite dev server on port 3000
pnpm typecheck  # Strict TypeScript check (tsc --noEmit)
pnpm test       # Run Vitest unit tests
pnpm build      # Build production bundle into dist/
pnpm serve      # Preview production build locally
```

---

## Detailed Documentation

- [docs/architecture.md](docs/architecture.md) — Routing, lazy splitting, stores, REST client, and Socket.IO lifecycle.
- [docs/chess-ui-and-state.md](docs/chess-ui-and-state.md) — Chessground + `chess.js` wrapper, clocks, move history scrubbing, replay viewer, and Web Audio cues.
- [docs/testing-and-deployment.md](docs/testing-and-deployment.md) — Vitest unit tests, Nginx Dockerfile, Vercel/Cloudflare deployment, and CI.
