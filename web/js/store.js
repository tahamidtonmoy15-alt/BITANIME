// BitAnime Pro v178.0 (Build 260) — Versioned State Store, Immutable Seed Catalog, Exact-Title Matcher & Boot Repair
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
// BitAnime Pro v178.0 (Build 260) — Immutable Seed Store, Exact-Title Matcher & Boot Repair
(function initCatalog() {
  const BA = (window.__BA178 = window.__BA178 || {});
  const cfg = BA.config;

  const ENRICH_STORAGE_KEY = "bitanime_enrich_v178";
  const LIBRARY_STORAGE_KEY = "bitanime_library_v178";

  const BLEACH_2026_ANILIST_ID = 185874;
  const BLEACH_2026_MAL_ID = 60636;
  const FORBIDDEN_BLEACH_MAL_ID = 60602;

  const DAY_SHORT_TO_FULL = Object.freeze({
    Sat: "Saturday",
    Sun: "Sunday",
    Mon: "Monday",
    Tue: "Tuesday",
    Wed: "Wednesday",
    Thu: "Thursday",
    Fri: "Friday"
  });

  const WEEKDAYS_ORDER = Object.freeze([
    "Saturday",
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday"
  ]);

  const STATUS_CODE_TO_LIST = Object.freeze({
    W: "WATCHING",
    C: "COMPLETED",
    P: "PLAN"
  });

  const VALID_LIST_STATUSES = new Set(["WATCHING", "COMPLETED", "PLAN", ""]);

  function deepFreeze(obj) {
    if (!obj || typeof obj !== "object" || Object.isFrozen(obj)) return obj;
    Object.freeze(obj);
    Object.keys(obj).forEach((k) => {
      deepFreeze(obj[k]);
    });
    return obj;
  }

  function expandUrl(val, pfx) {
    const s = String(val || "").trim();
    if (!s) return "";
    if (s.length > 2 && s[1] === ":" && pfx && pfx[s[0]]) {
      return pfx[s[0]] + s.slice(2);
    }
    return s;
  }

  function normalizeExactTitle(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/['\u2018\u2019`]/g, "")
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  // Extract explicit season/part/movie designator so "Title Season 2" never matches "Title"
  function extractDesignator(str) {
    const t = String(str || "").toLowerCase();
    const parts = [];
    const sMatch = t.match(/\b(?:season\s*(\d{1,2})|(\d{1,2})(?:st|nd|rd|th)\s*season|\bs(\d{1,2})\b)/i);
    if (sMatch) {
      const n = Number(sMatch[1] || sMatch[2] || sMatch[3] || 0);
      if (n > 1) parts.push("s" + n);
    }
    const pMatch = t.match(/\b(?:part|cour)\s*(\d{1,2})\b/i);
    if (pMatch) {
      const p = Number(pMatch[1] || 0);
      if (p > 1) parts.push("p" + p);
    }
    if (/\b(?:movie|film)\b/i.test(t) || /\b0\b/.test(t)) {
      if (/\b0\b/.test(t)) parts.push("zero");
      else parts.push("movie");
    }
    return parts.join("|");
  }

  function collectSeedTitleSet(seedItem) {
    const set = new Set();
    if (!seedItem) return set;
    const raw = [seedItem.title, seedItem.romaji].concat(seedItem.aliases || []);
    for (let i = 0; i < raw.length; i += 1) {
      const n = normalizeExactTitle(raw[i]);
      if (n) set.add(n);
    }
    return set;
  }

  function collectCandidateTitles(candidate) {
    const out = [];
    if (!candidate || typeof candidate !== "object") return out;
    const pushStr = (v) => {
      if (typeof v === "string" && v.trim()) out.push(v.trim());
    };
    if (typeof candidate.title === "string") pushStr(candidate.title);
    else if (candidate.title && typeof candidate.title === "object") {
      pushStr(candidate.title.english);
      pushStr(candidate.title.romaji);
      pushStr(candidate.title.native);
      pushStr(candidate.title.userPreferred);
    }
    pushStr(candidate.matchedTitle);
    pushStr(candidate.english);
    pushStr(candidate.romaji);
    pushStr(candidate.title_english);
    pushStr(candidate.canonicalTitle);
    const arrs = [candidate.aliases, candidate.synonyms, candidate.titles];
    for (let i = 0; i < arrs.length; i += 1) {
      const a = arrs[i];
      if (!Array.isArray(a)) continue;
      for (let j = 0; j < a.length; j += 1) {
        if (typeof a[j] === "string") pushStr(a[j]);
        else if (a[j] && typeof a[j].title === "string") pushStr(a[j].title);
      }
    }
    return out;
  }

  /**
   * Strict Exact-Title-Match Guard (ZERO 50% fuzzy / substring matching!)
   * Rejects ID conflicts, Bleach bogus MAL 60602, non-exact titles, and season/part designator drift.
   */
  function isExactTitleMatch(seedItem, candidate) {
    if (!seedItem || !candidate || typeof candidate !== "object") return false;

    const candAlId = Number(candidate.anilistId || candidate.id || 0);
    const candMalId = Number(candidate.malId || candidate.idMal || candidate.mal_id || 0);

    // 1. Bleach 2026 hard-lock: NEVER accept bogus MAL 60602
    if (seedItem.anilistId === BLEACH_2026_ANILIST_ID && candMalId === FORBIDDEN_BLEACH_MAL_ID) {
      return false;
    }

    // 2. Strict ID conflict rejection
    if (seedItem.anilistId && candAlId && Number(seedItem.anilistId) !== candAlId) {
      return false;
    }
    if (seedItem.malId && candMalId && Number(seedItem.malId) !== candMalId) {
      return false;
    }

    // 3. Exact normalized title match against seed title / romaji / aliases
    const seedTitles = collectSeedTitleSet(seedItem);
    const candTitles = collectCandidateTitles(candidate);
    if (!seedTitles.size || !candTitles.length) return false;

    for (let i = 0; i < candTitles.length; i += 1) {
      const rawCand = candTitles[i];
      const normCand = normalizeExactTitle(rawCand);
      if (!normCand || !seedTitles.has(normCand)) continue;

      // Verify season/part/movie designator does not conflict with seed primary title
      const candDesig = extractDesignator(rawCand);
      const seedDesig = extractDesignator(seedItem.title);
      if (candDesig && seedDesig && candDesig !== seedDesig) continue;
      return true;
    }
    return false;
  }

  // Internal immutable seed structures
  let SEED_LIST = [];
  const SEED_BY_ID = new Map();
  const SEED_BY_ANILIST = new Map();
  const SEED_BY_MAL = new Map();
  const SEED_BY_NORM_TITLE = new Map();

  // Mutable overlay maps (strictly bounded and repaired on every boot)
  let enrichMap = {};
  let libraryMap = {};
  let lastRepairStats = { enrichDropped: 0, enrichColorsSanitized: 0, libraryCleaned: 0, initializedDefaults: 0 };

  function buildImmutableSeed() {
    const raw = BA.RAW_SEED;
    if (!raw || !Array.isArray(raw.items)) {
      SEED_LIST = Object.freeze([]);
      return;
    }
    const pfx = raw.pfx || {};
    const genreTbl = Array.isArray(raw.G) ? raw.G : [];
    const studioTbl = Array.isArray(raw.S) ? raw.S : [];
    const expanded = [];

    for (let i = 0; i < raw.items.length; i += 1) {
      const r = raw.items[i];
      if (!r || !r.id || !r.t) continue;
      const poster = expandUrl(r.p, pfx);
      const banner = expandUrl(r.b, pfx);
      const anilistId = Number(r.a || 0);
      if (anilistId && SEED_BY_ANILIST.has(anilistId)) continue;
      let malId = Number(r.m || 0);
      if (anilistId === BLEACH_2026_ANILIST_ID) malId = BLEACH_2026_MAL_ID;
      else if (malId === FORBIDDEN_BLEACH_MAL_ID) malId = 0;

      const coverColor = cfg.sanitizeAccentHex(r.cl || cfg.THEME.pinkPrimary, cfg.THEME.bgCard);
      const genres = Array.isArray(r.g) && r.g.length
        ? r.g
            .map((g) => (typeof g === "number" ? genreTbl[g] : g))
            .filter((g) => g && String(g).toLowerCase() !== "anime")
        : [];
      const studioVal = typeof r.stu === "number" ? (studioTbl[r.stu] || "") : String(r.stu || "");
      const airDay = DAY_SHORT_TO_FULL[r.dy] || String(r.dy || "");
      const defaultListStatus = STATUS_CODE_TO_LIST[r.ls] || "";

      const seasons = Array.isArray(r.ss) && r.ss.length
        ? r.ss.map((s, idx) => {
            const sAl = Number(s.a || 0);
            let sMal = Number(s.m || 0);
            if (sAl === BLEACH_2026_ANILIST_ID) sMal = BLEACH_2026_MAL_ID;
            else if (sMal === FORBIDDEN_BLEACH_MAL_ID) sMal = 0;
            return {
              idx,
              name: String(s.n || ("Season " + (idx + 1))),
              anilistId: sAl || (idx === 0 ? anilistId : 0),
              malId: sMal || (idx === 0 ? malId : 0),
              format: String(s.f || r.f || "TV"),
              year: Number(s.y || r.y || 0),
              episodes: Math.max(1, Number(s.e || 12)),
              status: String(s.st || "FINISHED"),
              score: Number(s.sc || r.sc || 0),
              poster: expandUrl(s.p, pfx) || poster,
              banner: expandUrl(s.b, pfx) || banner
            };
          })
        : [{
            idx: 0,
            name: String(r.f || "TV") === "MOVIE" ? "Movie" : "Season 1",
            anilistId,
            malId,
            format: String(r.f || "TV"),
            year: Number(r.y || 0),
            episodes: Math.max(1, Number(r.e || 1)),
            status: String(r.st || "FINISHED"),
            score: Number(r.sc || 0),
            poster,
            banner
          }];

      const rec = deepFreeze({
        id: String(r.id),
        anilistId,
        malId,
        title: String(r.t),
        romaji: String(r.r || ""),
        aliases: Array.isArray(r.al) ? r.al.slice() : [],
        category: String(r.c || "action"),
        poster,
        banner,
        coverColor,
        year: Number(r.y || 0),
        season: String(r.sn || ""),
        format: String(r.f || "TV"),
        status: String(r.st || "FINISHED"),
        episodes: Math.max(1, Number(r.e || 1)),
        duration: Number(r.d || 0),
        score: Number(r.sc || 0),
        popularity: Number(r.pop || 0),
        trending: Number(r.tr || 0),
        genres,
        studio: studioVal,
        director: String(r.dir || ""),
        cast: Array.isArray(r.cst) ? r.cst.slice() : [],
        synopsis: String(r.sy || ""),
        trailerYtId: String(r.yt || ""),
        hindiDub: Boolean(r.hd),
        airDay,
        defaultListStatus,
        defaultWeekly: Boolean(r.wk),
        seasons
      });

      expanded.push(rec);
      SEED_BY_ID.set(rec.id, rec);
      if (rec.anilistId && !SEED_BY_ANILIST.has(rec.anilistId)) {
        SEED_BY_ANILIST.set(rec.anilistId, rec);
      }
      if (rec.malId && !SEED_BY_MAL.has(rec.malId)) {
        SEED_BY_MAL.set(rec.malId, rec);
      }
      const nt = normalizeExactTitle(rec.title);
      if (nt && !SEED_BY_NORM_TITLE.has(nt)) {
        SEED_BY_NORM_TITLE.set(nt, rec);
      }
    }

    SEED_LIST = Object.freeze(expanded);
  }

  function safeReadJson(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function safeWriteJson(key, obj) {
    try {
      localStorage.setItem(key, JSON.stringify(obj));
    } catch (_) {}
  }

  /**
   * Boot Repair: runs synchronously on every boot.
   * Re-asserts immutable seed as source of truth, purges mismatched/poisoned enrichment,
   * strips non-user fields from stored library records, and sanitizes stored colors.
   */
  function runBootRepair() {
    const stats = { enrichDropped: 0, enrichColorsSanitized: 0, libraryCleaned: 0, initializedDefaults: 0 };

    // 1. Repair bitanime_enrich_v178
    const rawEnrich = safeReadJson(ENRICH_STORAGE_KEY) || {};
    const cleanEnrich = {};
    let enrichDirty = false;

    Object.keys(rawEnrich).forEach((animeId) => {
      const seed = SEED_BY_ID.get(animeId);
      const entry = rawEnrich[animeId];
      if (!seed || !entry || typeof entry !== "object") {
        stats.enrichDropped += 1;
        enrichDirty = true;
        return;
      }
      if (!isExactTitleMatch(seed, entry)) {
        stats.enrichDropped += 1;
        enrichDirty = true;
        return;
      }
      const cleaned = {
        anilistId: seed.anilistId || Number(entry.anilistId || 0),
        malId: seed.anilistId === BLEACH_2026_ANILIST_ID ? BLEACH_2026_MAL_ID : (seed.malId || Number(entry.malId || 0)),
        matchedTitle: String(entry.matchedTitle || seed.title),
        updatedAt: Number(entry.updatedAt || Date.now())
      };
      if (cleaned.malId === FORBIDDEN_BLEACH_MAL_ID) {
        stats.enrichDropped += 1;
        enrichDirty = true;
        return;
      }
      if (entry.nextAiring && typeof entry.nextAiring === "object") {
        cleaned.nextAiring = {
          episode: Number(entry.nextAiring.episode || 0),
          airingAt: Number(entry.nextAiring.airingAt || 0)
        };
      }
      if (Number(entry.liveTrending) > 0) cleaned.liveTrending = Number(entry.liveTrending);
      if (Array.isArray(entry.episodeStills) && entry.episodeStills.length) {
        cleaned.episodeStills = entry.episodeStills.filter((u) => typeof u === "string" && /^https?:\/\//i.test(u)).slice(0, 12);
      }
      // Only carry optional gap-fillers for fields genuinely empty in seed
      if (!seed.banner && typeof entry.extraBanner === "string" && /^https?:\/\//i.test(entry.extraBanner)) {
        cleaned.extraBanner = entry.extraBanner;
      }
      if (!seed.studio && typeof entry.extraStudio === "string" && entry.extraStudio.trim()) {
        cleaned.extraStudio = entry.extraStudio.trim();
      }
      if (!seed.director && typeof entry.extraDirector === "string" && entry.extraDirector.trim()) {
        cleaned.extraDirector = entry.extraDirector.trim();
      }
      if (!seed.cast.length && Array.isArray(entry.extraCast) && entry.extraCast.length) {
        cleaned.extraCast = entry.extraCast.filter((s) => typeof s === "string" && s.trim()).slice(0, 4);
      }
      if (!seed.duration && Number(entry.extraDuration) > 0) {
        cleaned.extraDuration = Number(entry.extraDuration);
      }
      if (typeof entry.coverColor === "string" && entry.coverColor.trim()) {
        const safeCol = cfg.sanitizeAccentHex(entry.coverColor, cfg.THEME.bgCard);
        if (safeCol.toUpperCase() !== entry.coverColor.trim().toUpperCase()) {
          stats.enrichColorsSanitized += 1;
          enrichDirty = true;
        }
        cleaned.coverColor = safeCol;
      }
      cleanEnrich[animeId] = cleaned;
    });

    enrichMap = cleanEnrich;
    if (enrichDirty) safeWriteJson(ENRICH_STORAGE_KEY, enrichMap);

    // 2. Repair bitanime_library_v178 (strictly user progress ONLY — never anime metadata!)
    const rawLib = safeReadJson(LIBRARY_STORAGE_KEY);
    const cleanLib = {};
    let libDirty = false;

    if (rawLib) {
      Object.keys(rawLib).forEach((animeId) => {
        const seed = SEED_BY_ID.get(animeId);
        const rec = rawLib[animeId];
        if (!seed || !rec || typeof rec !== "object") {
          stats.libraryCleaned += 1;
          libDirty = true;
          return;
        }
        const allowedKeys = new Set(["listStatus", "watchedEps", "inWeekly", "weeklyDay", "updatedAt"]);
        Object.keys(rec).forEach((k) => {
          if (!allowedKeys.has(k)) {
            stats.libraryCleaned += 1;
            libDirty = true;
          }
        });
        const ls = VALID_LIST_STATUSES.has(String(rec.listStatus || "").toUpperCase())
          ? String(rec.listStatus || "").toUpperCase()
          : "";
        const watched = {};
        if (rec.watchedEps && typeof rec.watchedEps === "object") {
          Object.keys(rec.watchedEps).forEach((sIdx) => {
            if (Array.isArray(rec.watchedEps[sIdx])) {
              watched[sIdx] = Array.from(new Set(rec.watchedEps[sIdx].map(Number).filter((n) => n > 0))).sort((a, b) => a - b);
            }
          });
        }
        cleanLib[animeId] = {
          listStatus: ls,
          watchedEps: watched,
          inWeekly: Boolean(rec.inWeekly),
          weeklyDay: String(rec.weeklyDay || seed.airDay || ""),
          updatedAt: Number(rec.updatedAt || Date.now())
        };
      });
    } else {
      // First clean v178 boot: initialize user library defaults from immutable seed
      for (let i = 0; i < SEED_LIST.length; i += 1) {
        const s = SEED_LIST[i];
        if (s.defaultListStatus || s.defaultWeekly) {
          cleanLib[s.id] = {
            listStatus: s.defaultListStatus || "",
            watchedEps: {},
            inWeekly: Boolean(s.defaultWeekly),
            weeklyDay: s.airDay || "",
            updatedAt: Date.now()
          };
          stats.initializedDefaults += 1;
        }
      }
      libDirty = true;
    }

    libraryMap = cleanLib;
    if (libDirty) safeWriteJson(LIBRARY_STORAGE_KEY, libraryMap);
    lastRepairStats = stats;
    return stats;
  }

  /**
   * Seed-as-source-of-truth view composition.
   * Non-empty seed fields ALWAYS override stored enrichment.
   */
  function getAnimeById(id) {
    const seed = SEED_BY_ID.get(String(id || ""));
    if (!seed) return null;
    const enr = enrichMap[seed.id] || null;
    if (!enr) return seed;

    return Object.freeze(Object.assign({}, seed, {
      banner: seed.banner || enr.extraBanner || "",
      studio: seed.studio || enr.extraStudio || "",
      director: seed.director || enr.extraDirector || "",
      cast: seed.cast.length ? seed.cast : (enr.extraCast || []),
      duration: seed.duration || enr.extraDuration || 0,
      trending: Math.max(seed.trending, Number(enr.liveTrending || 0)),
      nextAiring: enr.nextAiring || null,
      episodeStills: enr.episodeStills || []
    }));
  }

  /**
   * Apply external API enrichment ONLY if exact-title + ID guard passes.
   * Immutable seed fields can NEVER be overwritten.
   */
  function applyEnrichmentPayload(animeId, candidate) {
    const seed = SEED_BY_ID.get(String(animeId || ""));
    if (!seed || !isExactTitleMatch(seed, candidate)) {
      return { accepted: false, reason: "exact-match-failed" };
    }

    const prev = enrichMap[seed.id] || {};
    const next = {
      anilistId: seed.anilistId || Number(candidate.anilistId || candidate.id || 0),
      malId: seed.anilistId === BLEACH_2026_ANILIST_ID ? BLEACH_2026_MAL_ID : (seed.malId || Number(candidate.malId || candidate.idMal || 0)),
      matchedTitle: seed.title,
      updatedAt: Date.now()
    };

    if (candidate.nextAiring && typeof candidate.nextAiring === "object") {
      next.nextAiring = {
        episode: Number(candidate.nextAiring.episode || 0),
        airingAt: Number(candidate.nextAiring.airingAt || 0)
      };
    } else if (prev.nextAiring) {
      next.nextAiring = prev.nextAiring;
    }

    if (Number(candidate.trending) > 0) next.liveTrending = Number(candidate.trending);
    else if (prev.liveTrending) next.liveTrending = prev.liveTrending;

    if (Array.isArray(candidate.episodeStills) && candidate.episodeStills.length) {
      next.episodeStills = candidate.episodeStills.filter((u) => typeof u === "string" && /^https?:\/\//i.test(u)).slice(0, 12);
    } else if (prev.episodeStills) {
      next.episodeStills = prev.episodeStills;
    }

    // Gap-fill ONLY genuinely absent seed fields
    if (!seed.banner && typeof candidate.banner === "string" && /^https?:\/\//i.test(candidate.banner)) {
      next.extraBanner = candidate.banner;
    } else if (prev.extraBanner) next.extraBanner = prev.extraBanner;

    if (!seed.studio && typeof candidate.studio === "string" && candidate.studio.trim()) {
      next.extraStudio = candidate.studio.trim();
    } else if (prev.extraStudio) next.extraStudio = prev.extraStudio;

    if (!seed.director && typeof candidate.director === "string" && candidate.director.trim()) {
      next.extraDirector = candidate.director.trim();
    } else if (prev.extraDirector) next.extraDirector = prev.extraDirector;

    if (!seed.cast.length && Array.isArray(candidate.cast) && candidate.cast.length) {
      next.extraCast = candidate.cast.filter((s) => typeof s === "string" && s.trim()).slice(0, 4);
    } else if (prev.extraCast) next.extraCast = prev.extraCast;

    if (!seed.duration && Number(candidate.duration) > 0) {
      next.extraDuration = Number(candidate.duration);
    } else if (prev.extraDuration) next.extraDuration = prev.extraDuration;

    if (typeof candidate.coverColor === "string" && candidate.coverColor.trim()) {
      next.coverColor = cfg.sanitizeAccentHex(candidate.coverColor, cfg.THEME.bgCard);
    } else if (prev.coverColor) next.coverColor = prev.coverColor;

    enrichMap[seed.id] = next;
    safeWriteJson(ENRICH_STORAGE_KEY, enrichMap);
    return { accepted: true, anime: getAnimeById(seed.id) };
  }

  /**
   * Mandatory render guard: guarantees the object about to paint matches the clicked poster ID.
   */
  function verifyRenderTarget(expectedId, animeObj) {
    const idStr = String(expectedId || "");
    if (!idStr || !animeObj || typeof animeObj !== "object") return false;
    const seed = SEED_BY_ID.get(idStr);
    if (!seed) return false;
    return String(animeObj.id) === idStr && animeObj.title === seed.title;
  }

  // Reconciled Selectors (Single Source of Truth — zero count mismatches across UI!)
  function getAllAnime() {
    return SEED_LIST.map((s) => getAnimeById(s.id));
  }

  function getSeedById(id) {
    return SEED_BY_ID.get(String(id || "")) || null;
  }

  function getAnimeByAnilistId(alId) {
    const seed = SEED_BY_ANILIST.get(Number(alId || 0));
    return seed ? getAnimeById(seed.id) : null;
  }

  function getHindiDubAnime() {
    return SEED_LIST.filter((s) => s.hindiDub).map((s) => getAnimeById(s.id));
  }

  function getRunningHindiDubAnime() {
    return SEED_LIST
      .filter((s) => s.hindiDub && (s.status === "RELEASING" || s.year >= 2025))
      .map((s) => getAnimeById(s.id));
  }

  function getHindiCounts() {
    const allHindi = SEED_LIST.filter((s) => s.hindiDub);
    const running = allHindi.filter((s) => s.status === "RELEASING" || s.year >= 2025);
    const inMyList = allHindi.filter((s) => Boolean(libraryMap[s.id] && libraryMap[s.id].listStatus));
    return {
      total: allHindi.length,
      running: running.length,
      inMyList: inMyList.length
    };
  }

  function getByCategory(catId) {
    const c = String(catId || "ALL").toLowerCase();
    if (c === "all") return getAllAnime();
    if (c === "hindidub" || c === "hindi") return getHindiDubAnime();
    return SEED_LIST.filter((s) => s.category === c).map((s) => getAnimeById(s.id));
  }

  function getHeroPool() {
    const withWideBanner = SEED_LIST.filter(
      (s) => s.banner && /\/banner\//i.test(s.banner) && s.status !== "NOT_YET_RELEASED" && s.year <= 2026
    );
    const trending = withWideBanner.filter(
      (s) => s.year >= 2024 && s.popularity >= 100000 && s.score >= 7.5 && s.format !== "MOVIE"
    );
    const trendingIds = new Set(trending.map((s) => s.id));
    const popular = withWideBanner.filter(
      (s) => !trendingIds.has(s.id) && (s.popularity >= 220000 || s.score >= 8.3 || s.trending >= 50)
    );
    const popularIds = new Set(popular.map((s) => s.id));
    const classic = withWideBanner.filter((s) => !trendingIds.has(s.id) && !popularIds.has(s.id));
    return {
      trending: trending.map((s) => getAnimeById(s.id)),
      popular: popular.map((s) => getAnimeById(s.id)),
      classic: classic.map((s) => getAnimeById(s.id))
    };
  }

  function getTrailersPool() {
    return SEED_LIST
      .filter((s) => Boolean(s.trailerYtId) && s.status !== "NOT_YET_RELEASED" && s.year <= 2026)
      .sort((a, b) => ((b.year >= 2024 ? 1 : 0) - (a.year >= 2024 ? 1 : 0)) || (b.popularity - a.popularity))
      .map((s) => getAnimeById(s.id));
  }

  function getSeasonalAnime(seasonName, year) {
    const sn = String(seasonName || "").toUpperCase();
    const yr = Number(year || 0);
    return SEED_LIST
      .filter((s) => (!yr || s.year === yr) && (!sn || s.season === sn))
      .map((s) => getAnimeById(s.id));
  }

  function searchCatalog(query) {
    const q = normalizeExactTitle(query);
    if (!q) return [];
    const tokens = q.split(" ").filter(Boolean);
    const scored = [];
    for (let i = 0; i < SEED_LIST.length; i += 1) {
      const s = SEED_LIST[i];
      const nt = normalizeExactTitle(s.title);
      const nr = normalizeExactTitle(s.romaji);
      const hay = [nt, nr].concat(
        s.aliases.map(normalizeExactTitle),
        s.genres.map(normalizeExactTitle),
        [normalizeExactTitle(s.studio), normalizeExactTitle(s.director)]
      ).join(" ");
      let matchAll = true;
      for (let t = 0; t < tokens.length; t += 1) {
        if (!hay.includes(tokens[t])) {
          matchAll = false;
          break;
        }
      }
      if (!matchAll) continue;
      let rank = 0;
      if (nt === q || nr === q) rank = 1000;
      else if (nt.startsWith(q)) rank = 700;
      else if (nt.includes(q)) rank = 450;
      else rank = 200;
      scored.push({ anime: getAnimeById(s.id), rank: rank + Math.min(200, Math.floor(s.popularity / 10000)) });
    }
    scored.sort((a, b) => b.rank - a.rank);
    return scored.map((x) => x.anime);
  }

  function buildLocalScheduleFallback() {
    const now = new Date();
    const jsDayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const todayIdx = now.getDay();
    const todayName = jsDayNames[todayIdx];
    const yesterdayName = jsDayNames[(todayIdx + 6) % 7];
    const tomorrowName = jsDayNames[(todayIdx + 1) % 7];

    const byWeekday = {};
    WEEKDAYS_ORDER.forEach((d) => { byWeekday[d] = []; });

    const candidates = SEED_LIST.filter((s) => s.status === "RELEASING" || s.year >= 2025 || s.hindiDub || s.defaultWeekly);
    candidates.forEach((s, idx) => {
      const day = WEEKDAYS_ORDER.includes(s.airDay) ? s.airDay : WEEKDAYS_ORDER[idx % WEEKDAYS_ORDER.length];
      byWeekday[day].push({
        animeId: s.id,
        anilistId: s.anilistId,
        title: s.title,
        poster: s.poster,
        episode: Math.max(1, Math.min(s.episodes, (idx % Math.max(1, s.episodes)) + 1)),
        totalEpisodes: s.episodes,
        score: s.score,
        hindiDub: s.hindiDub,
        day,
        source: "local-seed"
      });
    });

    return {
      todayDay: todayName,
      yesterdayDay: yesterdayName,
      tomorrowDay: tomorrowName,
      today: byWeekday[todayName] || [],
      yesterday: byWeekday[yesterdayName] || [],
      tomorrow: byWeekday[tomorrowName] || [],
      all: WEEKDAYS_ORDER.reduce((acc, d) => acc.concat(byWeekday[d]), []),
      byWeekday
    };
  }

  function getLibraryRecord(animeId) {
    return libraryMap[String(animeId || "")] || { listStatus: "", watchedEps: {}, inWeekly: false, weeklyDay: "", updatedAt: 0 };
  }

  function setLibraryRecord(animeId, patch) {
    const seed = SEED_BY_ID.get(String(animeId || ""));
    if (!seed || !patch || typeof patch !== "object") return null;
    const prev = getLibraryRecord(seed.id);
    const next = {
      listStatus: patch.listStatus !== undefined ? String(patch.listStatus || "").toUpperCase() : prev.listStatus,
      watchedEps: patch.watchedEps !== undefined ? patch.watchedEps : prev.watchedEps,
      inWeekly: patch.inWeekly !== undefined ? Boolean(patch.inWeekly) : prev.inWeekly,
      weeklyDay: patch.weeklyDay !== undefined ? String(patch.weeklyDay || "") : prev.weeklyDay,
      updatedAt: Date.now()
    };
    if (!VALID_LIST_STATUSES.has(next.listStatus)) next.listStatus = prev.listStatus;
    libraryMap[seed.id] = next;
    safeWriteJson(LIBRARY_STORAGE_KEY, libraryMap);
    if (BA.state) BA.state.emit("library:" + seed.id);
    return next;
  }

  function init() {
    if (!SEED_LIST.length) buildImmutableSeed();
    return runBootRepair();
  }

  BA.catalog = {
    ENRICH_STORAGE_KEY,
    LIBRARY_STORAGE_KEY,
    BLEACH_2026_ANILIST_ID,
    BLEACH_2026_MAL_ID,
    WEEKDAYS_ORDER,
    init,
    runBootRepair,
    getRepairStats: () => Object.assign({}, lastRepairStats),
    normalizeExactTitle,
    isExactTitleMatch,
    verifyRenderTarget,
    getSeedCount: () => SEED_LIST.length,
    getAllAnime,
    getSeedById,
    getAnimeById,
    getAnimeByAnilistId,
    applyEnrichmentPayload,
    getHindiDubAnime,
    getRunningHindiDubAnime,
    getHindiCounts,
    getByCategory,
    getHeroPool,
    getTrailersPool,
    getSeasonalAnime,
    searchCatalog,
    buildLocalScheduleFallback,
    getLibraryRecord,
    setLibraryRecord
  };
})();
