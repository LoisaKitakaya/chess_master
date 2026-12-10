# Self-Hosted VPS Deployment Guide — k3s + Traefik + cert-manager

When you are ready to move off managed PaaS onto a single VPS (e.g., Hetzner CX22 / DigitalOcean / Contabo with 2 vCPU, 4 GB RAM, Ubuntu 24.04), both `chess_game_backend` and `chess_frontend` already ship production multi-stage non-root `Dockerfile`s that deploy cleanly into **k3s + Traefik** with automatic Let's Encrypt HTTPS.

---

## 1. Architecture on the VPS

```mermaid
flowchart LR
    INET["Internet (HTTPS / WSS :443)"]
    TR["Traefik Ingress Controller (k3s built-in + Let's Encrypt TLS)"]
    FE["Deployment: chess-frontend (Nginx :8080, non-root)"]
    BE["Deployment: chess-backend (FastAPI + Socket.IO + Stockfish :8000, non-root)"]
    PG["StatefulSet: postgres (PVC 10Gi)"]
    RD["Deployment: redis (ClusterIP :6379)"]

    INET --> TR
    TR -->|"chess.yourdomain.com"| FE
    TR -->|"api.chess.yourdomain.com (REST + WSS)"| BE
    BE --> PG
    BE --> RD
```

---

## 2. VPS Prerequisites & k3s Setup

### 2.1 Firewall & k3s Installation
```bash
# Open SSH, HTTP (ACME challenge + redirect), and HTTPS
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable

# Install k3s (includes Traefik Ingress Controller by default)
curl -sfL https://get.k3s.io | sh -
sudo kubectl get nodes
```

### 2.2 Install cert-manager for Automatic Let's Encrypt TLS
```bash
kubectl apply -f https://github.com/cert-manager/cert-manager/releases/latest/download/cert-manager.yaml
kubectl -n cert-manager rollout status deploy/cert-manager-webhook
```

Create a `ClusterIssuer` (`cluster-issuer.yaml`):
```yaml
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt-prod
spec:
  acme:
    email: you@yourdomain.com
    server: https://acme-v02.api.letsencrypt.org/directory
    privateKeySecretRef:
      name: letsencrypt-prod-key
    solvers:
      - http01:
          ingress:
            class: traefik
```

### 2.3 Point DNS Records to Your VPS IP
- `A` record: `chess.yourdomain.com` → `<VPS_PUBLIC_IP>`
- `A` record: `api.chess.yourdomain.com` → `<VPS_PUBLIC_IP>`

---

## 3. Build & Push Container Images (GHCR Example)

```bash
# Backend image (includes Stockfish 17.1)
docker build --target runtime \
  -t ghcr.io/<your-user>/chess-backend:latest \
  ./chess_game_backend
docker push ghcr.io/<your-user>/chess-backend:latest

# Frontend image (bake production API/Socket URLs at build time)
docker build \
  --build-arg VITE_API_URL=https://api.chess.yourdomain.com \
  --build-arg VITE_SOCKET_URL=https://api.chess.yourdomain.com \
  -t ghcr.io/<your-user>/chess-frontend:latest \
  ./chess_frontend
docker push ghcr.io/<your-user>/chess-frontend:latest
```

---

## 4. Kubernetes Manifests (`k8s/`)

### 4.1 Namespace & Secrets (`00-namespace-secrets.yaml`)
```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: chess-master
---
apiVersion: v1
kind: Secret
metadata:
  name: chess-secrets
  namespace: chess-master
type: Opaque
stringData:
  POSTGRES_USER: "chess"
  POSTGRES_PASSWORD: "CHANGE_ME_STRONG_DB_PASSWORD"
  POSTGRES_DB: "chess_master"
  SECRET_KEY: "CHANGE_ME_48_CHAR_RANDOM_JWT_SECRET"
  DATABASE_URL: "postgresql+asyncpg://chess:CHANGE_ME_STRONG_DB_PASSWORD@postgres:5432/chess_master"
  REDIS_URL: "redis://redis:6379/0"
```

### 4.2 PostgreSQL StatefulSet & Redis (`10-data-stores.yaml`)
```yaml
apiVersion: v1
kind: Service
metadata:
  name: postgres
  namespace: chess-master
spec:
  clusterIP: None
  selector:
    app: postgres
  ports:
    - port: 5432
      targetPort: 5432
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: postgres
  namespace: chess-master
spec:
  serviceName: postgres
  replicas: 1
  selector:
    matchLabels:
      app: postgres
  template:
    metadata:
      labels:
        app: postgres
    spec:
      containers:
        - name: postgres
          image: postgres:16-alpine
          ports:
            - containerPort: 5432
          envFrom:
            - secretRef:
                name: chess-secrets
          volumeMounts:
            - name: pgdata
              mountPath: /var/lib/postgresql/data
          readinessProbe:
            exec:
              command: ["sh", "-c", "pg_isready -U $POSTGRES_USER -d $POSTGRES_DB"]
            initialDelaySeconds: 10
            periodSeconds: 10
  volumeClaimTemplates:
    - metadata:
        name: pgdata
      spec:
        accessModes: ["ReadWriteOnce"]
        resources:
          requests:
            storage: 10Gi
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: redis
  namespace: chess-master
spec:
  replicas: 1
  selector:
    matchLabels:
      app: redis
  template:
    metadata:
      labels:
        app: redis
    spec:
      containers:
        - name: redis
          image: redis:7-alpine
          args: ["redis-server", "--appendonly", "yes", "--maxmemory", "256mb", "--maxmemory-policy", "allkeys-lru"]
          ports:
            - containerPort: 6379
          readinessProbe:
            exec:
              command: ["redis-cli", "ping"]
            initialDelaySeconds: 5
            periodSeconds: 10
---
apiVersion: v1
kind: Service
metadata:
  name: redis
  namespace: chess-master
spec:
  selector:
    app: redis
  ports:
    - port: 6379
      targetPort: 6379
```

