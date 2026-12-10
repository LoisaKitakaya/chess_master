# Cloud Deployment Guide — Railway (Backend) + Vercel (Frontend)

## 1. Does Railway + Vercel Make Sense?

**Yes — architecturally this is one of the cleanest cloud pairings for Chess Master:**

- **Vercel** serves `chess_frontend` globally over a CDN, handles SPA deep-link rewrites via `chess_frontend/vercel.json`, and is **free on the Hobby tier** for personal projects.
- **Railway** natively builds `chess_game_backend/Dockerfile` (including **Stockfish 17.1**), supports long-lived **Socket.IO WebSockets (`wss://`)**, and provisions managed **PostgreSQL** and **Redis** in the same private network.

### Honest Cost Breakdown & \$0/Month Free-Tier Alternative

| Option | Monthly Cost | Trade-Offs |
|---|---|---|
| **Vercel (Hobby) + Railway (Trial → Hobby)** | \$0 during trial, then ~\$5/mo Hobby + usage | Always-on, zero cold starts, Postgres + Redis + Docker/Stockfish in one dashboard. Best experience for real-time chess. |
| **Strictly \$0/Month Stack:** Vercel/Cloudflare Pages + **Neon** (Postgres) + **Upstash** (Redis) + **Render** (Free Docker Web Service) | \$0/mo | Render free web services spin down after 15 min idle (~30–50s cold start on first request). Great for demos/portfolio sharing before moving to a VPS. |

---

## 2. Step-by-Step: Deploy Backend on Railway

1. **Create a Railway Project** and push `chess_game_backend` to GitHub.
2. **Add Databases** inside the same Railway project:
   - Click **+ New → Database → PostgreSQL**
   - Click **+ New → Database → Redis**
3. **Add Backend Service:**
   - Click **+ New → GitHub Repo → `chess_master`**
   - Under **Settings → Source → Root Directory**, set **`chess_game_backend`** (monorepo root).
   - Railway automatically detects `chess_game_backend/railway.toml` and builds `Dockerfile` (with Stockfish 17.1 + healthcheck `/health`).
4. **Configure Backend Environment Variables** (Railway Service → Variables):

```env
ENVIRONMENT=production
DEBUG=false
SECRET_KEY=<generate with: python3 -c "import secrets; print(secrets.token_urlsafe(48))">
CORS_ORIGINS=https://your-chess-app.vercel.app
STOCKFISH_PATH=/usr/games/stockfish
REDIS_URL=${{Redis.REDIS_URL}}
```

> **Important PostgreSQL Driver Prefix:** Railway's default `${{Postgres.DATABASE_URL}}` starts with `postgresql://`. SQLAlchemy async requires `postgresql+asyncpg://`. Set:
> ```env
> DATABASE_URL=postgresql+asyncpg://${{Postgres.PGUSER}}:${{Postgres.PGPASSWORD}}@${{Postgres.PGHOST}}:${{Postgres.PGPORT}}/${{Postgres.PGDATABASE}}
> ```

5. **Generate Public Domain** under Railway Service → Settings → Networking (e.g., `https://chess-api.up.railway.app`).
6. **Verify Deployment:**
   ```bash
   curl https://chess-api.up.railway.app/health
   curl https://chess-api.up.railway.app/ready
   ```
   Both should return `200 OK` (the container entrypoint runs `alembic upgrade head` automatically on startup).

---

## 3. Step-by-Step: Deploy Frontend on Vercel

1. Go to **Vercel → Add New Project** and import `chess_master`.
2. Set **Root Directory** to **`chess_frontend`** (monorepo root). Vercel automatically detects `chess_frontend/vercel.json` (`pnpm install --frozen-lockfile`, `pnpm build`, output `dist`, SPA rewrites).
3. Add **Environment Variables** in Vercel Project Settings:

```env
VITE_API_URL=https://chess-api.up.railway.app
VITE_SOCKET_URL=https://chess-api.up.railway.app
```

4. Click **Deploy**.
5. Once Vercel assigns your production URL (e.g., `https://chess-master.vercel.app`), update `CORS_ORIGINS` on Railway to match that exact origin (no trailing slash, no `*`), then redeploy the backend if needed.

### Alternative: Cloudflare Pages (Frontend)
- Import `chess_frontend`, set Build Command `pnpm build`, Output Directory `dist`, and add `VITE_API_URL` + `VITE_SOCKET_URL`.
- `chess_frontend/public/_redirects` (`/* /index.html 200`) automatically handles SPA deep links.

---

## 4. Production Smoke Test Checklist

- [ ] `GET /ready` returns `{"status":"ready","checks":{"database":"ok","redis":"ok"}}`.
- [ ] Open `https://<frontend>` → click **10+0 Casual** or **Stockfish** → guest session created, WebSocket connects cleanly over `wss://` (check DevTools Network → WS).
- [ ] Play moves against Stockfish → verify AI replies within `< 1s` and game over persists to Match History.
- [ ] Direct browser refresh on `/game/replay/<id>` loads cleanly (no 404).
- [ ] Verify `CORS_ORIGINS` rejects unauthorized domains and `DEBUG=false`.
