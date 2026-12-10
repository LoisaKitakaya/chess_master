import { useNavigate } from "@solidjs/router";
import type { Socket } from "socket.io-client";
import {
  createSignal,
  For,
  onCleanup,
  Show,
  type Component,
} from "solid-js";
import toast from "solid-toast";
import { api } from "../../api/endpoints";
import { ApiError } from "../../api/http";
import { createAuthenticatedSocket } from "../../realtime/socket";
import { auth, login } from "../../store/authStore";
import type { GameVariant } from "../../types/api";

interface TimeControlOption {
  label: string;
  category: "Bullet" | "Blitz" | "Rapid";
  initialMs: number;
  incrementMs: number;
}

const QUICK_PLAY_POOLS: readonly TimeControlOption[] = [
  { label: "1+0", category: "Bullet", initialMs: 60_000, incrementMs: 0 },
  { label: "2+1", category: "Bullet", initialMs: 120_000, incrementMs: 1_000 },
  { label: "3+0", category: "Blitz", initialMs: 180_000, incrementMs: 0 },
  { label: "3+2", category: "Blitz", initialMs: 180_000, incrementMs: 2_000 },
  { label: "5+0", category: "Blitz", initialMs: 300_000, incrementMs: 0 },
  { label: "10+0", category: "Rapid", initialMs: 600_000, incrementMs: 0 },
  { label: "15+10", category: "Rapid", initialMs: 900_000, incrementMs: 10_000 },
];

interface QueueAck {
  ok: boolean;
  status?: "queued" | "matched";
  game_id?: string;
  error?: string;
}

