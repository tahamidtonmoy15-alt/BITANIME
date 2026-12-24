/* BitAnime Pro v178.0 (Build 260) — Bundled Application */
(function () {
"use strict";

// === src/v178/js/00-config.js ===
// BitAnime Pro v178.0 (Build 260) — Configuration, Theme Constants & Hue/Contrast Guard
(function initConfig() {
  const BA = (window.__BA178 = window.__BA178 || {});

  const APP_VERSION = "178.0";
  const APP_BUILD = 260;
  const STATE_SCHEMA_VERSION = "v178.0_b260";

  const THEME = Object.freeze({
    bgBlack: "#000000",
    bgSurface: "#0A0B0E",
    bgCard: "#121319",
    bgElevated: "#191B23",
    pinkPrimary: "#FF4081",
    pinkDeep: "#C2185B",
    pinkSoft: "#FF80AB",
    textPrimary: "#FFFFFF",
    textSecondary: "#C9CCD6",
    textMuted: "#8A8E9E"
  });

  const TABS = Object.freeze(["HOME", "WEEKLY", "DOWNLOADS", "MYLIST", "CLOUD"]);

  window.__BITANIME_BUILD_META = Object.freeze({
    version: "v" + APP_VERSION,
    versionNum: APP_VERSION,
    build: String(APP_BUILD)
  });

  function hexToRgb(hex) {
    const clean = String(hex || "").trim().replace(/^#/, "");
    if (!/^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(clean)) return null;
    const full = clean.length === 3
      ? clean.split("").map((c) => c + c).join("")
      : clean;
    const num = parseInt(full, 16);
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255
    };
  }

  function rgbToHex(r, g, b) {
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    return "#" + [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
  }

  function rgbToHsl(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rn) h = ((gn - bn) / d) + (gn < bn ? 6 : 0);
      else if (max === gn) h = ((bn - rn) / d) + 2;
      else h = ((rn - gn) / d) + 4;
      h *= 60;
    }
    return { h: Math.round(h) % 360, s: s * 100, l: l * 100 };
  }

  function hslToRgb(h, s, l) {
    const hn = (((h % 360) + 360) % 360) / 360;
    const sn = Math.max(0, Math.min(100, s)) / 100;
    const ln = Math.max(0, Math.min(100, l)) / 100;
    if (sn === 0) {
      const v = Math.round(ln * 255);
      return { r: v, g: v, b: v };
    }
    const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
    const p = 2 * ln - q;
    const hue2rgb = (t) => {
      let tn = t;
      if (tn < 0) tn += 1;
      if (tn > 1) tn -= 1;
      if (tn < 1 / 6) return p + (q - p) * 6 * tn;
      if (tn < 1 / 2) return q;
      if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
      return p;
    };
    return {
      r: Math.round(hue2rgb(hn + 1 / 3) * 255),
      g: Math.round(hue2rgb(hn) * 255),
      b: Math.round(hue2rgb(hn - 1 / 3) * 255)
    };
  }

  function relativeLuminance(rgb) {
    const toLin = (c) => {
      const n = c / 255;
      return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLin(rgb.r) + 0.7152 * toLin(rgb.g) + 0.0722 * toLin(rgb.b);
  }

  function contrastRatio(hexA, hexB) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    if (!a || !b) return 1;
    const la = relativeLuminance(a);
    const lb = relativeLuminance(b);
    const hi = Math.max(la, lb);
    const lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }

  // Mandatory No-Orange Hue Guard (remaps 18-62 deg to rose-crimson/mauve/burgundy)
  // + WCAG AA (>= 4.5:1) contrast sanitizer against dark surfaces
  function sanitizeAccentHex(inputHex, bgHex) {
    const bg = bgHex || THEME.bgCard;
    const parsed = hexToRgb(inputHex);
    if (!parsed) return THEME.pinkPrimary;

    let { h, s, l } = rgbToHsl(parsed.r, parsed.g, parsed.b);

    // Hard no-orange guard: remap hue 18..62 deg to rose-crimson (338 deg) or dusty rose (342 deg)
    if (h >= 18 && h <= 62) {
      h = s >= 45 ? 338 : 344;
      s = Math.max(55, Math.min(82, s));
      l = Math.max(58, Math.min(72, l));
    }

    // Ensure chromatic readability against dark background (WCAG AA >= 4.5:1)
    let rgb = hslToRgb(h, s, l);
    let hex = rgbToHex(rgb.r, rgb.g, rgb.b);
    let tries = 0;
    while (contrastRatio(hex, bg) < 4.5 && l < 88 && tries < 24) {
      l = Math.min(88, l + 3);
      rgb = hslToRgb(h, s, l);
      hex = rgbToHex(rgb.r, rgb.g, rgb.b);
      tries += 1;
    }

    // Re-check final RGB hue to guarantee zero drift back into 18..62 deg
    const finalHsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    if (finalHsl.h >= 18 && finalHsl.h <= 62) {
      return THEME.pinkPrimary;
    }
    return contrastRatio(hex, bg) >= 4.5 ? hex : THEME.pinkSoft;
  }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  let toastTimer = 0;
  function showToast(message, durationMs) {
    const host = document.getElementById("toastHost");
    if (!host || !message) return;
    host.textContent = "";
    const el = document.createElement("div");
    el.className = "ba-toast";
    el.textContent = String(message);
    host.appendChild(el);
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (host.contains(el)) el.remove();
    }, Number(durationMs) || 2400);
  }

  BA.config = Object.freeze({
    APP_VERSION,
    APP_BUILD,
    STATE_SCHEMA_VERSION,
    THEME,
    TABS,
    hexToRgb,
    rgbToHex,
    rgbToHsl,
    hslToRgb,
    contrastRatio,
    sanitizeAccentHex,
    esc,
    showToast
  });
})();

