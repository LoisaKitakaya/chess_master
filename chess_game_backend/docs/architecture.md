# Backend Architecture (`chess_game_backend`)

## 1. Modular Monolith Overview

`chess_game_backend` combines HTTP REST APIs (FastAPI) and WebSockets (`python-socketio` ASGI) into a single async Python 3.12 process served by Uvicorn. This eliminates internal service-to-service HTTP hops, keeps database + Elo transactions atomic, and allows `python-chess` to drive Stockfish 17.1 asynchronously via `asyncio`.

```text
chess_game_backend/
├── alembic/                 # Async Alembic migrations (0001_initial_schema, 0002_add_is_guest)
├── app/
│   ├── main.py              # FastAPI app, security middleware, /health, /ready, Socket.IO ASGI mount
│   ├── core/
│   │   ├── config.py        # pydantic-settings typed config + production guardrails
│   │   ├── logging.py       # Structured JSON stdout logger
│   │   ├── rate_limit.py    # Redis fixed-window per-IP rate limiter (429 + Retry-After)
│   │   └── security.py      # Argon2id password hashing + HS256 JWT issue/verify
│   ├── db/
│   │   ├── base.py          # AsyncEngine + async_sessionmaker
│   │   └── models.py        # User, Game, ChatMessage ORM models
│   ├── redis/
│   │   └── client.py        # Shared redis.asyncio client + multi-tab safe PresenceStore
│   ├── schemas/             # Pydantic v2 request/response DTOs
│   ├── api/v1/              # REST routers: auth, users, games + Bearer auth dependency
│   ├── game/
│   │   ├── state.py         # LiveGameState + Redis JSON persistence + WATCH/MULTI lock
│   │   ├── elo.py           # FIDE Elo delta calculation
│   │   ├── ai_engine.py     # Bounded Stockfish 17.1 async UCI worker pool
│   │   ├── matchmaking.py   # Redis quick-play matchmaking pools
│   │   └── service.py       # Server-authoritative rules, clocks, draws/resign/rematch, DB finalize
│   └── realtime/
│       └── server.py        # Socket.IO AsyncServer + AsyncRedisManager + gameplay events
└── tests/                   # Pytest async test suite (in-memory aiosqlite + FakeRedis)
```

---

## 2. Persistence Model (PostgreSQL)

### `users`
| Column | Type | Notes |
|---|---|---|
| `id` | `UUID` (PK) | Default `uuid4` |
| `username` | `VARCHAR(32)` | Unique, indexed, case-insensitive uniqueness enforced at registration/upgrade |
| `password_hash` | `VARCHAR(255)` | Argon2id (`pwdlib`) |
| `is_guest` | `BOOLEAN` | Indexed; guests excluded from leaderboard & ranked play |
| `elo` | `INTEGER` | Indexed, default `1200`; rank tier derived (`Novice` → `Grandmaster`) |
| `wins`, `draws`, `losses` | `INTEGER` | Updated atomically upon game completion |
| `created_at`, `updated_at` | `TIMESTAMPTZ` | UTC timestamps |

### `games`
| Column | Type | Notes |
|---|---|---|
| `id` | `UUID` (PK) | Shared as URL game ID |
| `white_player_id`, `black_player_id`, `created_by_id` | `UUID` (FK → `users.id`) | Nullable for open seats or Stockfish side |
| `is_ai`, `ai_level` | `BOOLEAN`, `INTEGER` | Stockfish difficulty `1`–`8` |
| `variant` | `VARCHAR(20)` | `"standard"` or `"ranked"` |
| `time_control_initial_ms`, `time_control_increment_ms` | `INTEGER` | Milliseconds (e.g., `180000` + `2000` for `3+2`) |
| `status` | `VARCHAR(20)` | Indexed: `"waiting"`, `"active"`, `"completed"`, `"aborted"` |
| `result`, `termination_reason` | `VARCHAR` | `"1-0"`, `"0-1"`, `"1/2-1/2"` + FIDE/resign/timeout/forfeit reason |
| `fen`, `pgn` | `VARCHAR(120)`, `TEXT` | Final board FEN and complete PGN for replay |
| `white_elo_before/after`, `black_elo_before/after` | `INTEGER` | Populated on completed ranked PvP games |

### `chat_messages`
Stores `id`, `game_id` (FK cascade), `user_id` (FK set null), `message` (max 500 chars), and `created_at`.

---

## 3. Redis Keyspace Design

| Key Pattern | Structure | TTL | Purpose |
|---|---|---|---|
| `game:live:{game_id}` | String (JSON) | 12h | Authoritative live `LiveGameState` (FEN, moves, clocks, offers) |
| `lock:game:{game_id}` | String (token) | 4s | Per-game distributed lock (`SET NX PX` + atomic `WATCH`/`MULTI` release) |
| `user:{user_id}:sids` | Set | 1h (refreshed) | Multi-tab safe active Socket.IO SIDs for a user |
| `sid:{sid}:user` | String | 1h (refreshed) | Reverse lookup from Socket.IO SID to `user_id` |
| `mm:pool:{variant}:{init}:{inc}` | Hash | 10m | Waiting matchmaking queue entries (`user_id -> JSON`) |
| `mm:user:{user_id}` | String | 10m | Reverse lookup for instant cancel/disconnect cleanup |
| `rl:{scope}:{client_ip}` | String (int) | 60s | Fixed-window per-IP rate limit counter |

---

## 4. Security Controls

- **Authentication:** HS256 JWT with required claims `sub`, `exp`, `iat`, `iss`, `aud`. Passwords hashed with Argon2id.
- **Rate Limiting:** Auth routes limited to 15 req/min per IP; game creation limited to 20 req/min per IP (`X-Forwarded-For` aware behind Railway/Traefik).
- **Security Headers:** Every HTTP response includes `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.
- **Production Fail-Fast:** When `ENVIRONMENT=production`, startup aborts if `DEBUG=true`, `CORS_ORIGINS` contains `*`, or `SECRET_KEY` contains development placeholders.
- **Container Hardening:** Multi-stage Docker build runs as unprivileged `appuser` (`python:3.12-slim`), includes only main Poetry dependencies + `stockfish` + `curl`, and defines a native `HEALTHCHECK`.
