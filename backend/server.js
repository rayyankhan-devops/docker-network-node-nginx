const os = require("os");
const express = require("express");
const mysql = require("mysql2/promise");

const app = express();
const PORT = 3000;
const HOST = "0.0.0.0";

const DB_CONFIG = {
  host: process.env.DB_HOST || "mysql",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "demo",
  password: process.env.DB_PASSWORD || "demo123",
  database: process.env.DB_NAME || "demo_db",
  allowPublicKeyRetrieval: true,
  connectTimeout: 3000,
  waitForConnections: true,
  connectionLimit: 5,
};

const pool = mysql.createPool(DB_CONFIG);

app.use(express.json());

// Request logger so live traffic is visible via `docker logs backend`
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
  next();
});

async function ensureNotesTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS notes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      message VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

async function getDatabaseStatus() {
  try {
    await ensureNotesTable();
    const [[versionRow]] = await pool.query("SELECT VERSION() AS version");
    const [[countRow]] = await pool.query("SELECT COUNT(*) AS count FROM notes");
    return {
      connected: true,
      host: DB_CONFIG.host,
      database: DB_CONFIG.database,
      mysqlVersion: versionRow.version,
      noteCount: countRow.count,
    };
  } catch (err) {
    return {
      connected: false,
      host: DB_CONFIG.host,
      database: DB_CONFIG.database,
      error: err.code || err.message,
    };
  }
}

app.get("/", (req, res) => {
  res.json({
    message: "Welcome to the 3-Tier Docker Networking & Storage Demo Backend API!",
    endpoints: [
      "GET /",
      "GET /health",
      "GET /api/info",
      "GET /api/notes",
      "POST /api/notes",
      "DELETE /api/notes",
    ],
  });
});

app.get("/health", async (req, res) => {
  const database = await getDatabaseStatus();
  res.json({
    status: "healthy",
    service: "backend-api",
    uptimeSeconds: Math.round(process.uptime()),
    databaseConnected: database.connected,
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/info", async (req, res) => {
  const database = await getDatabaseStatus();
  res.json({
    application: "3-Tier Docker Networking & Storage Demo",
    service: "backend-api",
    runtime: "Node.js",
    nodeVersion: process.version,
    containerHostname: os.hostname(),
    timestamp: new Date().toISOString(),
    database,
    message: database.connected
      ? "Connected to Node.js backend AND MySQL database!"
      : "Connected to Node.js backend, but MySQL is not reachable yet.",
  });
});

app.get("/api/notes", async (req, res) => {
  try {
    await ensureNotesTable();
    const [rows] = await pool.query(
      "SELECT id, message, created_at FROM notes ORDER BY id DESC LIMIT 50"
    );
    res.json({ notes: rows });
  } catch (err) {
    res.status(503).json({
      error: "Database unreachable",
      details: err.code || err.message,
      host: DB_CONFIG.host,
    });
  }
});

app.post("/api/notes", async (req, res) => {
  const rawMessage = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!rawMessage) {
    return res.status(400).json({ error: "Note message is required." });
  }
  const message = rawMessage.slice(0, 255);

  try {
    await ensureNotesTable();
    const [result] = await pool.query("INSERT INTO notes (message) VALUES (?)", [message]);
    const [[created]] = await pool.query(
      "SELECT id, message, created_at FROM notes WHERE id = ?",
      [result.insertId]
    );
    res.status(201).json(created);
  } catch (err) {
    res.status(503).json({
      error: "Database unreachable",
      details: err.code || err.message,
      host: DB_CONFIG.host,
    });
  }
});

app.delete("/api/notes", async (req, res) => {
  try {
    await ensureNotesTable();
    const [result] = await pool.query("DELETE FROM notes");
    res.json({ deleted: result.affectedRows });
  } catch (err) {
    res.status(503).json({
      error: "Database unreachable",
      details: err.code || err.message,
      host: DB_CONFIG.host,
    });
  }
});

const server = app.listen(PORT, HOST, () => {
  console.log(`Backend API listening on http://${HOST}:${PORT}`);
});

function shutdown() {
  server.close(() => process.exit(0));
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
