(() => {
  const $ = (id) => document.getElementById(id);

  const FIELDS = [
    {
      key: "inletTemp",
      aliases: ["inletTemp", "inlet_temp", "inletTemperature", "inlet_temperature", "InletTemp"],
    },
    {
      key: "outletTemp",
      aliases: ["outletTemp", "outlet_temp", "outletTemperature", "outlet_temperature", "OutletTemp"],
    },
    {
      key: "outletRh",
      aliases: ["outletRh", "outlet_rh", "outletRH", "outlet_RH", "rh", "RH", "OutletRh"],
    },
    {
      key: "curingTime",
      aliases: ["curingTime", "curing_time", "cureTime", "cure_time", "CuringTime"],
    },
    {
      key: "compressorRpm",
      aliases: ["compressorRpm", "compressor_rpm", "compressorRPM", "rpm", "RPM", "CompressorRpm"],
    },
    {
      key: "compressorStatus",
      aliases: ["compressorStatus", "compressor_status", "compStatus", "CompressorStatus"],
    },
    {
      key: "damperPosition",
      aliases: [
        "damperPosition",
        "damper_position",
        "damperPossition",
        "damper_possition",
        "damperPos",
        "damper",
        "DamperPosition",
      ],
    },
    {
      key: "machineStatus",
      aliases: ["machineStatus", "machine_status", "status", "state", "MachineStatus", "Status"],
    },
    {
      key: "totalRunTime",
      aliases: [
        "totalRunTime",
        "total_run_time",
        "runTime",
        "run_time",
        "totalRuntime",
        "TotalRunTime",
      ],
    },
    {
      key: "mode",
      aliases: ["mode", "Mode", "operatingMode", "operating_mode"],
    },
    {
      key: "totalKwh",
      aliases: ["totalKwh", "total_kwh", "totalKWh", "kwh", "kWh", "TotalKwh", "energy"],
    },
  ];

  const DEVICE_ALIASES = ["device", "deviceId", "device_id", "id", "Device", "DeviceId"];

  const CONFIG_KEY = "h2-sensor-config";

  const els = {
    connBadge: $("connBadge"),
    connLabel: $("connLabel"),
    deviceName: $("deviceName"),
    deviceTopic: $("deviceTopic"),
    statusPill: $("statusPill"),
    statusText: $("statusText"),
    heroMode: $("heroMode"),
    lastUpdate: $("lastUpdate"),
    msgCount: $("msgCount"),
    historyBtn: $("historyBtn"),
    replayBtn: $("replayBtn"),
    editConfigBtn: $("editConfigBtn"),
    configModal: $("configModal"),
    configForm: $("configForm"),
    configCloseBtn: $("configCloseBtn"),
    cfgDeviceName: $("cfgDeviceName"),
    cfgMaxHistory: $("cfgMaxHistory"),
    cfgControlMode: $("cfgControlMode"),
    cfgModeManualBtn: $("cfgModeManualBtn"),
    cfgModeAutomationBtn: $("cfgModeAutomationBtn"),
    manualConfigPanel: $("manualConfigPanel"),
    automationConfigPanel: $("automationConfigPanel"),
    cfgManualInletTemp: $("cfgManualInletTemp"),
    cfgManualInletRh: $("cfgManualInletRh"),
    cfgManualOutletTemp: $("cfgManualOutletTemp"),
    cfgManualOutletRh: $("cfgManualOutletRh"),
    cfgTempAutoEnabled: $("cfgTempAutoEnabled"),
    cfgTempInletTarget: $("cfgTempInletTarget"),
    cfgTempOutletTarget: $("cfgTempOutletTarget"),
    cfgTempHysteresis: $("cfgTempHysteresis"),
    cfgRhAutoEnabled: $("cfgRhAutoEnabled"),
    cfgRhTarget: $("cfgRhTarget"),
    cfgRhHysteresis: $("cfgRhHysteresis"),
    cfgDamperMode: $("cfgDamperMode"),
    cfgDamperPosition: $("cfgDamperPosition"),
    cfgDamperMin: $("cfgDamperMin"),
    cfgDamperMax: $("cfgDamperMax"),
    toast: $("toast"),
    clock: $("clock"),
    themeToggle: $("themeToggle"),
    valueCards: $("valueCards"),
    logoutBtn: $("logoutBtn"),
    userLabel: $("userLabel"),
  };

  const valueEls = {};
  for (const field of FIELDS) {
    valueEls[field.key] = $(`val-${field.key}`);
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(CONFIG_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function saveConfig(cfg) {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
  }

  function toOptionalNumber(value) {
    if (value === undefined || value === null || value === "") return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function clampPercent(value) {
    if (value === null) return null;
    return Math.min(100, Math.max(0, value));
  }

  function normalizeControlMode(value) {
    return value === "automation" ? "automation" : "manual";
  }

  function normalizeManualSetpoints(cfg = {}) {
    const source = cfg.manualSetpoints && typeof cfg.manualSetpoints === "object" ? cfg.manualSetpoints : cfg;
    return {
      inletTemp: toOptionalNumber(cfg.manualInletTemp ?? source.inletTemp),
      inletRh: clampPercent(toOptionalNumber(cfg.manualInletRh ?? source.inletRh)),
      outletTemp: toOptionalNumber(cfg.manualOutletTemp ?? source.outletTemp),
      outletRh: clampPercent(toOptionalNumber(cfg.manualOutletRh ?? source.outletRh)),
    };
  }

  function normalizeAutomation(cfg = {}) {
    const damperMode = cfg.damperMode === "manual" ? "manual" : "auto";
    let damperMin = toOptionalNumber(cfg.damperMin);
    let damperMax = toOptionalNumber(cfg.damperMax);
    if (damperMin !== null) damperMin = Math.min(100, Math.max(0, damperMin));
    if (damperMax !== null) damperMax = Math.min(100, Math.max(0, damperMax));
    if (damperMin !== null && damperMax !== null && damperMin > damperMax) {
      const swap = damperMin;
      damperMin = damperMax;
      damperMax = swap;
    }

    let damperPosition = toOptionalNumber(cfg.damperPosition);
    if (damperPosition !== null) damperPosition = Math.min(100, Math.max(0, damperPosition));

    return {
      controlMode: normalizeControlMode(cfg.controlMode),
      manualSetpoints: normalizeManualSetpoints(cfg),
      tempAutomation: {
        enabled: Boolean(cfg.tempAutoEnabled ?? cfg.tempAutomation?.enabled),
        inletTarget: toOptionalNumber(cfg.tempInletTarget ?? cfg.tempAutomation?.inletTarget),
        outletTarget: toOptionalNumber(cfg.tempOutletTarget ?? cfg.tempAutomation?.outletTarget),
        hysteresis: toOptionalNumber(cfg.tempHysteresis ?? cfg.tempAutomation?.hysteresis) ?? 1,
      },
      rhAutomation: {
        enabled: Boolean(cfg.rhAutoEnabled ?? cfg.rhAutomation?.enabled),
        target: toOptionalNumber(cfg.rhTarget ?? cfg.rhAutomation?.target),
        hysteresis: toOptionalNumber(cfg.rhHysteresis ?? cfg.rhAutomation?.hysteresis) ?? 2,
      },
      damperSettings: {
        mode: damperMode || cfg.damperSettings?.mode || "auto",
        position: damperPosition ?? toOptionalNumber(cfg.damperSettings?.position) ?? 50,
        min: damperMin ?? toOptionalNumber(cfg.damperSettings?.min) ?? 0,
        max: damperMax ?? toOptionalNumber(cfg.damperSettings?.max) ?? 100,
      },
    };
  }

  const savedConfig = loadConfig() || {};
  const savedAutomation = normalizeAutomation(savedConfig);
  const state = {
    messages: 0,
    history: [],
    maxHistory: Math.min(Math.max(Number(savedConfig.maxHistory) || 40, 5), 200),
    deviceNameOverride: typeof savedConfig.deviceName === "string" ? savedConfig.deviceName.trim() : "",
    controlMode: savedAutomation.controlMode,
    manualSetpoints: savedAutomation.manualSetpoints,
    tempAutomation: savedAutomation.tempAutomation,
    rhAutomation: savedAutomation.rhAutomation,
    damperSettings: savedAutomation.damperSettings,
    lastLiveDevice: null,
    user: null,
    stream: null,
  };

  function setStatus(kind, label) {
    els.connBadge.className = `status-badge ${kind}`;
    els.connLabel.textContent = label;
  }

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

  function pick(data, aliases) {
    if (!data || typeof data !== "object") return undefined;
    for (const key of aliases) {
      if (
        Object.prototype.hasOwnProperty.call(data, key) &&
        data[key] !== undefined &&
        data[key] !== null &&
        data[key] !== ""
      ) {
        return data[key];
      }
    }
    const lowerMap = {};
    for (const [k, v] of Object.entries(data)) {
      lowerMap[k.toLowerCase()] = v;
    }
    for (const key of aliases) {
      const v = lowerMap[key.toLowerCase()];
      if (v !== undefined && v !== null && v !== "") return v;
    }
    return undefined;
  }

  function statusClass(status) {
    const s = String(status || "").toLowerCase();
    if (!s || s === "—" || s === "no data") return "unknown";
    if (["ok", "online", "good", "normal", "ready", "running", "on", "active", "auto"].includes(s)) {
      return "ok";
    }
    if (["warn", "warning", "degraded", "idle", "standby", "pause", "paused"].includes(s)) {
      return "warn";
    }
    if (
      ["error", "fail", "failed", "offline", "alarm", "critical", "bad", "off", "fault", "stop", "stopped"].includes(s)
    ) {
      return "bad";
    }
    return "ok";
  }

  function flashCard(key) {
    const card = els.valueCards.querySelector(`[data-key="${key}"]`);
    if (!card) return;
    card.classList.remove("flash");
    void card.offsetWidth;
    card.classList.add("flash");
    setTimeout(() => card.classList.remove("flash"), 450);
  }

  function mergeReadingData(reading) {
    const payload = reading?.payload && typeof reading.payload === "object" ? reading.payload : {};
    const fields = reading?.fields || {};
    const data = { ...payload };

    const map = {
      inletTemp: fields.inletTemp,
      outletTemp: fields.outletTemp,
      outletRh: fields.outletRh,
      curingTime: fields.curingTime,
      compressorRpm: fields.compressorRpm,
      compressorStatus: fields.compressorStatus,
      damperPosition: fields.damperPosition,
      machineStatus: fields.machineStatus,
      totalRunTime: fields.totalRunTime,
      mode: fields.mode,
      totalKwh: fields.totalKwh,
      device: reading.device,
    };

    for (const [k, v] of Object.entries(map)) {
      if (v !== undefined && v !== null && v !== "" && (data[k] === undefined || data[k] === null || data[k] === "")) {
        data[k] = v;
      }
    }
    return data;
  }

  function applyDeviceName(liveName) {
    if (liveName !== undefined && liveName !== null && liveName !== "") {
      state.lastLiveDevice = liveName;
    }
    if (state.deviceNameOverride) {
      els.deviceName.textContent = state.deviceNameOverride;
      return;
    }
    els.deviceName.textContent = formatValue(state.lastLiveDevice ?? "Waiting…");
  }

  function updateBoxes(data) {
    const device = pick(data, DEVICE_ALIASES) ?? "Unknown";
    const values = {};

    for (const field of FIELDS) {
      values[field.key] = pick(data, field.aliases);
      const el = valueEls[field.key];
      if (el) el.textContent = formatValue(values[field.key]);
      flashCard(field.key);
    }

    applyDeviceName(device);
    els.heroMode.textContent = formatValue(values.mode);

    const machineStatus = formatValue(values.machineStatus);
    els.statusText.textContent = machineStatus === "—" ? "No data" : machineStatus;
    els.statusPill.className = `status-pill ${statusClass(machineStatus)}`;
  }

  function pushHistory(data, ts) {
    state.history.unshift({ data, ts });
    if (state.history.length > state.maxHistory) {
      state.history.length = state.maxHistory;
    }
  }

  function applyReading(reading, { countMessage = true } = {}) {
    if (!reading) return;
    const data = mergeReadingData(reading);
    const ts = reading.receivedMs || Date.now();

    if (countMessage) {
      state.messages += 1;
      els.msgCount.textContent = String(state.messages);
    }

    els.lastUpdate.textContent = formatTime(ts);
    if (reading.topic) els.deviceTopic.textContent = reading.topic;

    updateBoxes(data);
    pushHistory(data, ts);
  }

  function setInputValue(el, value) {
    if (!el) return;
    el.value = value === null || value === undefined ? "" : String(value);
  }

  function setControlModeUI(mode) {
    const next = normalizeControlMode(mode);
    if (els.cfgControlMode) els.cfgControlMode.value = next;

    const isManual = next === "manual";
    if (els.manualConfigPanel) els.manualConfigPanel.hidden = !isManual;
    if (els.automationConfigPanel) els.automationConfigPanel.hidden = isManual;

    if (els.cfgModeManualBtn) {
      els.cfgModeManualBtn.classList.toggle("is-active", isManual);
      els.cfgModeManualBtn.setAttribute("aria-selected", isManual ? "true" : "false");
    }
    if (els.cfgModeAutomationBtn) {
      els.cfgModeAutomationBtn.classList.toggle("is-active", !isManual);
      els.cfgModeAutomationBtn.setAttribute("aria-selected", isManual ? "false" : "true");
    }
  }

  function fillConfigForm() {
    if (!els.configForm) return;
    els.cfgDeviceName.value = state.deviceNameOverride || "";
    els.cfgMaxHistory.value = String(state.maxHistory);

    setControlModeUI(state.controlMode);

    setInputValue(els.cfgManualInletTemp, state.manualSetpoints.inletTemp);
    setInputValue(els.cfgManualInletRh, state.manualSetpoints.inletRh);
    setInputValue(els.cfgManualOutletTemp, state.manualSetpoints.outletTemp);
    setInputValue(els.cfgManualOutletRh, state.manualSetpoints.outletRh);

    els.cfgTempAutoEnabled.checked = Boolean(state.tempAutomation.enabled);
    setInputValue(els.cfgTempInletTarget, state.tempAutomation.inletTarget);
    setInputValue(els.cfgTempOutletTarget, state.tempAutomation.outletTarget);
    setInputValue(els.cfgTempHysteresis, state.tempAutomation.hysteresis);

    els.cfgRhAutoEnabled.checked = Boolean(state.rhAutomation.enabled);
    setInputValue(els.cfgRhTarget, state.rhAutomation.target);
    setInputValue(els.cfgRhHysteresis, state.rhAutomation.hysteresis);

    els.cfgDamperMode.value = state.damperSettings.mode === "manual" ? "manual" : "auto";
    setInputValue(els.cfgDamperPosition, state.damperSettings.position);
    setInputValue(els.cfgDamperMin, state.damperSettings.min);
    setInputValue(els.cfgDamperMax, state.damperSettings.max);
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

  function connectStream() {
    if (state.stream) {
      try {
        state.stream.close();
      } catch {
        /* ignore */
      }
    }

    setStatus("connecting", "Connecting…");
    const es = new EventSource("/api/stream");
    state.stream = es;

    es.addEventListener("hello", () => {
      setStatus("online", "Live");
    });

    es.addEventListener("mqtt", (ev) => {
      try {
        const info = JSON.parse(ev.data);
        if (info.connected || info.state === "connected") {
          setStatus("online", "Live · MQTT");
        } else if (info.state === "reconnecting" || info.state === "connecting" || info.state === "offline") {
          setStatus("connecting", "MQTT…");
        } else if (info.state === "error") {
          setStatus("error", "MQTT error");
          if (info.hint || info.lastError) {
            console.warn("[mqtt]", info.hint || info.lastError);
          }
        } else if (info.state === "disabled" || info.configured === false) {
          setStatus("error", "MQTT not set");
        } else if (info.state === "closed" || info.state === "stopped") {
          setStatus("error", "MQTT closed");
        }
      } catch {
        /* ignore */
      }
    });

    es.addEventListener("reading", (ev) => {
      try {
        const reading = JSON.parse(ev.data);
        applyReading(reading, { countMessage: true });
      } catch {
        /* ignore */
      }
    });

    es.addEventListener("cleared", () => {
      state.history = [];
      state.messages = 0;
      els.msgCount.textContent = "0";
      toast("Database readings cleared");
    });

    es.onerror = () => {
      setStatus("connecting", "Reconnecting…");
    };
  }

  async function bootstrap() {
    setStatus("connecting", "Checking login…");

    try {
      const me = await api("/api/me");
      state.user = me.user;
      if (els.userLabel) {
        els.userLabel.textContent = me.user.username;
        els.userLabel.hidden = false;
      }
      if (els.replayBtn) {
        els.replayBtn.hidden = me.user?.role !== "admin";
      }
    } catch {
      return;
    }

    try {
      const status = await api("/api/status");
      if (status?.mqtt?.topic) els.deviceTopic.textContent = status.mqtt.topic;
      state.messages = Number(status.readings) || 0;
      els.msgCount.textContent = String(state.messages);

      const mqtt = status?.mqtt;
      if (mqtt) {
        if (mqtt.connected || mqtt.state === "connected") {
          setStatus("online", "Live · MQTT");
        } else if (mqtt.state === "disabled" || mqtt.configured === false) {
          setStatus("error", "MQTT not set");
          toast(
            "MQTT is off on the server. Set MQTT_URL, MQTT_USERNAME, MQTT_PASSWORD on Render → Environment, then redeploy.",
            "warn"
          );
        } else if (mqtt.state === "error") {
          setStatus("error", "MQTT error");
          if (mqtt.hint || mqtt.lastError) {
            toast(String(mqtt.hint || mqtt.lastError), "warn");
          }
        } else if (
          mqtt.state === "connecting" ||
          mqtt.state === "reconnecting" ||
          mqtt.state === "offline"
        ) {
          setStatus("connecting", "MQTT…");
        }
      }
    } catch {
      /* optional */
    }

    try {
      const { readings } = await api("/api/readings?limit=30");
      if (Array.isArray(readings) && readings.length) {
        state.history = [];
        const chronological = [...readings].reverse();
        for (const reading of chronological) {
          const data = mergeReadingData(reading);
          state.history.unshift({
            data,
            ts: reading.receivedMs || Date.now(),
          });
        }
        if (state.history.length > state.maxHistory) {
          state.history.length = state.maxHistory;
        }

        applyReading(readings[0], { countMessage: false });
        state.messages = Math.max(state.messages, readings.length);
        els.msgCount.textContent = String(state.messages);
      }
    } catch (err) {
      toast(err.message || "Could not load latest readings", "warn");
    }

    connectStream();
    toast("Signed in");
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

  function openConfigModal() {
    if (!els.configModal) return;
    fillConfigForm();
    els.configModal.hidden = false;
    els.cfgDeviceName.focus();
  }

  function closeConfigModal() {
    if (!els.configModal) return;
    els.configModal.hidden = true;
  }

  if (els.historyBtn) {
    els.historyBtn.addEventListener("click", () => {
      window.location.href = "/history.html";
    });
  }

  if (els.replayBtn) {
    els.replayBtn.addEventListener("click", async () => {
      if (state.user?.role !== "admin") {
        toast("Admin only", "warn");
        return;
      }
      els.replayBtn.disabled = true;
      try {
        const data = await api("/api/readings/replay", {
          method: "POST",
          body: JSON.stringify({ count: 1 }),
        });
        if (data?.reading) {
          applyReading(data.reading, { countMessage: true });
        }
        toast("Valid sensor data sent");
      } catch (err) {
        toast(err.message || "Replay failed", "error");
      } finally {
        els.replayBtn.disabled = false;
      }
    });
  }

  if (els.editConfigBtn) {
    els.editConfigBtn.addEventListener("click", openConfigModal);
  }

  if (els.configCloseBtn) {
    els.configCloseBtn.addEventListener("click", closeConfigModal);
  }

  if (els.configModal) {
    els.configModal.querySelectorAll("[data-close-config]").forEach((node) => {
      node.addEventListener("click", closeConfigModal);
    });
  }

  if (els.cfgModeManualBtn) {
    els.cfgModeManualBtn.addEventListener("click", () => setControlModeUI("manual"));
  }
  if (els.cfgModeAutomationBtn) {
    els.cfgModeAutomationBtn.addEventListener("click", () => setControlModeUI("automation"));
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && els.configModal && !els.configModal.hidden) {
      closeConfigModal();
    }
  });

  if (els.configForm) {
    els.configForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const maxHistory = Math.min(Math.max(Number(els.cfgMaxHistory.value) || 40, 5), 200);
      const deviceName = String(els.cfgDeviceName.value || "").trim();
      const automation = normalizeAutomation({
        controlMode: els.cfgControlMode?.value || "manual",
        manualInletTemp: els.cfgManualInletTemp?.value,
        manualInletRh: els.cfgManualInletRh?.value,
        manualOutletTemp: els.cfgManualOutletTemp?.value,
        manualOutletRh: els.cfgManualOutletRh?.value,
        tempAutoEnabled: els.cfgTempAutoEnabled.checked,
        tempInletTarget: els.cfgTempInletTarget.value,
        tempOutletTarget: els.cfgTempOutletTarget.value,
        tempHysteresis: els.cfgTempHysteresis.value,
        rhAutoEnabled: els.cfgRhAutoEnabled.checked,
        rhTarget: els.cfgRhTarget.value,
        rhHysteresis: els.cfgRhHysteresis.value,
        damperMode: els.cfgDamperMode.value,
        damperPosition: els.cfgDamperPosition.value,
        damperMin: els.cfgDamperMin.value,
        damperMax: els.cfgDamperMax.value,
      });

      state.maxHistory = maxHistory;
      state.deviceNameOverride = deviceName;
      state.controlMode = automation.controlMode;
      state.manualSetpoints = automation.manualSetpoints;
      state.tempAutomation = automation.tempAutomation;
      state.rhAutomation = automation.rhAutomation;
      state.damperSettings = automation.damperSettings;

      if (state.history.length > state.maxHistory) {
        state.history.length = state.maxHistory;
      }

      saveConfig({
        deviceName,
        maxHistory,
        controlMode: state.controlMode,
        manualSetpoints: state.manualSetpoints,
        tempAutomation: state.tempAutomation,
        rhAutomation: state.rhAutomation,
        damperSettings: state.damperSettings,
      });
      applyDeviceName();

      closeConfigModal();
      toast("Config saved");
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

  applyDeviceName();
  bootstrap();
})();
