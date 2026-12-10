import { A, useParams } from "@solidjs/router";
import { Chess } from "chess.js";
import type { Key } from "chessground/types";
import {
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  Show,
  type Component,
} from "solid-js";
import toast from "solid-toast";
import { api } from "../../lib/api/endpoints";
import { ApiError } from "../../lib/api/http";
import CapturedPieces from "../../lib/components/chess/CapturedPieces";
import ChessBoard from "../../lib/components/chess/ChessBoard";
import MoveList from "../../lib/components/chess/MoveList";
import { playChessSound, soundKindFromSan } from "../../lib/components/chess/sounds";
import LoadingComponent from "../../lib/components/loading";
import SEO from "../../lib/components/seo";
import type { GameSummary } from "../../lib/types/api";
import type { PieceColor } from "../../lib/types/realtime";
import { buildAvatarUrl, formatTimeControl } from "../../lib/utils/string_methods";

interface ParsedReplay {
  fens: string[];
  movesSan: string[];
  lastMoves: ([Key, Key] | undefined)[];
}

function parsePgnTimeline(pgn: string, fallbackFen: string): ParsedReplay {
  const startBoard = new Chess();
  const fens: string[] = [startBoard.fen()];
  const movesSan: string[] = [];
  const lastMoves: ([Key, Key] | undefined)[] = [undefined];

  if (!pgn.trim()) {
    if (fallbackFen && fallbackFen !== startBoard.fen()) {
      fens[0] = fallbackFen;
    }
    return { fens, movesSan, lastMoves };
  }

  try {
    const loader = new Chess();
    loader.loadPgn(pgn);
    const verboseMoves = loader.history({ verbose: true });

    const replay = new Chess();
    for (const move of verboseMoves) {
      replay.move(move);
      fens.push(replay.fen());
      movesSan.push(move.san);
      lastMoves.push([move.from as Key, move.to as Key]);
    }
  } catch {
    if (fallbackFen) {
      fens[0] = fallbackFen;
    }
  }

  return { fens, movesSan, lastMoves };
}