// === src/v178/js/01-state.js ===
// BitAnime Pro v178.0 (Build 260) — Versioned State Store & Legacy Storage Purge
(function initState() {
  const BA = (window.__BA178 = window.__BA178 || {});
  const cfg = BA.config;

  const SCHEMA_KEY = "bitanime_schema_ver";
  const STATE_KEY = "bitanime_state_v178";
  const CLOUD_LOCKS_KEY = "bitanime_cloud_locks_v178";

  const PRESERVED_KEYS = new Set([SCHEMA_KEY, STATE_KEY, CLOUD_LOCKS_KEY]);
  const LEGACY_KEY_RE = /^(?:bitanime_|v1[0-7]\d_|animeList|heroSlides|cachedCatalog|cloudEpisodes|weeklyShows|myList|watchHistory)/i;

  function purgeStaleLegacyStorage() {
    let purgedCount = 0;
    try {
      const storedVer = localStorage.getItem(SCHEMA_KEY);
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (!key || PRESERVED_KEYS.has(key)) continue;
        if (storedVer !== cfg.STATE_SCHEMA_VERSION || LEGACY_KEY_RE.test(key)) {
          if (LEGACY_KEY_RE.test(key)) keysToRemove.push(key);
        }
      }
      for (let i = 0; i < keysToRemove.length; i += 1) {
        localStorage.removeItem(keysToRemove[i]);
        purgedCount += 1;
      }
      if (storedVer !== cfg.STATE_SCHEMA_VERSION) {
        localStorage.removeItem(STATE_KEY);
        localStorage.setItem(SCHEMA_KEY, cfg.STATE_SCHEMA_VERSION);
      }
    } catch (_) {
      // Storage unavailable (e.g. restricted sandbox)
    }
    return purgedCount;
  }

  function loadPersistedState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  const state = {
    activeTab: "HOME",
    previousTab: "HOME",
    openOverlays: [],
    purgedLegacyKeys: 0,
    persisted: {}
  };

  const listeners = new Set();

  function emit(reason) {
    listeners.forEach((fn) => {
      try {
        fn(state, reason);
      } catch (err) {
        console.error("v178 state subscriber error:", err);
      }
    });
  }

  function savePersistedState(patch) {
    if (patch && typeof patch === "object") {
      state.persisted = Object.assign({}, state.persisted, patch, {
        schemaVersion: cfg.STATE_SCHEMA_VERSION,
        updatedAt: Date.now()
      });
    }
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state.persisted));
    } catch (_) {
      // Ignore quota failures safely
    }
  }

  function resetLocalUiCache() {
    try {
      localStorage.removeItem(STATE_KEY);
      state.persisted = {};
    } catch (_) {}
    emit("cache-reset");
  }

  function subscribe(fn) {
    if (typeof fn === "function") listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function init() {
    state.purgedLegacyKeys = purgeStaleLegacyStorage();
    state.persisted = loadPersistedState();
    emit("boot");
    return state;
  }

  BA.state = {
    SCHEMA_KEY,
    STATE_KEY,
    CLOUD_LOCKS_KEY,
    data: state,
    init,
    purgeStaleLegacyStorage,
    savePersistedState,
    resetLocalUiCache,
    subscribe,
    emit
  };
})();

