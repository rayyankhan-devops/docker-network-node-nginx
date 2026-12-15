# 3-Tier Docker Storage & Networking Demo (Nginx + Node.js + MySQL)

A hands-on tutorial project showing **Docker Storage** (ephemeral container layer, named volumes, bind mounts) and **Docker Bridge Networking** (3-tier isolation + Docker Compose).

---

## Architecture

```text
Browser (Host :8080)
   │
   ▼  [frontend-net (bridge)]
┌──────────────────────────┐
│ frontend (Nginx Alpine)  │  Port 8080:80
└────────────┬─────────────┘
             │  http://backend:3000
             ▼
┌──────────────────────────┐
│ backend (Node.js + API)  │  Port 3000 (internal)
└────────────┬─────────────┘
             │  [backend-net (bridge)]
             ▼  mysql:3306
┌──────────────────────────┐
│ mysql (MySQL 8.0)        │  /var/lib/mysql ──► Volume: mysql_data
└──────────────────────────┘
```

- **Frontend (`frontend/`)**: Nginx serving static dashboard + `/api/` reverse proxy.
- **Backend (`backend/`)**: Node.js + Express REST API (`/api/info`, `/api/notes`).
- **Database (`mysql/`)**: Separate MySQL 8.0 Dockerfile + `init.sql` schema & seed row.

---

## What Is Docker Storage?

By default, every container has a **writable layer** on top of its read-only image layers:
- When you **delete** a container (`docker rm -f mysql`), that writable layer is **deleted permanently** — your database data disappears.

Docker gives you 3 storage types to keep or share data outside that container layer:

1. **Named Volumes (`-v mysql_data:/var/lib/mysql`)** — *Best for databases*
   - Managed by Docker (`/var/lib/docker/volumes/...`).
   - Survives container deletion (`docker rm -f mysql` or `docker compose down`).
   - Easy to back up, inspect (`docker volume inspect`), and share between containers.

2. **Bind Mounts (`-v $(pwd)/frontend/site:/usr/share/nginx/html:ro`)** — *Best for local code/configs*
   - Maps a specific host folder or file directly into the container.
   - Edits on your Mac/PC appear immediately inside the running container without rebuilding.

3. **tmpfs Mounts (`--tmpfs /tmp`)** — *In-memory only (Linux)*
   - Stored in RAM; never written to disk; disappears when the container stops.

---

## Option 1 — Run One-by-One with Docker CLI (Tutorial Flow)

### Step 1: Build All 3 Images
```bash
docker build -t demo-mysql:v1 ./mysql
docker build -t demo-backend:v1 ./backend
docker build -t demo-frontend:v1 ./frontend
```

### Step 2: Create 2 Isolated Bridge Networks
```bash
docker network create --driver bridge frontend-net
docker network create --driver bridge backend-net
```

### Step 3: Storage FAILURE Demo (MySQL WITHOUT a Volume)
```bash
# Run MySQL WITHOUT -v (uses ephemeral container layer)
docker run -d --name mysql --network backend-net demo-mysql:v1

# Run Backend on backend-net, then attach to frontend-net
docker run -d --name backend --network backend-net demo-backend:v1
docker network connect frontend-net backend

# Run Frontend on frontend-net
docker run -d --name frontend --network frontend-net -p 8080:80 demo-frontend:v1
```
1. Open **http://localhost:8080** and save a note (e.g., `"No volume test"`).
2. Delete & recreate `mysql`:
   ```bash
   docker rm -f mysql
   docker run -d --name mysql --network backend-net demo-mysql:v1
   ```
3. Wait ~15s and click **Refresh** in the UI — **your note is GONE!**

### Step 4: Storage PERSISTENCE Demo (MySQL WITH a Named Volume)
```bash
docker rm -f mysql
docker volume create mysql_data
docker volume ls

docker run -d \
  --name mysql \
  --network backend-net \
  -v mysql_data:/var/lib/mysql \
  demo-mysql:v1
```
1. Open **http://localhost:8080** and save a note (e.g., `"Saved in mysql_data"`).
2. Delete & recreate `mysql` using the **same volume**:
   ```bash
   docker rm -f mysql
   docker run -d \
     --name mysql \
     --network backend-net \
     -v mysql_data:/var/lib/mysql \
     demo-mysql:v1
   ```
3. Wait ~15s and click **Refresh** — **your note is STILL THERE!**

### Step 5: Inspect Storage & Verify 3-Tier Network Isolation
```bash
# Inspect the volume
docker volume inspect mysql_data

# Frontend CANNOT reach MySQL directly (only backend-net has mysql)
docker exec frontend sh -c "nc -zv mysql 3306 || echo Blocked by network isolation"

# Backend CAN reach MySQL on backend-net
docker exec backend sh -c "nc -zv mysql 3306"
```

### Step 6: Bind Mount Demo (Live Frontend Edit Without Rebuild)
```bash
docker rm -f frontend
docker run -d \
  --name frontend \
  --network frontend-net \
  -p 8080:80 \
  -v "$(pwd)/frontend/site:/usr/share/nginx/html:ro" \
  demo-frontend:v1
```
Edit `frontend/site/index.html` locally and refresh **http://localhost:8080** — changes appear immediately.

### Step 7: Cleanup CLI Demo
```bash
docker rm -f frontend backend mysql
docker network rm frontend-net backend-net
docker volume rm mysql_data
```

---

## Option 2 — Run Everything with Docker Compose

Start all 3 tiers, both bridge networks, and the persistent volume in one command:

```bash
docker compose up -d --build
docker compose ps
```

Open **http://localhost:8080**, add notes, then test persistence with Compose:

```bash
# Stops & removes containers + networks, KEEPS mysql_data volume:
docker compose down

# Recreates everything — your notes are still there:
docker compose up -d

# Removes containers, networks, AND deletes mysql_data volume:
docker compose down -v
```

