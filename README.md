# Docker Networking Demo (2-Tier Nginx + Node.js) — Rasa CloudOps

A beginner-friendly, hands-on demonstration of **Docker container networking** using two independent containers:

- **Frontend (`frontend`)**: Nginx Alpine serving a static dashboard and reverse-proxying `/api/` requests to `http://backend:3000`.
- **Backend (`backend`)**: Node.js + Express REST API listening on `0.0.0.0:3000` (never exposed directly to the host).

---

## Architecture Overview

```text
Browser (Host)
   │
   │  http://localhost:8080
   ▼
┌────────────────────────────┐
│  frontend (Nginx Alpine)   │  Port 80 published as 8080:80
│  Static UI + /api/ Proxy   │
└─────────────┬──────────────┘
              │  http://backend:3000 (via Docker DNS 127.0.0.11)
              ▼
┌────────────────────────────┐
│  backend (Node.js Express) │  Port 3000 (internal only, NOT published)
│  GET /, /health, /api/info │
└────────────────────────────┘
```

### Why `nginx.conf` uses `resolver 127.0.0.11` and a variable

By default, if `proxy_pass http://backend:3000;` is written statically, Nginx tries to resolve `backend` **at startup** and refuses to start if `backend` is not reachable yet.  
By configuring:

```nginx
resolver 127.0.0.11 valid=5s ipv6=off;
set $backend_upstream http://backend:3000;
proxy_pass $backend_upstream;
```

1. Nginx starts cleanly even when `frontend` and `backend` are on **separate networks**.
2. Each request resolves `backend` dynamically through Docker's embedded DNS server (`127.0.0.11`).
3. Once both containers are connected to the same custom bridge network, requests immediately start succeeding without restarting Nginx.

---

## Project Structure

```text
docker-networking-demo/
├── frontend/
│   ├── Dockerfile
│   ├── nginx.conf
│   └── site/
│       ├── index.html
│       ├── style.css
│       └── script.js
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   └── server.js
└── README.md
```

---

## Step-by-Step Networking Demonstration

Run all commands from inside the `docker-networking-demo/` directory:

```bash
cd docker-networking-demo
```

### PHASE 1 — BUILD (Build Images Separately)

Build the frontend and backend Docker images independently:

```bash
# 1. Build the frontend (Nginx) image
docker build -t rasa-demo-frontend ./frontend

# 2. Build the backend (Node.js) image
docker build -t rasa-demo-backend ./backend
```

Verify both images exist:

```bash
docker images | grep rasa-demo
```

---

### PHASE 2 — ISOLATED NETWORKS (Demonstrate Communication Failure)

Create two **separate** custom bridge networks so the containers cannot see each other:

```bash
docker network create frontend-net
docker network create backend-net
```

Start each container on its own isolated network (notice the backend does **not** publish `-p 3000:3000` to the host):

```bash
# Run backend on backend-net only (no host port exposed)
docker run -d --name backend --network backend-net rasa-demo-backend

# Run frontend on frontend-net only (expose port 80 on host port 8080)
docker run -d --name frontend --network frontend-net -p 8080:80 rasa-demo-frontend
```

Verify the network isolation:

```bash
docker network inspect frontend-net --format '{{range .Containers}}{{.Name}} {{end}}'
docker network inspect backend-net --format '{{range .Containers}}{{.Name}} {{end}}'
```

Now test the application:

1. Open **http://localhost:8080** in your browser.
2. Click **Fetch Backend Data**.
3. **Expected result**: The UI displays **Backend Unreachable (`502 Bad Gateway`)** because `frontend` is on `frontend-net` and Docker DNS (`127.0.0.11`) cannot resolve `backend` on `backend-net`.

You can also verify from the terminal:

```bash
curl -i http://localhost:8080/api/info
# Returns HTTP/1.1 502 Bad Gateway
```

---

### PHASE 3 — SHARED CUSTOM BRIDGE NETWORK (Demonstrate Success)

Create a shared custom bridge network and attach **both** containers to it without restarting them:

```bash
# 1. Create a shared custom bridge network
docker network create app-net

# 2. Connect both containers to the shared network
docker network connect app-net backend
docker network connect app-net frontend
```

Inspect `app-net` to confirm both containers are now attached:

```bash
docker network inspect app-net --format '{{range .Containers}}{{.Name}} ({{.IPv4Address}})  {{end}}'
```

Now return to **http://localhost:8080** and click **Fetch Backend Data** again (wait ~5 seconds if you just clicked it so Nginx's 5s DNS cache refreshes):

- **Expected result**: Status turns green (**Connected**), and the backend JSON response card displays live data from `backend:3000`:
  - `application`: `"Docker Networking Demo"`
  - `service`: `"backend-api"`
  - `runtime`: `"Node.js"`
  - `nodeVersion`
  - `containerHostname`
  - `timestamp`
  - `message`

You can also verify from the terminal:

```bash
curl -s http://localhost:8080/api/info
```

And check the backend container logs to see the proxied request arriving:

```bash
docker logs backend
```

---

### PHASE 4 — CLEANUP

Remove the demo containers and networks when finished:

```bash
docker rm -f frontend backend
docker network rm frontend-net backend-net app-net
```
