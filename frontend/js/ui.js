/* ==========================================================================
   ui.js — camada visual
   Cuida só da aparência e do feedback: status, avisos, painéis, abas,
   indicador do touchpad e renderização da lista de apps.
   Não faz nenhuma chamada à API (isso fica no controller.js).
   Deve ser carregado ANTES do controller.js.
   ========================================================================== */

const UI = (() => {
    "use strict";

    const SVG_NS = "http://www.w3.org/2000/svg";
    const $ = (selector, root = document) => root.querySelector(selector);

    // ---------- Utilidades ----------

    function icon(name, className = "icon") {
        const svg = document.createElementNS(SVG_NS, "svg");
        svg.setAttribute("class", className);
        svg.setAttribute("aria-hidden", "true");

        const use = document.createElementNS(SVG_NS, "use");
        use.setAttribute("href", `#i-${name}`);
        svg.appendChild(use);

        return svg;
    }

    // Vibração curta ao tocar (funciona em Android; iOS ignora).
    function haptic(ms = 8) {
        if (!navigator.vibrate) return;
        try { navigator.vibrate(ms); } catch { /* ignora */ }
    }

    function setPressed(element, pressed) {
        element.classList.toggle("pressed", pressed);
    }

    // ---------- Status da conexão ----------

    const STATUS_LABELS = {
        connecting: "Conectando...",
        online: "Conectado",
        offline: "Desconectado",
        error: "Sem conexão"
    };

    function setStatus(state, label) {
        $("#connection").dataset.state = state;
        $("#statusText").textContent = label || STATUS_LABELS[state] || "";
    }

    // ---------- Aviso (toast) ----------

    let toastTimer = null;

    function toast(message, type = "info") {
        const element = $("#toast");

        element.textContent = message;
        element.dataset.type = type;
        element.classList.add("show");

        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => element.classList.remove("show"), 3200);
    }

    // ---------- Painéis (bottom sheets) ----------

    let activePanel = null;
    let lastFocused = null;

    function openPanel(id) {
        if (activePanel) closePanel(activePanel, { restoreFocus: false });

        const panel = document.getElementById(id);
        lastFocused = document.activeElement;

        panel.classList.add("open");
        $("#scrim").classList.add("open");
        document.body.classList.add("sheet-open");
        activePanel = id;

        const target = $("[data-autofocus]", panel);
        if (target) setTimeout(() => target.focus(), 150);
    }

    function closePanel(id = activePanel, { restoreFocus = true } = {}) {
        if (!id) return;

        document.getElementById(id).classList.remove("open");
        $("#scrim").classList.remove("open");
        document.body.classList.remove("sheet-open");
        activePanel = null;

        if (restoreFocus && lastFocused) lastFocused.focus({ preventScroll: true });
    }

    function initPanels() {
        document.querySelectorAll("[data-close]").forEach(button => {
            button.addEventListener("click", () => closePanel(button.dataset.close));
        });

        $("#scrim").addEventListener("click", () => closePanel());

        document.addEventListener("keydown", event => {
            if (!activePanel) return;

            if (event.key === "Escape") {
                closePanel();
                return;
            }

            // Mantém o foco do teclado dentro do painel aberto.
            if (event.key === "Tab") {
                const focusable = [...document.getElementById(activePanel)
                    .querySelectorAll("button, input, [href]")]
                    .filter(el => !el.disabled);

                if (focusable.length === 0) return;

                const first = focusable[0];
                const last = focusable[focusable.length - 1];

                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first.focus();
                }
            }
        });
    }

    // ---------- Abas ----------

    function initTabs() {
        const tabs = [...document.querySelectorAll('[role="tab"]')];

        function select(tab) {
            tabs.forEach(item => {
                const selected = item === tab;

                item.setAttribute("aria-selected", String(selected));
                item.tabIndex = selected ? 0 : -1;
                document.getElementById(item.getAttribute("aria-controls")).hidden = !selected;
            });
        }

        tabs.forEach(tab => {
            tab.addEventListener("click", () => {
                select(tab);
                haptic();
            });
        });

        $('[role="tablist"]').addEventListener("keydown", event => {
            const index = tabs.indexOf(document.activeElement);
            if (index < 0) return;

            let next = null;
            if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
            if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;

            if (next !== null) {
                event.preventDefault();
                select(tabs[next]);
                tabs[next].focus();
            }
        });
    }

    // ---------- Indicador do touchpad ----------

    const pad = (() => {
        const area = $("#touchpad");
        const dot = $("#touchDot");

        const place = (clientX, clientY) => {
            const rect = area.getBoundingClientRect();
            dot.style.setProperty("--x", `${clientX - rect.left}px`);
            dot.style.setProperty("--y", `${clientY - rect.top}px`);
        };

        dot.addEventListener("animationend", () => dot.classList.remove("tap"));

        return {
            show(clientX, clientY) {
                dot.classList.remove("tap");
                place(clientX, clientY);
                area.classList.add("active");
                dot.classList.add("on");
            },
            move: place,
            hide() {
                area.classList.remove("active");
                dot.classList.remove("on");
            },
            tap() {
                dot.classList.remove("tap");
                void dot.offsetWidth; // reinicia a animação
                dot.classList.add("tap");
            }
        };
    })();

    // ---------- Lista de aplicativos ----------

    function renderAppsLoading(grid, count = 6) {
        grid.setAttribute("aria-busy", "true");
        grid.replaceChildren();

        for (let i = 0; i < count; i++) {
            const skeleton = document.createElement("div");
            skeleton.className = "app-skeleton";
            grid.appendChild(skeleton);
        }
    }

    function renderAppsMessage(grid, message, type = "info") {
        grid.setAttribute("aria-busy", "false");
        grid.replaceChildren();

        const text = document.createElement("p");
        text.className = "apps-message";
        text.dataset.type = type;
        text.textContent = message;

        grid.appendChild(text);
    }

    // apps: [{ id, title, iconUrl }]
    function renderApps(grid, apps, onLaunch) {
        grid.setAttribute("aria-busy", "false");
        grid.replaceChildren();

        apps.forEach(app => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "app-item";

            const image = document.createElement("img");
            image.className = "app-icon";
            image.alt = "";
            image.loading = "lazy";
            image.src = app.iconUrl;

            image.onerror = () => {
                const fallback = document.createElement("span");
                fallback.className = "app-icon fallback-icon";
                fallback.appendChild(icon("grid"));
                image.replaceWith(fallback);
            };

            const title = document.createElement("span");
            title.className = "app-title";
            title.textContent = app.title || app.id;

            button.append(image, title);

            button.addEventListener("click", () => {
                haptic();
                onLaunch(app);
            });

            grid.appendChild(button);
        });
    }

    // ---------- Inicialização ----------

    function init() {
        initTabs();
        initPanels();

        // Evita o menu de "pressionar e segurar" nos botões e no touchpad.
        document.addEventListener("contextmenu", event => {
            if (event.target.closest("button, .touchpad")) event.preventDefault();
        });
    }

    init();

    return {
        haptic,
        setPressed,
        setStatus,
        toast,
        openPanel,
        closePanel,
        pad,
        renderAppsLoading,
        renderAppsMessage,
        renderApps
    };
})();