### 4.3 Backend & Frontend Deployments (`20-apps.yaml`)
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: chess-backend
  namespace: chess-master
spec:
  replicas: 1
  selector:
    matchLabels:
      app: chess-backend
  template:
    metadata:
      labels:
        app: chess-backend
    spec:
      containers:
        - name: backend
          image: ghcr.io/<your-user>/chess-backend:latest
          ports:
            - containerPort: 8000
          env:
            - name: ENVIRONMENT
              value: "production"
            - name: DEBUG
              value: "false"
            - name: CORS_ORIGINS
              value: "https://chess.yourdomain.com"
            - name: STOCKFISH_PATH
              value: "/usr/games/stockfish"
          envFrom:
            - secretRef:
                name: chess-secrets
          resources:
            requests:
              cpu: "250m"
              memory: "256Mi"
            limits:
              cpu: "1500m"
              memory: "1Gi"
          livenessProbe:
            httpGet:
              path: /health
              port: 8000
            initialDelaySeconds: 15
            periodSeconds: 20
          readinessProbe:
            httpGet:
              path: /ready
              port: 8000
            initialDelaySeconds: 10
            periodSeconds: 10
---
apiVersion: v1
kind: Service
metadata:
  name: chess-backend
  namespace: chess-master
spec:
  selector:
    app: chess-backend
  ports:
    - name: http
      port: 8000
      targetPort: 8000
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: chess-frontend
  namespace: chess-master
spec:
  replicas: 2
  selector:
    matchLabels:
      app: chess-frontend
  template:
    metadata:
      labels:
        app: chess-frontend
    spec:
      containers:
        - name: frontend
          image: ghcr.io/<your-user>/chess-frontend:latest
          ports:
            - containerPort: 8080
          resources:
            requests:
              cpu: "50m"
              memory: "64Mi"
            limits:
              cpu: "250m"
              memory: "128Mi"
          livenessProbe:
            httpGet:
              path: /healthz
              port: 8080
            initialDelaySeconds: 5
            periodSeconds: 20
          readinessProbe:
            httpGet:
              path: /healthz
              port: 8080
            initialDelaySeconds: 3
            periodSeconds: 10
---
apiVersion: v1
kind: Service
metadata:
  name: chess-frontend
  namespace: chess-master
spec:
  selector:
    app: chess-frontend
  ports:
    - name: http
      port: 8080
      targetPort: 8080
```

### 4.4 Traefik Ingress + Sticky Sessions for Socket.IO (`30-ingress.yaml`)

Traefik supports WebSockets (`wss://`) out of the box. When scaling `chess-backend` beyond `replicas: 1`, enable cookie sticky sessions on the Traefik `Service` or `IngressRoute` so Engine.IO polling fallbacks hit the same pod while `AsyncRedisManager` synchronizes room broadcasts across pods:

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: chess-frontend-ingress
  namespace: chess-master
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-prod
    traefik.ingress.kubernetes.io/router.entrypoints: websecure
    traefik.ingress.kubernetes.io/router.tls: "true"
spec:
  ingressClassName: traefik
  tls:
    - hosts:
        - chess.yourdomain.com
      secretName: chess-frontend-tls
  rules:
    - host: chess.yourdomain.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: chess-frontend
                port:
                  number: 8080
---
apiVersion: traefik.io/v1alpha1
kind: IngressRoute
metadata:
  name: chess-backend-route
  namespace: chess-master
spec:
  entryPoints:
    - websecure
  routes:
    - match: Host(`api.chess.yourdomain.com`)
      kind: Rule
      services:
        - name: chess-backend
          port: 8000
          sticky:
            cookie:
              name: chess_sio_sticky
              httpOnly: true
              secure: true
              sameSite: none
  tls:
    secretName: chess-backend-tls
---
apiVersion: cert-manager.io/v1
kind: Certificate
metadata:
  name: chess-backend-cert
  namespace: chess-master
spec:
  secretName: chess-backend-tls
  issuerRef:
    name: letsencrypt-prod
    kind: ClusterIssuer
  dnsNames:
    - api.chess.yourdomain.com
```

---

## 5. Operations, Backups & Scaling Tips

- **Apply manifests:** `kubectl apply -f k8s/`
- **Verify pods & TLS:** `kubectl -n chess-master get pods,svc,ingress,certificate`
- **Database Backups:** Schedule a daily Kubernetes `CronJob` running `pg_dump` encrypted to S3/Backblaze B2/Cloudflare R2.
- **Stockfish CPU Budget:** Keep `limits.cpu` at `1500m`+ per backend pod (our `StockfishEnginePool` caps concurrent UCI searches at `2` workers with `Threads=1`, so Stockfish stays predictable and never starves Traefik or Postgres).
- **Zero-Downtime Deploys:** Run `alembic upgrade head` in a pre-deploy Kubernetes `Job` once you scale `chess-backend` to `replicas >= 2`.
