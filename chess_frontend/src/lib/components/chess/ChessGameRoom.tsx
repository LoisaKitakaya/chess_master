import { A, useNavigate } from "@solidjs/router";
import { Chess } from "chess.js";
import type { Key } from "chessground/types";
import type { Socket } from "socket.io-client";
import {
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  Show,
  type Component,
} from "solid-js";
import toast from "solid-toast";
import { createAuthenticatedSocket } from "../../realtime/socket";
import { auth } from "../../store/authStore";
import type {
  ActionAck,
  ChatMessagePayload,
  JoinGameAck,
  LiveGameState,
  LivePlayerInfo,
  OpponentStatusPayload,
  PieceColor,
} from "../../types/realtime";
import { buildAvatarUrl, formatTimeControl } from "../../utils/string_methods";
import LoadingComponent from "../loading";
import CapturedPieces from "./CapturedPieces";
import ChessBoard from "./ChessBoard";
import ChessClock from "./ChessClock";
import GameChat from "./GameChat";
import MoveList from "./MoveList";
import { playChessSound, soundKindFromSan } from "./sounds";

interface ChessGameRoomProps {
  gameId: string;
  mode: "pvp" | "ai";
}

function formatTermination(reason: string | null): string {
  if (!reason) return "Game Over";
  return reason
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function uciToLastMove(uci: string | null | undefined): [Key, Key] | undefined {
  if (!uci || uci.length < 4) return undefined;
  return [uci.slice(0, 2) as Key, uci.slice(2, 4) as Key];
}

function computePositionAtPly(
  movesUci: string[],
  ply: number,
  liveFen: string
): { fen: string; lastMove?: [Key, Key] } {
  if (ply >= movesUci.length) {
    return {
      fen: liveFen,
      lastMove: uciToLastMove(movesUci[movesUci.length - 1]),
    };
  }
  const chess = new Chess();
  for (let i = 0; i < ply; i += 1) {
    const uci = movesUci[i];
    if (!uci || uci.length < 4) break;
    try {
      chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci[4] : undefined,
      });
    } catch {
      break;
    }
  }
  return {
    fen: chess.fen(),
    lastMove: ply > 0 ? uciToLastMove(movesUci[ply - 1]) : undefined,
  };
}

