import { useParams } from "@solidjs/router";
import { createEffect, createSignal, Show, type Component } from "solid-js";
import toast from "solid-toast";
import { api } from "../lib/api/endpoints";
import { ApiError } from "../lib/api/http";
import LoadingComponent from "../lib/components/loading";
import PlayerStatsView from "../lib/components/PlayerStatsView";
import SEO from "../lib/components/seo";
import type { UserStatsResponse } from "../lib/types/api";

const Player: Component = () => {
  const params = useParams();
  const [stats, setStats] = createSignal<UserStatsResponse | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);

  createEffect(() => {
    const playerId = params.id;
    if (!playerId) return;

    const loadPlayer = async () => {
      setLoading(true);
      setError(null);
      try {
        const userStats = await api.users.stats(playerId);
        setStats(userStats);
      } catch (err: unknown) {
        const msg =
          err instanceof ApiError ? err.message : "Failed to load player.";
        setError(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    };

    void loadPlayer();
  });

  return (
    <>
      <SEO title={stats()?.user.username ?? "Player Profile"} />
      <Show when={!loading()} fallback={<LoadingComponent />}>
        <Show
          when={stats()}
          fallback={
            <div class="p-8 text-center">
              <p class="text-error">{error() ?? "Player not found."}</p>
            </div>
          }
        >
          {(data) => (
            <PlayerStatsView
              heading={`Player: ${data().user.username}`}
              stats={data()}
            />
          )}
        </Show>
      </Show>
    </>
  );
};

export default Player;
