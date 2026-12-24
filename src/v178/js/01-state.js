// BitAnime Pro v178.0 (Build 260) — Versioned State Store & Legacy Storage Purge
(function initState() {
  const BA = (window.__BA178 = window.__BA178 || {});
  const cfg = BA.config;

  const SCHEMA_KEY = "bitanime_schema_ver";
  const STATE_KEY = "bitanime_state_v178";
  const ENRICH_KEY = "bitanime_enrich_v178";
  const LIBRARY_KEY = "bitanime_library_v178";
  const CLOUD_LOCKS_KEY = "bitanime_cloud_locks_v178";

  const PRESERVED_KEYS = new Set([SCHEMA_KEY, STATE_KEY, ENRICH_KEY, LIBRARY_KEY, CLOUD_LOCKS_KEY]);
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
        localStorage.removeItem(ENRICH_KEY);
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
