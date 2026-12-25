/* 04-catalog.js — Immutable Seed Source of Truth, Per-Anime Themes & Season Poster Resolver */
const DAY_SHORT_TO_FULL = {
  Sat: "Saturday",
  Sun: "Sunday",
  Mon: "Monday",
  Tue: "Tuesday",
  Wed: "Wednesday",
  Thu: "Thursday",
  Fri: "Friday"
};

const CURATED_DETAIL_THEMES = {
  "my neighbor totoro": { bg: "#0B2115", accent: "#34A874" },
  "weathering with you": { bg: "#0A1D35", accent: "#4DA8F0" },
  "spirited away": { bg: "#231516", accent: "#A66E68" },
  "grave of the fireflies": { bg: "#1E1013", accent: "#8B5D66" },
  "princess mononoke": { bg: "#0F1F18", accent: "#4E9F78" },
  "howl s moving castle": { bg: "#121B2E", accent: "#6EA4E8" },
  "kiki s delivery service": { bg: "#1F1220", accent: "#D96B98" },
  "ponyo": { bg: "#0D202B", accent: "#49B6D6" },
  "the boy and the heron": { bg: "#101D26", accent: "#629BB8" },
  "your name": { bg: "#111833", accent: "#6C8CFF" },
  "a silent voice": { bg: "#1E1524", accent: "#C77DBA" }
};

let CATALOG_LIST = [];
const CATALOG_BY_ID = new Map();
const CATALOG_BY_ANILIST = new Map();
const CATALOG_BY_NORM = new Map();

