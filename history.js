(() => {
  const $ = (id) => document.getElementById(id);

  const FIELD_COLUMNS = [
    { key: "inletTemp", label: "Inlet °C", csv: "inlet_temp" },
    { key: "outletTemp", label: "Outlet °C", csv: "outlet_temp" },
    { key: "outletRh", label: "RH %", csv: "outlet_rh" },
    { key: "curingTime", label: "Cure", csv: "curing_time" },
    { key: "compressorRpm", label: "RPM", csv: "compressor_rpm" },
    { key: "compressorStatus", label: "Compressor", csv: "compressor_status" },
    { key: "damperPosition", label: "Damper %", csv: "damper_position" },
    { key: "machineStatus", label: "Machine", csv: "machine_status" },
    { key: "totalRunTime", label: "Runtime", csv: "total_run_time" },
    { key: "mode", label: "Mode", csv: "mode" },
    { key: "totalKwh", label: "kWh", csv: "total_kwh" },
  ];

  const els = {
    userLabel: $("userLabel"),
    dayFilter: $("dayFilter"),
    dateFrom: $("dateFrom"),
    dateTo: $("dateTo"),
    deviceFilter: $("deviceFilter"),
    modeFilter: $("modeFilter"),
    machineFilter: $("machineFilter"),
    compressorFilter: $("compressorFilter"),
    searchFilter: $("searchFilter"),
    sortOrder: $("sortOrder"),
    viewMode: $("viewMode"),
    rangeChips: $("rangeChips"),
    filterSummary: $("filterSummary"),
    refreshBtn: $("refreshBtn"),
    resetFiltersBtn: $("resetFiltersBtn"),
    expandAllBtn: $("expandAllBtn"),
    collapseAllBtn: $("collapseAllBtn"),
    exportCsvBtn: $("exportCsvBtn"),
    exportPdfBtn: $("exportPdfBtn"),
    totalCount: $("totalCount"),
    dayCount: $("dayCount"),
    deviceHint: $("deviceHint"),
    loadedCount: $("loadedCount"),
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
    dateFrom: "",
    dateTo: "",
    device: "all",
    mode: "all",
    machine: "all",
    compressor: "all",
    search: "",
    sort: "newest",
    view: "table",
    quickRange: "all",
    collapsedDays: new Set(),
  };

  let toastTimer = null;
  let searchTimer = null;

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

  function formatDateTime(ts) {
    return new Date(ts).toLocaleString([], {
      year: "numeric",
      month: "short",
      day: "2-digit",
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

  function startOfLocalDay(date = new Date()) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  }

  function endOfLocalDay(date = new Date()) {
    return startOfLocalDay(date) + 24 * 60 * 60 * 1000 - 1;
  }

  function parseDayBound(value, endOfDay = false) {
    if (!value) return null;
    const parts = String(value).split("-").map(Number);
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
    const [y, m, d] = parts;
    const ts = endOfDay
      ? new Date(y, m - 1, d, 23, 59, 59, 999).getTime()
      : new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
    return Number.isFinite(ts) ? ts : null;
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

  function uniqueSorted(values) {
    return [...new Set(values.filter((v) => v !== null && v !== undefined && String(v).trim() !== ""))]
      .map((v) => String(v))
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  }

  function fillSelect(selectEl, values, allLabel, current) {
    const options = [`<option value="all">${escapeHtml(allLabel)}</option>`].concat(
      values.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`)
    );
    selectEl.innerHTML = options.join("");
    const stillValid = current === "all" || values.includes(current);
    const next = stillValid ? current : "all";
    selectEl.value = next;
    return next;
  }

  function applyQuickRange(range) {
    state.quickRange = range;
    const today = new Date();
    const todayKey = dayKeyFromTs(today.getTime());

    if (range === "all") {
      state.dateFrom = "";
      state.dateTo = "";
      state.selectedDay = "all";
    } else if (range === "today") {
      state.dateFrom = todayKey;
      state.dateTo = todayKey;
      state.selectedDay = "all";
    } else if (range === "yesterday") {
      const y = new Date(today);
      y.setDate(y.getDate() - 1);
      const key = dayKeyFromTs(y.getTime());
      state.dateFrom = key;
      state.dateTo = key;
      state.selectedDay = "all";
    } else if (range === "7d" || range === "30d") {
      const days = range === "7d" ? 6 : 29;
      const from = new Date(today);
      from.setDate(from.getDate() - days);
      state.dateFrom = dayKeyFromTs(from.getTime());
      state.dateTo = todayKey;
      state.selectedDay = "all";
    }

    syncFilterInputs();
    updateRangeChipUi();
    render();
  }

  function updateRangeChipUi() {
    if (!els.rangeChips) return;
    els.rangeChips.querySelectorAll(".filter-chip").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.range === state.quickRange);
    });
  }

  function syncFilterInputs() {
    if (els.dateFrom) els.dateFrom.value = state.dateFrom || "";
    if (els.dateTo) els.dateTo.value = state.dateTo || "";
    if (els.dayFilter) els.dayFilter.value = state.selectedDay || "all";
    if (els.deviceFilter) els.deviceFilter.value = state.device || "all";
    if (els.modeFilter) els.modeFilter.value = state.mode || "all";
    if (els.machineFilter) els.machineFilter.value = state.machine || "all";
    if (els.compressorFilter) els.compressorFilter.value = state.compressor || "all";
    if (els.searchFilter) els.searchFilter.value = state.search || "";
    if (els.sortOrder) els.sortOrder.value = state.sort || "newest";
    if (els.viewMode) els.viewMode.value = state.view || "table";
  }

  function readFiltersFromDom() {
    state.dateFrom = els.dateFrom?.value || "";
    state.dateTo = els.dateTo?.value || "";
    state.selectedDay = els.dayFilter?.value || "all";
    state.device = els.deviceFilter?.value || "all";
    state.mode = els.modeFilter?.value || "all";
    state.machine = els.machineFilter?.value || "all";
    state.compressor = els.compressorFilter?.value || "all";
    state.search = (els.searchFilter?.value || "").trim();
    state.sort = els.sortOrder?.value || "newest";
    state.view = els.viewMode?.value || "table";
  }

  function matchesSearch(item, query) {
    if (!query) return true;
    const q = query.toLowerCase();
    const d = item.data || {};
    const hay = [
      d.device,
      d.mode,
      d.machineStatus,
      d.compressorStatus,
      d.inletTemp,
      d.outletTemp,
      d.outletRh,
      d.curingTime,
      d.compressorRpm,
      d.damperPosition,
      d.totalRunTime,
      d.totalKwh,
      formatDateTime(item.ts),
    ]
      .map((v) => (v === null || v === undefined ? "" : String(v).toLowerCase()))
      .join(" ");
    return hay.includes(q);
  }

  function getFilteredReadings() {
    const fromTs = parseDayBound(state.dateFrom, false);
    const toTs = parseDayBound(state.dateTo, true);
    const search = state.search.trim().toLowerCase();

    let rows = state.readings.filter((item) => {
      if (fromTs !== null && item.ts < fromTs) return false;
      if (toTs !== null && item.ts > toTs) return false;
      if (state.selectedDay !== "all" && dayKeyFromTs(item.ts) !== state.selectedDay) return false;

      const d = item.data || {};
      const device = d.device == null || d.device === "" ? "—" : String(d.device);
      const mode = d.mode == null || d.mode === "" ? "—" : String(d.mode);
      const machine = d.machineStatus == null || d.machineStatus === "" ? "—" : String(d.machineStatus);
      const compressor =
        d.compressorStatus == null || d.compressorStatus === "" ? "—" : String(d.compressorStatus);

      if (state.device !== "all" && device !== state.device) return false;
      if (state.mode !== "all" && mode !== state.mode) return false;
      if (state.machine !== "all" && machine !== state.machine) return false;
      if (state.compressor !== "all" && compressor !== state.compressor) return false;
      if (!matchesSearch(item, search)) return false;
      return true;
    });

    rows = rows.slice().sort((a, b) => (state.sort === "oldest" ? a.ts - b.ts : b.ts - a.ts));
    return rows;
  }

  function groupByDay(readings) {
    const map = new Map();
    for (const item of readings) {
      const key = dayKeyFromTs(item.ts);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    }

    const entries = [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
    if (state.sort === "oldest") entries.reverse();

    return entries.map(([key, rows]) => ({
      key,
      label: dayLabel(key),
      rows:
        state.sort === "oldest"
          ? rows.slice().sort((a, b) => a.ts - b.ts)
          : rows.slice().sort((a, b) => b.ts - a.ts),
    }));
  }

  function daySummary(rows) {
    const nums = (key) =>
      rows.map((r) => r.data?.[key]).filter((v) => typeof v === "number" && Number.isFinite(v));
    const avg = (arr) => (arr.length ? arr.reduce((s, n) => s + n, 0) / arr.length : null);
    const inlet = nums("inletTemp");
    const outlet = nums("outletTemp");
    const rh = nums("outletRh");
    return {
      count: rows.length,
      devices: uniqueSorted(rows.map((r) => r.data?.device)),
      avgInlet: avg(inlet),
      avgOutlet: avg(outlet),
      avgRh: avg(rh),
      firstTs: rows.length ? Math.min(...rows.map((r) => r.ts)) : null,
      lastTs: rows.length ? Math.max(...rows.map((r) => r.ts)) : null,
    };
  }

  function chipHtml(label, value) {
    if (value === undefined || value === null || value === "") return "";
    return `<span class="chip"><span>${escapeHtml(label)}</span><b>${escapeHtml(formatValue(value))}</b></span>`;
  }

  function statusClass(value) {
    const s = String(value || "").toLowerCase();
    if (!s || s === "—") return "";
    if (/(ok|run|auto|on|normal|good)/.test(s)) return "is-ok";
    if (/(stop|off|fault|error|alarm|fail|warn)/.test(s)) return "is-warn";
    return "";
  }

  function renderFilterOptions(allReadings, filteredGroups) {
    const devices = uniqueSorted(allReadings.map((r) => r.data?.device));
    const modes = uniqueSorted(allReadings.map((r) => r.data?.mode));
    const machines = uniqueSorted(allReadings.map((r) => r.data?.machineStatus));
    const compressors = uniqueSorted(allReadings.map((r) => r.data?.compressorStatus));

    state.device = fillSelect(els.deviceFilter, devices, "All devices", state.device);
    state.mode = fillSelect(els.modeFilter, modes, "All modes", state.mode);
    state.machine = fillSelect(els.machineFilter, machines, "All statuses", state.machine);
    state.compressor = fillSelect(
      els.compressorFilter,
      compressors,
      "All compressor states",
      state.compressor
    );

    const dayKeys = uniqueSorted(allReadings.map((r) => dayKeyFromTs(r.ts))).sort((a, b) =>
      a < b ? 1 : -1
    );
    const current = state.selectedDay;
    const dayOptions = [`<option value="all">All days</option>`].concat(
      dayKeys.map((key) => {
        const count = allReadings.filter((r) => dayKeyFromTs(r.ts) === key).length;
        return `<option value="${escapeHtml(key)}">${escapeHtml(dayLabel(key))} (${count})</option>`;
      })
    );
    els.dayFilter.innerHTML = dayOptions.join("");
    const stillValid = current === "all" || dayKeys.includes(current);
    state.selectedDay = stillValid ? current : "all";
    els.dayFilter.value = state.selectedDay;

    // Keep filtered day dropdown useful when date range already narrows days
    if (filteredGroups?.length && state.selectedDay === "all") {
      /* options already cover full set */
    }
  }

  function buildFilterSummary(filteredCount, groupCount) {
    const bits = [];
    if (state.quickRange && state.quickRange !== "all") bits.push(`range: ${state.quickRange}`);
    if (state.dateFrom || state.dateTo) {
      bits.push(`dates: ${state.dateFrom || "…"} → ${state.dateTo || "…"}`);
    }
    if (state.selectedDay !== "all") bits.push(`day: ${dayLabel(state.selectedDay)}`);
    if (state.device !== "all") bits.push(`device: ${state.device}`);
    if (state.mode !== "all") bits.push(`mode: ${state.mode}`);
    if (state.machine !== "all") bits.push(`machine: ${state.machine}`);
    if (state.compressor !== "all") bits.push(`compressor: ${state.compressor}`);
    if (state.search) bits.push(`search: “${state.search}”`);

    if (!bits.length) {
      return `Showing all ${filteredCount} loaded reading${filteredCount === 1 ? "" : "s"} across ${groupCount} day${groupCount === 1 ? "" : "s"}`;
    }
    return `${filteredCount} reading${filteredCount === 1 ? "" : "s"} · ${groupCount} day${groupCount === 1 ? "" : "s"} · ${bits.join(" · ")}`;
  }

  function renderCards(rows) {
    return rows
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
          d.device ? chipHtml("device", d.device) : "",
        ]
          .filter(Boolean)
          .join("");

        return `
          <article class="history-row">
            <div class="history-time">
              <div>${escapeHtml(formatTime(item.ts))}</div>
              <div class="history-time-sub">${escapeHtml(formatDateTime(item.ts).split(",")[0] || "")}</div>
            </div>
            <div class="history-body">
              ${chips || "<span class='chip'>payload saved</span>"}
            </div>
          </article>`;
      })
      .join("");
  }

  function renderTable(rows) {
    const head = `
      <thead>
        <tr>
          <th>Time</th>
          <th>Device</th>
          ${FIELD_COLUMNS.map((c) => `<th>${escapeHtml(c.label)}</th>`).join("")}
        </tr>
      </thead>`;

    const body = rows
      .map((item) => {
        const d = item.data || {};
        return `
          <tr>
            <td class="mono-cell">${escapeHtml(formatTime(item.ts))}</td>
            <td>${escapeHtml(formatValue(d.device))}</td>
            ${FIELD_COLUMNS.map((c) => {
              const val = formatValue(d[c.key]);
              const cls = c.key.toLowerCase().includes("status") || c.key === "mode" ? statusClass(d[c.key]) : "";
              return `<td class="${cls}">${escapeHtml(val)}</td>`;
            }).join("")}
          </tr>`;
      })
      .join("");

    return `
      <div class="history-table-wrap">
        <table class="history-data-table">
          ${head}
          <tbody>${body}</tbody>
        </table>
      </div>`;
  }

  function renderDayGroup(group, collapsed) {
    const summary = daySummary(group.rows);
    const summaryBits = [
      `${summary.count} reading${summary.count === 1 ? "" : "s"}`,
      summary.devices.length ? `device${summary.devices.length > 1 ? "s" : ""}: ${summary.devices.join(", ")}` : null,
      summary.avgInlet !== null ? `avg inlet ${formatValue(summary.avgInlet)}°C` : null,
      summary.avgOutlet !== null ? `avg outlet ${formatValue(summary.avgOutlet)}°C` : null,
      summary.avgRh !== null ? `avg RH ${formatValue(summary.avgRh)}%` : null,
      summary.firstTs && summary.lastTs
        ? `${formatTime(summary.firstTs)} – ${formatTime(summary.lastTs)}`
        : null,
    ].filter(Boolean);

    const content =
      state.view === "cards" ? renderCards(group.rows) : renderTable(group.rows);

    return `
      <section class="day-group ${collapsed ? "is-collapsed" : ""}" data-day="${escapeHtml(group.key)}">
        <button type="button" class="day-group-head day-group-toggle" data-day-toggle="${escapeHtml(group.key)}" aria-expanded="${collapsed ? "false" : "true"}">
          <div class="day-group-title">
            <span class="day-chevron" aria-hidden="true">${collapsed ? "▸" : "▾"}</span>
            <div>
              <h2>${escapeHtml(group.label)}</h2>
              <p>${escapeHtml(summaryBits.join(" · "))}</p>
            </div>
          </div>
          <div class="day-group-meta">
            <span class="day-count-pill">${summary.count}</span>
          </div>
        </button>
        <div class="day-group-list" ${collapsed ? "hidden" : ""}>
          ${content}
        </div>
      </section>`;
  }

  function render() {
    const filtered = getFilteredReadings();
    const groups = groupByDay(filtered);
    renderFilterOptions(state.readings, groups);
    syncFilterInputs();
    updateRangeChipUi();

    els.totalCount.textContent = String(filtered.length);
    els.dayCount.textContent = String(groups.length);
    els.loadedCount.textContent = String(state.readings.length);

    const devices = uniqueSorted(filtered.map((r) => r.data?.device));
    els.deviceHint.textContent = devices.length ? devices.slice(0, 3).join(", ") + (devices.length > 3 ? ` +${devices.length - 3}` : "") : "—";

    if (els.filterSummary) {
      els.filterSummary.textContent = buildFilterSummary(filtered.length, groups.length);
    }

    if (!groups.length) {
      els.historyDays.innerHTML =
        '<div class="empty-hint">No readings match these filters. Try widening the date range or clearing search.</div>';
      return;
    }

    // Auto-expand when few days; keep user collapse choices otherwise
    if (groups.length === 1) {
      state.collapsedDays.delete(groups[0].key);
    }

    els.historyDays.innerHTML = groups
      .map((group) => renderDayGroup(group, state.collapsedDays.has(group.key)))
      .join("");
  }

  function setAllDaysCollapsed(collapsed) {
    const filtered = getFilteredReadings();
    const groups = groupByDay(filtered);
    state.collapsedDays = new Set(collapsed ? groups.map((g) => g.key) : []);
    render();
  }

  function resetFilters() {
    state.selectedDay = "all";
    state.dateFrom = "";
    state.dateTo = "";
    state.device = "all";
    state.mode = "all";
    state.machine = "all";
    state.compressor = "all";
    state.search = "";
    state.sort = "newest";
    state.view = "table";
    state.quickRange = "all";
    state.collapsedDays = new Set();
    syncFilterInputs();
    updateRangeChipUi();
    render();
    toast("Filters reset");
  }

  function csvEscape(value) {
    if (value === null || value === undefined) return "";
    const str = String(value);
    if (/[",\n\r]/.test(str)) return `"${str.replaceAll('"', '""')}"`;
    return str;
  }

  function buildCsv(rows) {
    const headers = [
      "id",
      "received_at",
      "received_ms",
      "day",
      "device",
      ...FIELD_COLUMNS.map((c) => c.csv),
    ];
    const lines = [headers.join(",")];
    for (const item of rows) {
      const d = item.data || {};
      const line = [
        item.id ?? "",
        new Date(item.ts).toISOString(),
        item.ts,
        dayKeyFromTs(item.ts),
        d.device ?? "",
        ...FIELD_COLUMNS.map((c) => d[c.key] ?? ""),
      ].map(csvEscape);
      lines.push(line.join(","));
    }
    return lines.join("\r\n");
  }

  function downloadBlob(filename, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function exportCsv() {
    const rows = getFilteredReadings();
    if (!rows.length) {
      toast("Nothing to export for current filters", "warn");
      return;
    }
    const stamp = new Date().toISOString().slice(0, 19).replaceAll(":", "-");
    const csv = buildCsv(rows);
    downloadBlob(`h2-history-${stamp}.csv`, new Blob([csv], { type: "text/csv;charset=utf-8" }));
    toast(`CSV exported (${rows.length} rows)`);
  }

  function exportPdf() {
    const rows = getFilteredReadings();
    if (!rows.length) {
      toast("Nothing to export for current filters", "warn");
      return;
    }

    const groups = groupByDay(rows);
    const generatedAt = new Date().toLocaleString();
    const filterLine = buildFilterSummary(rows.length, groups.length);

    const tables = groups
      .map((group) => {
        const body = group.rows
          .map((item) => {
            const d = item.data || {};
            return `
              <tr>
                <td>${escapeHtml(formatDateTime(item.ts))}</td>
                <td>${escapeHtml(formatValue(d.device))}</td>
                ${FIELD_COLUMNS.map((c) => `<td>${escapeHtml(formatValue(d[c.key]))}</td>`).join("")}
              </tr>`;
          })
          .join("");

        return `
          <section class="pdf-day">
            <h2>${escapeHtml(group.label)} <span>(${group.rows.length})</span></h2>
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Device</th>
                  ${FIELD_COLUMNS.map((c) => `<th>${escapeHtml(c.label)}</th>`).join("")}
                </tr>
              </thead>
              <tbody>${body}</tbody>
            </table>
          </section>`;
      })
      .join("");

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>H2 Sensor History Export</title>
  <style>
    :root { color-scheme: light; }
    body { font-family: "Segoe UI", system-ui, sans-serif; color: #0f172a; margin: 24px; }
    h1 { margin: 0 0 6px; font-size: 20px; }
    .meta { color: #475569; font-size: 12px; margin-bottom: 18px; }
    .pdf-day { margin: 0 0 22px; page-break-inside: avoid; }
    .pdf-day h2 { font-size: 14px; margin: 0 0 8px; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; }
    .pdf-day h2 span { color: #64748b; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; font-size: 10px; }
    th, td { border: 1px solid #cbd5e1; padding: 4px 5px; text-align: left; vertical-align: top; }
    th { background: #e2e8f0; }
    @media print {
      body { margin: 12mm; }
      .no-print { display: none !important; }
      .pdf-day { break-inside: avoid; }
    }
    .toolbar { margin-bottom: 16px; }
    button { font: inherit; padding: 8px 12px; border-radius: 8px; border: 1px solid #94a3b8; background: #0f172a; color: #fff; cursor: pointer; }
  </style>
</head>
<body>
  <div class="toolbar no-print">
    <button type="button" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <h1>H2 Live Sensors · History</h1>
  <div class="meta">
    <div>Generated: ${escapeHtml(generatedAt)}</div>
    <div>${escapeHtml(filterLine)}</div>
  </div>
  ${tables}
  <script>
    window.addEventListener("load", function () {
      setTimeout(function () { window.print(); }, 250);
    });
  <\/script>
</body>
</html>`;

    const win = window.open("", "_blank");
    if (!win) {
      toast("Pop-up blocked. Allow pop-ups to export PDF.", "error");
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    toast(`PDF report ready (${rows.length} rows)`);
  }

  async function loadHistory() {
    els.historyDays.innerHTML = '<div class="empty-hint">Loading history…</div>';
    try {
      const { readings } = await api("/api/readings?limit=5000");
      const list = Array.isArray(readings) ? readings : [];
      state.readings = list.map((reading) => ({
        id: reading.id,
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

  function onFilterChange(markCustomRange = false) {
    readFiltersFromDom();
    if (markCustomRange) state.quickRange = "custom";
    updateRangeChipUi();
    render();
  }

  els.dayFilter.addEventListener("change", () => onFilterChange(true));
  els.dateFrom.addEventListener("change", () => onFilterChange(true));
  els.dateTo.addEventListener("change", () => onFilterChange(true));
  els.deviceFilter.addEventListener("change", () => onFilterChange(false));
  els.modeFilter.addEventListener("change", () => onFilterChange(false));
  els.machineFilter.addEventListener("change", () => onFilterChange(false));
  els.compressorFilter.addEventListener("change", () => onFilterChange(false));
  els.sortOrder.addEventListener("change", () => onFilterChange(false));
  els.viewMode.addEventListener("change", () => onFilterChange(false));

  els.searchFilter.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => onFilterChange(false), 180);
  });

  if (els.rangeChips) {
    els.rangeChips.addEventListener("click", (event) => {
      const btn = event.target.closest(".filter-chip");
      if (!btn) return;
      applyQuickRange(btn.dataset.range || "all");
    });
  }

  els.historyDays.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-day-toggle]");
    if (!btn) return;
    const key = btn.getAttribute("data-day-toggle");
    if (!key) return;
    if (state.collapsedDays.has(key)) state.collapsedDays.delete(key);
    else state.collapsedDays.add(key);
    render();
  });

  els.refreshBtn.addEventListener("click", () => {
    loadHistory();
  });

  els.resetFiltersBtn?.addEventListener("click", () => resetFilters());
  els.expandAllBtn?.addEventListener("click", () => setAllDaysCollapsed(false));
  els.collapseAllBtn?.addEventListener("click", () => setAllDaysCollapsed(true));
  els.exportCsvBtn?.addEventListener("click", () => exportCsv());
  els.exportPdfBtn?.addEventListener("click", () => exportPdf());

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
