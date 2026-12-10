import { A, useNavigate } from "@solidjs/router";
import { createSignal, Show, type Component, type JSX } from "solid-js";
import { auth, logout } from "../store/authStore";
import GuestUpgradeModal from "./GuestUpgradeModal";
import AppThemes from "./themes";

const PageLayout: Component<{ children?: JSX.Element }> = (props) => {
  const navigate = useNavigate();
  const [upgradeOpen, setUpgradeOpen] = createSignal(false);

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  return (
    <div class="drawer lg:drawer-open">
      <input id="app-nav-drawer" type="checkbox" class="drawer-toggle" />
      <div class="drawer-content flex flex-col min-h-screen">
        <div class="navbar bg-base-200 lg:hidden px-4 shadow-sm">
          <div class="flex-none">
            <label
              for="app-nav-drawer"
              aria-label="Open navigation menu"
              class="btn btn-square btn-ghost"
            >
              ☰
            </label>
          </div>
          <div class="flex-1">
            <A href="/" class="btn btn-ghost text-lg font-bold">
              Chess Master ♟️
            </A>
          </div>
        </div>

        <main class="flex-1">{props.children}</main>
      </div>

      <div class="drawer-side z-30">
        <label
          for="app-nav-drawer"
          aria-label="Close navigation menu"
          class="drawer-overlay"
        ></label>
        <div class="bg-base-300 text-base-content min-h-full w-52 flex flex-col justify-between">
          <ul class="menu p-4 w-full gap-2">
            <li>
              <A class="btn btn-sm btn-info" href="/">
                Home 🏠
              </A>
            </li>
            <li>
              <A class="btn btn-sm btn-primary" href="/game/pvp">
                Play PvP ⚔️
              </A>
            </li>
            <li>
              <A class="btn btn-sm btn-primary" href="/game/pvcomputer">
                Play vs Computer 🤖
              </A>
            </li>
            <li>
              <A class="btn btn-sm btn-secondary" href="/game/leaderboard">
                Leaderboard 🏆
              </A>
            </li>
            <li>
              <A class="btn btn-sm btn-secondary" href="/game/history">
                Match History 📜
              </A>
            </li>

            <li class="my-1">
              <div class="divider my-0"></div>
            </li>

            <Show
              when={auth.isAuthenticated}
              fallback={
                <li>
                  <A class="btn btn-sm btn-warning" href="/auth/signin">
                    Sign In 🖋
                  </A>
                </li>
              }
            >
              <li>
                <A class="btn btn-sm btn-success" href="/auth/profile">
                  {auth.isGuest ? "Guest" : "Profile"} ({auth.username ?? "Me"})
                </A>
              </li>
              <Show when={auth.isGuest}>
                <li>
                  <button
                    type="button"
                    class="btn btn-sm btn-warning"
                    onClick={() => setUpgradeOpen(true)}
                  >
                    Claim Account ⭐
                  </button>
                </li>
              </Show>
              <li>
                <button
                  type="button"
                  class="btn btn-sm btn-error"
                  onClick={handleLogout}
                >
                  Log Out
                </button>
              </li>
            </Show>
          </ul>

          <div class="w-full p-4">
            <AppThemes />
          </div>
        </div>
      </div>

      <GuestUpgradeModal
        open={upgradeOpen()}
        onClose={() => setUpgradeOpen(false)}
      />
    </div>
  );
};

export default PageLayout;
