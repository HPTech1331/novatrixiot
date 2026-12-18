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
  const DAMPER_BAND_COUNT = 4;
  const RH_BAND_COUNT = 8;
  const TEMP_BAND_COUNT = 8;

  const els = {
    connBadge: $("connBadge"),
    connLabel: $("connLabel"),
    deviceName: $("deviceName"),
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
    machineControlSection: document.querySelector(".machine-control-section"),
    cfgStartOnBtn: $("cfgStartOnBtn"),
    cfgStartOffBtn: $("cfgStartOffBtn"),
    cfgRunModeManualBtn: $("cfgRunModeManualBtn"),
    cfgRunModeTempBtn: $("cfgRunModeTempBtn"),
    cfgRunModeRhBtn: $("cfgRunModeRhBtn"),
    cfgEmergencyStopBtn: $("cfgEmergencyStopBtn"),
    cfgMachineStatusHint: $("cfgMachineStatusHint"),
    cfgMachineStart: $("cfgMachineStart"),
    cfgRunMode: $("cfgRunMode"),
    cfgControlMode: $("cfgControlMode"),
    cfgModeManualBtn: $("cfgModeManualBtn"),
    cfgModeAutomationBtn: $("cfgModeAutomationBtn"),
    cfgModeDamperBtn: $("cfgModeDamperBtn"),
    manualConfigPanel: $("manualConfigPanel"),
    automationConfigPanel: $("automationConfigPanel"),
    automationTypeChooser: $("automationTypeChooser"),
    automationTempPanel: $("automationTempPanel"),
    automationRhPanel: $("automationRhPanel"),
    cfgAutoTempOptionBtn: $("cfgAutoTempOptionBtn"),
    cfgAutoRhOptionBtn: $("cfgAutoRhOptionBtn"),
    cfgAutoTempBackBtn: $("cfgAutoTempBackBtn"),
    cfgAutoRhBackBtn: $("cfgAutoRhBackBtn"),
    damperConfigPanel: $("damperConfigPanel"),
    cfgManualInletTemp: $("cfgManualInletTemp"),
    cfgManualInletRh: $("cfgManualInletRh"),
    cfgManualOutletTemp: $("cfgManualOutletTemp"),
    cfgManualOutletRh: $("cfgManualOutletRh"),
    cfgTempTable: $("cfgTempTable"),
    cfgRhTable: $("cfgRhTable"),
    cfgDamperTable: $("cfgDamperTable"),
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

  function normalizeMachineStart(value) {
    const raw = String(value ?? "").trim().toLowerCase();
    if (raw === "on" || raw === "true" || raw === "1" || raw === "start" || raw === "running") {
      return "on";
    }
    return "off";
  }

  function normalizeRunMode(value) {
    const raw = String(value ?? "").trim().toLowerCase();
    if (raw === "temp" || raw === "temperature") return "temp";
    if (raw === "rh" || raw === "humidity") return "rh";
    return "manual";
  }

  function runModeLabel(mode) {
    const normalized = normalizeRunMode(mode);
    if (normalized === "temp") return "Temp";
    if (normalized === "rh") return "RH";
    return "Manual";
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

  function emptyDamperBand() {
    return {
      tempDiffMin: null,
      tempDiffMax: null,
      dam1Position: null,
      dam2Position: null,
    };
  }

  function normalizeDamperBand(raw = {}) {
    let tempDiffMin = toOptionalNumber(
      raw.tempDiffMin ?? raw.temp_diff_min ?? raw.tempDiffLow ?? raw.tempMin
    );
    let tempDiffMax = toOptionalNumber(
      raw.tempDiffMax ?? raw.temp_diff_max ?? raw.tempDiffHigh ?? raw.tempMax
    );
    if (tempDiffMin !== null && tempDiffMax !== null && tempDiffMin > tempDiffMax) {
      const swap = tempDiffMin;
      tempDiffMin = tempDiffMax;
      tempDiffMax = swap;
    }

    return {
      tempDiffMin,
      tempDiffMax,
      dam1Position: clampPercent(
        toOptionalNumber(raw.dam1Position ?? raw.dam1 ?? raw.damper1 ?? raw.dam1Pos)
      ),
      dam2Position: clampPercent(
        toOptionalNumber(raw.dam2Position ?? raw.dam2 ?? raw.damper2 ?? raw.dam2Pos)
      ),
    };
  }

  function normalizeDamperSettings(cfg = {}) {
    const source =
      cfg.damperSettings && typeof cfg.damperSettings === "object" ? cfg.damperSettings : {};
    const rawBands = Array.isArray(cfg.damperBands)
      ? cfg.damperBands
      : Array.isArray(source.bands)
        ? source.bands
        : null;

    const bands = [];
    if (rawBands) {
      for (let i = 0; i < DAMPER_BAND_COUNT; i += 1) {
        bands.push(normalizeDamperBand(rawBands[i] || {}));
      }
      return { bands };
    }

    // Migrate older single-position damper config into the first band.
    const legacyPosition = toOptionalNumber(cfg.damperPosition ?? source.position);
    const legacyMin = toOptionalNumber(cfg.damperMin ?? source.min);
    const legacyMax = toOptionalNumber(cfg.damperMax ?? source.max);
    for (let i = 0; i < DAMPER_BAND_COUNT; i += 1) {
      bands.push(emptyDamperBand());
    }
    if (legacyPosition !== null || legacyMin !== null || legacyMax !== null) {
      bands[0] = normalizeDamperBand({
        tempDiffMin: legacyMin,
        tempDiffMax: legacyMax,
        dam1Position: legacyPosition,
        dam2Position: null,
      });
    }
    return { bands };
  }

  function readDamperBandsFromForm() {
    const bands = [];
    for (let i = 0; i < DAMPER_BAND_COUNT; i += 1) {
      bands.push({
        tempDiffMin: $(`cfgDamperTempMin${i}`)?.value,
        tempDiffMax: $(`cfgDamperTempMax${i}`)?.value,
        dam1Position: $(`cfgDamperDam1${i}`)?.value,
        dam2Position: $(`cfgDamperDam2${i}`)?.value,
      });
    }
    return bands;
  }

  function fillDamperBandsForm(bands) {
    const list = Array.isArray(bands) ? bands : [];
    for (let i = 0; i < DAMPER_BAND_COUNT; i += 1) {
      const band = list[i] || emptyDamperBand();
      setInputValue($(`cfgDamperTempMin${i}`), band.tempDiffMin);
      setInputValue($(`cfgDamperTempMax${i}`), band.tempDiffMax);
      setInputValue($(`cfgDamperDam1${i}`), band.dam1Position);
      setInputValue($(`cfgDamperDam2${i}`), band.dam2Position);
    }
  }

  function emptyRhBand() {
    return {
      tempDiffMin: null,
      tempDiffMax: null,
      outletRhMin: null,
      outletRhMax: null,
      tempSetpoint1: null,
      tempSetpoint2: null,
      tempHoldTime: null,
    };
  }

  function normalizeRhBand(raw = {}) {
    let tempDiffMin = toOptionalNumber(
      raw.tempDiffMin ?? raw.temp_diff_min ?? raw.tempDiffLow ?? raw.tempMin
    );
    let tempDiffMax = toOptionalNumber(
      raw.tempDiffMax ?? raw.temp_diff_max ?? raw.tempDiffHigh ?? raw.tempMax
    );
    if (tempDiffMin !== null && tempDiffMax !== null && tempDiffMin > tempDiffMax) {
      const swap = tempDiffMin;
      tempDiffMin = tempDiffMax;
      tempDiffMax = swap;
    }

    let outletRhMin = clampPercent(
      toOptionalNumber(raw.outletRhMin ?? raw.outlet_rh_min ?? raw.rhMin ?? raw.outletRhLow)
    );
    let outletRhMax = clampPercent(
      toOptionalNumber(raw.outletRhMax ?? raw.outlet_rh_max ?? raw.rhMax ?? raw.outletRhHigh)
    );
    if (outletRhMin !== null && outletRhMax !== null && outletRhMin > outletRhMax) {
      const swap = outletRhMin;
      outletRhMin = outletRhMax;
      outletRhMax = swap;
    }

    const holdRaw = toOptionalNumber(
      raw.tempHoldTime ?? raw.temp_hold_time ?? raw.holdTime ?? raw.hold_time
    );

    return {
      tempDiffMin,
      tempDiffMax,
      outletRhMin,
      outletRhMax,
      tempSetpoint1: toOptionalNumber(
        raw.tempSetpoint1 ?? raw.temp_setpoint_1 ?? raw.tempSetpoint ?? raw.setpoint1
      ),
      tempSetpoint2: toOptionalNumber(
        raw.tempSetpoint2 ?? raw.temp_setpoint_2 ?? raw.setpoint2
      ),
      tempHoldTime: holdRaw !== null && holdRaw < 0 ? 0 : holdRaw,
    };
  }

  function normalizeRhAutomation(cfg = {}) {
    const source = cfg.rhAutomation && typeof cfg.rhAutomation === "object" ? cfg.rhAutomation : {};
    const enabled = Boolean(cfg.rhAutoEnabled ?? source.enabled);
    const rawBands = Array.isArray(cfg.rhBands)
      ? cfg.rhBands
      : Array.isArray(source.bands)
        ? source.bands
        : null;

    const bands = [];
    if (rawBands) {
      for (let i = 0; i < RH_BAND_COUNT; i += 1) {
        bands.push(normalizeRhBand(rawBands[i] || {}));
      }
      return { enabled, bands };
    }

    for (let i = 0; i < RH_BAND_COUNT; i += 1) {
      bands.push(emptyRhBand());
    }

    // Migrate older single target/hysteresis RH config into the first band.
    const legacyTarget = toOptionalNumber(cfg.rhTarget ?? source.target);
    const legacyHysteresis = toOptionalNumber(cfg.rhHysteresis ?? source.hysteresis);
    if (legacyTarget !== null || legacyHysteresis !== null) {
      const half = legacyHysteresis !== null ? Math.abs(legacyHysteresis) : null;
      bands[0] = normalizeRhBand({
        outletRhMin: half !== null && legacyTarget !== null ? legacyTarget - half : legacyTarget,
        outletRhMax: half !== null && legacyTarget !== null ? legacyTarget + half : legacyTarget,
      });
    }

    return { enabled, bands };
  }

  function readRhBandsFromForm() {
    const bands = [];
    for (let i = 0; i < RH_BAND_COUNT; i += 1) {
      bands.push({
        tempDiffMin: $(`cfgRhTempMin${i}`)?.value,
        tempDiffMax: $(`cfgRhTempMax${i}`)?.value,
        outletRhMin: $(`cfgRhOutletMin${i}`)?.value,
        outletRhMax: $(`cfgRhOutletMax${i}`)?.value,
        tempSetpoint1: $(`cfgRhTempSp1${i}`)?.value,
        tempSetpoint2: $(`cfgRhTempSp2${i}`)?.value,
        tempHoldTime: $(`cfgRhHold${i}`)?.value,
      });
    }
    return bands;
  }

  function fillRhBandsForm(bands) {
    const list = Array.isArray(bands) ? bands : [];
    for (let i = 0; i < RH_BAND_COUNT; i += 1) {
      const band = list[i] || emptyRhBand();
      setInputValue($(`cfgRhTempMin${i}`), band.tempDiffMin);
      setInputValue($(`cfgRhTempMax${i}`), band.tempDiffMax);
      setInputValue($(`cfgRhOutletMin${i}`), band.outletRhMin);
      setInputValue($(`cfgRhOutletMax${i}`), band.outletRhMax);
      setInputValue($(`cfgRhTempSp1${i}`), band.tempSetpoint1);
      setInputValue($(`cfgRhTempSp2${i}`), band.tempSetpoint2);
      setInputValue($(`cfgRhHold${i}`), band.tempHoldTime);
    }
  }

  function emptyTempBand() {
    return {
      tempDiffMin: null,
      tempDiffMax: null,
      inletTarget: null,
      outletTarget: null,
      hysteresis: null,
      holdTime: null,
    };
  }

  function normalizeTempBand(raw = {}) {
    let tempDiffMin = toOptionalNumber(
      raw.tempDiffMin ?? raw.temp_diff_min ?? raw.tempDiffLow ?? raw.tempMin
    );
    let tempDiffMax = toOptionalNumber(
      raw.tempDiffMax ?? raw.temp_diff_max ?? raw.tempDiffHigh ?? raw.tempMax
    );
    if (tempDiffMin !== null && tempDiffMax !== null && tempDiffMin > tempDiffMax) {
      const swap = tempDiffMin;
      tempDiffMin = tempDiffMax;
      tempDiffMax = swap;
    }

    const hystRaw = toOptionalNumber(
      raw.hysteresis ?? raw.hyst ?? raw.tempHysteresis ?? raw.temp_hysteresis
    );
    const holdRaw = toOptionalNumber(
      raw.holdTime ?? raw.hold_time ?? raw.tempHoldTime ?? raw.temp_hold_time
    );

    return {
      tempDiffMin,
      tempDiffMax,
      inletTarget: toOptionalNumber(
        raw.inletTarget ?? raw.inlet_target ?? raw.inletTemp ?? raw.inlet_temp
      ),
      outletTarget: toOptionalNumber(
        raw.outletTarget ?? raw.outlet_target ?? raw.outletTemp ?? raw.outlet_temp
      ),
      hysteresis: hystRaw !== null && hystRaw < 0 ? 0 : hystRaw,
      holdTime: holdRaw !== null && holdRaw < 0 ? 0 : holdRaw,
    };
  }

  function normalizeTempAutomation(cfg = {}) {
    const source =
      cfg.tempAutomation && typeof cfg.tempAutomation === "object" ? cfg.tempAutomation : {};
    const enabled = Boolean(cfg.tempAutoEnabled ?? source.enabled);
    const rawBands = Array.isArray(cfg.tempBands)
      ? cfg.tempBands
      : Array.isArray(source.bands)
        ? source.bands
        : null;

    const bands = [];
    if (rawBands) {
      for (let i = 0; i < TEMP_BAND_COUNT; i += 1) {
        bands.push(normalizeTempBand(rawBands[i] || {}));
      }
      return { enabled, bands };
    }

    for (let i = 0; i < TEMP_BAND_COUNT; i += 1) {
      bands.push(emptyTempBand());
    }

    // Migrate older single inlet/outlet/hysteresis temp config into the first band.
    const legacyInlet = toOptionalNumber(cfg.tempInletTarget ?? source.inletTarget);
    const legacyOutlet = toOptionalNumber(cfg.tempOutletTarget ?? source.outletTarget);
    const legacyHysteresis = toOptionalNumber(cfg.tempHysteresis ?? source.hysteresis);
    if (legacyInlet !== null || legacyOutlet !== null || legacyHysteresis !== null) {
      bands[0] = normalizeTempBand({
        inletTarget: legacyInlet,
        outletTarget: legacyOutlet,
        hysteresis: legacyHysteresis ?? 1,
      });
    }

    return { enabled, bands };
  }

  function readTempBandsFromForm() {
    const bands = [];
    for (let i = 0; i < TEMP_BAND_COUNT; i += 1) {
      bands.push({
        tempDiffMin: $(`cfgTempDiffMin${i}`)?.value,
        tempDiffMax: $(`cfgTempDiffMax${i}`)?.value,
        inletTarget: $(`cfgTempInlet${i}`)?.value,
        outletTarget: $(`cfgTempOutlet${i}`)?.value,
        hysteresis: $(`cfgTempHyst${i}`)?.value,
        holdTime: $(`cfgTempHold${i}`)?.value,
      });
    }
    return bands;
  }

  function fillTempBandsForm(bands) {
    const list = Array.isArray(bands) ? bands : [];
    for (let i = 0; i < TEMP_BAND_COUNT; i += 1) {
      const band = list[i] || emptyTempBand();
      setInputValue($(`cfgTempDiffMin${i}`), band.tempDiffMin);
      setInputValue($(`cfgTempDiffMax${i}`), band.tempDiffMax);
      setInputValue($(`cfgTempInlet${i}`), band.inletTarget);
      setInputValue($(`cfgTempOutlet${i}`), band.outletTarget);
      setInputValue($(`cfgTempHyst${i}`), band.hysteresis);
      setInputValue($(`cfgTempHold${i}`), band.holdTime);
    }
  }

  function normalizeAutomation(cfg = {}) {
    const tempAutomation = normalizeTempAutomation(cfg);
    const rhAutomation = normalizeRhAutomation(cfg);

    // Only one automation type can be active at a time.
    if (tempAutomation.enabled && rhAutomation.enabled) {
      const prefer = String(cfg.preferAutomation || "").toLowerCase();
      if (prefer === "rh") {
        tempAutomation.enabled = false;
      } else {
        // Default: keep temperature, turn RH off (also covers prefer === "temp").
        rhAutomation.enabled = false;
      }
    }

    return {
      controlMode: normalizeControlMode(cfg.controlMode),
      manualSetpoints: normalizeManualSetpoints(cfg),
      tempAutomation,
      rhAutomation,
      damperSettings: normalizeDamperSettings(cfg),
    };
  }

  const savedConfig = loadConfig() || {};
  const savedAutomation = normalizeAutomation(savedConfig);
  const state = {
    messages: 0,
    history: [],
    maxHistory: Math.min(Math.max(Number(savedConfig.maxHistory) || 40, 5), 200),
    deviceNameOverride: typeof savedConfig.deviceName === "string" ? savedConfig.deviceName.trim() : "",
    machineStart: normalizeMachineStart(savedConfig.machineStart),
    runMode: normalizeRunMode(savedConfig.runMode ?? savedConfig.automationMode),
    emergencyStop: Boolean(savedConfig.emergencyStop),
    controlMode: savedAutomation.controlMode,
    manualSetpoints: savedAutomation.manualSetpoints,
    tempAutomation: savedAutomation.tempAutomation,
    rhAutomation: savedAutomation.rhAutomation,
    damperSettings: savedAutomation.damperSettings,
    lastLiveDevice: null,
    user: null,
    stream: null,
  };

  if (state.runMode === "manual") {
    state.controlMode = "manual";
  } else {
    state.controlMode = "automation";
    if (state.runMode === "temp") {
      state.tempAutomation = { ...state.tempAutomation, enabled: true };
      state.rhAutomation = { ...state.rhAutomation, enabled: false };
    } else if (state.runMode === "rh") {
      state.rhAutomation = { ...state.rhAutomation, enabled: true };
      state.tempAutomation = { ...state.tempAutomation, enabled: false };
    }
  }
  if (state.emergencyStop) {
    state.machineStart = "off";
  }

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

    updateBoxes(data);
    pushHistory(data, ts);
  }

  function setInputValue(el, value) {
    if (!el) return;
    el.value = value === null || value === undefined ? "" : String(value);
  }

  function setAutomationSubView(view) {
    const next = view === "temp" || view === "rh" ? view : "chooser";
    const showChooser = next === "chooser";
    const showTemp = next === "temp";
    const showRh = next === "rh";

    if (els.automationTypeChooser) els.automationTypeChooser.hidden = !showChooser;
    if (els.automationTempPanel) els.automationTempPanel.hidden = !showTemp;
    if (els.automationRhPanel) els.automationRhPanel.hidden = !showRh;

    if (els.cfgAutoTempOptionBtn) {
      els.cfgAutoTempOptionBtn.classList.toggle("is-active", showTemp);
      els.cfgAutoTempOptionBtn.setAttribute("aria-pressed", showTemp ? "true" : "false");
    }
    if (els.cfgAutoRhOptionBtn) {
      els.cfgAutoRhOptionBtn.classList.toggle("is-active", showRh);
      els.cfgAutoRhOptionBtn.setAttribute("aria-pressed", showRh ? "true" : "false");
    }
  }

  function setControlModeUI(mode) {
    // "damper" is a settings panel tab only — control mode stays manual/automation
    const section = mode === "damper" ? "damper" : normalizeControlMode(mode);
    if (section !== "damper" && els.cfgControlMode) {
      els.cfgControlMode.value = section;
    }

    const isManual = section === "manual";
    const isAutomation = section === "automation";
    const isDamper = section === "damper";

    if (els.manualConfigPanel) els.manualConfigPanel.hidden = !isManual;
    if (els.automationConfigPanel) els.automationConfigPanel.hidden = !isAutomation;
    if (els.damperConfigPanel) els.damperConfigPanel.hidden = !isDamper;

    // Automation always starts on the Temp / RH chooser
    if (isAutomation) setAutomationSubView("chooser");
    else setAutomationSubView("chooser");

    if (els.cfgModeManualBtn) {
      els.cfgModeManualBtn.classList.toggle("is-active", isManual);
      els.cfgModeManualBtn.setAttribute("aria-selected", isManual ? "true" : "false");
    }
    if (els.cfgModeAutomationBtn) {
      els.cfgModeAutomationBtn.classList.toggle("is-active", isAutomation);
      els.cfgModeAutomationBtn.setAttribute("aria-selected", isAutomation ? "true" : "false");
    }
    if (els.cfgModeDamperBtn) {
      els.cfgModeDamperBtn.classList.toggle("is-active", isDamper);
      els.cfgModeDamperBtn.setAttribute("aria-selected", isDamper ? "true" : "false");
    }
  }

  function updateMachineStatusHint() {
    if (!els.cfgMachineStatusHint) return;
    const startLabel = state.machineStart === "on" ? "ON" : "OFF";
    const mode = runModeLabel(state.runMode);
    const estop = state.emergencyStop ? " · EMERGENCY STOP" : "";
    els.cfgMachineStatusHint.textContent = `Start ${startLabel} · Mode ${mode}${estop}`;
  }

  function setMachineStartUI(value, { clearEmergency = false } = {}) {
    let next = normalizeMachineStart(value);
    if (clearEmergency) state.emergencyStop = false;
    if (state.emergencyStop) next = "off";
    state.machineStart = next;

    if (els.cfgMachineStart) els.cfgMachineStart.value = next;
    if (els.cfgStartOnBtn) {
      const on = next === "on";
      els.cfgStartOnBtn.classList.toggle("is-active", on);
      els.cfgStartOnBtn.setAttribute("aria-pressed", on ? "true" : "false");
    }
    if (els.cfgStartOffBtn) {
      const off = next !== "on";
      els.cfgStartOffBtn.classList.toggle("is-active", off);
      els.cfgStartOffBtn.setAttribute("aria-pressed", off ? "true" : "false");
    }
    if (els.cfgEmergencyStopBtn) {
      els.cfgEmergencyStopBtn.classList.toggle("is-latched", Boolean(state.emergencyStop));
    }
    if (els.machineControlSection) {
      els.machineControlSection.classList.toggle("is-emergency", Boolean(state.emergencyStop));
    }
    updateMachineStatusHint();
  }

  function applyRunModeToSettings(mode) {
    const next = normalizeRunMode(mode);
    state.runMode = next;
    if (els.cfgRunMode) els.cfgRunMode.value = next;

    if (els.cfgRunModeManualBtn) {
      const active = next === "manual";
      els.cfgRunModeManualBtn.classList.toggle("is-active", active);
      els.cfgRunModeManualBtn.setAttribute("aria-pressed", active ? "true" : "false");
    }
    if (els.cfgRunModeTempBtn) {
      const active = next === "temp";
      els.cfgRunModeTempBtn.classList.toggle("is-active", active);
      els.cfgRunModeTempBtn.setAttribute("aria-pressed", active ? "true" : "false");
    }
    if (els.cfgRunModeRhBtn) {
      const active = next === "rh";
      els.cfgRunModeRhBtn.classList.toggle("is-active", active);
      els.cfgRunModeRhBtn.setAttribute("aria-pressed", active ? "true" : "false");
    }

    if (next === "manual") {
      state.controlMode = "manual";
      state.tempAutomation = { ...state.tempAutomation, enabled: false };
      state.rhAutomation = { ...state.rhAutomation, enabled: false };
      setControlModeUI("manual");
    } else if (next === "temp") {
      state.controlMode = "automation";
      state.tempAutomation = { ...state.tempAutomation, enabled: true };
      state.rhAutomation = { ...state.rhAutomation, enabled: false };
      setControlModeUI("automation");
      setAutomationSubView("temp");
    } else {
      state.controlMode = "automation";
      state.rhAutomation = { ...state.rhAutomation, enabled: true };
      state.tempAutomation = { ...state.tempAutomation, enabled: false };
      setControlModeUI("automation");
      setAutomationSubView("rh");
    }

    updateMachineStatusHint();
  }

  function setRunModeUI(mode) {
    applyRunModeToSettings(mode);
  }

  function persistMachineControls() {
    const existing = loadConfig() || {};
    saveConfig({
      ...existing,
      deviceName: state.deviceNameOverride,
      maxHistory: state.maxHistory,
      machineStart: state.machineStart,
      runMode: state.runMode,
      emergencyStop: state.emergencyStop,
      controlMode: state.controlMode,
      manualSetpoints: state.manualSetpoints,
      tempAutomation: state.tempAutomation,
      rhAutomation: state.rhAutomation,
      damperSettings: state.damperSettings,
    });
  }

  async function sendMachineCommand(extra = {}) {
    const body = {
      start: state.machineStart === "on",
      mode: state.runMode,
      emergencyStop: Boolean(state.emergencyStop),
      ...extra,
    };
    try {
      await api("/api/command", {
        method: "POST",
        body: JSON.stringify(body),
      });
      return true;
    } catch (err) {
      // Local UI still works if command publish is unavailable.
      console.warn("[command]", err.message || err);
      return false;
    }
  }

  function fillConfigForm() {
    if (!els.configForm) return;
    els.cfgDeviceName.value = state.deviceNameOverride || "";

    setMachineStartUI(state.machineStart);
    setRunModeUI(state.runMode);
    setControlModeUI(state.controlMode === "automation" || state.runMode !== "manual" ? state.controlMode : state.controlMode);

    setInputValue(els.cfgManualInletTemp, state.manualSetpoints.inletTemp);
    setInputValue(els.cfgManualInletRh, state.manualSetpoints.inletRh);
    setInputValue(els.cfgManualOutletTemp, state.manualSetpoints.outletTemp);
    setInputValue(els.cfgManualOutletRh, state.manualSetpoints.outletRh);

    fillTempBandsForm(state.tempAutomation?.bands);
    fillRhBandsForm(state.rhAutomation?.bands);

    fillDamperBandsForm(state.damperSettings?.bands);
    updateMachineStatusHint();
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

  if (els.cfgStartOnBtn) {
    els.cfgStartOnBtn.addEventListener("click", async () => {
      if (state.emergencyStop) {
        toast("Clear emergency stop first (press OFF, then ON)", "warn");
        return;
      }
      setMachineStartUI("on", { clearEmergency: true });
      persistMachineControls();
      const ok = await sendMachineCommand({ action: "start" });
      toast(ok ? "Start ON sent" : "Start ON (local only)", ok ? "info" : "warn");
    });
  }
  if (els.cfgStartOffBtn) {
    els.cfgStartOffBtn.addEventListener("click", async () => {
      setMachineStartUI("off", { clearEmergency: true });
      persistMachineControls();
      const ok = await sendMachineCommand({ action: "stop" });
      toast(ok ? "Start OFF sent" : "Start OFF (local only)", ok ? "info" : "warn");
    });
  }
  if (els.cfgRunModeManualBtn) {
    els.cfgRunModeManualBtn.addEventListener("click", async () => {
      setRunModeUI("manual");
      persistMachineControls();
      const ok = await sendMachineCommand({ action: "mode", mode: "manual" });
      toast(ok ? "Mode: Manual" : "Mode: Manual (local)", ok ? "info" : "warn");
    });
  }
  if (els.cfgRunModeTempBtn) {
    els.cfgRunModeTempBtn.addEventListener("click", async () => {
      setRunModeUI("temp");
      persistMachineControls();
      const ok = await sendMachineCommand({ action: "mode", mode: "temp" });
      toast(ok ? "Mode: Temp automation" : "Mode: Temp (local)", ok ? "info" : "warn");
    });
  }
  if (els.cfgRunModeRhBtn) {
    els.cfgRunModeRhBtn.addEventListener("click", async () => {
      setRunModeUI("rh");
      persistMachineControls();
      const ok = await sendMachineCommand({ action: "mode", mode: "rh" });
      toast(ok ? "Mode: RH automation" : "Mode: RH (local)", ok ? "info" : "warn");
    });
  }
  if (els.cfgEmergencyStopBtn) {
    els.cfgEmergencyStopBtn.addEventListener("click", async () => {
      state.emergencyStop = true;
      setMachineStartUI("off");
      persistMachineControls();
      const ok = await sendMachineCommand({ action: "emergency_stop", emergencyStop: true, start: false });
      toast(ok ? "EMERGENCY STOP sent" : "EMERGENCY STOP (local)", "error");
    });
  }

  if (els.cfgModeManualBtn) {
    els.cfgModeManualBtn.addEventListener("click", () => {
      setControlModeUI("manual");
      setRunModeUI("manual");
    });
  }
  if (els.cfgModeAutomationBtn) {
    els.cfgModeAutomationBtn.addEventListener("click", () => {
      setControlModeUI("automation");
      if (state.runMode === "manual") setRunModeUI("temp");
      else setRunModeUI(state.runMode);
    });
  }
  if (els.cfgModeDamperBtn) {
    els.cfgModeDamperBtn.addEventListener("click", () => setControlModeUI("damper"));
  }
  if (els.cfgAutoTempOptionBtn) {
    els.cfgAutoTempOptionBtn.addEventListener("click", () => {
      setAutomationSubView("temp");
      setRunModeUI("temp");
    });
  }
  if (els.cfgAutoRhOptionBtn) {
    els.cfgAutoRhOptionBtn.addEventListener("click", () => {
      setAutomationSubView("rh");
      setRunModeUI("rh");
    });
  }
  if (els.cfgAutoTempBackBtn) {
    els.cfgAutoTempBackBtn.addEventListener("click", () => setAutomationSubView("chooser"));
  }
  if (els.cfgAutoRhBackBtn) {
    els.cfgAutoRhBackBtn.addEventListener("click", () => setAutomationSubView("chooser"));
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && els.configModal && !els.configModal.hidden) {
      closeConfigModal();
    }
  });

  if (els.configForm) {
    els.configForm.addEventListener("submit", (event) => {
      event.preventDefault();

      const deviceName = String(els.cfgDeviceName.value || "").trim();
      const runMode = normalizeRunMode(els.cfgRunMode?.value || state.runMode);
      const machineStart = state.emergencyStop
        ? "off"
        : normalizeMachineStart(els.cfgMachineStart?.value || state.machineStart);

      const preferAutomation =
        runMode === "rh" ? "rh" : runMode === "temp" ? "temp" : undefined;
      const automation = normalizeAutomation({
        controlMode: runMode === "manual" ? "manual" : "automation",
        preferAutomation,
        manualInletTemp: els.cfgManualInletTemp?.value,
        manualInletRh: els.cfgManualInletRh?.value,
        manualOutletTemp: els.cfgManualOutletTemp?.value,
        manualOutletRh: els.cfgManualOutletRh?.value,
        tempAutoEnabled: runMode === "temp",
        tempBands: readTempBandsFromForm(),
        rhAutoEnabled: runMode === "rh",
        rhBands: readRhBandsFromForm(),
        damperBands: readDamperBandsFromForm(),
      });

      state.deviceNameOverride = deviceName;
      state.machineStart = machineStart;
      state.runMode = runMode;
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
        maxHistory: state.maxHistory,
        machineStart: state.machineStart,
        runMode: state.runMode,
        emergencyStop: state.emergencyStop,
        controlMode: state.controlMode,
        manualSetpoints: state.manualSetpoints,
        tempAutomation: state.tempAutomation,
        rhAutomation: state.rhAutomation,
        damperSettings: state.damperSettings,
      });
      applyDeviceName();
      sendMachineCommand({ action: "save" });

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
