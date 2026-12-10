import { A } from "@solidjs/router";
import { createSignal, For, onMount, Show, type Component } from "solid-js";
import toast from "solid-toast";
import { api } from "../lib/api/endpoints";
import { ApiError } from "../lib/api/http";
import LoadingComponent from "../lib/components/loading";
import SEO from "../lib/components/seo";
import type { GameSummary } from "../lib/types/api";
import {
  buildAvatarUrl,
  formatTimeControl,
} from "../lib/utils/string_methods";

const MatchHistory: Component = () => {
  const [games, setGames] = createSignal<GameSummary[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);

  onMount(async () => {
    try {
      const data = await api.games.listEndedGlobal();
      setGames(data);
    } catch (err: unknown) {
      const msg =
        err instanceof ApiError ? err.message : "Failed to load match history.";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  });

  return (
    <>
      <SEO title="Match History" />

      <div class="py-4 px-4 sm:px-8 lg:px-16 max-w-6xl mx-auto">
        <div class="navbar bg-base-200 shadow-lg rounded-2xl px-4 mb-6">
          <h1 class="text-2xl sm:text-3xl font-semibold">Match History 📜</h1>
        </div>

        <Show when={!loading()} fallback={<LoadingComponent />}>
          <Show
            when={!error()}
            fallback={<div class="alert alert-error">{error()}</div>}
          >
            <Show
              when={games().length > 0}
              fallback={
                <div class="card bg-base-200 p-8 text-center">
                  <p class="text-base-content/70">No completed games yet.</p>
                </div>
              }
            >
              <div class="overflow-x-auto bg-base-200 rounded-2xl shadow-lg">
                <table class="table table-zebra">
                  <thead>
                    <tr>
                      <th>White</th>
                      <th>Black</th>
                      <th>Mode</th>
                      <th>Time</th>
                      <th>Result</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={games()}>
                      {(game) => (
                        <tr>
                          <td>
                            <Show
                              when={game.white_player}
                              fallback={
                                <span class="badge badge-neutral">
                                  {game.is_ai ? `Stockfish L${game.ai_level ?? 3}` : "Unknown"}
                                </span>
                              }
                            >
                              {(white) => (
                                <A
                                  href={`/game/player/${white().id}`}
                                  class="flex items-center gap-2 hover:link"
                                >
                                  <img
                                    src={buildAvatarUrl(white().username)}
                                    alt={`${white().username} avatar`}
                                    class="w-8 h-8 rounded-full"
                                  />
                                  <span class="font-medium">
                                    {white().username}
                                  </span>
                                </A>
                              )}
                            </Show>
                          </td>
                          <td>
                            <Show
                              when={game.black_player}
                              fallback={
                                <span class="badge badge-neutral">
                                  {game.is_ai ? `Stockfish L${game.ai_level ?? 3}` : "Unknown"}
                                </span>
                              }
                            >
                              {(black) => (
                                <A
                                  href={`/game/player/${black().id}`}
                                  class="flex items-center gap-2 hover:link"
                                >
                                  <img
                                    src={buildAvatarUrl(black().username)}
                                    alt={`${black().username} avatar`}
                                    class="w-8 h-8 rounded-full"
                                  />
                                  <span class="font-medium">
                                    {black().username}
                                  </span>
                                </A>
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
                            <span class="badge badge-primary font-mono">
                              {game.result ?? "—"}
                            </span>
                            <Show when={game.termination_reason}>
                              <span class="text-xs text-base-content/60 ml-2">
                                {game.termination_reason}
                              </span>
                            </Show>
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
        </Show>
      </div>
    </>
  );
};

export default MatchHistory;
