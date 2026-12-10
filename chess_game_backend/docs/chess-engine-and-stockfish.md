# Chess Engine, Clocks, Elo & Stockfish 17.1 UCI Pool

## 1. Server-Authoritative Move Validation

Clients never dictate board state or game outcomes. Every `make_move` event follows a strict lock-protected pipeline in `app/game/service.py`:

1. Acquire distributed Redis lock `lock:game:{game_id}` (4s TTL, token-verified `WATCH`/`MULTI` unlock).
2. Load `LiveGameState` from Redis (`game:live:{game_id}`), lazily hydrating from PostgreSQL if evicted.
3. Verify `status == "active"`, caller is a participant, and `caller_color == state.turn`.
4. Check if the mover's clock has already expired (`timeout` → finalize immediately).
5. Replay `moves_uci` into a `chess.Board()` (preserving exact repetition and 50-move history), parse and verify move legality via `board.parse_uci(uci)`.
6. Deduct elapsed turn time and apply Fischer increment (`time_control_increment_ms`).
7. Push move, compute SAN and new FEN, clear pending draw offers, and detect FIDE termination:
   - `checkmate`
   - `stalemate`
   - `insufficient_material`
   - `threefold_repetition` / fivefold repetition
   - `fifty_move_rule` / 75-move rule
8. Save updated state to Redis. If the game ended, finalize atomically in PostgreSQL (PGN, `result`, `termination_reason`, player `wins`/`draws`/`losses`, and ranked Elo).

---

## 2. Authoritative Clocks & Disconnect Grace Period

- **Clock start rule:** Clocks begin ticking once both sides have played their first move (`len(moves_uci) >= 2`), preventing unfair move-1 timeouts while clients load.
- **Sync:** Every broadcast includes `white_time_ms`, `black_time_ms`, `clocks_running`, and `server_ts_ms`. Clients run local 100ms interpolation and emit `claim_timeout` on zero; the server verifies actual elapsed time authoritatively before flagging.
- **Disconnects:** Closing one browser tab while another tab remains open does **not** disconnect the player (`SCARD user:{id}:sids > 0`). Only when the last socket closes does the server broadcast `opponent_status` (`connected: false`) and schedule a non-blocking 45-second `asyncio` grace task that re-checks online presence and active status before forfeiting.

---

## 3. FIDE Elo Rating Calculation (`app/game/elo.py`)

Elo updates run **only** on completed `variant == "ranked"` PvP games (never vs Stockfish, never on aborted games, never for guests):

- Expected score: $E_A = \frac{1}{1 + 10^{(R_B - R_A)/400}}$
- Dynamic K-factor:
  - `K = 32` for provisional players (`< 30` completed games)
  - `K = 24` for established players (`< 2200` Elo)
  - `K = 16` for masters (`>= 2200` Elo)
- Minimum rating floor: `100`.
- Rank tiers derived from Elo: `Novice` (`<1100`), `Intermediate` (`1100+`), `Club` (`1350+`), `Candidate` (`1600+`), `Master` (`1900+`), `Grandmaster` (`2200+`).

---

## 4. Stockfish 17.1 Async UCI Worker Pool (`app/game/ai_engine.py`)

Stockfish runs natively inside the backend container (`/usr/games/stockfish`) using `python-chess`'s async `chess.engine.popen_uci` interface:

- **Concurrency cap:** `asyncio.Semaphore(2)` with `Threads=1`, `Hash=16` MB per worker so AI thinking never starves PvP WebSocket traffic or exhausts small container RAM.
- **Failure recovery:** Any unexpected worker error quits and discards the broken process cleanly; the next request spawns a fresh worker.
- **Graceful shutdown:** FastAPI `lifespan` calls `shutdown_ai_engine()` on container SIGTERM.

### Calibrated Difficulty Profiles

| Level | Approx. Strength | Stockfish UCI Configuration | Limit |
|---|---|---|---|
| 1 | ~800 (Beginner) | `Skill Level = 0` | `depth=1`, `0.06s` |
| 2 | ~1000 (Novice) | `Skill Level = 2` | `depth=2`, `0.08s` |
| 3 | ~1200 (Casual) | `Skill Level = 5` | `depth=4`, `0.12s` |
| 4 | ~1450 (Club) | `UCI_LimitStrength=true`, `UCI_Elo=1450` | `depth=10`, `0.20s` |
| 5 | ~1700 (Strong Club) | `UCI_LimitStrength=true`, `UCI_Elo=1700` | `depth=12`, `0.25s` |
| 6 | ~1950 (Candidate) | `UCI_LimitStrength=true`, `UCI_Elo=1950` | `depth=14`, `0.35s` |
| 7 | ~2200 (Master) | `UCI_LimitStrength=true`, `UCI_Elo=2200` | `depth=16`, `0.45s` |
| 8 | Max (Grandmaster) | `Skill Level = 20`, `UCI_LimitStrength=false` | `depth=18`, `0.60s` |
