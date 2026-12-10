# Frontend Architecture (`chess_frontend`)

## 1. Directory Structure

```text
chess_frontend/
├── Dockerfile                   # Multi-stage Node 24 + non-root Nginx 1.27 SPA container
├── nginx.conf                   # SPA fallback, gzip, immutable asset caching, security headers, /healthz
├── vercel.json                  # Vercel SPA rewrites & headers
├── public/_redirects            # Cloudflare Pages SPA fallback
├── vitest.config.ts             # Vitest + jsdom unit test configuration
└── src/
    ├── index.tsx                # Router with lazy() route chunks & auth guards
    ├── App.tsx                  # PageLayout + AppErrorBoundary + Suspense + Toaster
    ├── routes/
    │   ├── home.tsx             # Hero + QuickPlayGrid
    │   ├── login.tsx            # Sign in + 1-click Continue as Guest
    │   ├── signup.tsx           # Registration with client validation
    │   ├── profile.tsx          # Authenticated profile + Guest Upgrade banner
    │   ├── player.tsx           # Public player profile
    │   ├── leaderboard.tsx      # Registered player Elo rankings
    │   ├── match_history.tsx    # Global completed games + Replay links
    │   ├── pvp_lobby.tsx        # QuickPlayGrid + open/active/ended PvP tables + create modal
    │   ├── computer_lobby.tsx   # Stockfish level selector + active/ended AI tables + tutorial
    │   ├── not_found.tsx        # 404 fallback
    │   └── games/
    │       ├── pvp_game.tsx     # Auto-join (?move=join) + ChessGameRoom
    │       ├── vs_computer_game.tsx # ChessGameRoom in AI mode
    │       └── game_replay.tsx  # Public PGN replay viewer (/game/replay/:id)
    └── lib/
        ├── types/               # Strict TypeScript DTOs (api.ts, realtime.ts)
        ├── api/                 # Dynamic-auth fetch wrapper (http.ts) & typed endpoints.ts
        ├── realtime/            # Authenticated Socket.IO factory (socket.ts)
        ├── store/               # Solid stores: authStore.ts, themeStore.ts
        ├── utils/               # string_methods.ts, tutorial.ts
        ├── components/          # Layout, RouteGuards, ErrorBoundary, PlayerStatsView, Markdown, Chess/*
        └── __tests__/           # Vitest unit tests
```

---

## 2. Routing, Code Splitting & Auth Guards

- **Lazy Route Chunks (`src/index.tsx`):** Only `Home` is eagerly loaded. Heavy dependencies (`Chart.js`, `chessground`, `chess.js`, `marked`, `dompurify`) are split into route chunks via SolidJS `lazy()` and wrapped in `<Suspense fallback={<LoadingComponent />}>` inside `App.tsx`.
- **Error Resilience:** `<AppErrorBoundary>` wraps all routed content so unexpected UI failures render a clean recovery card with reset/home actions.
- **Route Guards (`src/lib/components/RouteGuards.tsx`):**
  - `<ProtectedRoute>`: Checks `auth.isAuthenticated` synchronously before rendering children, preventing unauthenticated API requests from firing prior to redirect.
  - `<GuestOnlyRoute>`: Redirects authenticated users away from `/auth/signin` and `/auth/signup`.
- **Public Routes:** `/`, `/game/leaderboard`, `/game/history`, `/game/replay/:id`, and `/game/player/:id` work without login.

---

## 3. API Client & State Management

- **Reactive Auth Store (`src/lib/store/authStore.ts`):** Persists `token`, `userId`, `username`, and `isGuest` in `localStorage` and Solid reactive store state — no hard page reloads on login or logout.
- **Dynamic HTTP Client (`src/lib/api/http.ts`):**
  - Reads `auth.token` on **every request** (never cached at module load).
  - Throws typed `ApiError(message, status)` parsing FastAPI `detail` strings and Pydantic v2 validation error arrays.
  - Automatically triggers `logout()` when an authenticated endpoint returns `401 Unauthorized`.
- **Authenticated Socket.IO (`src/lib/realtime/socket.ts`):** Connects to `VITE_SOCKET_URL` with `auth: { token }`, WebSocket-first transport, automatic reconnection, and mandatory `socket.disconnect()` inside Solid `onCleanup()`.

---

## 4. Security Measures

- **XSS Prevention:** `MarkdownRenderer` (`src/lib/components/markdown.tsx`) runs all rendered HTML through `DOMPurify.sanitize(...)` and adds `rel="noopener noreferrer"` to external links.
- **URL Safety:** Usernames passed to avatar URLs are always encoded with `encodeURIComponent()` (`buildAvatarUrl`).
- **CSP Compatibility:** Inline scripts were removed from `index.html`; Nginx and Vercel configs emit `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy`.
