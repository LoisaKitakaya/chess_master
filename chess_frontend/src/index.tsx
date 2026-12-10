/* @refresh reload */
import { MetaProvider } from "@solidjs/meta";
import { Route, Router } from "@solidjs/router";
import { lazy } from "solid-js";
import { render } from "solid-js/web";

import "./index.css";

const root = document.getElementById("root");

if (import.meta.env.DEV && !(root instanceof HTMLElement)) {
  throw new Error(
    "Root element not found. Did you forget to add it to your index.html? Or maybe the id attribute got misspelled?"
  );
}

import App from "./App";
import { GuestOnlyRoute, ProtectedRoute } from "./lib/components/RouteGuards";
import Home from "./routes/home";

// Lazy-loaded route chunks keep the initial bundle fast (defers Chart.js, Chessground, marked/DOMPurify)
const Login = lazy(() => import("./routes/login"));
const SignUp = lazy(() => import("./routes/signup"));
const Profile = lazy(() => import("./routes/profile"));
const Leaderboard = lazy(() => import("./routes/leaderboard"));
const Player = lazy(() => import("./routes/player"));
const PVPLobby = lazy(() => import("./routes/pvp_lobby"));
const ComputerLobby = lazy(() => import("./routes/computer_lobby"));
const MatchHistory = lazy(() => import("./routes/match_history"));
const PVPGame = lazy(() => import("./routes/games/pvp_game"));
const VsComputerGame = lazy(() => import("./routes/games/vs_computer_game"));
const GameReplay = lazy(() => import("./routes/games/game_replay"));
const NotFound = lazy(() => import("./routes/not_found"));

render(
  () => (
    <MetaProvider>
      <Router root={App}>
        <Route path="/" component={Home} />
        <Route
          path="/auth/signin"
          component={() => (
            <GuestOnlyRoute>
              <Login />
            </GuestOnlyRoute>
          )}
        />
        <Route
          path="/auth/signup"
          component={() => (
            <GuestOnlyRoute>
              <SignUp />
            </GuestOnlyRoute>
          )}
        />
        <Route
          path="/auth/profile"
          component={() => (
            <ProtectedRoute>
              <Profile />
            </ProtectedRoute>
          )}
        />
        <Route path="/game/leaderboard" component={Leaderboard} />
        <Route path="/game/history" component={MatchHistory} />
        <Route path="/game/replay/:id" component={GameReplay} />
        <Route path="/game/player/:id" component={Player} />
        <Route
          path="/game/pvp"
          component={() => (
            <ProtectedRoute>
              <PVPLobby />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/game/pvcomputer"
          component={() => (
            <ProtectedRoute>
              <ComputerLobby />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/game/pvp/:id"
          component={() => (
            <ProtectedRoute>
              <PVPGame />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/game/pvcomputer/:id"
          component={() => (
            <ProtectedRoute>
              <VsComputerGame />
            </ProtectedRoute>
          )}
        />
        <Route path="*404" component={NotFound} />
      </Router>
    </MetaProvider>
  ),
  root!
);
