/* ==========================================================================
   controller.js — funcionalidade
   Comunicação com a API, eventos dos botões, teclado, apps e touchpad.
   Tudo que é visual (toast, painéis, status, etc.) vem do objeto UI (ui.js).
   ========================================================================== */

"use strict";

const API = "/api";

async function apiRequest(endpoint, options = {}) {
    const response = await fetch(`${API}${endpoint}`, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...options.headers
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.detail || "Falha na comunicação com a TV");
    }

    return data;
}

// ---------- Status da conexão ----------

const STATUS_INTERVAL = 5000;
let statusTimer = null;

async function updateStatus() {
    try {
        const data = await apiRequest("/status");
        UI.setStatus(data.connected ? "online" : "offline");
    } catch {
        UI.setStatus("error");
    }
}

function startStatusPolling() {
    updateStatus();
    statusTimer = setInterval(updateStatus, STATUS_INTERVAL);
}

function stopStatusPolling() {
    clearInterval(statusTimer);
    statusTimer = null;
}

// Pausa a verificação quando a aba/app fica em segundo plano.
document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
        stopStatusPolling();
    } else if (statusTimer === null) {
        startStatusPolling();
    }
});

UI.setStatus("connecting");
startStatusPolling();

// ---------- Botões: toque, segurar para repetir e teclado ----------

const DIRECTIONS = ["up", "down", "left", "right"];

/**
 * Liga um botão a uma ação.
 * - repeat: repete a ação enquanto o botão estiver pressionado.
 * - Enter/Espaço também acionam o botão (acessibilidade).
 */
function bindPress(element, action, { repeat = false, interval = 180 } = {}) {
    let timer = null;

    const stop = () => {
        if (timer !== null) {
            clearInterval(timer);
            timer = null;
        }

        UI.setPressed(element, false);
    };

    element.addEventListener("pointerdown", event => {
        if (event.button !== 0) return;

        event.preventDefault();

        if (timer !== null) return;

        UI.setPressed(element, true);
        UI.haptic();
        action();

        if (repeat) {
            timer = setInterval(action, interval);
        }
    });

    ["pointerup", "pointerleave", "pointercancel", "lostpointercapture"]
        .forEach(type => element.addEventListener(type, stop));

    element.addEventListener("keydown", event => {
        if ((event.key === "Enter" || event.key === " ") && !event.repeat) {
            event.preventDefault();
            UI.setPressed(element, true);
            action();
        }
    });

    element.addEventListener("keyup", event => {
        if (event.key === "Enter" || event.key === " ") {
            UI.setPressed(element, false);
        }
    });
}

// ---------- Navegação ----------

async function sendButton(button) {
    try {
        await apiRequest(`/navigation/${button}`, { method: "POST" });
    } catch (error) {
        console.error(error);
        UI.toast(error.message, "error");
    }
}

document.querySelectorAll("[data-button]").forEach(element => {
    const name = element.dataset.button;

    bindPress(element, () => sendButton(name), {
        repeat: DIRECTIONS.includes(name)
    });
});

// ---------- Volume ----------

async function sendVolume(direction) {
    try {
        await apiRequest(`/volume/${direction}`, { method: "POST" });
    } catch (error) {
        UI.toast(error.message, "error");
    }
}

document.querySelectorAll("[data-volume]").forEach(element => {
    const direction = element.dataset.volume;

    bindPress(element, () => sendVolume(direction), {
        repeat: true,
        interval: 220
    });
});

// ---------- Painéis ----------

document.getElementById("openKeyboard").addEventListener("click", () => {
    UI.haptic();
    UI.openPanel("keyboardPanel");
});

document.getElementById("openApps").addEventListener("click", () => {
    UI.haptic();
    UI.openPanel("appsPanel");
    loadApps();
});

// ---------- Teclado ----------

document.getElementById("keyboardForm").addEventListener("submit", async event => {
    event.preventDefault();

    const input = document.getElementById("keyboardInput");
    const text = input.value.trim();

    if (!text) return;

    try {
        await apiRequest("/keyboard/text", {
            method: "POST",
            body: JSON.stringify({ text })
        });

        input.value = "";
        UI.toast("Texto enviado", "success");
    } catch (error) {
        UI.toast(error.message, "error");
    }
});