const ChessGameRoom: Component<ChessGameRoomProps> = (props) => {
  const navigate = useNavigate();

  const [state, setState] = createSignal<LiveGameState | null>(null);
  const [chatMessages, setChatMessages] = createSignal<ChatMessagePayload[]>([]);
  const [connected, setConnected] = createSignal(false);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);

  const [flipped, setFlipped] = createSignal(false);
  const [soundEnabled, setSoundEnabled] = createSignal(true);
  const [viewPly, setViewPly] = createSignal(0);
  const [confirmResign, setConfirmResign] = createSignal(false);
  const [showGameOverModal, setShowGameOverModal] = createSignal(false);
  const [opponentOffline, setOpponentOffline] = createSignal(false);

  let socket: Socket | undefined;

  const playerColor = createMemo<PieceColor | null>(() => {
    const s = state();
    const uid = auth.userId;
    if (!s || !uid) return null;
    if (s.white_player?.id === uid) return "white";
    if (s.black_player?.id === uid) return "black";
    return null;
  });

  const orientation = createMemo<PieceColor>(() => {
    const base: PieceColor = playerColor() === "black" ? "black" : "white";
    if (!flipped()) return base;
    return base === "white" ? "black" : "white";
  });

  const topColor = createMemo<PieceColor>(() =>
    orientation() === "white" ? "black" : "white"
  );
  const bottomColor = createMemo<PieceColor>(() => orientation());

  const displayedPosition = createMemo(() => {
    const s = state();
    if (!s) {
      return {
        fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        lastMove: undefined,
      };
    }
    return computePositionAtPly(s.moves_uci, viewPly(), s.fen);
  });

  const isViewingLive = createMemo(() => {
    const s = state();
    return s ? viewPly() >= s.moves_uci.length : true;
  });

  const applyServerState = (next: LiveGameState, playAudio: boolean) => {
    const prev = state();
    const wasAtLive = !prev || viewPly() >= prev.moves_uci.length;
    setState(next);
    if (wasAtLive) {
      setViewPly(next.moves_uci.length);
    }

    if (playAudio && prev) {
      if (prev.status === "waiting" && next.status === "active") {
        playChessSound("gameStart", soundEnabled());
      } else if (next.moves_san.length > prev.moves_san.length) {
        const latestSan = next.moves_san[next.moves_san.length - 1];
        playChessSound(soundKindFromSan(latestSan), soundEnabled());
      }
    }
  };

  // Keyboard arrow navigation for move history review
  const handleKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable)
    ) {
      return;
    }
    const s = state();
    if (!s) return;
    if (e.key === "ArrowLeft") {
      setViewPly((p) => Math.max(0, p - 1));
    } else if (e.key === "ArrowRight") {
      setViewPly((p) => Math.min(s.moves_uci.length, p + 1));
    }
  };

  // Re-initialize socket subscription whenever props.gameId changes (e.g. rematch!)
  createEffect(() => {
    const gameId = props.gameId;
    setLoading(true);
    setError(null);
    setShowGameOverModal(false);
    setConfirmResign(false);
    setOpponentOffline(false);
    setChatMessages([]);
    setState(null);

    window.addEventListener("keydown", handleKeyDown);

    const sock = createAuthenticatedSocket();
    socket = sock;

    const joinRoom = () => {
      sock.emit("join_game", { game_id: gameId }, (ack: JoinGameAck) => {
        setLoading(false);
        if (!ack?.ok || !ack.state) {
          const msg = ack?.error ?? "Could not join game room";
          setError(msg);
          toast.error(msg);
          return;
        }
        setState(ack.state);
        setViewPly(ack.state.moves_uci.length);
        setChatMessages(ack.chat_messages ?? []);
        if (ack.state.status === "completed" || ack.state.status === "aborted") {
          setShowGameOverModal(true);
        }
      });
    };

    sock.on("connect", () => {
      setConnected(true);
      joinRoom();
    });

    sock.on("disconnect", () => {
      setConnected(false);
    });

    sock.on("connect_error", () => {
      setConnected(false);
      setLoading(false);
      setError("Unable to connect to real-time game server.");
    });

    sock.on("game_state", (next: LiveGameState) => {
      if (next.game_id !== gameId) return;
      applyServerState(next, true);
    });

    sock.on("move_made", (next: LiveGameState) => {
      if (next.game_id !== gameId) return;
      setConfirmResign(false);
      applyServerState(next, true);
    });

    sock.on("game_over", (next: LiveGameState) => {
      if (next.game_id !== gameId) return;
      applyServerState(next, false);
      setShowGameOverModal(true);
      playChessSound("gameOver", soundEnabled());
    });

    sock.on(
      "draw_offered",
      (payload: { game_id: string; offered_by: string; username: string }) => {
        if (payload.game_id !== gameId) return;
        setState((prev) =>
          prev ? { ...prev, draw_offer_by: payload.offered_by } : prev
        );
        if (payload.offered_by !== auth.userId) {
          toast(`${payload.username} offered a draw.`);
        }
      }
    );

    sock.on("draw_declined", (payload: { game_id: string }) => {
      if (payload.game_id !== gameId) return;
      setState((prev) => (prev ? { ...prev, draw_offer_by: null } : prev));
      toast("Draw offer declined.");
    });

    sock.on(
      "rematch_offered",
      (payload: { game_id: string; offered_by: string; username: string }) => {
        if (payload.game_id !== gameId) return;
        setState((prev) =>
          prev ? { ...prev, rematch_offer_by: payload.offered_by } : prev
        );
        if (payload.offered_by !== auth.userId) {
          toast(`${payload.username} wants a rematch!`);
        }
      }
    );

    sock.on(
      "rematch_accepted",
      (payload: { game_id: string; new_game_id: string; is_ai: boolean }) => {
        if (payload.game_id !== gameId) return;
        toast.success("Rematch starting with swapped colors!");
        const target = payload.is_ai
          ? `/game/pvcomputer/${payload.new_game_id}`
          : `/game/pvp/${payload.new_game_id}?move=play`;
        navigate(target);
      }
    );

    sock.on("chat_message", (msg: ChatMessagePayload) => {
      if (msg.game_id !== gameId) return;
      setChatMessages((prev) => [...prev, msg]);
    });

    sock.on("opponent_status", (payload: OpponentStatusPayload) => {
      if (payload.game_id !== gameId || payload.user_id === auth.userId) return;
      setOpponentOffline(!payload.connected);
      if (!payload.connected) {
        toast.error("Opponent disconnected (45s grace period to reconnect).");
      } else {
        toast.success("Opponent reconnected!");
      }
    });

    sock.on("game_error", (payload: { game_id: string; error: string }) => {
      if (payload.game_id !== gameId) return;
      toast.error(payload.error);
    });

    onCleanup(() => {
      window.removeEventListener("keydown", handleKeyDown);
      sock.emit("leave_game", { game_id: gameId });
      sock.disconnect();
    });
  });

  const handleMove = (
    from: string,
    to: string,
    promotion?: "q" | "r" | "b" | "n"
  ) => {
    const s = state();
    if (!socket || !s) return;

    socket.emit(
      "make_move",
      { game_id: s.game_id, from, to, promotion },
      (ack: ActionAck) => {
        if (!ack?.ok) {
          toast.error(ack?.error ?? "Illegal move");
          // Force Chessground back to authoritative FEN
          setState((prev) => (prev ? { ...prev } : prev));
        }
      }
    );
  };

  const handleResign = () => {
    const s = state();
    if (!socket || !s) return;
    if (!confirmResign()) {
      setConfirmResign(true);
      return;
    }
    setConfirmResign(false);
    socket.emit("resign", { game_id: s.game_id }, (ack: ActionAck) => {
      if (!ack?.ok) toast.error(ack?.error ?? "Could not resign");
    });
  };

  const handleAbort = () => {
    const s = state();
    if (!socket || !s) return;
    socket.emit("abort_game", { game_id: s.game_id }, (ack: ActionAck) => {
      if (!ack?.ok) toast.error(ack?.error ?? "Could not abort game");
    });
  };

  const handleOfferDraw = () => {
    const s = state();
    if (!socket || !s) return;
    socket.emit("offer_draw", { game_id: s.game_id }, (ack: ActionAck) => {
      if (ack?.ok) toast.success("Draw offer sent.");
      else toast.error(ack?.error ?? "Could not offer draw");
    });
  };

  const handleRespondDraw = (accept: boolean) => {
    const s = state();
    if (!socket || !s) return;
    socket.emit(
      "respond_draw",
      { game_id: s.game_id, accept },
      (ack: ActionAck) => {
        if (!ack?.ok) toast.error(ack?.error ?? "Failed to respond to draw");
      }
    );
  };

  const handleRematch = () => {
    const s = state();
    if (!socket || !s) return;
    if (s.rematch_offer_by && s.rematch_offer_by !== auth.userId) {
      socket.emit("accept_rematch", { game_id: s.game_id }, (ack: ActionAck) => {
        if (!ack?.ok) toast.error(ack?.error ?? "Could not accept rematch");
      });
      return;
    }
    socket.emit("offer_rematch", { game_id: s.game_id }, (ack: ActionAck) => {
      if (!ack?.ok) toast.error(ack?.error ?? "Could not request rematch");
      else if (!ack.new_game_id) toast.success("Rematch offer sent!");
    });
  };

  const handleClaimTimeout = () => {
    const s = state();
    if (!socket || !s || s.status !== "active") return;
    socket.emit("claim_timeout", { game_id: s.game_id });
  };

  const handleSendChat = (message: string) => {
    const s = state();
    if (!socket || !s) return;
    socket.emit(
      "chat_message",
      { game_id: s.game_id, message },
      (ack: ActionAck) => {
        if (!ack?.ok) toast.error(ack?.error ?? "Could not send message");
      }
    );
  };

  const copyInviteLink = async () => {
    const url = `${window.location.origin}/game/pvp/${props.gameId}?move=join`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Invite link copied! Send it to a friend to play.");
    } catch {
      toast.error("Failed to copy link.");
    }
  };

  const getPlayerForColor = (
    s: LiveGameState,
    color: PieceColor
  ): { name: string; elo: string; isAi: boolean; user: LivePlayerInfo | null } => {
    const p = color === "white" ? s.white_player : s.black_player;
    if (p) {
      return {
        name: p.username,
        elo: `${p.elo}`,
        isAi: false,
        user: p,
      };
    }
    if (s.is_ai) {
      return {
        name: `Stockfish Level ${s.ai_level ?? 3}`,
        elo: "AI",
        isAi: true,
        user: null,
      };
    }
    return {
      name: "Waiting for opponent...",
      elo: "—",
      isAi: false,
      user: null,
    };
  };

  const canAbort = createMemo(() => {
    const s = state();
    return (
      s !== null &&
      playerColor() !== null &&
      (s.status === "waiting" ||
        (s.status === "active" && s.moves_uci.length < 2))
    );
  });

  const hasIncomingDrawOffer = createMemo(() => {
    const s = state();
    return Boolean(
      s &&
        s.status === "active" &&
        s.draw_offer_by &&
        s.draw_offer_by !== auth.userId &&
        playerColor() !== null
    );
  });

  const hasIncomingRematchOffer = createMemo(() => {
    const s = state();
    return Boolean(
      s &&
        (s.status === "completed" || s.status === "aborted") &&
        s.rematch_offer_by &&
        s.rematch_offer_by !== auth.userId &&
        playerColor() !== null
    );
  });

  const resultHeadline = createMemo(() => {
    const s = state();
    if (!s) return "";
    if (s.status === "aborted") return "Game Aborted";
    if (s.result === "1-0") return "White Wins (1-0)";
    if (s.result === "0-1") return "Black Wins (0-1)";
    if (s.result === "1/2-1/2") return "Draw (½-½)";
    return "Game Finished";
  });

  return (
    <div class="py-4 px-3 sm:px-6 lg:px-10 max-w-7xl mx-auto">
      <Show when={!loading()} fallback={<LoadingComponent />}>
        <Show
          when={state()}
          fallback={
            <div class="max-w-lg mx-auto mt-10 card bg-base-200 p-6 text-center gap-4">
              <p class="text-error font-semibold">
                {error() ?? "Game not found."}
              </p>
              <A
                href={props.mode === "ai" ? "/game/pvcomputer" : "/game/pvp"}
                class="btn btn-primary btn-sm self-center"
              >
                Back to Lobby
              </A>
            </div>
          }
        >
          {(s) => {
            const topInfo = () => getPlayerForColor(s(), topColor());
            const bottomInfo = () => getPlayerForColor(s(), bottomColor());

            return (
              <>
                {/* Top Status Header */}
                <div class="flex flex-wrap items-center justify-between gap-2 bg-base-200 rounded-2xl px-4 py-2.5 mb-4 shadow-sm">
                  <div class="flex items-center gap-2">
                    <span class="text-lg font-bold">
                      {s().is_ai ? "vs Stockfish 🤖" : "PvP Match ⚔️"}
                    </span>
                    <span class="badge badge-outline uppercase text-xs">
                      {s().variant}
                    </span>
                    <span class="badge badge-ghost font-mono text-xs">
                      {formatTimeControl(
                        s().time_control_initial_ms,
                        s().time_control_increment_ms
                      )}
                    </span>
                  </div>
                  <div class="flex items-center gap-2">
                    <span
                      class={`badge badge-sm ${
                        connected() ? "badge-success" : "badge-warning"
                      }`}
                    >
                      {connected() ? "Live" : "Reconnecting..."}
                    </span>
                    <button
                      type="button"
                      class="btn btn-xs btn-ghost"
                      title="Toggle sound"
                      onClick={() => setSoundEnabled((v) => !v)}
                    >
                      {soundEnabled() ? "🔊 Sound" : "🔇 Muted"}
                    </button>
                    <button
                      type="button"
                      class="btn btn-xs btn-ghost"
                      title="Flip board"
                      onClick={() => setFlipped((v) => !v)}
                    >
                      ⇅ Flip
                    </button>
                  </div>
                </div>

                {/* Waiting for Friend Invite Banner */}
                <Show when={s().status === "waiting" && !s().is_ai}>
                  <div class="alert alert-info mb-4 flex flex-wrap justify-between gap-3">
                    <div>
                      <h3 class="font-bold">Waiting for an opponent to join</h3>
                      <p class="text-xs opacity-90">
                        Share this invite link with a friend — the match begins
                        the moment they open it.
                      </p>
                    </div>
                    <button
                      type="button"
                      class="btn btn-sm btn-neutral"
                      onClick={() => void copyInviteLink()}
                    >
                      Copy Invite Link 🔗
                    </button>
                  </div>
                </Show>

                {/* Opponent Disconnected Banner */}
                <Show when={opponentOffline() && s().status === "active"}>
                  <div class="alert alert-warning mb-4 text-sm">
                    Opponent disconnected — they have 45 seconds to reconnect
                    before automatic forfeit.
                  </div>
                </Show>

                {/* Incoming Draw Offer Banner */}
                <Show when={hasIncomingDrawOffer()}>
                  <div class="alert alert-info mb-4 flex flex-wrap justify-between items-center gap-2">
                    <span class="font-semibold">
                      Your opponent has offered a draw.
                    </span>
                    <div class="flex gap-2">
                      <button
                        type="button"
                        class="btn btn-xs btn-success"
                        onClick={() => handleRespondDraw(true)}
                      >
                        Accept Draw
                      </button>
                      <button
                        type="button"
                        class="btn btn-xs btn-error"
                        onClick={() => handleRespondDraw(false)}
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                </Show>

                {/* Main Two-Column Arena */}
                <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,560px)_1fr] gap-6 items-start justify-center">
                  {/* Left: Top Player + Board + Bottom Player */}
                  <div class="flex flex-col gap-3 w-full max-w-[560px] mx-auto">
                    {/* Top Player Bar */}
                    <div class="flex items-center justify-between bg-base-200 rounded-xl px-3 py-2 shadow-sm">
                      <div class="flex items-center gap-3 min-w-0">
                        <img
                          src={buildAvatarUrl(topInfo().name)}
                          alt={`${topInfo().name} avatar`}
                          class="w-9 h-9 rounded-full shrink-0"
                        />
                        <div class="min-w-0">
                          <div class="flex items-center gap-2">
                            <span class="font-semibold truncate">
                              {topInfo().name}
                            </span>
                            <span class="badge badge-xs badge-ghost font-mono">
                              {topInfo().elo}
                            </span>
                          </div>
                          <CapturedPieces
                            fen={displayedPosition().fen}
                            perspective={topColor()}
                          />
                        </div>
                      </div>
                      <ChessClock
                        remainingMs={
                          topColor() === "white"
                            ? s().white_time_ms
                            : s().black_time_ms
                        }
                        serverTsMs={s().server_ts_ms}
                        active={s().clocks_running && s().turn === topColor()}
                        onFlagged={handleClaimTimeout}
                      />
                    </div>

                    {/* Interactive Chessground Board */}
                    <ChessBoard
                      fen={displayedPosition().fen}
                      orientation={orientation()}
                      turnColor={s().turn}
                      playerColor={playerColor()}
                      interactive={s().status === "active" && isViewingLive()}
                      lastMove={displayedPosition().lastMove}
                      onMove={handleMove}
                    />

                    {/* Bottom Player Bar */}
                    <div class="flex items-center justify-between bg-base-200 rounded-xl px-3 py-2 shadow-sm">
                      <div class="flex items-center gap-3 min-w-0">
                        <img
                          src={buildAvatarUrl(bottomInfo().name)}
                          alt={`${bottomInfo().name} avatar`}
                          class="w-9 h-9 rounded-full shrink-0"
                        />
                        <div class="min-w-0">
                          <div class="flex items-center gap-2">
                            <span class="font-semibold truncate">
                              {bottomInfo().name}
                            </span>
                            <span class="badge badge-xs badge-ghost font-mono">
                              {bottomInfo().elo}
                            </span>
                          </div>
                          <CapturedPieces
                            fen={displayedPosition().fen}
                            perspective={bottomColor()}
                          />
                        </div>
                      </div>
                      <ChessClock
                        remainingMs={
                          bottomColor() === "white"
                            ? s().white_time_ms
                            : s().black_time_ms
                        }
                        serverTsMs={s().server_ts_ms}
                        active={
                          s().clocks_running && s().turn === bottomColor()
                        }
                        onFlagged={handleClaimTimeout}
                      />
                    </div>
                  </div>

                  {/* Right: Controls + Move List + Chat */}
                  <div class="flex flex-col gap-4 w-full max-w-[560px] lg:max-w-none mx-auto">
                    {/* Turn & Action Controls Card */}
                    <div class="card bg-base-200 shadow-md p-4 gap-3">
                      <div class="flex items-center justify-between">
                        <span class="text-sm font-semibold">
                          <Show
                            when={s().status === "active"}
                            fallback={
                              s().status === "waiting"
                                ? "Waiting for opponent..."
                                : `${resultHeadline()} · ${formatTermination(s().termination_reason)}`
                            }
                          >
                            {s().turn === "white"
                              ? "⬜ White to move"
                              : "⬛ Black to move"}
                          </Show>
                        </span>
                        <Show when={playerColor() === null}>
                          <span class="badge badge-ghost badge-sm">
                            Spectating
                          </span>
                        </Show>
                      </div>

                      <Show when={playerColor() !== null}>
                        <div class="flex flex-wrap gap-2">
                          <Show when={canAbort()}>
                            <button
                              type="button"
                              class="btn btn-sm btn-warning btn-outline"
                              onClick={handleAbort}
                            >
                              Abort Game
                            </button>
                          </Show>

                          <Show
                            when={
                              s().status === "active" &&
                              !s().is_ai &&
                              !hasIncomingDrawOffer()
                            }
                          >
                            <button
                              type="button"
                              class="btn btn-sm btn-outline"
                              disabled={s().draw_offer_by === auth.userId}
                              onClick={handleOfferDraw}
                            >
                              {s().draw_offer_by === auth.userId
                                ? "Draw Offered..."
                                : "Offer Draw ½"}
                            </button>
                          </Show>

                          <Show when={s().status === "active"}>
                            <button
                              type="button"
                              class={`btn btn-sm ${
                                confirmResign()
                                  ? "btn-error"
                                  : "btn-error btn-outline"
                              }`}
                              onClick={handleResign}
                            >
                              {confirmResign()
                                ? "Confirm Resign?"
                                : "Resign 🏳️"}
                            </button>
                            <Show when={confirmResign()}>
                              <button
                                type="button"
                                class="btn btn-sm btn-ghost"
                                onClick={() => setConfirmResign(false)}
                              >
                                Cancel
                              </button>
                            </Show>
                          </Show>

                          <Show
                            when={
                              s().status === "completed" ||
                              s().status === "aborted"
                            }
                          >
                            <button
                              type="button"
                              class="btn btn-sm btn-primary"
                              disabled={
                                !s().is_ai &&
                                s().rematch_offer_by === auth.userId
                              }
                              onClick={handleRematch}
                            >
                              {hasIncomingRematchOffer()
                                ? "Accept Rematch ⚔️"
                                : s().rematch_offer_by === auth.userId
                                  ? "Rematch Offered..."
                                  : "Rematch 🔄"}
                            </button>
                            <A
                              href={
                                s().is_ai ? "/game/pvcomputer" : "/game/pvp"
                              }
                              class="btn btn-sm btn-ghost"
                            >
                              Lobby
                            </A>
                          </Show>
                        </div>
                      </Show>
                    </div>

                    {/* Move List & History Scrubbing */}
                    <MoveList
                      movesSan={s().moves_san}
                      viewPly={viewPly()}
                      fen={displayedPosition().fen}
                      onSelectPly={setViewPly}
                    />

                    {/* In-Game Chat (PvP) */}
                    <Show when={!s().is_ai}>
                      <GameChat
                        messages={chatMessages()}
                        currentUserId={auth.userId}
                        disabled={!connected()}
                        onSendMessage={handleSendChat}
                      />
                    </Show>
                  </div>
                </div>

                {/* Game Over Summary Modal */}
                <Show when={showGameOverModal()}>
                  <div class="modal modal-open">
                    <div class="modal-box text-center">
                      <h2 class="text-2xl font-bold">{resultHeadline()}</h2>
                      <p class="text-sm text-base-content/70 mt-1">
                        {formatTermination(s().termination_reason)}
                      </p>

                      <Show when={s().rating_changes}>
                        {(rc) => {
                          const wDelta = rc().white_after - rc().white_before;
                          const bDelta = rc().black_after - rc().black_before;
                          return (
                            <div class="mt-4 bg-base-200 rounded-xl p-3 text-sm flex justify-around">
                              <div>
                                <div class="font-semibold">
                                  {s().white_player?.username ?? "White"}
                                </div>
                                <div class="font-mono">
                                  {rc().white_before} → {rc().white_after}{" "}
                                  <span
                                    class={
                                      wDelta >= 0
                                        ? "text-success"
                                        : "text-error"
                                    }
                                  >
                                    ({wDelta >= 0 ? `+${wDelta}` : wDelta})
                                  </span>
                                </div>
                              </div>
                              <div>
                                <div class="font-semibold">
                                  {s().black_player?.username ?? "Black"}
                                </div>
                                <div class="font-mono">
                                  {rc().black_before} → {rc().black_after}{" "}
                                  <span
                                    class={
                                      bDelta >= 0
                                        ? "text-success"
                                        : "text-error"
                                    }
                                  >
                                    ({bDelta >= 0 ? `+${bDelta}` : bDelta})
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        }}
                      </Show>

                      <div class="modal-action justify-center flex-wrap gap-2">
                        <Show when={playerColor() !== null}>
                          <button
                            type="button"
                            class="btn btn-primary"
                            onClick={handleRematch}
                          >
                            {hasIncomingRematchOffer()
                              ? "Accept Rematch"
                              : "Rematch 🔄"}
                          </button>
                        </Show>
                        <button
                          type="button"
                          class="btn btn-outline"
                          onClick={() => setShowGameOverModal(false)}
                        >
                          Review Board
                        </button>
                        <A
                          href={s().is_ai ? "/game/pvcomputer" : "/game/pvp"}
                          class="btn btn-ghost"
                        >
                          Back to Lobby
                        </A>
                      </div>
                    </div>
                  </div>
                </Show>
              </>
            );
          }}
        </Show>
      </Show>
    </div>
  );
};

export default ChessGameRoom;
