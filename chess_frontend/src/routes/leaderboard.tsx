import { A } from "@solidjs/router";
import { createSignal, For, onMount, Show, type Component } from "solid-js";
import toast from "solid-toast";
import { api } from "../lib/api/endpoints";
import { ApiError } from "../lib/api/http";
import LoadingComponent from "../lib/components/loading";
import SEO from "../lib/components/seo";
import type { UserSummary } from "../lib/types/api";
import { buildAvatarUrl } from "../lib/utils/string_methods";

const Leaderboard: Component = () => {
  const [players, setPlayers] = createSignal<UserSummary[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);

  onMount(async () => {
    try {
      const data = await api.users.leaderboard();
      setPlayers(data);
    } catch (err: unknown) {
      const msg =
        err instanceof ApiError ? err.message : "Failed to load leaderboard.";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  });

  return (
    <>
      <SEO title="Leaderboard" />

      <div class="py-4 px-4 sm:px-8 lg:px-16 max-w-6xl mx-auto">
        <div class="navbar bg-base-200 shadow-lg rounded-2xl px-4 mb-6">
          <h1 class="text-2xl sm:text-3xl font-semibold">Leaderboard 🏆</h1>
        </div>

        <Show when={!loading()} fallback={<LoadingComponent />}>
          <Show
            when={!error()}
            fallback={<div class="alert alert-error">{error()}</div>}
          >
            <Show
              when={players().length > 0}
              fallback={
                <div class="card bg-base-200 p-8 text-center">
                  <p class="text-base-content/70">No players registered yet.</p>
                </div>
              }
            >
              <div class="overflow-x-auto bg-base-200 rounded-2xl shadow-lg">
                <table class="table table-zebra">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Player</th>
                      <th>Rank</th>
                      <th>Elo</th>
                      <th>W / D / L</th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={players()}>
                      {(player, idx) => (
                        <tr>
                          <td class="font-bold">{idx() + 1}</td>
                          <td>
                            <A
                              href={`/game/player/${player.id}`}
                              class="flex items-center gap-3 hover:link"
                            >
                              <div class="avatar">
                                <div class="mask mask-squircle h-10 w-10">
                                  <img
                                    src={buildAvatarUrl(player.username)}
                                    alt={`${player.username} avatar`}
                                  />
                                </div>
                              </div>
                              <span class="font-semibold">
                                {player.username}
                              </span>
                            </A>
                          </td>
                          <td>
                            <span class="badge badge-secondary badge-sm">
                              {player.rank}
                            </span>
                          </td>
                          <td class="font-mono font-bold">
                            {player.elo.toLocaleString("en-US")}
                          </td>
                          <td class="text-sm">
                            <span class="text-success font-semibold">
                              {player.wins}
                            </span>
                            {" / "}
                            <span class="text-warning font-semibold">
                              {player.draws}
                            </span>
                            {" / "}
                            <span class="text-error font-semibold">
                              {player.losses}
                            </span>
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

export default Leaderboard;