const QuickPlayGrid: Component = () => {
  const navigate = useNavigate();

  const [variant, setVariant] = createSignal<GameVariant>(
    auth.isAuthenticated && !auth.isGuest ? "ranked" : "standard"
  );
  const [searchingPool, setSearchingPool] =
    createSignal<TimeControlOption | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = createSignal(0);
  const [busyAction, setBusyAction] = createSignal(false);

  let socket: Socket | undefined;
  let elapsedTimer: number | undefined;

  const cleanupQueue = (emitCancel: boolean) => {
    if (elapsedTimer !== undefined) {
      window.clearInterval(elapsedTimer);
      elapsedTimer = undefined;
    }
    if (socket) {
      if (emitCancel && socket.connected) {
        socket.emit("cancel_matchmaking");
      }
      socket.disconnect();
      socket = undefined;
    }
    setSearchingPool(null);
    setElapsedSeconds(0);
  };

  onCleanup(() => cleanupQueue(true));

  const ensureSession = async (allowGuest: boolean): Promise<boolean> => {
    if (auth.isAuthenticated) return true;
    if (!allowGuest) {
      toast.error("Please sign in to play Ranked matches.");
      navigate("/auth/signin");
      return false;
    }
    try {
      const guest = await api.auth.guest();
      login(guest.access_token, guest.user);
      toast.success(`Playing as ${guest.user.username}`);
      return true;
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Could not start guest session."
      );
      return false;
    }
  };

  const startMatchmaking = async (pool: TimeControlOption) => {
    const selectedVariant = variant();
    if (selectedVariant === "ranked" && (!auth.isAuthenticated || auth.isGuest)) {
      toast.error("Create a free account to play Ranked matchmaking.");
      navigate(auth.isGuest ? "/auth/profile" : "/auth/signin");
      return;
    }

    const ok = await ensureSession(selectedVariant === "standard");
    if (!ok) return;

    cleanupQueue(true);
    setSearchingPool(pool);
    setElapsedSeconds(0);

    elapsedTimer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);

    const sock = createAuthenticatedSocket();
    socket = sock;

    sock.on("connect", () => {
      sock.emit(
        "queue_matchmaking",
        {
          variant: selectedVariant,
          time_control_initial_ms: pool.initialMs,
          time_control_increment_ms: pool.incrementMs,
        },
        (ack: QueueAck) => {
          if (!ack?.ok) {
            toast.error(ack?.error ?? "Matchmaking failed");
            cleanupQueue(false);
            return;
          }
          if (ack.status === "matched" && ack.game_id) {
            const gid = ack.game_id;
            cleanupQueue(false);
            toast.success("Opponent found! Starting match...");
            navigate(`/game/pvp/${gid}?move=play`);
          }
        }
      );
    });

    sock.on(
      "match_found",
      (payload: { game_id: string; color: string; opponent: string }) => {
        cleanupQueue(false);
        toast.success(`Matched vs ${payload.opponent}!`);
        navigate(`/game/pvp/${payload.game_id}?move=play`);
      }
    );

    sock.on("connect_error", () => {
      toast.error("Unable to reach matchmaking server.");
      cleanupQueue(false);
    });
  };

  const handlePlayFriend = async () => {
    setBusyAction(true);
    try {
      const ok = await ensureSession(true);
      if (!ok) return;
      const game = await api.games.createPvp({
        variant: "standard",
        time_control_initial_ms: 600_000,
        time_control_increment_ms: 0,
        color_preference: "random",
      });
      toast.success("Private table ready — copy the invite link inside!");
      navigate(`/game/pvp/${game.id}?move=play`);
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not create game."
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleQuickAi = async () => {
    setBusyAction(true);
    try {
      const ok = await ensureSession(true);
      if (!ok) return;
      const game = await api.games.createAi({
        variant: "standard",
        ai_level: 3,
        color_preference: "white",
      });
      navigate(`/game/pvcomputer/${game.id}`);
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not start AI game."
      );
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div class="card bg-base-200/95 shadow-2xl border border-base-300">
      <div class="card-body p-4 sm:p-6 gap-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-xl font-bold">Quick Pairing ⚡</h2>
          <div class="join" role="group" aria-label="Game mode">
            <button
              type="button"
              class={`btn btn-xs join-item ${
                variant() === "standard" ? "btn-primary" : "btn-ghost"
              }`}
              disabled={searchingPool() !== null}
              onClick={() => setVariant("standard")}
            >
              Casual
            </button>
            <button
              type="button"
              class={`btn btn-xs join-item ${
                variant() === "ranked" ? "btn-primary" : "btn-ghost"
              }`}
              disabled={searchingPool() !== null}
              onClick={() => setVariant("ranked")}
            >
              Ranked
            </button>
          </div>
        </div>

        <Show
          when={searchingPool()}
          fallback={
            <div class="grid grid-cols-3 gap-2.5 sm:gap-3">
              <For each={QUICK_PLAY_POOLS}>
                {(pool) => (
                  <button
                    type="button"
                    class="btn btn-outline h-20 flex-col gap-0.5 hover:btn-primary"
                    disabled={busyAction()}
                    onClick={() => void startMatchmaking(pool)}
                  >
                    <span class="text-xl sm:text-2xl font-bold font-mono">
                      {pool.label}
                    </span>
                    <span class="text-xs opacity-75">{pool.category}</span>
                  </button>
                )}
              </For>

              <button
                type="button"
                class="btn btn-secondary btn-outline h-20 flex-col gap-0.5"
                disabled={busyAction()}
                onClick={() => void handleQuickAi()}
              >
                <span class="text-lg font-bold">🤖 Stockfish</span>
                <span class="text-xs opacity-75">Instant AI</span>
              </button>

              <button
                type="button"
                class="btn btn-accent btn-outline h-20 flex-col gap-0.5"
                disabled={busyAction()}
                onClick={() => void handlePlayFriend()}
              >
                <span class="text-lg font-bold">🔗 Friend</span>
                <span class="text-xs opacity-75">Invite Link</span>
              </button>
            </div>
          }
        >
          {(pool) => (
            <div class="py-8 flex flex-col items-center justify-center gap-4 text-center">
              <span class="loading loading-ring loading-lg text-primary"></span>
              <div>
                <p class="text-lg font-bold">
                  Searching for {variant() === "ranked" ? "Ranked" : "Casual"}{" "}
                  {pool().label} {pool().category} opponent...
                </p>
                <p class="text-sm text-base-content/70 font-mono mt-1">
                  Elapsed: {elapsedSeconds()}s
                </p>
              </div>
              <button
                type="button"
                class="btn btn-sm btn-error btn-outline"
                onClick={() => cleanupQueue(true)}
              >
                Cancel Search
              </button>
            </div>
          )}
        </Show>
      </div>
    </div>
  );
};

export default QuickPlayGrid;
