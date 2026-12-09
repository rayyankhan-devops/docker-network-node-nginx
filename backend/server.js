const os = require("os");
const express = require("express");

const app = express();
const PORT = 3000;
const HOST = "0.0.0.0";

// Simple request logger so viewers can observe live traffic in `docker logs backend`
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
  next();
});

app.get("/", (req, res) => {
  res.json({
    message: "Welcome to the Rasa CloudOps Docker Networking Demo Backend API!",
    endpoints: ["GET /", "GET /health", "GET /api/info"],
  });
});

app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    service: "backend-api",
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/info", (req, res) => {
  res.json({
    application: "Docker Networking Demo",
    service: "backend-api",
    runtime: "Node.js",
    nodeVersion: process.version,
    containerHostname: os.hostname(),
    timestamp: new Date().toISOString(),
    message: "Successfully communicated with the Node.js backend via Docker networking!",
  });
});

app.listen(PORT, HOST, () => {
  console.log(`Backend API listening on http://${HOST}:${PORT}`);
});
