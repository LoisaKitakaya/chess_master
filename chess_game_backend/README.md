# Chess Master Backend (`chess_game_backend`)

Server-authoritative modular monolith backend powering **Chess Master**, built with **FastAPI**, **python-socketio (ASGI)**, **SQLAlchemy 2.0 (asyncpg)**, **Alembic**, **PostgreSQL**, **Redis**, **python-chess**, and **Stockfish 17.1**, managed with **Poetry**.

## Features

- **Authentication & Guest Onboarding:** Argon2id password hashing (`pwdlib`), signed HS256 JWTs (`iss`/`aud`/`exp`), instant ephemeral guest accounts (`POST /api/v1/auth/guest`), and 1-click guest-to-registered upgrades (`POST /api/v1/auth/upgrade`).
- **Server-Authoritative Chess Engine:** Full FIDE move validation, castling, en passant, promotions, checkmate, stalemate, insufficient material, threefold/fivefold repetition, 50/75-move rule, authoritative clocks with increment, and PGN generation.
- **Stockfish 17.1 Async UCI Pool:** Bounded `asyncio` engine worker pool (`chess.engine.popen_uci`) with 8 calibrated difficulty tiers (Beginner ~800 to Grandmaster Max).
- **Real-Time Socket.IO + Redis:** Live PvP gameplay, quick-play matchmaking queues (Bullet/Blitz/Rapid with Elo-proximity pairing), multi-tab safe Redis presence, 45-second disconnect grace period, draws, resignations, aborts, rematches, and persisted game chat.
- **Security & Production Readiness:** Redis-backed per-IP rate limiting (`429` + `Retry-After`), HTTP security headers, fail-fast production config validation, `/health` & `/ready` probes, and a hardened multi-stage non-root `Dockerfile`.

---

## Running Locally

### Option 1: Docker Compose (Recommended — includes PostgreSQL, Redis & Stockfish 17.1)

From the parent workspace directory (`chess_master/`):

```bash
docker compose up --build -d
```

This automatically:
1. Starts PostgreSQL 16 (loopback host port `5433`) and Redis 7 (loopback host port `6380`).
2. Builds the backend container with Stockfish 17.1 installed.
3. Runs `alembic upgrade head` to apply all database migrations.
4. Starts Uvicorn on **http://localhost:8000** (OpenAPI docs at **http://localhost:8000/docs**).

Verify health:
```bash
curl http://localhost:8000/health
curl http://localhost:8000/ready
```

To run the frontend alongside it, see `../chess_frontend/README.md` (`pnpm --dir chess_frontend dev` on `http://localhost:3000`).

### Option 2: Native Python + Poetry (Host Development)

**Prerequisites:** Python `3.12+`, Poetry `2.x`, Stockfish (`sudo apt install stockfish`), and PostgreSQL + Redis running (you can start just Postgres & Redis via `docker compose up -d postgres redis` from the parent directory).

```bash
cd chess_game_backend
cp .env.example .env
# Edit .env if needed (defaults match docker-compose ports 5433/6380)

poetry install
poetry run alembic upgrade head
poetry run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

---

## Environment Variables

See `.env.example` for defaults:

| Variable | Required | Description |
|---|---|---|
| `SECRET_KEY` | Yes (min 32 chars) | HS256 JWT signing secret (`python3 -c "import secrets; print(secrets.token_urlsafe(48))"`) |
| `ENVIRONMENT` | No (`development`) | `development`, `test`, or `production` (production enforces strict secret & CORS checks) |
| `DEBUG` | No (`false`) | Enable verbose debug logging (must be `false` in production) |
| `CORS_ORIGINS` | Yes | Comma- or space-separated allowed frontend origins (no `*` in production) |
| `DATABASE_URL` | Yes | Async SQLAlchemy URL (`postgresql+asyncpg://...`) |
| `REDIS_URL` | Yes | Redis connection URL (`redis://...` or `rediss://...`) |
| `STOCKFISH_PATH` | No (`/usr/games/stockfish`) | Path to Stockfish UCI binary |

---

## Testing & Quality Checks

```bash
# Locally with Poetry:
poetry run ruff check .
poetry run mypy app
poetry run pytest -v

# Or inside the Docker dev target (zero host Python setup needed):
docker build --target dev -t chess-backend-dev .
docker run --rm chess-backend-dev sh -c "poetry run ruff check . && poetry run mypy app && poetry run pytest -v"
```

---

## Detailed Documentation

- [docs/architecture.md](docs/architecture.md) — Module layout, PostgreSQL schema, Redis keyspace, and security controls.
- [docs/api-and-realtime.md](docs/api-and-realtime.md) — Complete REST `/api/v1` and Socket.IO event contract reference.
- [docs/chess-engine-and-stockfish.md](docs/chess-engine-and-stockfish.md) — Move/clock/lock mechanics, Elo rating math, and Stockfish 17.1 UCI pool tuning.
