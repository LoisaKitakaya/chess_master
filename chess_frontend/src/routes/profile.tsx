import { createEffect, createSignal, Show, type Component } from "solid-js";
import toast from "solid-toast";
import { api } from "../lib/api/endpoints";
import { ApiError } from "../lib/api/http";
import GuestUpgradeModal from "../lib/components/GuestUpgradeModal";
import LoadingComponent from "../lib/components/loading";
import PlayerStatsView from "../lib/components/PlayerStatsView";
import SEO from "../lib/components/seo";
import { auth } from "../lib/store/authStore";
import type { UserStatsResponse } from "../lib/types/api";

const Profile: Component = () => {
  const [stats, setStats] = createSignal<UserStatsResponse | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [upgradeOpen, setUpgradeOpen] = createSignal(false);
  const [reloadTick, setReloadTick] = createSignal(0);

  createEffect(() => {
    const _tick = reloadTick();
    const loadProfile = async () => {
      setLoading(true);
      setError(null);
      try {
        const me = await api.auth.me();
        const userStats = await api.users.stats(me.id);
        setStats(userStats);
      } catch (err: unknown) {
        const msg =
          err instanceof ApiError ? err.message : "Failed to load profile.";
        setError(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    };

    void loadProfile();
  });

  return (
    <>
      <SEO title="Profile" />
      <Show when={!loading()} fallback={<LoadingComponent />}>
        <Show
          when={stats()}
          fallback={
            <div class="p-8 text-center">
              <p class="text-error">{error() ?? "Profile unavailable."}</p>
            </div>
          }
        >
          {(data) => (
            <>
              <Show when={auth.isGuest}>
                <div class="px-4 sm:px-8 lg:px-16 max-w-6xl mx-auto pt-4">
                  <div class="alert alert-warning shadow-md flex flex-wrap justify-between gap-3">
                    <div>
                      <h2 class="font-bold">You are playing as a Guest</h2>
                      <p class="text-xs">
                        Claim a permanent username and password to keep your
                        match history and unlock Ranked Elo matchmaking.
                      </p>
                    </div>
                    <button
                      type="button"
                      class="btn btn-sm btn-neutral"
                      onClick={() => setUpgradeOpen(true)}
                    >
                      Claim Account ⭐
                    </button>
                  </div>
                </div>
              </Show>

              <PlayerStatsView heading="My Profile" stats={data()} />

              <GuestUpgradeModal
                open={upgradeOpen()}
                onClose={() => setUpgradeOpen(false)}
                onUpgraded={() => setReloadTick((t) => t + 1)}
              />
            </>
          )}
        </Show>
      </Show>
    </>
  );
};

export default Profile;
