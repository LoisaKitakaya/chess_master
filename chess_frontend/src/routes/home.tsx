import { A } from "@solidjs/router";
import { Show, type Component } from "solid-js";
import QuickPlayGrid from "../lib/components/chess/QuickPlayGrid";
import SEO from "../lib/components/seo";
import { auth } from "../lib/store/authStore";

const Home: Component = () => {
  return (
    <>
      <SEO title="Home" />

      <section class="min-h-screen relative flex items-center py-10 px-4 sm:px-8">
        <div
          class="absolute inset-0 bg-cover bg-center"
          style={{
            "background-image":
              "url('https://images.pexels.com/photos/139392/checkmate-chess-resignation-conflict-139392.jpeg')",
          }}
        >
          <div class="absolute inset-0 bg-black/80"></div>
        </div>

        <div class="relative z-10 w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
          <div class="text-center lg:text-left text-white">
            <h1 class="text-4xl sm:text-5xl font-bold tracking-tight">
              Chess Master ♟️
            </h1>
            <p class="py-5 text-base sm:text-lg text-white/85 max-w-lg mx-auto lg:mx-0">
              Jump straight into Bullet, Blitz, or Rapid matchmaking, share a
              1-click invite link with a friend, or train against Stockfish 17
              — no signup required to play casually.
            </p>
            <div class="flex flex-wrap justify-center lg:justify-start gap-3">
              <A href="/game/pvp" class="btn btn-primary">
                Open PvP Lobby ⚔️
              </A>
              <A href="/game/pvcomputer" class="btn btn-secondary">
                Custom Stockfish 🤖
              </A>
              <Show when={!auth.isAuthenticated}>
                <A href="/auth/signin" class="btn btn-outline text-white border-white/40">
                  Sign In / Register
                </A>
              </Show>
            </div>
          </div>

          <div class="w-full max-w-lg mx-auto">
            <QuickPlayGrid />
          </div>
        </div>
      </section>
    </>
  );
};

export default Home;
