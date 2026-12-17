# Mobile Architecture (`chess_mobile`)

## 1. Overview

`chess_mobile` mirrors the complete feature set of the SolidJS web client (`chess_frontend`) using native React Native primitives and **Expo Router** file-based navigation, sharing the exact same REST `/api/v1` and Socket.IO contracts exposed by `chess_game_backend`.

## 2. Navigation Structure (`app/`)

- **Root Stack (`app/_layout.tsx`):** Wraps the app in `SafeAreaProvider` → `ThemeProvider` → `AuthProvider` → `ToastProvider`.
- **Bottom Tabs (`app/(tabs)/`):**
  - `index.tsx` — Home hero + `QuickPlayGrid` (1+0..15+10 matchmaking, Stockfish, Play a Friend)
  - `pvp.tsx` — Open/Active PvP tables, My Ended PvP, Create PvP modal
  - `computer.tsx` — Stockfish Levels 1–8 picker, Active/Ended AI matches, native Chess Tutorial
  - `community.tsx` — Segmented Leaderboard & Match History (with Replay links)
  - `profile.tsx` — Auth onboarding or `PlayerStatsCard`, `GuestUpgradeModal`, 4-theme switcher, Log Out
- **Detail Stack Screens:**
  - `auth/signin.tsx`, `auth/signup.tsx`
  - `player/[id].tsx`
  - `game/pvp/[id].tsx`, `game/ai/[id].tsx` (both mount unified `MobileGameRoom`)
  - `game/replay/[id].tsx` (public PGN replay viewer)

## 3. Touch Chessboard & Ergonomics

- DOM-based `chessground` cannot run inside React Native, so `MobileChessBoard.tsx` renders an 8×8 React Native square grid backed by `chess.js`.
- **Tap-to-Select / Tap-to-Move:** Optimized for thumb accuracy on Bullet/Blitz time controls, showing legal move dots, capture rings, last-move amber tint, and red check glow.
- **Haptics:** `expo-haptics` gives subtle selection, light move, medium capture, and warning/success check & game-over tactile feedback (with an in-game mute toggle).
- **In-Game Chat Sheet:** Slides up over the board on demand and tracks unread messages via a counter badge so small phone screens remain clean during live play.

## 4. Networking & Secure Token Storage

- **Encrypted Persistence:** `AuthContext.tsx` persists JWT credentials via `expo-secure-store` (iOS Keychain / Android Keystore), with an automatic `localStorage` fallback when running under Expo Web.
- **Dynamic Auth Bridge (`src/api/tokenBridge.ts`):** Keeps `http.ts` and `socket.ts` decoupled from React context so every REST request and Socket.IO handshake reads the latest JWT and automatically signs out on `401 Unauthorized`.
- **Deep Linking:** Configured with custom URI scheme `chessmaster://` in `app.json`, while Play-a-Friend links share `EXPO_PUBLIC_WEB_URL/game/pvp/:id?move=join` via React Native's native `Share.share` sheet so friends without the mobile app can still join immediately in a browser.