const GameReplay: Component = () => {
  const params = useParams();
  const [game, setGame] = createSignal<GameSummary | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [viewPly, setViewPly] = createSignal(0);
  const [orientation, setOrientation] = createSignal<PieceColor>("white");
  const [autoPlay, setAutoPlay] = createSignal(false);
  const [soundEnabled, setSoundEnabled] = createSignal(true);

  const timeline = createMemo<ParsedReplay>(() => {
    const g = game();
    if (!g) {
      return {
        fens: ["rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"],
        movesSan: [],
        lastMoves: [undefined],
      };
    }
    return parsePgnTimeline(g.pgn, g.fen);
  });

  const currentFen = createMemo(
    () => timeline().fens[viewPly()] ?? timeline().fens[0]
  );
  const currentLastMove = createMemo(() => timeline().lastMoves[viewPly()]);
  const turnColor = createMemo<PieceColor>(() => {
    const parts = currentFen().split(" ");
    return parts[1] === "b" ? "black" : "white";
  });

  createEffect(() => {
    const id = params.id;
    if (!id) return;

    setLoading(true);
    setError(null);
    setAutoPlay(false);

    const load = async () => {
      try {
        const fetched = await api.games.getById(id);
        setGame(fetched);
        const parsed = parsePgnTimeline(fetched.pgn, fetched.fen);
        setViewPly(parsed.movesSan.length);
      } catch (err: unknown) {
        const msg =
          err instanceof ApiError ? err.message : "Could not load game replay.";
        setError(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    };

    void load();
  });

  // Keyboard arrow stepping
  createEffect(() => {
    const maxPly = timeline().movesSan.length;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        setAutoPlay(false);
        setViewPly((p) => Math.max(0, p - 1));
      } else if (e.key === "ArrowRight") {
        setAutoPlay(false);
        setViewPly((p) => Math.min(maxPly, p + 1));
      } else if (e.key === " ") {
        e.preventDefault();
        setAutoPlay((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    onCleanup(() => window.removeEventListener("keydown", onKeyDown));
  });

  // Auto-play timer (1 move per second)
  createEffect(() => {
    if (!autoPlay()) return;
    const maxPly = timeline().movesSan.length;
    if (viewPly() >= maxPly) {
      setViewPly(0);
    }

    const timer = window.setInterval(() => {
      setViewPly((prev) => {
        if (prev >= maxPly) {
          setAutoPlay(false);
          return prev;
        }
        const next = prev + 1;
        playChessSound(
          soundKindFromSan(timeline().movesSan[next - 1]),
          soundEnabled()
        );
        return next;
      });
    }, 900);

    onCleanup(() => window.clearInterval(timer));
  });

  const topColor = createMemo<PieceColor>(() =>
    orientation() === "white" ? "black" : "white"
  );
  const bottomColor = createMemo<PieceColor>(() => orientation());

  return (
    <>
      <SEO title={`Replay | ${params.id ?? "Game"}`} />

      <div class="py-4 px-3 sm:px-6 lg:px-10 max-w-7xl mx-auto">
        <Show when={!loading()} fallback={<LoadingComponent />}>
          <Show
            when={game()}
            fallback={
              <div class="max-w-lg mx-auto mt-10 card bg-base-200 p-6 text-center gap-4">
                <p class="text-error font-semibold">
                  {error() ?? "Replay not found."}
                </p>
                <A href="/game/history" class="btn btn-primary btn-sm self-center">
                  Back to Match History
                </A>
              </div>
            }
          >
            {(g) => {
              const playerLabel = (color: PieceColor) => {
                const p = color === "white" ? g().white_player : g().black_player;
                if (p) return { name: p.username, elo: `${p.elo}`, id: p.id };
                return {
                  name: g().is_ai
                    ? `Stockfish Level ${g().ai_level ?? 3}`
                    : "Unknown",
                  elo: g().is_ai ? "AI" : "—",
                  id: null,
                };
              };

              const topInfo = () => playerLabel(topColor());
              const bottomInfo = () => playerLabel(bottomColor());

              return (
                <>
                  <div class="flex flex-wrap items-center justify-between gap-2 bg-base-200 rounded-2xl px-4 py-2.5 mb-4 shadow-sm">
                    <div class="flex items-center gap-2">
                      <A href="/game/history" class="btn btn-xs btn-ghost">
                        ← History
                      </A>
                      <h1 class="text-lg font-bold">Game Replay 🎞️</h1>
                      <span class="badge badge-outline uppercase text-xs">
                        {g().variant}
                      </span>
                      <span class="badge badge-ghost font-mono text-xs">
                        {formatTimeControl(
                          g().time_control_initial_ms,
                          g().time_control_increment_ms
                        )}
                      </span>
                      <span class="badge badge-primary font-mono text-xs">
                        {g().result ?? g().status}
                      </span>
                    </div>
                    <div class="flex items-center gap-2">
                      <button
                        type="button"
                        class={`btn btn-xs ${
                          autoPlay() ? "btn-warning" : "btn-primary"
                        }`}
                        disabled={timeline().movesSan.length === 0}
                        onClick={() => setAutoPlay((v) => !v)}
                      >
                        {autoPlay() ? "⏸ Pause" : "▶ Auto-Play"}
                      </button>
                      <button
                        type="button"
                        class="btn btn-xs btn-ghost"
                        onClick={() => setSoundEnabled((v) => !v)}
                      >
                        {soundEnabled() ? "🔊" : "🔇"}
                      </button>
                      <button
                        type="button"
                        class="btn btn-xs btn-ghost"
                        onClick={() =>
                          setOrientation((o) =>
                            o === "white" ? "black" : "white"
                          )
                        }
                      >
                        ⇅ Flip
                      </button>
                    </div>
                  </div>

                  <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,560px)_1fr] gap-6 items-start">
                    <div class="flex flex-col gap-3 w-full max-w-[560px] mx-auto">
                      <div class="flex items-center justify-between bg-base-200 rounded-xl px-3 py-2 shadow-sm">
                        <div class="flex items-center gap-3">
                          <img
                            src={buildAvatarUrl(topInfo().name)}
                            alt={`${topInfo().name} avatar`}
                            class="w-9 h-9 rounded-full"
                          />
                          <div>
                            <div class="flex items-center gap-2">
                              <span class="font-semibold">
                                {topInfo().name}
                              </span>
                              <span class="badge badge-xs badge-ghost font-mono">
                                {topInfo().elo}
                              </span>
                            </div>
                            <CapturedPieces
                              fen={currentFen()}
                              perspective={topColor()}
                            />
                          </div>
                        </div>
                      </div>

                      <ChessBoard
                        fen={currentFen()}
                        orientation={orientation()}
                        turnColor={turnColor()}
                        playerColor={null}
                        interactive={false}
                        lastMove={currentLastMove()}
                        onMove={() => {}}
                      />

                      <div class="flex items-center justify-between bg-base-200 rounded-xl px-3 py-2 shadow-sm">
                        <div class="flex items-center gap-3">
                          <img
                            src={buildAvatarUrl(bottomInfo().name)}
                            alt={`${bottomInfo().name} avatar`}
                            class="w-9 h-9 rounded-full"
                          />
                          <div>
                            <div class="flex items-center gap-2">
                              <span class="font-semibold">
                                {bottomInfo().name}
                              </span>
                              <span class="badge badge-xs badge-ghost font-mono">
                                {bottomInfo().elo}
                              </span>
                            </div>
                            <CapturedPieces
                              fen={currentFen()}
                              perspective={bottomColor()}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div class="flex flex-col gap-4 w-full max-w-[560px] lg:max-w-none mx-auto">
                      <div class="card bg-base-200 shadow-md p-4 gap-2">
                        <div class="flex items-center justify-between">
                          <span class="font-bold">Result</span>
                          <span class="badge badge-primary font-mono">
                            {g().result ?? "—"}
                          </span>
                        </div>
                        <Show when={g().termination_reason}>
                          <div class="text-sm text-base-content/70 capitalize">
                            Ended by {g().termination_reason?.replace(/_/g, " ")}
                          </div>
                        </Show>
                        <Show
                          when={
                            g().white_elo_before !== null &&
                            g().white_elo_after !== null &&
                            g().black_elo_before !== null &&
                            g().black_elo_after !== null
                          }
                        >
                          <div class="divider my-1"></div>
                          <div class="text-xs font-mono flex justify-between">
                            <span>
                              White: {g().white_elo_before} →{" "}
                              {g().white_elo_after}
                            </span>
                            <span>
                              Black: {g().black_elo_before} →{" "}
                              {g().black_elo_after}
                            </span>
                          </div>
                        </Show>
                      </div>

                      <MoveList
                        movesSan={timeline().movesSan}
                        viewPly={viewPly()}
                        fen={currentFen()}
                        onSelectPly={(ply) => {
                          setAutoPlay(false);
                          setViewPly(ply);
                        }}
                      />

                      <p class="text-xs text-base-content/60 text-center">
                        Tip: Use ← / → arrow keys to step moves, or Space to
                        toggle Auto-Play.
                      </p>
                    </div>
                  </div>
                </>
              );
            }}
          </Show>
        </Show>
      </div>
    </>
  );
};

export default GameReplay;
