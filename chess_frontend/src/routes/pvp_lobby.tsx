import { A, useNavigate } from "@solidjs/router";
import { createSignal, For, onMount, Show, type Component } from "solid-js";
import toast from "solid-toast";
import { api } from "../lib/api/endpoints";
import { ApiError } from "../lib/api/http";
import QuickPlayGrid from "../lib/components/chess/QuickPlayGrid";
import SEO from "../lib/components/seo";
import { auth } from "../lib/store/authStore";
import type {
  ColorPreference,
  GameSummary,
  GameVariant,
} from "../lib/types/api";
import {
  buildAvatarUrl,
  formatTimeControl,
} from "../lib/utils/string_methods";

const TIME_CONTROLS = [
  { label: "3+2 Blitz", initialMs: 180_000, incrementMs: 2_000 },
  { label: "5+0 Blitz", initialMs: 300_000, incrementMs: 0 },
  { label: "10+0 Rapid", initialMs: 600_000, incrementMs: 0 },
  { label: "15+10 Rapid", initialMs: 900_000, incrementMs: 10_000 },
] as const;

const PVPLobby: Component = () => {
  const navigate = useNavigate();

  const [activeGames, setActiveGames] = createSignal<GameSummary[]>([]);
  const [endedGames, setEndedGames] = createSignal<GameSummary[]>([]);
  const [loadingActive, setLoadingActive] = createSignal(true);
  const [loadingEnded, setLoadingEnded] = createSignal(true);
  const [creating, setCreating] = createSignal(false);

  const [variant, setVariant] = createSignal<GameVariant>("standard");
  const [colorPreference, setColorPreference] =
    createSignal<ColorPreference>("white");
  const [timeControlIdx, setTimeControlIdx] = createSignal(2);

  let createDialogRef: HTMLDialogElement | undefined;

  const fetchLobbyData = async () => {
    setLoadingActive(true);
    setLoadingEnded(true);

    const [activeRes, endedRes] = await Promise.allSettled([
      api.games.listActivePvp(),
      api.games.listMyEndedPvp(),
    ]);

    if (activeRes.status === "fulfilled") {
      setActiveGames(activeRes.value);
    } else {
      toast.error(
        activeRes.reason instanceof ApiError
          ? activeRes.reason.message
          : "Failed to load active PvP games."
      );
    }
    setLoadingActive(false);

    if (endedRes.status === "fulfilled") {
      setEndedGames(endedRes.value);
    } else {
      toast.error(
        endedRes.reason instanceof ApiError
          ? endedRes.reason.message
          : "Failed to load ended PvP games."
      );
    }
    setLoadingEnded(false);
  };

  onMount(() => {
    void fetchLobbyData();
  });

  const handleCreateGame = async (e: SubmitEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const tc = TIME_CONTROLS[timeControlIdx()] ?? TIME_CONTROLS[2];
      const game = await api.games.createPvp({
        variant: variant(),
        color_preference: colorPreference(),
        time_control_initial_ms: tc.initialMs,
        time_control_increment_ms: tc.incrementMs,
      });
      createDialogRef?.close();
      toast.success("Game created! Share the link or wait for an opponent.");
      navigate(`/game/pvp/${game.id}?move=play`);
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not create game."
      );
    } finally {
      setCreating(false);
    }
  };

  const isParticipant = (game: GameSummary): boolean => {
    const uid = auth.userId;
    if (!uid) return false;
    return game.white_player?.id === uid || game.black_player?.id === uid;
  };

  const hasOpenSeat = (game: GameSummary): boolean => {
    return (
      game.status === "waiting" &&
      (game.white_player === null || game.black_player === null)
    );
  };

  return (
    <>
      <SEO title="PvP Lobby" />

      <div class="py-4 px-4 sm:px-8 lg:px-16 max-w-6xl mx-auto">
        <div class="navbar bg-base-200 shadow-lg rounded-2xl px-4 mb-6">
          <div class="navbar-start">
            <h1 class="text-2xl sm:text-3xl font-semibold">PvP Lobby ⚔️</h1>
          </div>
          <div class="navbar-end gap-2">
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              onClick={() => void fetchLobbyData()}
            >
              Refresh
            </button>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              onClick={() => createDialogRef?.showModal()}
            >
              New PvP Game +
            </button>
          </div>
        </div>

        <div class="mb-6">
          <QuickPlayGrid />
        </div>

        <div class="tabs tabs-lift">
          <input
            type="radio"
            name="pvp_tabs"
            class="tab"
            aria-label="Open & Active Games"
            checked
          />
          <div class="tab-content bg-base-100 border-base-300 p-4 sm:p-6">
            <Show
              when={!loadingActive()}
              fallback={
                <div class="flex justify-center py-8">
                  <span class="loading loading-bars loading-lg"></span>
                </div>
              }
            >
              <Show
                when={activeGames().length > 0}
                fallback={
                  <p class="text-center text-base-content/70 py-8">
                    No active games right now. Create one to start playing!
                  </p>
                }
              >
                <div class="overflow-x-auto">
                  <table class="table table-zebra">
                    <thead>
                      <tr>
                        <th>White</th>
                        <th>Black</th>
                        <th>Mode</th>
                        <th>Time</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      <For each={activeGames()}>
                        {(game) => (
                          <tr>
                            <td>
                              <Show
                                when={game.white_player}
                                fallback={<span class="badge badge-ghost">Open seat</span>}
                              >
                                {(white) => (
                                  <div class="flex items-center gap-2">
                                    <img
                                      src={buildAvatarUrl(white().username)}
                                      alt={`${white().username} avatar`}
                                      class="w-8 h-8 rounded-full"
                                    />
                                    <span>{white().username}</span>
                                  </div>
                                )}
                              </Show>
                            </td>
                            <td>
                              <Show
                                when={game.black_player}
                                fallback={<span class="badge badge-ghost">Open seat</span>}
                              >
                                {(black) => (
                                  <div class="flex items-center gap-2">
                                    <img
                                      src={buildAvatarUrl(black().username)}
                                      alt={`${black().username} avatar`}
                                      class="w-8 h-8 rounded-full"
                                    />
                                    <span>{black().username}</span>
                                  </div>
                                )}
                              </Show>
                            </td>
                            <td>
                              <span class="badge badge-outline uppercase text-xs">
                                {game.variant}
                              </span>
                            </td>
                            <td class="font-mono text-sm">
                              {formatTimeControl(
                                game.time_control_initial_ms,
                                game.time_control_increment_ms
                              )}
                            </td>
                            <td>
                              <span class="badge badge-info badge-sm uppercase">
                                {game.status}
                              </span>
                            </td>
                            <td>
                              <Show
                                when={isParticipant(game)}
                                fallback={
                                  <Show
                                    when={hasOpenSeat(game)}
                                    fallback={
                                      <A
                                        href={`/game/pvp/${game.id}?move=spectate`}
                                        class="btn btn-xs btn-ghost"
                                      >
                                        Spectate 👁️
                                      </A>
                                    }
                                  >
                                    <A
                                      href={`/game/pvp/${game.id}?move=join`}
                                      class="btn btn-xs btn-primary"
                                    >
                                      Join Game ⚔️
                                    </A>
                                  </Show>
                                }
                              >
                                <A
                                  href={`/game/pvp/${game.id}?move=play`}
                                  class="btn btn-xs btn-success"
                                >
                                  Resume ♟️
                                </A>
                              </Show>
                            </td>
                          </tr>
                        )}
                      </For>
                    </tbody>
                  </table>
                </div>
              </Show>
            </Show>
          </div>

          <input
            type="radio"
            name="pvp_tabs"
            class="tab"
            aria-label="My Ended PvP Games"
          />
          <div class="tab-content bg-base-100 border-base-300 p-4 sm:p-6">
            <Show
              when={!loadingEnded()}
              fallback={
                <div class="flex justify-center py-8">
                  <span class="loading loading-bars loading-lg"></span>
                </div>
              }
            >
              <Show
                when={endedGames().length > 0}
                fallback={
                  <p class="text-center text-base-content/70 py-8">
                    You have not completed any PvP games yet.
                  </p>
                }
              >
                <div class="overflow-x-auto">
                  <table class="table table-zebra">
                    <thead>
                      <tr>
                        <th>White</th>
                        <th>Black</th>
                        <th>Mode</th>
                        <th>Result</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      <For each={endedGames()}>
                        {(game) => (
                          <tr>
                            <td>{game.white_player?.username ?? "Unknown"}</td>
                            <td>{game.black_player?.username ?? "Unknown"}</td>
                            <td class="uppercase text-xs">{game.variant}</td>
                            <td class="font-mono font-bold">
                              {game.result ?? "—"}
                            </td>
                            <td>
                              <A
                                href={`/game/replay/${game.id}`}
                                class="btn btn-xs btn-outline btn-primary"
                              >
                                Replay 🎞️
                              </A>
                            </td>
                          </tr>
                        )}
                      </For>
                    </tbody>
                  </table>
                </div>
              </Show>
            </Show>
          </div>
        </div>
      </div>

      <dialog ref={createDialogRef} class="modal">
        <div class="modal-box">
          <h2 class="font-bold text-lg mb-4">Create PvP Game</h2>
          <form onSubmit={handleCreateGame} class="flex flex-col gap-4">
            <div class="form-control">
              <label class="label" for="pvp-variant">
                <span class="label-text">Game Type</span>
              </label>
              <select
                id="pvp-variant"
                class="select select-bordered w-full"
                value={variant()}
                onChange={(e) =>
                  setVariant(e.currentTarget.value as GameVariant)
                }
              >
                <option value="standard">Standard (Casual)</option>
                <option value="ranked" disabled={auth.isGuest}>
                  Ranked (Elo Rated{auth.isGuest ? " — Claim account first" : ""})
                </option>
              </select>
            </div>

            <div class="form-control">
              <label class="label" for="pvp-time-control">
                <span class="label-text">Time Control</span>
              </label>
              <select
                id="pvp-time-control"
                class="select select-bordered w-full"
                value={timeControlIdx()}
                onChange={(e) =>
                  setTimeControlIdx(Number(e.currentTarget.value))
                }
              >
                <For each={TIME_CONTROLS}>
                  {(tc, idx) => <option value={idx()}>{tc.label}</option>}
                </For>
              </select>
            </div>

            <div class="form-control">
              <label class="label" for="pvp-color">
                <span class="label-text">Play As</span>
              </label>
              <select
                id="pvp-color"
                class="select select-bordered w-full"
                value={colorPreference()}
                onChange={(e) =>
                  setColorPreference(e.currentTarget.value as ColorPreference)
                }
              >
                <option value="white">White</option>
                <option value="black">Black</option>
                <option value="random">Random</option>
              </select>
            </div>

            <div class="modal-action">
              <button
                type="button"
                class="btn btn-ghost"
                onClick={() => createDialogRef?.close()}
              >
                Cancel
              </button>
              <button
                type="submit"
                class="btn btn-primary"
                disabled={creating()}
              >
                <Show when={!creating()} fallback={<span class="loading loading-spinner loading-sm" />}>
                  Create Game
                </Show>
              </button>
            </div>
          </form>
        </div>
        <form method="dialog" class="modal-backdrop">
          <button type="submit">close</button>
        </form>
      </dialog>
    </>
  );
};

export default PVPLobby;
