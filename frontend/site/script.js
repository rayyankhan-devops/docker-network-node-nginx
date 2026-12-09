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
    document.getElementById("resp-app").textContent = data.application || "—";
    document.getElementById("resp-service").textContent = data.service || "—";
    document.getElementById("resp-runtime").textContent = data.runtime || "—";
    document.getElementById("resp-node").textContent = data.nodeVersion || "—";
    document.getElementById("resp-hostname").textContent = data.containerHostname || "—";
    document.getElementById("resp-timestamp").textContent = data.timestamp || "—";
    parsedFields.hidden = false;
}

async function fetchBackendData() {
    const startedAt = performance.now();
    fetchBtn.disabled = true;
    fetchBtn.textContent = "Fetching...";
    requestMeta.textContent = "Requesting /api/info...";
    parsedFields.hidden = true;

    setConnectionState(
        "loading",
        "Connecting...",
        "Calling Backend API",
        "Nginx is resolving http://backend:3000 via Docker DNS (127.0.0.11)...",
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
        let data;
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
                `Nginx returned HTTP ${response.status} ${response.statusText}. If the containers are on separate Docker networks, Nginx cannot resolve the "backend" hostname.`,
                `HTTP ${response.status}`
            );

            jsonOutput.textContent = JSON.stringify(
                {
                    error: true,
                    status: response.status,
                    statusText: response.statusText,
                    reason:
                        "Frontend could not reach http://backend:3000. Ensure both containers share a custom Docker bridge network.",
                },
                null,
                2
            );
            return;
        }

        setConnectionState(
            "success",
            "Connected",
            "Backend Communication Successful",
            data?.message || "Received a valid JSON response from the Node.js backend.",
            `HTTP ${response.status} OK`
        );

        if (data) {
            renderParsedFields(data);
            jsonOutput.textContent = JSON.stringify(data, null, 2);
        } else {
            jsonOutput.textContent = rawText;
        }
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

        jsonOutput.textContent = JSON.stringify(
            {
                error: true,
                message: err.message,
            },
            null,
            2
        );
    } finally {
        fetchBtn.disabled = false;
        fetchBtn.textContent = "Fetch Backend Data";
    }
}

fetchBtn.addEventListener("click", fetchBackendData);
