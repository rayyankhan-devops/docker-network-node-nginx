const fetchBtn = document.getElementById("fetch-btn");
const connectionBadge = document.getElementById("connection-badge");
const connectionBadgeText = document.getElementById("connection-badge-text");
const statusBox = document.getElementById("status-box");
const statusTitle = document.getElementById("status-title");
const statusMessage = document.getElementById("status-message");
const requestMeta = document.getElementById("request-meta");
const responseStatusTag = document.getElementById("response-status-tag");
const parsedFields = document.getElementById("parsed-fields");
const jsonOutput = document.getElementById("json-output");

const noteForm = document.getElementById("note-form");
const noteInput = document.getElementById("note-input");
const saveNoteBtn = document.getElementById("save-note-btn");
const refreshNotesBtn = document.getElementById("refresh-notes-btn");
const clearNotesBtn = document.getElementById("clear-notes-btn");
const notesCountTag = document.getElementById("notes-count-tag");
const notesStatus = document.getElementById("notes-status");
const notesList = document.getElementById("notes-list");

document.getElementById("frontend-origin").textContent = window.location.origin;
document.getElementById("page-loaded-at").textContent = new Date().toLocaleTimeString();

function setConnectionState(state, badgeLabel, title, message, tagLabel) {
    connectionBadge.className = `status-pill status-${state}`;
    connectionBadgeText.textContent = badgeLabel;

    statusBox.className = `status-box status-box-${state}`;
    statusTitle.textContent = title;
    statusMessage.textContent = message;

    const tagClass =
        state === "success" ? "tag-success" : state === "error" ? "tag-error" : "tag-neutral";
    responseStatusTag.className = `tag ${tagClass}`;
    responseStatusTag.textContent = tagLabel;
}

function renderParsedFields(data) {
    const db = data.database || {};
    document.getElementById("resp-hostname").textContent = data.containerHostname || "—";
    document.getElementById("resp-node").textContent = data.nodeVersion || "—";
    document.getElementById("resp-db-status").textContent = db.connected
        ? "Connected"
        : `Disconnected (${db.error || "unreachable"})`;
    document.getElementById("resp-db-host").textContent = db.host || "—";
    document.getElementById("resp-db-version").textContent = db.mysqlVersion || "—";
    document.getElementById("resp-note-count").textContent =
        typeof db.noteCount === "number" ? String(db.noteCount) : "—";
    parsedFields.hidden = false;
}

function renderNotes(notes) {
    notesList.innerHTML = "";
    notesCountTag.textContent = `${notes.length} note${notes.length === 1 ? "" : "s"}`;

    if (notes.length === 0) {
        const empty = document.createElement("li");
        empty.className = "note-item";
        empty.textContent = "No notes stored in MySQL yet.";
        notesList.appendChild(empty);
        return;
    }

    for (const note of notes) {
        const li = document.createElement("li");
        li.className = "note-item";

        const text = document.createElement("span");
        text.textContent = `#${note.id}: ${note.message}`;

        const meta = document.createElement("span");
        meta.className = "note-meta";
        meta.textContent = new Date(note.created_at).toLocaleString();

        li.appendChild(text);
        li.appendChild(meta);
        notesList.appendChild(li);
    }
}

async function loadNotes() {
    try {
        const response = await fetch("/api/notes", {
            headers: { Accept: "application/json" },
            cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) {
            notesCountTag.className = "tag tag-error";
            notesCountTag.textContent = "DB Offline";
            notesStatus.textContent = `Could not load notes: ${data.error || response.status}`;
            notesList.innerHTML = "";
            return;
        }
        notesCountTag.className = "tag tag-success";
        notesStatus.textContent =
            "Loaded directly from MySQL. Delete & recreate the mysql container, then click Refresh to verify persistence.";
        renderNotes(data.notes || []);
    } catch (err) {
        notesCountTag.className = "tag tag-error";
        notesCountTag.textContent = "Error";
        notesStatus.textContent = `Failed to reach backend: ${err.message}`;
    }
}

async function fetchBackendData() {
    const startedAt = performance.now();
    fetchBtn.disabled = true;
    fetchBtn.textContent = "Checking...";
    requestMeta.textContent = "Requesting /api/info...";
    parsedFields.hidden = true;

    setConnectionState(
        "loading",
        "Connecting...",
        "Checking 3-Tier Stack",
        "Nginx -> Node.js (backend:3000) -> MySQL (mysql:3306)...",
        "Loading"
    );

    try {
        const response = await fetch("/api/info", {
            headers: { Accept: "application/json" },
            cache: "no-store",
        });

        const elapsedMs = Math.round(performance.now() - startedAt);
        requestMeta.textContent = `HTTP ${response.status} (${elapsedMs} ms)`;

        const rawText = await response.text();
        let data = null;
        try {
            data = JSON.parse(rawText);
        } catch {
            data = null;
        }

        if (!response.ok) {
            setConnectionState(
                "error",
                `Error (${response.status})`,
                "Backend Unreachable",
                `Nginx returned HTTP ${response.status}. Check that frontend and backend share a bridge network.`,
                `HTTP ${response.status}`
            );
            jsonOutput.textContent = JSON.stringify(
                { error: true, status: response.status, statusText: response.statusText },
                null,
                2
            );
            return;
        }

        const dbConnected = Boolean(data?.database?.connected);
        setConnectionState(
            dbConnected ? "success" : "error",
            dbConnected ? "All 3 Tiers Connected" : "Backend Up / DB Offline",
            dbConnected ? "3-Tier Stack Healthy" : "MySQL Unreachable From Backend",
            data?.message || "Received response from backend.",
            dbConnected ? "HTTP 200 OK" : "DB Offline"
        );

        if (data) {
            renderParsedFields(data);
            jsonOutput.textContent = JSON.stringify(data, null, 2);
        } else {
            jsonOutput.textContent = rawText;
        }

        await loadNotes();
    } catch (err) {
        const elapsedMs = Math.round(performance.now() - startedAt);
        requestMeta.textContent = `Network Error (${elapsedMs} ms)`;
        setConnectionState(
            "error",
            "Request Failed",
            "Network Request Failed",
            err.message || "Could not complete the request to /api/info.",
            "Failed"
        );
    } finally {
        fetchBtn.disabled = false;
        fetchBtn.textContent = "Check Stack Status";
    }
}

noteForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = noteInput.value.trim();
    if (!message) return;

    saveNoteBtn.disabled = true;
    try {
        const response = await fetch("/api/notes", {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ message }),
        });
        const data = await response.json();
        if (!response.ok) {
            notesStatus.textContent = `Save failed: ${data.error || response.status}`;
            return;
        }
        noteInput.value = "";
        await fetchBackendData();
    } catch (err) {
        notesStatus.textContent = `Save failed: ${err.message}`;
    } finally {
        saveNoteBtn.disabled = false;
    }
});

refreshNotesBtn.addEventListener("click", fetchBackendData);

clearNotesBtn.addEventListener("click", async () => {
    clearNotesBtn.disabled = true;
    try {
        await fetch("/api/notes", { method: "DELETE" });
        await fetchBackendData();
    } finally {
        clearNotesBtn.disabled = false;
    }
});

fetchBtn.addEventListener("click", fetchBackendData);
fetchBackendData();