// === src/v178/js/02-bridge.js ===
// BitAnime Pro v178.0 (Build 260) — Native Android WebView Bridge & Event Dispatch
(function initBridge() {
  const BA = (window.__BA178 = window.__BA178 || {});

  function getNative() {
    return window.BitAnimeDrive || window.BitAnimeAndroid || null;
  }

  function isNative() {
    return Boolean(getNative());
  }

  function emitNativeEvent(eventName, detail) {
    try {
      window.dispatchEvent(new CustomEvent(eventName, { detail }));
    } catch (_) {}
  }

  function getDriveStatus() {
    const native = getNative();
    if (!native || typeof native.driveGetStatusJson !== "function") {
      return { connected: false, accountEmail: "", displayName: "", photoUrl: "", rootFolder: "BITANIME CLOUD" };
    }
    try {
      const raw = native.driveGetStatusJson();
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      return parsed && typeof parsed === "object" ? parsed : { connected: false };
    } catch (_) {
      return { connected: false };
    }
  }

  function loadPermanentCloudOverrides() {
    const native = getNative();
    if (!native || typeof native.loadPermanentCloudOverrides !== "function") return null;
    try {
      const raw = native.loadPermanentCloudOverrides();
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function savePermanentCloudOverrides(obj) {
    const native = getNative();
    if (!native || typeof native.savePermanentCloudOverrides !== "function") return false;
    try {
      return Boolean(native.savePermanentCloudOverrides(JSON.stringify(obj || {})));
    } catch (_) {
      return false;
    }
  }

  function installGlobalCallbacks() {
    window.__onBitAnimeDriveStatus = (status) => emitNativeEvent("bitanime:drive-status", status);
    window.__onBitAnimeDriveSynced = (payload) => emitNativeEvent("bitanime:drive-synced", payload);
    window.__onBitAnimeDriveUploadProgress = (progress) => emitNativeEvent("bitanime:drive-upload-progress", progress);
    window.__onBitAnimeDriveError = (message) => emitNativeEvent("bitanime:drive-error", { message });
    window.__onBitAnimeDriveDownloadProgress = (progress) => emitNativeEvent("bitanime:drive-download-progress", progress);
    window.__onBitAnimeDriveOfflineReady = (record) => emitNativeEvent("bitanime:drive-offline-ready", record);
    window.__onBitAnimeDriveFileDeleted = (result) => emitNativeEvent("bitanime:drive-file-deleted", result);
    window.__onBitAnimeDriveStorageQuota = (quota) => emitNativeEvent("bitanime:drive-storage-quota", quota);
    window.__onBitAnimeDriveUserSyncRestored = (syncPayload) => emitNativeEvent("bitanime:drive-user-sync-restored", syncPayload);

    window.__bitAnimeNativeStateChanged = (stateName) => emitNativeEvent("bitanime:player-state", { state: stateName });
    window.__bitAnimeNativeProgress = (posMs, durMs) => emitNativeEvent("bitanime:player-progress", { posMs, durMs });
    window.__bitAnimeNativePlayerNav = (direction) => emitNativeEvent("bitanime:player-nav", { direction });
    window.__bitAnimeRequestNativeEpPicker = () => emitNativeEvent("bitanime:player-ep-picker", {});
    window.__bitAnimeNativeVlcReturned = (posMs, durMs) => emitNativeEvent("bitanime:player-vlc-returned", { posMs, durMs });
    window.__bitAnimeOtaEvent = (payload) => emitNativeEvent("bitanime:ota", payload);
    window.__bitAnimeOnNetworkChange = (online, netType) => emitNativeEvent("bitanime:network", { online: Boolean(online), netType: String(netType || "") });
  }

  BA.bridge = {
    getNative,
    isNative,
    getDriveStatus,
    loadPermanentCloudOverrides,
    savePermanentCloudOverrides,
    installGlobalCallbacks
  };
})();

// === src/v178/js/03-router.js ===
// BitAnime Pro v178.0 (Build 260) — Tap-Only Router, Overlay Stack & Universal Back/X Contract
(function initRouter() {
  const BA = (window.__BA178 = window.__BA178 || {});
  const cfg = BA.config;
  const store = BA.state;

  const TAB_TO_VIEW_ID = Object.freeze({
    HOME: "view-home",
    WEEKLY: "view-weekly",
    DOWNLOADS: "view-downloads",
    MYLIST: "view-mylist",
    CLOUD: "view-cloud"
  });

  const OVERLAY_ORDER = ["trailerModal", "settingsModal", "searchOverlay", "detailModal"];

  function getEl(id) {
    return document.getElementById(id);
  }

  function isOverlayOpen(id) {
    const el = getEl(id);
    return Boolean(el && !el.hidden);
  }

  function openOverlay(id) {
    const el = getEl(id);
    if (!el) return false;
    el.hidden = false;
    if (!store.data.openOverlays.includes(id)) {
      store.data.openOverlays.push(id);
    }
    if (id === "searchOverlay") {
      const inp = getEl("searchInput");
      if (inp) {
        try { inp.focus(); } catch (_) {}
      }
    }
    if (id === "detailModal") {
      el.scrollTop = 0;
    }
    store.emit("overlay-open:" + id);
    return true;
  }

  function closeOverlay(id) {
    const el = getEl(id);
    if (!el) return false;
    const wasOpen = !el.hidden;
    el.hidden = true;
    store.data.openOverlays = store.data.openOverlays.filter((x) => x !== id);
    if (id === "searchOverlay") {
      const inp = getEl("searchInput");
      if (inp) inp.blur();
    }
    if (wasOpen) store.emit("overlay-close:" + id);
    return wasOpen;
  }

  function closeAllOverlays() {
    OVERLAY_ORDER.forEach((id) => closeOverlay(id));
  }

  function switchTab(tabId) {
    const next = String(tabId || "").toUpperCase();
    if (!cfg.TABS.includes(next)) return false;

    closeAllOverlays();

    if (store.data.activeTab !== next) {
      store.data.previousTab = store.data.activeTab;
      store.data.activeTab = next;
    }

    // Update tab views
    cfg.TABS.forEach((t) => {
      const view = getEl(TAB_TO_VIEW_ID[t]);
      if (view) view.classList.toggle("is-active", t === next);
    });

    // Update flat black fixed bottom bar buttons (strict tap-only state)
    const nav = getEl("bottomNav");
    if (nav) {
      nav.querySelectorAll(".bottom-nav-btn").forEach((btn) => {
        const isAct = btn.getAttribute("data-tab") === next;
        btn.classList.toggle("is-active", isAct);
        if (isAct) btn.setAttribute("aria-current", "page");
        else btn.removeAttribute("aria-current");
      });
    }

    window.scrollTo(0, 0);
    store.emit("tab:" + next);
    return true;
  }

  function handleBack() {
    for (let i = 0; i < OVERLAY_ORDER.length; i += 1) {
      const id = OVERLAY_ORDER[i];
      if (isOverlayOpen(id)) {
        closeOverlay(id);
        return "handled";
      }
    }
    if (store.data.activeTab !== "HOME") {
      switchTab("HOME");
      return "handled";
    }
    return "exit";
  }

  function bindNavigation() {
    // 1. Tap-only bottom navigation (ZERO swipe listeners!)
    const nav = getEl("bottomNav");
    if (nav && !nav.dataset.bound) {
      nav.dataset.bound = "1";
      nav.addEventListener("click", (e) => {
        const btn = e.target && e.target.closest ? e.target.closest(".bottom-nav-btn[data-tab]") : null;
        if (!btn) return;
        switchTab(btn.getAttribute("data-tab"));
      });
    }

    // 2. Top header bar actions
    const brandBtn = getEl("brandHomeBtn");
    if (brandBtn) brandBtn.addEventListener("click", () => switchTab("HOME"));

    const addBtn = getEl("topAddBtn");
    if (addBtn) addBtn.addEventListener("click", () => switchTab("CLOUD"));

    const settingsBtn = getEl("topSettingsBtn");
    if (settingsBtn) settingsBtn.addEventListener("click", () => openOverlay("settingsModal"));

    const searchBtn = getEl("topSearchBtn");
    if (searchBtn) searchBtn.addEventListener("click", () => openOverlay("searchOverlay"));

    // 3. Universal X / close buttons audit (P88)
    // Search top-corner X ALWAYS closes Search and returns to previous screen (never merely clears text!)
    const searchBackClose = getEl("searchBackCloseBtn");
    if (searchBackClose) {
      searchBackClose.addEventListener("click", () => closeOverlay("searchOverlay"));
    }

    // Separate inline input clear button (only clears query text when non-empty)
    const searchInput = getEl("searchInput");
    const searchClear = getEl("searchClearTextBtn");
    if (searchInput && searchClear) {
      const syncClearBtn = () => {
        searchClear.hidden = searchInput.value.length === 0;
      };
      searchInput.addEventListener("input", syncClearBtn);
      searchClear.addEventListener("click", () => {
        searchInput.value = "";
        syncClearBtn();
        searchInput.focus();
      });
    }

    const detailClose = getEl("detailCloseBtn");
    if (detailClose) detailClose.addEventListener("click", () => closeOverlay("detailModal"));

    const trailerClose = getEl("trailerCloseBtn");
    if (trailerClose) trailerClose.addEventListener("click", () => closeOverlay("trailerModal"));

    const settingsClose = getEl("settingsCloseBtn");
    if (settingsClose) settingsClose.addEventListener("click", () => closeOverlay("settingsModal"));

    const purgeBtn = getEl("settingsPurgeCacheBtn");
    if (purgeBtn) {
      purgeBtn.addEventListener("click", () => {
        store.resetLocalUiCache();
        cfg.showToast("Local UI cache reset (Cloud locks preserved)");
      });
    }

    // Keyboard Escape mirrors Android hardware Back
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") handleBack();
    });

    // Expose Android hardware back hook required by MainActivity.java
    window.__bitAnimeHandleBack = handleBack;
  }

  BA.router = {
    switchTab,
    openOverlay,
    closeOverlay,
    closeAllOverlays,
    isOverlayOpen,
    handleBack,
    bindNavigation
  };
})();

// === src/v178/js/99-boot.js ===
// BitAnime Pro v178.0 (Build 260) — Application Entry Point
(function bootBitAnimeV178() {
  const BA = (window.__BA178 = window.__BA178 || {});

  function start() {
    BA.state.init();
    BA.bridge.installGlobalCallbacks();
    BA.router.bindNavigation();

    // Reflect live runtime status in M1 shell indicators (real runtime values, zero fake placeholders)
    const schemaEl = document.getElementById("m1SchemaStatus");
    if (schemaEl) schemaEl.textContent = BA.config.STATE_SCHEMA_VERSION;

    const bridgeEl = document.getElementById("m1BridgeStatus");
    if (bridgeEl) bridgeEl.textContent = BA.bridge.isNative() ? "Native Connected" : "Web Preview";

    window.__BITANIME_V178_READY = true;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();

})();
