import { A, useNavigate } from "@solidjs/router";
import { createSignal, For, onMount, Show, type Component } from "solid-js";
import toast from "solid-toast";
import { api } from "../lib/api/endpoints";
import { ApiError } from "../lib/api/http";
import MarkdownRenderer from "../lib/components/markdown";
import SEO from "../lib/components/seo";
import type { ColorPreference, GameSummary } from "../lib/types/api";
import { formatTimeControl } from "../lib/utils/string_methods";
import { markdownTutorial } from "../lib/utils/tutorial";

const AI_LEVELS = [
  { level: 1, label: "Level 1 — Beginner (~800)" },
  { level: 2, label: "Level 2 — Novice (~1000)" },
  { level: 3, label: "Level 3 — Casual (~1200)" },
  { level: 4, label: "Level 4 — Club (~1450)" },
  { level: 5, label: "Level 5 — Strong Club (~1700)" },
  { level: 6, label: "Level 6 — Candidate (~1950)" },
  { level: 7, label: "Level 7 — Master (~2200)" },
  { level: 8, label: "Level 8 — Grandmaster (Max)" },
] as const;

const ComputerLobby: Component = () => {
  const navigate = useNavigate();

  const [activeGames, setActiveGames] = createSignal<GameSummary[]>([]);
  const [endedGames, setEndedGames] = createSignal<GameSummary[]>([]);
  const [loadingActive, setLoadingActive] = createSignal(true);
  const [loadingEnded, setLoadingEnded] = createSignal(true);
  const [creating, setCreating] = createSignal(false);

  const [aiLevel, setAiLevel] = createSignal(3);
  const [colorPreference, setColorPreference] =
    createSignal<ColorPreference>("white");

  const fetchGames = async () => {
    setLoadingActive(true);
    setLoadingEnded(true);

    const [activeRes, endedRes] = await Promise.allSettled([
      api.games.listMyActiveAi(),
      api.games.listMyEndedAi(),
    ]);

    if (activeRes.status === "fulfilled") {
      setActiveGames(activeRes.value);
    } else {
      toast.error(
        activeRes.reason instanceof ApiError
          ? activeRes.reason.message
          : "Failed to load active AI games."
      );
    }
    setLoadingActive(false);

    if (endedRes.status === "fulfilled") {
      setEndedGames(endedRes.value);
    } else {
      toast.error(
        endedRes.reason instanceof ApiError
          ? endedRes.reason.message
          : "Failed to load ended AI games."
      );
    }
    setLoadingEnded(false);
  };

  onMount(() => {
    void fetchGames();
  });

  const handleCreateAiGame = async (e: SubmitEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const game = await api.games.createAi({
        variant: "standard",
        ai_level: aiLevel(),
        color_preference: colorPreference(),
      });
      toast.success("AI match started!");
      navigate(`/game/pvcomputer/${game.id}`);
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not start AI game."
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <>
      <SEO title="Play vs Computer" />

      <div class="py-4 px-4 sm:px-8 lg:px-16 max-w-6xl mx-auto">
        <div class="navbar bg-base-200 shadow-lg rounded-2xl px-4 mb-6">
          <div class="navbar-start">
            <h1 class="text-2xl sm:text-3xl font-semibold">
              Play vs Computer 🤖
            </h1>
          </div>
        </div>

        <form
          onSubmit={handleCreateAiGame}
          class="card bg-base-200 shadow-lg p-4 sm:p-6 mb-6"
        >
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div class="form-control">
              <label class="label" for="ai-level">
                <span class="label-text">Stockfish Difficulty</span>
              </label>
              <select
                id="ai-level"
                class="select select-bordered w-full"
                value={aiLevel()}
                onChange={(e) => setAiLevel(Number(e.currentTarget.value))}
              >
                <For each={AI_LEVELS}>
                  {(lvl) => <option value={lvl.level}>{lvl.label}</option>}
                </For>
              </select>
            </div>

            <div class="form-control">
              <label class="label" for="ai-color">
                <span class="label-text">Play As</span>
              </label>
              <select
                id="ai-color"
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

            <button
              type="submit"
              class="btn btn-primary w-full"
              disabled={creating()}
            >
              <Show when={!creating()} fallback={<span class="loading loading-spinner loading-sm" />}>
                Start AI Game ♟️
              </Show>
            </button>
          </div>
        </form>

        <div class="tabs tabs-lift">
          <input
            type="radio"
            name="ai_tabs"
            class="tab"
            aria-label="Active AI Games"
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
                    No active computer games. Start one above!
                  </p>
                }
              >
                <div class="overflow-x-auto">
                  <table class="table table-zebra">
                    <thead>
                      <tr>
                        <th>White</th>
                        <th>Black</th>
                        <th>Difficulty</th>
                        <th>Time</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      <For each={activeGames()}>
                        {(game) => (
                          <tr>
                            <td>
                              {game.white_player?.username ??
                                `Stockfish L${game.ai_level ?? 3}`}
                            </td>
                            <td>
                              {game.black_player?.username ??
                                `Stockfish L${game.ai_level ?? 3}`}
                            </td>
                            <td>Level {game.ai_level ?? 3}</td>
                            <td class="font-mono text-sm">
                              {formatTimeControl(
                                game.time_control_initial_ms,
                                game.time_control_increment_ms
                              )}
                            </td>
                            <td>
                              <A
                                href={`/game/pvcomputer/${game.id}`}
                                class="btn btn-xs btn-success"
                              >
                                Resume ♟️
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

          <input
            type="radio"
            name="ai_tabs"
            class="tab"
            aria-label="Ended AI Games"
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
                    No completed computer games yet.
                  </p>
                }
              >
                <div class="overflow-x-auto">
                  <table class="table table-zebra">
                    <thead>
                      <tr>
                        <th>White</th>
                        <th>Black</th>
                        <th>Difficulty</th>
                        <th>Result</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      <For each={endedGames()}>
                        {(game) => (
                          <tr>
                            <td>
                              {game.white_player?.username ??
                                `Stockfish L${game.ai_level ?? 3}`}
                            </td>
                            <td>
                              {game.black_player?.username ??
                                `Stockfish L${game.ai_level ?? 3}`}
                            </td>
                            <td>Level {game.ai_level ?? 3}</td>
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

          <input
            type="radio"
            name="ai_tabs"
            class="tab"
            aria-label="Chess Tutorial"
          />
          <div class="tab-content bg-base-100 border-base-300 p-4 sm:p-6">
            <MarkdownRenderer markdown={markdownTutorial} />
          </div>
        </div>
      </div>
    </>
  );
};

export default ComputerLobby;
