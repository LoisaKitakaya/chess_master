# Frontend Testing, Containerization & Deployment

## 1. Automated Verification

Run all checks from `chess_frontend/`:

```bash
pnpm typecheck   # TypeScript 5.7 strict mode (0 errors)
pnpm test        # Vitest + jsdom unit tests
pnpm build       # Vite production build with route code-splitting
```

### Unit Test Suites (`src/lib/__tests__/`)
- `string_methods.test.ts` — Null-safe string utilities, avatar URL query-injection encoding, time-control formatting.
- `http.test.ts` — Dynamic Bearer token injection, unauthenticated guard rejection, `401` auto-logout, and FastAPI error parsing.
- `sounds.test.ts` — SAN-to-sound classification (check/mate/castle/capture/move).
- `markdown.test.ts` — Heading slug generation, `rel="noopener noreferrer"`, and DOMPurify XSS payload stripping.

---

## 2. Production Docker Image (`Dockerfile` + `nginx.conf`)

Build and run the containerized SPA locally:

```bash
docker build \
  --build-arg VITE_API_URL=http://localhost:8000 \
  --build-arg VITE_SOCKET_URL=http://localhost:8000 \
  -t chess-frontend:local \
  ./chess_frontend

docker run --rm -p 3000:8080 chess-frontend:local
```

Key container properties:
- **Multi-stage:** `node:24-alpine` builds static assets; final image is `nginxinc/nginx-unprivileged:1.27-alpine` (~45 MB, non-root UID `101`, listening on port `8080`).
- **SPA Routing:** `try_files $uri $uri/ /index.html` ensures direct visits or refreshes on `/game/pvp/:id` and `/game/replay/:id` never return 404.
- **Caching:** `/assets/*` served with `Cache-Control: public, max-age=31536000, immutable`; `index.html` served with `no-cache`.
- **Healthcheck:** `GET /healthz` returns `200 ok` for Docker and Kubernetes liveness/readiness probes.

---

## 3. Static CDN Hosting (Vercel / Cloudflare Pages)

- **Vercel:** Configured via `vercel.json` (SPA rewrites + security headers). Set `VITE_API_URL` and `VITE_SOCKET_URL` in Project Settings → Environment Variables pointing to your HTTPS backend domain.
- **Cloudflare Pages:** Uses `public/_redirects` (`/* /index.html 200`), build command `pnpm build`, output directory `dist`.

See the parent repository deployment guides (`../../docs/deployment-railway-vercel.md` and `../../docs/deployment-vps-k3s-traefik.md`) for full end-to-end deployment instructions.
