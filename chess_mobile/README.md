# Chess Master Mobile (`chess_mobile`)

Native **iOS & Android** mobile client for **Chess Master**, built with **Expo SDK 58 + Expo Router + React Native + strict TypeScript**, connecting directly to the unchanged `chess_game_backend` REST API and Socket.IO server.

## Features

- **5-Tab Mobile Navigation:** Play (Quick-Play Grid), PvP Lobby, Stockfish AI & Tutorial, Community (Leaderboard + Match History), and Profile & Themes.
- **Touch-First Chess Arena:** Responsive 8×8 board powered by `chess.js` with legal move dots, capture rings, check king glow, last-move highlights, haptic feedback (`expo-haptics`), pawn promotion picker, 100ms server-synced clocks, captured pieces, horizontal SAN move scrubber, slide-up PvP chat modal with unread badge, and native OS Share sheet for Play-a-Friend links.
- **Guest Play & Secure Storage:** Instant ephemeral guest sessions, 1-tap permanent account upgrade, and encrypted JWT storage via `expo-secure-store` (OS Keychain / Keystore).
- **Public PGN Replay Viewer:** Step through any finished game with Auto-Play, Flip Board, Elo delta breakdown, and Copy FEN/PGN.
- **4 Curated Themes:** Midnight Dark, Classic Light, Tournament Green, and Dracula.

---

## Running Locally

### Option 1: Docker Compose (Recommended — All Servers in One Command)

From the parent `chess_master/` folder, pass your computer's LAN IP so your phone on the same Wi-Fi can reach both Expo Metro (`:8081`) and the Backend (`:8000`):

```bash
HOST_LAN_IP=$(hostname -I | awk '{print $1}') docker compose up --build -d
docker compose logs -f mobile
```

Scan the QR code printed in the logs using **Expo Go** on iOS or Android.

### Option 2: Native Host Dev Server

**Prerequisites:** Node.js `24+`, `pnpm` `12+`, backend running (`docker compose up -d backend`), and **Expo Go** on your phone.

### Setup & Launch

```bash
cd chess_mobile
cp .env.example .env
pnpm install
pnpm start
```

### Connecting to Your Local Backend

Edit `.env` based on how you are testing:
- **iOS Simulator / Expo Web:** `EXPO_PUBLIC_API_URL=http://localhost:8000`
- **Android Emulator:** `EXPO_PUBLIC_API_URL=http://10.0.2.2:8000`
- **Physical Phone on Wi-Fi (Expo Go):** Replace `localhost` with your computer's LAN IP (e.g., `EXPO_PUBLIC_API_URL=http://192.168.1.42:8000` and `EXPO_PUBLIC_SOCKET_URL=http://192.168.1.42:8000`)

---

## Scripts & Verification

```bash
pnpm start       # Start Expo Metro dev server (scan QR with Expo Go)
pnpm android     # Launch on Android emulator/device
pnpm ios         # Launch on iOS simulator (macOS)
pnpm web         # Launch Expo Web preview
pnpm typecheck   # Strict TypeScript check (tsc --noEmit)
pnpm test        # Run Vitest unit tests
pnpm export:web  # Verify production Metro bundle
```

---

## Building Standalone iOS / Android Binaries (EAS Build)

```bash
npm install -g eas-cli
eas login
eas build:configure
# Set EXPO_PUBLIC_API_URL, EXPO_PUBLIC_SOCKET_URL, and EXPO_PUBLIC_WEB_URL in eas.json / EAS Secrets
eas build --platform android --profile preview
eas build --platform ios --profile preview
```

See [docs/architecture.md](docs/architecture.md) for mobile architectural details.