// ---------- Aplicativos ----------

async function loadApps() {
    const grid = document.getElementById("appsGrid");

    UI.renderAppsLoading(grid);

    try {
        const data = await apiRequest("/apps");

        if (!data.apps || data.apps.length === 0) {
            UI.renderAppsMessage(grid, "Nenhum aplicativo encontrado.");
            return;
        }

        const apps = data.apps.map(app => ({
            id: app.id,
            title: app.title,
            iconUrl: `${API}/apps/${encodeURIComponent(app.id)}/icon`
        }));

        UI.renderApps(grid, apps, launchApp);
    } catch (error) {
        UI.renderAppsMessage(grid, error.message, "error");
    }
}

async function launchApp(app) {
    try {
        await apiRequest(`/apps/${encodeURIComponent(app.id)}/launch`, {
            method: "POST"
        });

        UI.closePanel("appsPanel");
        UI.toast(`Abrindo ${app.title || app.id}`, "success");
    } catch (error) {
        UI.toast(error.message, "error");
    }
}

document.getElementById("refreshApps").addEventListener("click", () => {
    UI.haptic();
    loadApps();
});

// ---------- Touchpad ----------

const touchpad = document.getElementById("touchpad");

const POINTER_SENSITIVITY = 2;   // multiplicador do movimento
const POINTER_FLUSH_MS = 40;     // agrupa movimentos e envia a cada 40 ms
const TAP_TOLERANCE_PX = 8;      // movimento máximo para ainda contar como toque

let pointerActive = false;
let startX = 0;
let startY = 0;
let lastX = 0;
let lastY = 0;
let moved = false;
let pendingDx = 0;
let pendingDy = 0;
let flushTimer = null;

function sendPointerClick() {
    return apiRequest("/pointer/click", { method: "POST" });
}

function flushPointer() {
    const dx = Math.round(pendingDx * POINTER_SENSITIVITY);
    const dy = Math.round(pendingDy * POINTER_SENSITIVITY);

    pendingDx = 0;
    pendingDy = 0;

    if (dx === 0 && dy === 0) return;

    apiRequest("/pointer/move", {
        method: "POST",
        body: JSON.stringify({ dx, dy })
    }).catch(console.error);
}

function endPointer() {
    pointerActive = false;

    clearInterval(flushTimer);
    flushTimer = null;

    flushPointer();
    UI.pad.hide();
}

touchpad.addEventListener("pointerdown", event => {
    event.preventDefault();

    pointerActive = true;
    moved = false;

    startX = lastX = event.clientX;
    startY = lastY = event.clientY;
    pendingDx = 0;
    pendingDy = 0;

    touchpad.setPointerCapture(event.pointerId);

    UI.pad.show(event.clientX, event.clientY);
    flushTimer = setInterval(flushPointer, POINTER_FLUSH_MS);
});

touchpad.addEventListener("pointermove", event => {
    if (!pointerActive) return;

    pendingDx += event.clientX - lastX;
    pendingDy += event.clientY - lastY;

    lastX = event.clientX;
    lastY = event.clientY;

    if (!moved && Math.hypot(event.clientX - startX, event.clientY - startY) > TAP_TOLERANCE_PX) {
        moved = true;
    }

    UI.pad.move(event.clientX, event.clientY);
});

touchpad.addEventListener("pointerup", async () => {
    if (!pointerActive) return;

    endPointer();

    // Toque sem arrastar = clique.
    if (!moved) {
        UI.pad.tap();
        UI.haptic();

        try {
            await sendPointerClick();
        } catch (error) {
            UI.toast(error.message, "error");
        }
    }
});

touchpad.addEventListener("pointercancel", () => {
    if (pointerActive) endPointer();
});

document.getElementById("pointerClick").addEventListener("click", async () => {
    UI.haptic();

    try {
        await sendPointerClick();
    } catch (error) {
        UI.toast(error.message, "error");
    }
});
