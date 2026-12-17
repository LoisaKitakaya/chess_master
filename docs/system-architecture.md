# Chess Master — System Architecture

## 1. High-Level Architecture

Chess Master uses a **Modular Monolith + Static SPA** architecture designed for low move latency, simple deployment, and clean horizontal scaling via Redis Pub/Sub.

```mermaid
flowchart TB
    WEB["Web Browser (chess_frontend — SolidJS SPA)"]
    MOB["iOS / Android App (chess_mobile — Expo / React Native)"]
    CDN["Static Edge / Nginx Container"]
    API["FastAPI + python-socketio ASGI (chess_game_backend)"]
    SF["Stockfish 17.1 Async UCI Pool"]
    REDIS["Redis 7 (Live State, Locks, Clocks, Presence, Matchmaking, Pub/Sub, Rate Limits)"]
    PG["PostgreSQL 16 (Users, Games + PGN, Elo Snapshots, Chat)"]

    WEB -->|"HTTPS Static SPA"| CDN
    WEB -->|"HTTPS REST /api/v1"| API
    WEB <-->|"WSS Socket.IO /socket.io"| API
    MOB -->|"HTTPS REST /api/v1"| API
    MOB <-->|"WSS Socket.IO /socket.io"| API
    API --> SF
    API --> REDIS
    API --> PG
```

---

## 2. Why Modular Monolith?

| Dimension | Benefit for Chess Master |
|---|---|
| **Move Latency** | Live move validation, clock checks, and Redis locking happen in-process (`< 5ms` server overhead) with zero inter-service HTTP hops. |
| **Data Consistency** | Game finalization, PGN storage, win/draw/loss counters, and ranked Elo updates commit in a single PostgreSQL transaction. |
| **Async Stockfish** | `python-chess` runs Stockfish 17.1 natively over `asyncio` (`chess.engine.popen_uci`) in a bounded worker pool without blocking PvP WebSockets. |
| **Portability** | Identical Docker images deploy to Docker Compose locally, Railway + Vercel in the cloud, or a self-hosted VPS running k3s + Traefik. |

---

## 3. End-to-End Gameplay Data Flows

### A. Quick-Play Matchmaking Flow
1. Player clicks a time control (e.g., `3+2 Blitz`) in `QuickPlayGrid`.
2. If unauthenticated and playing Casual, frontend calls `POST /api/v1/auth/guest` automatically.
3. Frontend opens an authenticated Socket.IO connection and emits `queue_matchmaking`.
4. Backend enters the player into Redis pool `mm:pool:{variant}:{initial}:{inc}`.
5. When a compatible opponent queues, backend removes both entries, creates an `active` `Game` in PostgreSQL, initializes `game:live:{id}` in Redis, and emits `match_found` to both users' personal rooms (`user:{id}`).
6. Both clients navigate automatically to `/game/pvp/{game_id}?move=play`.

### B. Live Move & AI Turn Flow
1. Client drags/clicks a piece in `ChessBoard` (legal destinations pre-highlighted via `chess.js`).
2. Client emits `make_move` with acknowledgement callback.
3. Server acquires `lock:game:{id}`, verifies turn ownership + timeout + FIDE legality via `python-chess`, updates clocks + increment, persists to Redis, and broadcasts `move_made` to `game:{id}`.
4. If the game is vs Stockfish and still active, backend schedules an async background task on `StockfishEnginePool` and broadcasts the AI's reply via `move_made`.
5. When checkmate, draw, resignation, timeout, or disconnect forfeit occurs, backend atomically writes PGN, outcome, and ranked Elo deltas to PostgreSQL and emits `game_over`.

### C. Public Replay Flow
1. Anyone opens `/game/replay/{game_id}` (no login required).
2. Frontend fetches `GET /api/v1/games/{game_id}` and parses `game.pgn` locally via `chess.js` to step forward/backward or Auto-Play the match.

---

## 4. Security & Scaling Checklist

- **Auth:** Argon2id password hashing + HS256 JWT (`iss`/`aud`/`exp`) verified on both REST Bearer headers and Socket.IO handshakes.
- **Abuse Protection:** Redis per-IP rate limiting on auth (15/min) and game creation (20/min); guests blocked from Ranked play and Leaderboard.
- **XSS & Headers:** DOMPurify sanitizes Markdown output; Nginx, Vercel, and FastAPI emit standard security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`).
- **Horizontal Scaling:** Socket.IO uses `AsyncRedisManager` for cross-replica room broadcasts, and live game state/locks/presence/matchmaking live in Redis — so scaling backend pods from 1 to N requires only sticky sessions (or WebSocket-only transport) at the ingress layer.
