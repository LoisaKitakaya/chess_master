# REST API & Real-Time Socket.IO Reference

Interactive Swagger / OpenAPI docs are available locally at `http://localhost:8000/docs`.

## 1. Health Probes

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | Public | Liveness probe (`{"status": "ok"}`) |
| `GET` | `/ready` | Public | Readiness probe verifying PostgreSQL (`SELECT 1`) and Redis (`PING`); returns `503` if degraded |

---

## 2. REST API (`/api/v1`)

### Authentication (`/api/v1/auth`)
| Method | Endpoint | Auth | Rate Limit | Description |
|---|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Public | 15/min | Register new account (`username`, `password`, `confirm_password`) → returns JWT + `UserSummary` |
| `POST` | `/api/v1/auth/login` | Public | 15/min | Authenticate registered user → returns JWT + `UserSummary` |
| `POST` | `/api/v1/auth/guest` | Public | 15/min | Create instant ephemeral guest (`Guest_xxxxxx`, `is_guest: true`) → returns JWT |
| `POST` | `/api/v1/auth/upgrade` | Bearer (Guest) | 15/min | Upgrade guest account to permanent account preserving game history |
| `GET` | `/api/v1/auth/me` | Bearer | — | Fetch current authenticated user profile |

### Users & Analytics (`/api/v1/users`)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/v1/users/leaderboard` | Public | Paginated registered players (`limit`, `offset`) ordered by `elo DESC` (excludes guests) |
| `GET` | `/api/v1/users/{user_id}` | Public | Single player public summary |
| `GET` | `/api/v1/users/{user_id}/stats` | Public | Combined player summary, total/standard/ranked game counts, and win rates |

### Games & Lobbies (`/api/v1/games`)
| Method | Endpoint | Auth | Rate Limit | Description |
|---|---|---|---|---|
| `GET` | `/api/v1/games/active` | Public | — | List waiting & active PvP lobby games |
| `GET` | `/api/v1/games/ended` | Public | — | Global completed match history (with PGN & Elo snapshots) |
| `GET` | `/api/v1/games/me/pvp/ended` | Bearer | — | Current user's completed PvP games |
| `GET` | `/api/v1/games/me/ai/active` | Bearer | — | Current user's active Stockfish games |
| `GET` | `/api/v1/games/me/ai/ended` | Bearer | — | Current user's completed Stockfish games |
| `POST` | `/api/v1/games/pvp` | Bearer | 20/min | Create waiting PvP game (`variant`, `time_control_initial_ms`, `time_control_increment_ms`, `color_preference`). Guests blocked from `ranked`. |
| `POST` | `/api/v1/games/ai` | Bearer | 20/min | Create active Stockfish game (`ai_level` 1–8, time control, color) |
| `POST` | `/api/v1/games/{game_id}/join` | Bearer | — | Join open PvP game, transitions status to `active`, broadcasts `game_state` to `game:{id}` |
| `GET` | `/api/v1/games/{game_id}` | Public | — | Fetch single game details (used for live sync, spectating, and public PGN replay) |

---

## 3. Socket.IO Protocol (`/socket.io`)

### Handshake Authentication
Clients pass the JWT inside the Socket.IO `auth` handshake object:
```ts
io(SOCKET_URL, { auth: { token: "<jwt>" } });
```
Unauthenticated or expired tokens are rejected during `connect`. On success, the server saves `{ user_id, username }` on the socket session, joins personal room `user:{user_id}`, and registers `sid` in Redis Set `user:{user_id}:sids`.

### Client → Server Events (with Acknowledgements)

| Event | Payload | Ack Response |
|---|---|---|
| `ping` | `{ ts?: number }` | Emits `pong` to sender only + refreshes presence TTL |
| `join_game` | `{ game_id }` | `{ ok, state, chat_messages }` (joins `game:{id}`, triggers AI opening move if human is Black) |
| `leave_game` | `{ game_id }` | `{ ok: true }` |
| `make_move` | `{ game_id, from, to, promotion? }` | `{ ok, state }` or `{ ok: false, error }` |
| `resign` | `{ game_id }` | `{ ok, state }` |
| `abort_game` | `{ game_id }` | `{ ok, state }` (allowed only when `< 2` plies played) |
| `offer_draw` | `{ game_id }` | `{ ok, state }` |
| `respond_draw` | `{ game_id, accept: boolean }` | `{ ok, state }` |
| `offer_rematch` | `{ game_id }` | `{ ok, state?, new_game_id? }` (AI rematches start immediately) |
| `accept_rematch` | `{ game_id }` | `{ ok, new_game_id }` |
| `claim_timeout` | `{ game_id }` | `{ ok, ended, state }` |
| `chat_message` | `{ game_id, message }` | `{ ok, chat_message }` |
| `queue_matchmaking` | `{ variant, time_control_initial_ms, time_control_increment_ms }` | `{ ok, status: "queued" \| "matched", game_id? }` |
| `cancel_matchmaking` | `{}` | `{ ok, removed: boolean }` |

### Server → Client Broadcast Events

| Event | Room Target | Payload |
|---|---|---|
| `game_state` | `game:{id}` | Full `LiveGameState` snapshot with live-adjusted clocks & `server_ts_ms` |
| `move_made` | `game:{id}` | Updated `LiveGameState` snapshot after validated player or AI move |
| `game_over` | `game:{id}` | Final `LiveGameState` including `result`, `termination_reason`, and `rating_changes` |
| `draw_offered` / `draw_declined` | `game:{id}` | Draw offer metadata |
| `rematch_offered` / `rematch_accepted` | `game:{id}` | `{ game_id, new_game_id, is_ai }` on accept |
| `chat_message` | `game:{id}` | Persisted chat message payload |
| `opponent_status` | `game:{id}` | `{ game_id, user_id, connected, reconnect_deadline_ms }` |
| `match_found` | `user:{id}` | `{ game_id, color, opponent }` |
