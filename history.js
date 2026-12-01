(() => {
  const $ = (id) => document.getElementById(id);

  const els = {
    userLabel: $("userLabel"),
    dayFilter: $("dayFilter"),
    refreshBtn: $("refreshBtn"),
    totalCount: $("totalCount"),
    dayCount: $("dayCount"),
    deviceHint: $("deviceHint"),
    historyDays: $("historyDays"),
    clearDbBtn: $("clearDbBtn"),
    toast: $("toast"),
    clock: $("clock"),
    themeToggle: $("themeToggle"),
    logoutBtn: $("logoutBtn"),
  };

  const state = {
    user: null,
    readings: [],
    selectedDay: "all",
  };

  let toastTimer = null;
  function toast(message, type = "info") {
    els.toast.hidden = false;
    els.toast.className = `toast ${type === "error" ? "error" : type === "warn" ? "warn" : ""}`;
    els.toast.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, 2800);
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function formatValue(value) {
    if (value === null || value === undefined || value === "") return "—";
    if (typeof value === "number") {
      return Number.isInteger(value) ? String(value) : value.toFixed(2);
    }
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
  }

  function formatTime(ts) {
    return new Date(ts).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }

  function dayKeyFromTs(ts) {
    const d = new Date(ts);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function dayLabel(key) {
    const [y, m, d] = key.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    const today = new Date();
    const todayKey = dayKeyFromTs(today.getTime());
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yKey = dayKeyFromTs(yesterday.getTime());

    const pretty = date.toLocaleDateString([], {
      weekday: "long",
      year: "numeric",
      month: "short",
      day: "numeric",
    });

    if (key === todayKey) return `Today · ${pretty}`;
    if (key === yKey) return `Yesterday · ${pretty}`;
    return pretty;
  }

  function mergeReadingData(reading) {
    const payload = reading?.payload && typeof reading.payload === "object" ? reading.payload : {};
    const fields = reading?.fields || {};
    return {
      ...payload,
      inletTemp: fields.inletTemp ?? payload.inletTemp,
      outletTemp: fields.outletTemp ?? payload.outletTemp,
      outletRh: fields.outletRh ?? payload.outletRh,
      curingTime: fields.curingTime ?? payload.curingTime,
      compressorRpm: fields.compressorRpm ?? payload.compressorRpm,
      compressorStatus: fields.compressorStatus ?? payload.compressorStatus,
      damperPosition: fields.damperPosition ?? payload.damperPosition,
      machineStatus: fields.machineStatus ?? payload.machineStatus,
      totalRunTime: fields.totalRunTime ?? payload.totalRunTime,
      mode: fields.mode ?? payload.mode,
      totalKwh: fields.totalKwh ?? payload.totalKwh,
      device: reading.device || payload.device,
    };
  }

  async function api(path, options = {}) {
    const res = await fetch(path, {
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
      ...options,
    });

    if (res.status === 401) {
      window.location.replace("/login.html");
      throw new Error("Unauthorized");
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  function groupByDay(readings) {
    const map = new Map();
    for (const item of readings) {
      const key = dayKeyFromTs(item.ts);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    }
    // newest day first; within day newest first
    return [...map.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([key, rows]) => ({
        key,
        label: dayLabel(key),
        rows: rows.sort((a, b) => b.ts - a.ts),
      }));
  }

  function chipHtml(label, value) {
    if (value === undefined || value === null || value === "") return "";
    return `<span class="chip"><span>${escapeHtml(label)}</span><b>${escapeHtml(formatValue(value))}</b></span>`;
  }

  function renderDayFilter(groups) {
    const current = state.selectedDay;
    const options = [`<option value="all">All days</option>`].concat(
      groups.map((g) => `<option value="${escapeHtml(g.key)}">${escapeHtml(g.label)} (${g.rows.length})</option>`)
    );
    els.dayFilter.innerHTML = options.join("");
    const stillValid = current === "all" || groups.some((g) => g.key === current);
    state.selectedDay = stillValid ? current : "all";
    els.dayFilter.value = state.selectedDay;
  }

  function render() {
    const allGroups = groupByDay(state.readings);
    renderDayFilter(allGroups);

    const groups =
      state.selectedDay === "all" ? allGroups : allGroups.filter((g) => g.key === state.selectedDay);

    els.totalCount.textContent = String(
      state.selectedDay === "all"
        ? state.readings.length
        : groups.reduce((n, g) => n + g.rows.length, 0)
    );
    els.dayCount.textContent = String(groups.length);

    const latestDevice = state.readings[0]?.data?.device;
    els.deviceHint.textContent = latestDevice ? String(latestDevice) : "—";

    if (!groups.length) {
      els.historyDays.innerHTML =
        '<div class="empty-hint">No readings found for this filter. Live MQTT data will appear here after it is saved.</div>';
      return;
    }

    els.historyDays.innerHTML = groups
      .map((group) => {
        const rows = group.rows
          .map((item) => {
            const d = item.data || {};
            const chips = [
              chipHtml("inlet", d.inletTemp),
              chipHtml("outlet", d.outletTemp),
              chipHtml("RH", d.outletRh),
              chipHtml("cure", d.curingTime),
              chipHtml("rpm", d.compressorRpm),
              chipHtml("comp", d.compressorStatus),
              chipHtml("damper", d.damperPosition),
              chipHtml("machine", d.machineStatus),
              chipHtml("runtime", d.totalRunTime),
              chipHtml("mode", d.mode),
              chipHtml("kWh", d.totalKwh),
            ]
              .filter(Boolean)
              .join("");

            return `
              <article class="history-row">
                <div class="history-time">${escapeHtml(formatTime(item.ts))}</div>
                <div class="history-body">
                  ${chips || "<span class='chip'>payload saved</span>"}
                  ${item.topic ? `<span class="chip topic-chip"><span>topic</span><b>${escapeHtml(item.topic)}</b></span>` : ""}
                </div>
              </article>`;
          })
          .join("");

        return `
          <section class="day-group">
            <div class="day-group-head">
              <div>
                <h2>${escapeHtml(group.label)}</h2>
                <p>${group.rows.length} reading${group.rows.length === 1 ? "" : "s"}</p>
              </div>
            </div>
            <div class="day-group-list">${rows}</div>
          </section>`;
      })
      .join("");
  }

  async function loadHistory() {
    els.historyDays.innerHTML = '<div class="empty-hint">Loading history…</div>';
    try {
      const { readings } = await api("/api/readings?limit=500");
      const list = Array.isArray(readings) ? readings : [];
      state.readings = list.map((reading) => ({
        id: reading.id,
        topic: reading.topic,
        ts: reading.receivedMs || Date.parse(reading.receivedAt) || Date.now(),
        data: mergeReadingData(reading),
      }));
      render();
    } catch (err) {
      els.historyDays.innerHTML = `<div class="empty-hint">${escapeHtml(err.message || "Could not load history")}</div>`;
      toast(err.message || "Could not load history", "error");
    }
  }

  async function bootstrap() {
    try {
      const me = await api("/api/me");
      state.user = me.user;
      if (els.userLabel) {
        els.userLabel.textContent = me.user.username;
        els.userLabel.hidden = false;
      }
      if (els.clearDbBtn && me.user.role === "admin") {
        els.clearDbBtn.hidden = false;
      }
    } catch {
      return;
    }

    await loadHistory();
  }

  const savedTheme = localStorage.getItem("h2-sensor-theme");
  if (savedTheme === "light") {
    document.documentElement.setAttribute("data-theme", "light");
  }

  els.themeToggle.addEventListener("click", () => {
    const root = document.documentElement;
    const next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
    if (next === "light") root.setAttribute("data-theme", "light");
    else root.removeAttribute("data-theme");
    localStorage.setItem("h2-sensor-theme", next === "light" ? "light" : "dark");
  });

  els.dayFilter.addEventListener("change", () => {
    state.selectedDay = els.dayFilter.value || "all";
    render();
  });

  els.refreshBtn.addEventListener("click", () => {
    loadHistory();
  });

  if (els.clearDbBtn) {
    els.clearDbBtn.addEventListener("click", async () => {
      if (!confirm("Clear all saved readings from the database?")) return;
      try {
        await api("/api/readings", { method: "DELETE", body: "{}" });
        state.readings = [];
        render();
        toast("Database readings cleared");
      } catch (err) {
        toast(err.message || "Could not clear", "error");
      }
    });
  }

  if (els.logoutBtn) {
    els.logoutBtn.addEventListener("click", async () => {
      try {
        await api("/api/logout", { method: "POST", body: "{}" });
      } catch {
        /* still leave */
      }
      window.location.replace("/login.html");
    });
  }

  function tickClock() {
    els.clock.textContent = new Date().toLocaleString();
  }
  tickClock();
  setInterval(tickClock, 1000);

  bootstrap();
})();
