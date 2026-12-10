# Chess UI, Real-Time Sync & Replay Mechanics

## 1. Board Architecture (`ChessBoard.tsx`)

`ChessBoard.tsx` bridges Lichess's imperative **Chessground** DOM engine with SolidJS's fine-grained reactivity:

- Initializes `Chessground(el, config)` inside `onMount` and destroys it cleanly inside `onCleanup`.
- Reactively updates via `createEffect` whenever `fen`, `orientation`, `turnColor`, `lastMove`, or `interactive` changes.
- Computes legal destination squares (`Dests` map) and `inCheck` status locally with `chess.js` solely for instant UI guidance — the backend remains the single source of truth.
- **Pawn Promotion:** Before emitting a pawn move onto rank `8` or `1`, `ChessBoard` opens a 4-piece (`Q`/`R`/`B`/`N`) overlay; cancelling snaps the piece back to the authoritative FEN.

---

## 2. Live Game Room (`ChessGameRoom.tsx`)

One unified component powers both `/game/pvp/:id` and `/game/pvcomputer/:id`:

- **Rematch-Safe Effect Lifecycle:** Keyed on `props.gameId`, so navigating to a rematch game ID seamlessly leaves the old room, resets UI state, and joins the new room.
- **Play a Friend:** Waiting PvP games display an invite banner with a 1-click **Copy Invite Link** (`/game/pvp/:id?move=join`). Opening the link calls `POST /api/v1/games/{id}/join` before mounting `ChessGameRoom`, instantly broadcasting `game_state` to Player 1.
- **History Scrubbing:** `computePositionAtPly()` replays `moves_uci` via `chess.js` whenever a player clicks a move in `MoveList` or presses `←`/`→`. Board input is automatically disabled while viewing a historical ply so accidental moves cannot occur.
- **Optimistic Rollback:** If the server rejects `make_move` via its Socket.IO acknowledgement, `ChessGameRoom` displays the error toast and re-syncs Chessground to the last authoritative FEN.

---

## 3. Clocks, Captured Pieces & Web Audio

- **`ChessClock.tsx`:** Anchors a 100ms local `setInterval` to the server-provided `remainingMs` whenever `active` is true, switches to `m:ss.t` tenths with a pulsing error badge below 20 seconds, and invokes `claim_timeout` on zero.
- **`CapturedPieces.tsx`:** Derives captured opponent pieces and net material advantage (`+3`) purely from the displayed FEN so it updates accurately during both live play and history scrubbing.
- **`sounds.ts`:** Synthesizes subtle move, capture, castle, check, game-start, and game-over tones via the browser **Web Audio API** — zero external `.mp3`/`.wav` network requests, with an instant Mute toggle.

---

## 4. Quick-Play Matchmaking & Public Replay

- **`QuickPlayGrid.tsx`:** Connects to Socket.IO, emits `queue_matchmaking`, shows an elapsed search timer + Cancel button, and auto-navigates when `match_found` fires. Logged-out users clicking Casual pools, Stockfish, or Play a Friend automatically receive a guest session via `POST /api/v1/auth/guest`.
- **`game_replay.tsx` (`/game/replay/:id`):** Loads any completed game via `GET /api/v1/games/{id}`, builds a full FEN timeline from `game.pgn` using `chess.js`, and provides `⏮ ◀ ▶ ⏭`, `←`/`→` keyboard stepping, `Space` Auto-Play (900ms/ply), Flip Board, Elo deltas, and Copy FEN / PGN.