function expandImgRef(ref, pfx) {
  if (!ref) return "";
  if (/^https?:\/\//i.test(ref)) return ref;
  const idx = ref.indexOf(":");
  if (idx === 1 && pfx && pfx[ref[0]]) {
    return pfx[ref[0]] + ref.slice(2);
  }
  return ref;
}

function rgbToHslLocal(r, g, b) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0, s = 0;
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

function hslToHexLocal(h, s, l) {
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return "#" + toHex(r) + toHex(g) + toHex(b);
}

function sanitizeThemeAccent(hex) {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return "#FF4081";
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  let { h, s, l } = rgbToHslLocal(r, g, b);
  if (h >= 14 && h <= 56 && s >= 24) {
    h = 340;
    s = clamp(s, 55, 82);
  }
  l = clamp(l, 52, 72);
  s = clamp(s, 36, 86);
  return hslToHexLocal(h, s, l);
}

function deriveDarkBgFromAccent(accentHex) {
  const r = parseInt(accentHex.slice(1, 3), 16);
  const g = parseInt(accentHex.slice(3, 5), 16);
  const b = parseInt(accentHex.slice(5, 7), 16);
  let { h, s } = rgbToHslLocal(r, g, b);
  if (h >= 14 && h <= 56) h = 342;
  return hslToHexLocal(h, clamp(s * 0.65, 22, 48), 9);
}

function getAnimeTheme(anime) {
  if (!anime) return { bg: "#0B0B0D", accent: "#FF4081" };
  const key = normTitle(anime.title);
  if (CURATED_DETAIL_THEMES[key]) {
    return CURATED_DETAIL_THEMES[key];
  }
  if (anime.coverColor && /^#[0-9a-fA-F]{6}$/.test(anime.coverColor)) {
    const accent = sanitizeThemeAccent(anime.coverColor);
    const bg = deriveDarkBgFromAccent(accent);
    return { bg, accent };
  }
  return { bg: "#0B0B0D", accent: "#FF4081" };
}

function buildSeasonsForItem(item, pfx) {
  const basePoster = expandImgRef(item.p, pfx);
  const baseBanner = expandImgRef(item.b, pfx);
  if (Array.isArray(item.ss) && item.ss.length) {
    let tvNum = 0;
    return item.ss.map((s, idx) => {
      const yr = Number(s.y) || Number(item.y) || 2026;
      const st = s.st || (yr >= 2027 ? "NOT_YET_RELEASED" : "FINISHED");
      const isUpcoming = st === "NOT_YET_RELEASED";
      const fmt = s.f || item.f || "TV";
      const label = s.n || ("Season " + (idx + 1));
      let shortBadge = "S1";
      if (isUpcoming) {
        shortBadge = "Upcoming";
      } else if (fmt === "MOVIE") {
        shortBadge = "MOVIE";
      } else if (fmt === "OVA" || fmt === "SPECIAL") {
        shortBadge = fmt;
      } else {
        tvNum += 1;
        const mSeason = label.match(/\bSeason\s*(\d+)/i);
        shortBadge = "S" + (mSeason ? mSeason[1] : tvNum);
      }
      return {
        index: idx,
        step: idx + 1,
        label: label,
        shortBadge: shortBadge,
        anilistId: Number(s.a) || Number(item.a) || 0,
        malId: Number(s.m) || Number(item.m) || 0,
        year: yr,
        episodes: isUpcoming ? 0 : (Number(s.e) || (fmt === "MOVIE" ? 1 : 12)),
        format: fmt,
        status: st,
        isUpcoming: isUpcoming,
        score: Number(s.sc) || Number(item.sc) || 8.0,
        poster: expandImgRef(s.p, pfx) || basePoster,
        banner: expandImgRef(s.b, pfx) || baseBanner || expandImgRef(s.p, pfx) || basePoster
      };
    });
  }
  const yr = Number(item.y) || 2026;
  const st = item.st || (yr >= 2027 ? "NOT_YET_RELEASED" : "FINISHED");
  const isUpcoming = st === "NOT_YET_RELEASED";
  const fmt = item.f || "TV";
  return [{
    index: 0,
    step: 1,
    label: fmt === "MOVIE" ? "Feature Film" : "Season 1",
    shortBadge: isUpcoming ? "Upcoming" : (fmt === "MOVIE" ? "MOVIE" : "S1"),
    anilistId: Number(item.a) || 0,
    malId: Number(item.m) || 0,
    year: yr,
    episodes: isUpcoming ? 0 : (Number(item.e) || (fmt === "MOVIE" ? 1 : 12)),
    format: fmt,
    status: st,
    isUpcoming: isUpcoming,
    score: Number(item.sc) || 8.0,
    poster: basePoster,
    banner: baseBanner || basePoster
  }];
}

function getSeasonEpisodeCount(season) {
  if (!season || season.isUpcoming || season.status === "NOT_YET_RELEASED") return 0;
  const raw = Number(season.episodes) || (season.format === "MOVIE" ? 1 : 12);
  return Math.min(24, Math.max(1, raw));
}

function getWatchOrderForAnime(anime) {
  if (!anime) return [];
  return Array.isArray(anime.seasons) && anime.seasons.length ? anime.seasons : [];
}

function getActiveSeasonForAnime(anime) {
  const list = getWatchOrderForAnime(anime);
  if (!list.length) return null;
  const idx = getSelectedSeasonIndex(anime.id);
  return list[idx] || list[0];
}

function getDisplayPosterForAnime(anime) {
  if (!anime) return "";
  const activeSeason = getActiveSeasonForAnime(anime);
  if (activeSeason && activeSeason.poster) return activeSeason.poster;
  return anime.poster || "";
}

function initCatalog() {
  const seed = window.__BITANIME_V180_SEED;
  if (!seed || !Array.isArray(seed.items)) return;
  const pfx = seed.pfx || {};
  const genreTable = seed.G || [];
  const studioTable = seed.S || [];

  CATALOG_LIST = [];
  CATALOG_BY_ID.clear();
  CATALOG_BY_ANILIST.clear();
  CATALOG_BY_NORM.clear();

  seed.items.forEach((raw) => {
    const genres = Array.isArray(raw.g)
      ? raw.g.map((gi) => genreTable[gi]).filter(Boolean)
      : [];
    const studio = typeof raw.stu === "number" ? (studioTable[raw.stu] || "") : (raw.stu || "");
    const seasons = buildSeasonsForItem(raw, pfx);
    const fmt = raw.f || "TV";
    const yr = Number(raw.y) || 2026;
    const st = raw.st || (yr >= 2027 ? "NOT_YET_RELEASED" : "FINISHED");
    const anime = {
      id: String(raw.id),
      anilistId: Number(raw.a) || 0,
      malId: Number(raw.m) || 0,
      title: String(raw.t || "").trim(),
      romaji: raw.r || "",
      nativeTitle: raw.nt || "",
      aliases: Array.isArray(raw.al) ? raw.al : [],
      category: raw.c || "action",
      poster: expandImgRef(raw.p, pfx),
      banner: expandImgRef(raw.b, pfx) || "",
      coverColor: raw.cl || "#FF4081",
      year: yr,
      season: raw.sn || "WINTER",
      episodes: Number(raw.e) || (fmt === "MOVIE" ? 1 : 12),
      duration: Number(raw.d) || (fmt === "MOVIE" ? 105 : 24),
      format: fmt,
      status: st,
      isUpcoming: st === "NOT_YET_RELEASED",
      score: Number(raw.sc) || 8.0,
      popularity: Number(raw.pop) || 0,
      trending: Number(raw.tr) || 0,
      genres: genres,
      synopsis: raw.sy || "",
      studio: studio,
      director: raw.dir || "",
      cast: Array.isArray(raw.cst) ? raw.cst.filter(Boolean) : [],
      quote: raw.qt || "",
      trailerYtId: raw.yt || "",
      hindiDub: !!raw.hd,
      hindiActive: !!raw.ha,
      airDay: DAY_SHORT_TO_FULL[raw.dy] || raw.dy || "Saturday",
      seasons: seasons
    };

    // Enforce Bleach 2026 invariant
    if (anime.anilistId === BLEACH_2026_LOCK.anilistId) {
      anime.malId = BLEACH_2026_LOCK.malId;
      anime.year = BLEACH_2026_LOCK.year;
      anime.episodes = BLEACH_2026_LOCK.episodes;
      anime.status = BLEACH_2026_LOCK.status;
      anime.isUpcoming = false;
    }

    CATALOG_LIST.push(anime);
    CATALOG_BY_ID.set(anime.id, anime);
    if (anime.anilistId) CATALOG_BY_ANILIST.set(anime.anilistId, anime);
    CATALOG_BY_NORM.set(normTitle(anime.title), anime);
    if (anime.romaji) CATALOG_BY_NORM.set(normTitle(anime.romaji), anime);
    anime.aliases.forEach((al) => {
      const k = normTitle(al);
      if (k && !CATALOG_BY_NORM.has(k)) CATALOG_BY_NORM.set(k, anime);
    });
  });

  BA.catalog = CATALOG_LIST;
}

function getCatalog() {
  return CATALOG_LIST;
}

function getAnimeById(id) {
  if (!id) return null;
  const direct = CATALOG_BY_ID.get(String(id));
  if (direct) return direct;
  const num = Number(String(id).replace(/^al_/, ""));
  if (num && CATALOG_BY_ANILIST.has(num)) return CATALOG_BY_ANILIST.get(num);
  return null;
}

function findAnimeExact(titleOrId) {
  if (!titleOrId) return null;
  if (typeof titleOrId === "number") return CATALOG_BY_ANILIST.get(titleOrId) || null;
  const byId = getAnimeById(titleOrId);
  if (byId) return byId;
  return CATALOG_BY_NORM.get(normTitle(titleOrId)) || null;
}

function addRuntimeAnime(mediaObj) {
  if (!mediaObj || !mediaObj.id) return null;
  const existing = CATALOG_BY_ID.get(String(mediaObj.id)) || (mediaObj.anilistId ? CATALOG_BY_ANILIST.get(mediaObj.anilistId) : null);
  if (existing) {
    // Exact-ID safe enrichment only — never overwrite core seed title/poster with mismatched anime
    if (!existing.banner && mediaObj.banner) existing.banner = mediaObj.banner;
    if (!existing.nativeTitle && mediaObj.nativeTitle) existing.nativeTitle = mediaObj.nativeTitle;
    if (!existing.trailerYtId && mediaObj.trailerYtId) existing.trailerYtId = mediaObj.trailerYtId;
    return existing;
  }
  CATALOG_LIST.push(mediaObj);
  CATALOG_BY_ID.set(mediaObj.id, mediaObj);
  if (mediaObj.anilistId) CATALOG_BY_ANILIST.set(mediaObj.anilistId, mediaObj);
  CATALOG_BY_NORM.set(normTitle(mediaObj.title), mediaObj);
  return mediaObj;
}

function getHindiStats() {
  const all = CATALOG_LIST.filter((a) => a.hindiDub);
  const active = all.filter((a) => a.hindiActive);
  return { total: all.length, active: active.length, list: all, activeList: active };
}

BA.initCatalog = initCatalog;
BA.getCatalog = getCatalog;
BA.getAnimeById = getAnimeById;
BA.findAnimeExact = findAnimeExact;
BA.addRuntimeAnime = addRuntimeAnime;
BA.getWatchOrderForAnime = getWatchOrderForAnime;
BA.getActiveSeasonForAnime = getActiveSeasonForAnime;
BA.getDisplayPosterForAnime = getDisplayPosterForAnime;
BA.getSeasonEpisodeCount = getSeasonEpisodeCount;
BA.getAnimeTheme = getAnimeTheme;
BA.getHindiStats = getHindiStats;
