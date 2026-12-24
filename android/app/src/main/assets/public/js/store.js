/* BitAnime Pro v176.1 (Build 257) — Unified State Store, Legacy Migration & Permanent Cloud Locks */
(function () {
  "use strict";

  const APP_VERSION = "176.1";
  const APP_BUILD = 257;
  const BLEACH_2026_AL_ID = 185874;
  const STORE_KEY = "bitanime_v176_state";
  const OVERRIDES_KEY = "bitanime_v176_cloud_overrides";
  const LEGACY_REASSIGN_KEY = "bitanime_v1524_cloud_reassign_v1";
  const LEGACY_SEASON_OV_KEY = "bitanime_v1523_cloud_season_overrides_v1";
  const LEGACY_CLOUD_EPS_KEY = "bitanime_v151_cloud_episodes_v1";
  const LEGACY_DOWNLOADS_KEY = "bitanime_v150_downloads_v1";
  const LEGACY_STATE_KEY = "bitanime_v11_state";
  const LEGACY_RESUME_KEY = "bitanime_v13_resume";
  const LEGACY_EP_PROG_KEY = "bitanime_v177_ep_progress";
  const RECENT_SEARCH_KEY = "bitanime_recent_searches_v1";
  const TMDB_KEY_STORAGE = "bitanime_tmdb_api_key_v1";
  const WIFI_ONLY_KEY = "bitanime_v152_wifi_only";

  function safeJsonParse(raw, fallback) {
    if (!raw || typeof raw !== "string") return fallback;
    try { return JSON.parse(raw); } catch (_) { return fallback; }
  }

  function normTitle(s) {
    return String(s || "").toLowerCase().replace(/['\u2018\u2019`]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  }

  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
    ));
  }

  function getNativeBridge() {
    return window.BitAnimeDrive || window.BitAnimeAndroid || null;
  }

  function isBleachTitle(s) {
    return /\bbleach\b/i.test(String(s || ""));
  }

  function isBleach2026Episode(ep) {
    if (!ep || typeof ep !== "object") return false;
    const text = [
      ep.animeTitle, ep.title, ep.fileName, ep.seasonHint, ep.seasonTag, ep.epTag, ep.origTitle
    ].filter(Boolean).join(" ");
    if (!isBleachTitle(text)) return false;
    if (Number(ep.anilistId) === BLEACH_2026_AL_ID) return true;
    if (/calamity|kashin|part\s*4|cour\s*4|final\s*part|final\s*cour|2026/i.test(text)) return true;
    const sNum = Number(ep.seasonNum) || 0;
    const pNum = Number(ep.partNum) || 0;
    if (pNum === 4 || sNum === 5 || (sNum === 4 && /tybw|blood\s*war|thousand/i.test(text))) return true;
    return false;
  }

  function ensureBleach2026Season(anime) {
    if (!anime || !isBleachTitle(anime.title || anime.alias || "")) return -1;
    if (!Array.isArray(anime.seasons)) anime.seasons = [];
    let idx = anime.seasons.findIndex((s) => Number(s.anilistId) === BLEACH_2026_AL_ID || /calamity|part\s*4/i.test(s.name || ""));
    if (idx < 0) {
      idx = Math.max(4, anime.seasons.length);
      anime.seasons[idx] = {
        idx,
        name: "TYBW Part 4: The Calamity",
        fullLabel: "Bleach: Thousand-Year Blood War - The Calamity",
        anilistId: BLEACH_2026_AL_ID,
        malId: null,
        format: "TV",
        year: 2026,
        episodes: 10,
        status: "FINISHED",
        score: 8.8,
        poster: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx185874-aU3e6tBT6wwA.jpg",
        banner: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/185874-IdGyh1EBG91I.jpg",
      };
    } else {
      const s = anime.seasons[idx];
      s.anilistId = BLEACH_2026_AL_ID;
      s.year = 2026;
      s.episodes = s.episodes || 10;
      s.status = s.status || "FINISHED";
      if (!s.poster) s.poster = "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx185874-aU3e6tBT6wwA.jpg";
      if (!s.banner) s.banner = "https://s4.anilist.co/file/anilistcdn/media/anime/banner/185874-IdGyh1EBG91I.jpg";
    }
    return idx;
  }

  function cleanSynopsis(raw, maxLen = 300) {
    let s = String(raw || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\(Source:[^)]*\)/gi, "")
      .replace(/\bNotes?:.*$/i, "")
      .replace(/\bin this hit Hindi Dub\.?/gi, "")
      .replace(/\bHindi Dub(?:bed)?\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!s) return "";
    if (!maxLen || s.length <= maxLen) return s;
    const cut = s.slice(0, maxLen);
    const sp = cut.lastIndexOf(" ");
    const safe = sp > 40 ? cut.slice(0, sp) : cut;
    return safe.replace(/[\s,.;:–-]+$/, "") + "…";
  }

  const state = {
    version: APP_VERSION,
    build: APP_BUILD,
    activeTab: "home",
    countsReady: false,
    catalog: [],
    byId: new Map(),
    byAlId: new Map(),
    byNorm: new Map(),
    trendingOrderIds: [],
    heroPool: { trending: [], popular: [], classic: [] },
    hindiCatalog: [],
    trailers: [],
    exploreBanner: "",
    myList: [],
    watchedMap: {},
    resumeMap: {},
    weeklyUserIds: [],
    weeklyRemovedIds: [],
    cloudEpisodes: [],
    cloudOverrides: {},
    downloads: [],
    downloadProgress: {},
    uploadQueue: { state: "idle", percent: 0, message: "", items: [] },
    recentSearches: [],
    driveStatus: {
      connected: false,
      accountEmail: "",
      displayName: "",
      photoUrl: "",
      rootFolder: "BITANIME CLOUD",
      syncing: false,
    },
    driveQuota: {
      limit: 0,
      usage: 0,
      usageInDrive: 0,
      usageInDriveTrash: 0,
      bitanimeBytes: 0,
    },
    autoAddSeasonal: false,
    wifiOnly: false,
    tmdbApiKey: "",
    listeners: new Set(),
  };

  function indexAnime(a) {
    if (!a || !a.id) return;
    a.normTitle = normTitle(a.title);
    state.byId.set(a.id, a);
    if (a.anilistId) state.byAlId.set(Number(a.anilistId), a);
    if (a.normTitle) state.byNorm.set(a.normTitle, a);
    if (a.alias) {
      const na = normTitle(a.alias);
      if (na && !state.byNorm.has(na)) state.byNorm.set(na, a);
    }
    if (isBleachTitle(a.title || a.alias || "")) ensureBleach2026Season(a);
  }

  function upsertAnime(raw) {
    if (!raw || (!raw.id && !raw.anilistId && !raw.title)) return null;
    const alId = Number(raw.anilistId) || 0;
    const nt = normTitle(raw.title);
    let existing = (raw.id && state.byId.get(raw.id)) ||
                   (alId && state.byAlId.get(alId)) ||
                   (nt && state.byNorm.get(nt)) ||
                   null;
    if (existing) {
      if (raw.poster && (!existing.poster || raw.preferPoster)) existing.poster = raw.poster;
      if (raw.banner && !existing.banner) existing.banner = raw.banner;
      if (raw.score > 0 && !existing.score) existing.score = Number(raw.score);
      if (raw.year > 1960 && !existing.year) existing.year = Number(raw.year);
      if (raw.episodes > 0 && !existing.episodes) existing.episodes = Number(raw.episodes);
      if (raw.synopsis && !existing.synopsis) existing.synopsis = cleanSynopsis(raw.synopsis, 800);
      if (raw.trailerYtId && !existing.trailerYtId) existing.trailerYtId = raw.trailerYtId;
      if (raw.malId && !existing.malId) existing.malId = Number(raw.malId);
      if (raw.anilistId && !existing.anilistId) existing.anilistId = Number(raw.anilistId);
      if (raw.status) existing.status = raw.status;
      if (raw.nextAiring) existing.nextAiring = raw.nextAiring;
      if (raw.hindiDub) existing.hindiDub = true;
      if (Array.isArray(raw.genres) && raw.genres.length && (!existing.genres || !existing.genres.length)) {
        existing.genres = raw.genres.slice(0, 4);
      }
      indexAnime(existing);
      return existing;
    }
    const id = raw.id || (alId ? `al_${alId}` : `u_${nt.replace(/\s+/g, "_") || Date.now()}`);
    const obj = {
      id,
      anilistId: alId || null,
      malId: Number(raw.malId) || null,
      title: raw.title || `Anime ${alId || id}`,
      alias: raw.alias || "",
      normTitle: nt,
      category: raw.category || (raw.genres && raw.genres[0] ? String(raw.genres[0]).toLowerCase() : "action"),
      color: raw.color || "#FF4081",
      poster: raw.poster || "",
      banner: raw.banner || "",
      year: Number(raw.year) || 0,
      episodes: Number(raw.episodes) || 0,
      score: Number(raw.score) || 0,
      format: raw.format || "TV",
      status: raw.status || "FINISHED",
      popularity: Number(raw.popularity) || 0,
      trending: Number(raw.trending) || 0,
      genres: Array.isArray(raw.genres) ? raw.genres.slice(0, 4) : ["Anime"],
      synopsis: cleanSynopsis(raw.synopsis || "", 800),
      trailerYtId: raw.trailerYtId || "",
      hindiDub: !!raw.hindiDub,
      defaultDay: raw.defaultDay || "Sunday",
      nextAiring: raw.nextAiring || null,
      seasons: Array.isArray(raw.seasons) && raw.seasons.length ? raw.seasons : [{
        idx: 0,
        name: raw.format === "MOVIE" ? "Movie" : "Season 1",
        fullLabel: raw.title || "Season 1",
        anilistId: alId || null,
        malId: Number(raw.malId) || null,
        format: raw.format || "TV",
        year: Number(raw.year) || 0,
        episodes: Number(raw.episodes) || 0,
        status: raw.status || "FINISHED",
        score: Number(raw.score) || 0,
        poster: raw.poster || "",
        banner: raw.banner || "",
      }],
    };
    state.catalog.push(obj);
    indexAnime(obj);
    return obj;
  }

  function findAnime(idOrTitleOrObj) {
    if (!idOrTitleOrObj) return null;
    if (typeof idOrTitleOrObj === "object") {
      if (idOrTitleOrObj.id && state.byId.has(idOrTitleOrObj.id)) return state.byId.get(idOrTitleOrObj.id);
      if (idOrTitleOrObj.anilistId && state.byAlId.has(Number(idOrTitleOrObj.anilistId))) {
        return state.byAlId.get(Number(idOrTitleOrObj.anilistId));
      }
      if (idOrTitleOrObj.title) {
        const nt = normTitle(idOrTitleOrObj.title);
        if (state.byNorm.has(nt)) return state.byNorm.get(nt);
      }
      return upsertAnime(idOrTitleOrObj);
    }
    const str = String(idOrTitleOrObj).trim();
    if (!str) return null;
    if (state.byId.has(str)) return state.byId.get(str);
    if (/^\d+$/.test(str) && state.byAlId.has(Number(str))) return state.byAlId.get(Number(str));
    const nt = normTitle(str);
    if (state.byNorm.has(nt)) return state.byNorm.get(nt);
    // Strip common trailing upload tags (Season N, S0N, Part N, Cour N, Hindi, Dub, Sub, 1080p, 720p, Movie)
    const stripped = str
      .replace(/(?:\s+|[-._:|\u2013\u2014]+)(?:season\s*\d+|s\d{1,2}|part\s*\d+|cour\s*\d+|hindi(?:\s+dub)?|dub(?:bed)?|sub(?:bed)?|dual\s*audio|1080p|720p|480p|2160p|4k|movie|film)\b.*$/i, "")
      .trim();
    const ns = normTitle(stripped);
    if (ns && state.byNorm.has(ns)) return state.byNorm.get(ns);
    const probe = ns || nt;
    // Fuzzy prefix/containment match against anime titles
    for (const a of state.catalog) {
      if (a.normTitle && probe && (probe.startsWith(a.normTitle + " ") || a.normTitle.startsWith(probe + " "))) {
        return a;
      }
    }
    // Check against franchise season fullLabel / name
    if (probe && probe.length >= 4) {
      for (const a of state.catalog) {
        if (!Array.isArray(a.seasons)) continue;
        for (const s of a.seasons) {
          const sf = normTitle(s.fullLabel);
          const sn = normTitle(s.name);
          if ((sf && (sf === probe || sf.startsWith(probe + " ") || probe.startsWith(sf + " "))) ||
              (sn && sn.length >= 6 && (sn === probe || probe.includes(sn)))) {
            return a;
          }
        }
      }
    }
    return null;
  }

  function seasonKey(animeId, seasonIdx = 0) {
    return `${animeId}__s${Number(seasonIdx) || 0}`;
  }

  function getWatched(animeId, seasonIdx = 0) {
    const arr = state.watchedMap[seasonKey(animeId, seasonIdx)];
    return Array.isArray(arr) ? arr : [];
  }

  function isEpisodeWatched(animeId, seasonIdx, epNum) {
    return getWatched(animeId, seasonIdx).includes(Number(epNum));
  }

  function setEpisodeWatched(animeId, seasonIdx, epNum, watched) {
    const k = seasonKey(animeId, seasonIdx);
    const set = new Set(Array.isArray(state.watchedMap[k]) ? state.watchedMap[k].map(Number) : []);
    const n = Number(epNum);
    if (!n || n < 1) return;
    if (watched) set.add(n);
    else set.delete(n);
    state.watchedMap[k] = Array.from(set).sort((a, b) => a - b);
    persist();
    emit("watched");
  }

  function toggleEpisodeWatched(animeId, seasonIdx, epNum) {
    const next = !isEpisodeWatched(animeId, seasonIdx, epNum);
    setEpisodeWatched(animeId, seasonIdx, epNum, next);
    return next;
  }

  function getMyListItem(animeId) {
    return state.myList.find((x) => x.animeId === animeId) || null;
  }

  function setMyListStatus(anime, status) {
    if (!anime || !anime.id) return;
    const idx = state.myList.findIndex((x) => x.animeId === anime.id);
    if (!status) {
      if (idx >= 0) state.myList.splice(idx, 1);
    } else if (idx >= 0) {
      state.myList[idx].status = status;
      state.myList[idx].updatedAt = Date.now();
    } else {
      state.myList.unshift({
        animeId: anime.id,
        anilistId: anime.anilistId || null,
        title: anime.title,
        status,
        addedAt: Date.now(),
        poster: anime.poster || "",
        score: anime.score || 0,
        episodes: anime.episodes || 0,
        format: anime.format || "TV",
        year: anime.year || 0,
        genres: anime.genres || [],
        hindiDub: !!anime.hindiDub,
      });
    }
    persist();
    emit("mylist");
  }

  function removeFromMyList(animeId) {
    const before = state.myList.length;
    state.myList = state.myList.filter((x) => x.animeId !== animeId);
    if (state.myList.length !== before) {
      persist();
      emit("mylist");
    }
  }

  function isInWeeklyUser(animeId) {
    return state.weeklyUserIds.includes(animeId);
  }

  function toggleWeeklyUser(animeId) {
    if (!animeId) return false;
    state.weeklyRemovedIds = state.weeklyRemovedIds.filter((id) => id !== animeId);
    const idx = state.weeklyUserIds.indexOf(animeId);
    let added = false;
    if (idx >= 0) {
      state.weeklyUserIds.splice(idx, 1);
    } else {
      state.weeklyUserIds.unshift(animeId);
      added = true;
    }
    persist();
    emit("weekly");
    return added;
  }

  function removeFromWeekly(animeId) {
    state.weeklyUserIds = state.weeklyUserIds.filter((id) => id !== animeId);
    if (!state.weeklyRemovedIds.includes(animeId)) state.weeklyRemovedIds.push(animeId);
    persist();
    emit("weekly");
  }

  function persistOverridesAtomic() {
    const json = JSON.stringify(state.cloudOverrides);
    try { localStorage.setItem(OVERRIDES_KEY, json); } catch (_) {}
    try { localStorage.setItem(LEGACY_REASSIGN_KEY, json); } catch (_) {}
    try {
      const b = getNativeBridge();
      if (b && typeof b.savePermanentCloudOverrides === "function") {
        b.savePermanentCloudOverrides(json);
      }
    } catch (_) {}
  }

  function setCloudOverride(fileId, targetAnime, seasonIdx) {
    if (!fileId || !targetAnime) return;
    const sIdx = Math.max(0, Number(seasonIdx) || 0);
    const sObj = (targetAnime.seasons && targetAnime.seasons[sIdx]) || null;
    state.cloudOverrides[fileId] = {
      fileId,
      animeId: targetAnime.id,
      animeTitle: targetAnime.title,
      seasonIdx: sIdx,
      seasonName: sObj ? sObj.name : `Season ${sIdx + 1}`,
      anilistId: (sObj && sObj.anilistId) || targetAnime.anilistId || null,
      lockedAt: Date.now(),
    };
    reconcileCloudEpisodes();
    persistOverridesAtomic();
    persist();
    emit("cloud");
    // Trigger background Drive sync backup if connected
    try {
      const b = getNativeBridge();
      if (state.driveStatus.connected && b && typeof b.driveBackupUserSync === "function") {
        b.driveBackupUserSync(JSON.stringify(buildUserSyncPayload()), state.driveStatus.rootFolder || "BITANIME CLOUD");
      }
    } catch (_) {}
  }

  function resolveCloudEpisodeTarget(ep) {
    if (!ep) return { anime: null, seasonIdx: 0 };
    const fid = ep.fileId || ep.id || "";
    // 1. PERMANENT manual user override ALWAYS wins
    const ov = fid && state.cloudOverrides[fid];
    if (ov && (ov.animeId || ov.animeTitle || ov.anilistId)) {
      const anime = findAnime(ov.animeId) || findAnime(ov.anilistId) || findAnime(ov.animeTitle);
      if (anime) {
        let sIdx = Number(ov.seasonIdx) || 0;
        if (Number(ov.anilistId) === BLEACH_2026_AL_ID) sIdx = ensureBleach2026Season(anime);
        return { anime, seasonIdx: Math.max(0, Math.min(sIdx, Math.max(0, (anime.seasons || []).length - 1))), locked: true };
      }
    }
    // 2. BLEACH 2026 FINAL PART rule (Priority Fix #3)
    if (isBleach2026Episode(ep)) {
      const bleach = findAnime("seed_bleach") || findAnime("Bleach");
      if (bleach) {
        const idx26 = ensureBleach2026Season(bleach);
        return { anime: bleach, seasonIdx: idx26 >= 0 ? idx26 : 4, locked: false };
      }
    }
    // 3. Match catalog anime by title
    const anime = findAnime(ep.animeTitle) || findAnime(ep.title) || upsertAnime({
      title: ep.animeTitle || ep.fileName || "Cloud Anime",
      category: "action",
    });
    if (!anime) return { anime: null, seasonIdx: 0 };
    if (!Array.isArray(anime.seasons) || !anime.seasons.length) {
      return { anime, seasonIdx: 0, locked: false };
    }
    // Map seasonNum / partNum / seasonHint accurately
    const sNum = Number(ep.seasonNum) || 1;
    const pNum = Number(ep.partNum) || 0;
    if (ep.isMovie) {
      const mIdx = anime.seasons.findIndex((s) => /movie/i.test(s.format || "") || /movie/i.test(s.name || ""));
      if (mIdx >= 0) return { anime, seasonIdx: mIdx, locked: false };
    }
    const hintNorm = normTitle([ep.seasonHint, ep.seasonTag, ep.fileName].filter(Boolean).join(" "));
    if (hintNorm) {
      let bestIdx = -1;
      let bestLen = 0;
      anime.seasons.forEach((s, idx) => {
        [s.fullLabel, s.name].forEach((lbl) => {
          const ln = normTitle(lbl);
          if (!ln || ln.length < 5 || /^season\s+\d+$/.test(ln)) return;
          if (hintNorm.includes(ln) && ln.length > bestLen) {
            bestLen = ln.length;
            bestIdx = idx;
          }
        });
      });
      if (bestIdx >= 0) return { anime, seasonIdx: bestIdx, locked: false };
    }
    if (pNum > 0) {
      const partRe = new RegExp(`(?:part|cour)\\s*${pNum}\\b`, "i");
      const sRe = new RegExp(`(?:season|s)\\s*0?${sNum}\\b`, "i");
      const bothIdx = anime.seasons.findIndex((s) => partRe.test(s.name || s.fullLabel || "") && sRe.test(s.name || s.fullLabel || ""));
      if (bothIdx >= 0) return { anime, seasonIdx: bothIdx, locked: false };
      const pIdx = anime.seasons.findIndex((s) => partRe.test(s.name || s.fullLabel || ""));
      if (pIdx >= 0) return { anime, seasonIdx: pIdx, locked: false };
    }
    const targetIdx = Math.max(0, Math.min(sNum - 1, anime.seasons.length - 1));
    return { anime, seasonIdx: targetIdx, locked: false };
  }

  function reconcileCloudEpisodes() {
    let totalBytes = 0;
    state.cloudEpisodes.forEach((ep) => {
      const res = resolveCloudEpisodeTarget(ep);
      ep.assignedAnimeId = res.anime ? res.anime.id : null;
      ep.assignedAnimeTitle = res.anime ? res.anime.title : (ep.animeTitle || "Unmatched");
      ep.assignedSeasonIdx = res.seasonIdx;
      ep.isLocked = !!res.locked;
      totalBytes += Number(ep.size) || 0;
    });
    state.driveQuota.bitanimeBytes = totalBytes;
  }

  function stripSeasonSuffix(title) {
    return String(title || "")
      .replace(/(?:\s+|[-._:|\u2013\u2014]+)(?:(?:the\s+)?final\s+season|season\s*\d+|\d+(?:st|nd|rd|th)\s+season|s\d{1,2}|part\s*\d+|cour\s*\d+)(?:\s+(?:part|cour)\s*\d+)?\s*$/i, "")
      .trim();
  }

  function extractSeasonNumFromTitle(title) {
    const s = String(title || "");
    const m1 = s.match(/\bseason\s*(\d{1,2})\b/i);
    if (m1) return Number(m1[1]) || 0;
    const m2 = s.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+season\b/i);
    if (m2) return Number(m2[1]) || 0;
    const m3 = s.match(/\bs(\d{1,2})\b/i);
    if (m3) return Number(m3[1]) || 0;
    if (/\bfinal\s+season\b/i.test(s)) return 4;
    return 0;
  }

  function buildEquivIds(anime) {
    const equivIds = new Set();
    if (!anime) return equivIds;
    equivIds.add(anime.id);
    const myNorm = anime.normTitle || normTitle(anime.title);
    const myAl = Number(anime.anilistId) || 0;
    for (const c of state.catalog) {
      if (!c || !c.id) continue;
      if ((myNorm && c.normTitle === myNorm) || (myAl > 0 && Number(c.anilistId) === myAl)) {
        equivIds.add(c.id);
      }
    }
    return equivIds;
  }

  function getCloudEpisodesFor(animeId, seasonIdx = null) {
    if (!animeId) return [];
    const anime = findAnime(animeId);
    if (!anime) {
      return (state.cloudEpisodes || []).filter((e) => {
        if (e.assignedAnimeId !== animeId) return false;
        if (seasonIdx != null && Number(e.assignedSeasonIdx) !== Number(seasonIdx)) return false;
        return true;
      }).sort((a, b) => (Number(a.epNum) || 0) - (Number(b.epNum) || 0));
    }

    const equivIds = buildEquivIds(anime);
    const hasFilter = seasonIdx != null;
    const targetIdx = hasFilter ? Number(seasonIdx) : 0;
    const seasons = Array.isArray(anime.seasons) ? anime.seasons : [];
    const targetSeason = hasFilter && seasons[targetIdx] ? seasons[targetIdx] : null;
    const isStandalone = seasons.length <= 1;
    const baseNorm = normTitle(stripSeasonSuffix(anime.title));
    const titleSNum = isStandalone ? extractSeasonNumFromTitle(anime.title) : 0;

    const seen = new Set();
    const out = [];
    for (const e of state.cloudEpisodes || []) {
      if (!e) continue;
      let matched = false;
      const eSIdx = Number(e.assignedSeasonIdx) || 0;

      // Case 1: Direct or sibling match (same normTitle or anilistId)
      if (equivIds.has(e.assignedAnimeId)) {
        if (!hasFilter || eSIdx === targetIdx) {
          matched = true;
        }
      } else {
        const assignedAnime = state.byId.get(e.assignedAnimeId) || null;
        const assignedSeasons = (assignedAnime && Array.isArray(assignedAnime.seasons)) ? assignedAnime.seasons : [];
        const assignedSeason = assignedSeasons[eSIdx] || null;

        // Case 2: Cross-entry season anilistId match
        if (targetSeason && Number(targetSeason.anilistId) > 0) {
          const tAl = Number(targetSeason.anilistId);
          if ((assignedSeason && Number(assignedSeason.anilistId) === tAl) ||
              (assignedAnime && (assignedSeasons.length <= 1 || eSIdx === 0) && Number(assignedAnime.anilistId) === tAl)) {
            matched = true;
          }
        }

        // Case 3: Standalone-season poster -> base franchise cloud assignment
        if (!matched && isStandalone && baseNorm && assignedAnime && assignedAnime.normTitle === baseNorm) {
          if (titleSNum > 0) {
            if (Number(e.seasonNum) === titleSNum || eSIdx === titleSNum - 1) matched = true;
          } else if (!hasFilter || eSIdx === 0) {
            matched = true;
          }
        }

        // Case 4: Base franchise season -> standalone-season cloud assignment
        if (!matched && targetSeason && assignedAnime && assignedSeasons.length <= 1) {
          const assignedBase = normTitle(stripSeasonSuffix(assignedAnime.title));
          if (assignedBase && assignedBase === anime.normTitle) {
            const aSNum = extractSeasonNumFromTitle(assignedAnime.title);
            const tLabelNorm = normTitle(targetSeason.fullLabel || targetSeason.name);
            if ((aSNum > 0 && aSNum === targetIdx + 1) || (tLabelNorm && assignedAnime.normTitle === tLabelNorm)) {
              matched = true;
            }
          }
        }
      }

      if (matched) {
        const dedup = e.fileId || `${e.assignedAnimeId}__${eSIdx}__${e.epNum}`;
        if (!seen.has(dedup)) {
          seen.add(dedup);
          out.push(e);
        }
      }
    }
    return out.sort((a, b) => (Number(a.epNum) || 0) - (Number(b.epNum) || 0));
  }

  function getDownloadsFor(animeId, seasonIdx = null) {
    if (!animeId) return [];
    const anime = findAnime(animeId);
    const equivIds = anime ? buildEquivIds(anime) : new Set([animeId]);
    const hasFilter = seasonIdx != null;
    const targetIdx = hasFilter ? Number(seasonIdx) : 0;
    const seen = new Set();
    const out = [];
    for (const d of state.downloads || []) {
      if (!d) continue;
      if (!equivIds.has(d.animeId)) continue;
      if (hasFilter && Number(d.seasonIdx) !== targetIdx) continue;
      const key = d.localPath || d.fileId || `${d.animeId}__${d.seasonIdx}__${d.epNum}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(d);
      }
    }
    return out.sort((a, b) => (Number(a.epNum) || 0) - (Number(b.epNum) || 0));
  }

  function buildUserSyncPayload() {
    return {
      schema: "bitanime_sync_v176",
      version: APP_VERSION,
      build: APP_BUILD,
      updatedAt: Date.now(),
      myList: state.myList,
      watchedMap: state.watchedMap,
      resumeMap: state.resumeMap,
      weeklyUserIds: state.weeklyUserIds,
      weeklyRemovedIds: state.weeklyRemovedIds,
      cloudPosterOverrides: state.cloudOverrides,
    };
  }

  function mergeUserSyncPayload(data) {
    if (!data || typeof data !== "object") return;
    if (Array.isArray(data.myList)) {
      const seen = new Set(state.myList.map((x) => x.animeId));
      data.myList.forEach((item) => {
        if (!item) return;
        const t = item.animeId || item.id || item.title;
        const a = findAnime(t) || (item.title ? upsertAnime(item) : null);
        if (a && !seen.has(a.id)) {
          seen.add(a.id);
          state.myList.push({
            animeId: a.id,
            anilistId: a.anilistId || item.anilistId || null,
            title: a.title,
            status: (item.status || "watching").toLowerCase(),
            addedAt: item.addedAt || Date.now(),
            poster: a.poster || item.poster || "",
            score: a.score || item.score || 0,
            episodes: a.episodes || item.episodes || 0,
            format: a.format || item.format || "TV",
            year: a.year || item.year || 0,
            genres: a.genres || item.genres || [],
            hindiDub: !!(a.hindiDub || item.hindiDub),
          });
        }
      });
    }
    if (data.watchedMap && typeof data.watchedMap === "object") {
      Object.entries(data.watchedMap).forEach(([k, arr]) => {
        if (!Array.isArray(arr)) return;
        const s = new Set([...(state.watchedMap[k] || []), ...arr.map(Number).filter((n) => n > 0)]);
        state.watchedMap[k] = Array.from(s).sort((a, b) => a - b);
      });
    }
    if (data.resumeMap && typeof data.resumeMap === "object") {
      state.resumeMap = { ...data.resumeMap, ...state.resumeMap };
    }
    if (Array.isArray(data.weeklyUserIds)) {
      state.weeklyUserIds = Array.from(new Set([...state.weeklyUserIds, ...data.weeklyUserIds]));
    }
    const incomingOv = data.cloudPosterOverrides || data.cloudOverrides || {};
    if (incomingOv && typeof incomingOv === "object") {
      Object.entries(incomingOv).forEach(([fid, ov]) => {
        const cur = state.cloudOverrides[fid];
        if (!cur || (Number(ov && ov.lockedAt) > Number(cur.lockedAt || 0))) {
          state.cloudOverrides[fid] = ov;
        }
      });
      persistOverridesAtomic();
    }
    reconcileCloudEpisodes();
    persist();
    emit("sync");
  }

  function migrateLegacyStorage() {
    // 1. Permanent Cloud Overrides (localStorage + native SharedPreferences)
    const ovSources = [
      safeJsonParse(localStorage.getItem(OVERRIDES_KEY), {}),
      safeJsonParse(localStorage.getItem(LEGACY_REASSIGN_KEY), {}),
      safeJsonParse(localStorage.getItem(LEGACY_SEASON_OV_KEY), {}),
    ];
    try {
      const b = getNativeBridge();
      if (b && typeof b.loadPermanentCloudOverrides === "function") {
        const nativeRaw = b.loadPermanentCloudOverrides();
        ovSources.push(safeJsonParse(nativeRaw, {}));
      }
    } catch (_) {}
    ovSources.forEach((src) => {
      if (!src || typeof src !== "object") return;
      Object.entries(src).forEach(([fid, ov]) => {
        if (!ov || typeof ov !== "object") return;
        const cur = state.cloudOverrides[fid];
        if (!cur || (Number(ov.lockedAt || 0) >= Number(cur.lockedAt || 0))) {
          state.cloudOverrides[fid] = {
            fileId: fid,
            animeId: ov.animeId || ov.targetAnimeId || "",
            animeTitle: ov.animeTitle || ov.targetTitle || "",
            seasonIdx: Number(ov.seasonIdx != null ? ov.seasonIdx : ov.targetSeasonIdx) || 0,
            seasonName: ov.seasonName || ov.targetSeasonName || "",
            anilistId: Number(ov.anilistId || ov.targetAnilistId) || null,
            lockedAt: Number(ov.lockedAt) || Date.now(),
          };
        }
      });
    });

    // 2. Legacy Cloud Episodes
    if (!state.cloudEpisodes.length) {
      const legacyCloud = safeJsonParse(localStorage.getItem(LEGACY_CLOUD_EPS_KEY), []);
      if (Array.isArray(legacyCloud) && legacyCloud.length) {
        state.cloudEpisodes = legacyCloud.map((ep) => ({
          fileId: ep.fileId || ep.driveFileId || ep.id || "",
          fileName: ep.fileName || ep.name || "",
          animeTitle: ep.animeTitle || ep.title || "",
          seasonNum: Number(ep.seasonNum) || 1,
          epNum: Number(ep.epNum) || 1,
          partNum: Number(ep.partNum) || 0,
          isMovie: !!ep.isMovie,
          seasonHint: ep.seasonHint || "",
          size: Number(ep.size || ep.fileSize) || 0,
        })).filter((e) => e.fileId);
      }
    }

    // 3. Legacy My List / Watched / Weekly from v11 state
    if (!state.myList.length) {
      const v11 = safeJsonParse(localStorage.getItem(LEGACY_STATE_KEY), null);
      if (v11 && Array.isArray(v11.items || v11.animeList)) {
        const list = v11.items || v11.animeList;
        list.forEach((it) => {
          if (!it || !it.title) return;
          const a = findAnime(it.title) || upsertAnime({ title: it.title, category: it.cat || "action", episodes: it.ep || 0 });
          if (!a) return;
          const st = String(it.status || "Watching").toLowerCase();
          state.myList.push({
            animeId: a.id,
            anilistId: a.anilistId || null,
            title: a.title,
            status: st.includes("comp") ? "completed" : st.includes("plan") ? "plan" : "watching",
            addedAt: Date.now(),
            poster: a.poster || "",
            score: a.score || 0,
            episodes: a.episodes || Number(it.ep) || 0,
            format: a.format || "TV",
            year: a.year || 0,
            genres: a.genres || [],
            hindiDub: !!a.hindiDub,
          });
          if (it.weekly && !state.weeklyUserIds.includes(a.id)) {
            state.weeklyUserIds.push(a.id);
          }
          if (Array.isArray(it.watchedEps) && it.watchedEps.length) {
            state.watchedMap[seasonKey(a.id, 0)] = it.watchedEps.map(Number).filter((n) => n > 0);
          }
        });
      }
    }

    // 4. Legacy downloads, resume, searches, settings
    if (!state.downloads.length) {
      const dl = safeJsonParse(localStorage.getItem(LEGACY_DOWNLOADS_KEY), []);
      if (Array.isArray(dl)) state.downloads = dl;
    }
    const r = safeJsonParse(localStorage.getItem(LEGACY_RESUME_KEY), {});
    if (r && typeof r === "object") state.resumeMap = { ...r, ...state.resumeMap };
    const prog = safeJsonParse(localStorage.getItem(LEGACY_EP_PROG_KEY), {});
    if (prog && typeof prog === "object") {
      Object.entries(prog).forEach(([k, v]) => {
        if (v && typeof v === "object" && !state.resumeMap[k]) state.resumeMap[k] = v;
      });
    }
    const rs = safeJsonParse(localStorage.getItem(RECENT_SEARCH_KEY), []);
    if (Array.isArray(rs)) state.recentSearches = rs.slice(0, 18);
    state.tmdbApiKey = localStorage.getItem(TMDB_KEY_STORAGE) || "";
    state.wifiOnly = localStorage.getItem(WIFI_ONLY_KEY) === "1";
  }

  function persist() {
    try {
      const snap = {
        myList: state.myList,
        watchedMap: state.watchedMap,
        resumeMap: state.resumeMap,
        weeklyUserIds: state.weeklyUserIds,
        weeklyRemovedIds: state.weeklyRemovedIds,
        cloudEpisodes: state.cloudEpisodes,
        downloads: state.downloads,
        recentSearches: state.recentSearches.slice(0, 18),
        autoAddSeasonal: state.autoAddSeasonal,
      };
      localStorage.setItem(STORE_KEY, JSON.stringify(snap));
    } catch (_) {}
  }

  function emit(topic) {
    state.listeners.forEach((fn) => {
      try { fn(topic, state); } catch (_) {}
    });
  }

  function subscribe(fn) {
    state.listeners.add(fn);
    return () => state.listeners.delete(fn);
  }

  function addRecentSearch(q) {
    const clean = String(q || "").trim();
    if (!clean) return;
    state.recentSearches = [clean, ...state.recentSearches.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 18);
    try { localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(state.recentSearches)); } catch (_) {}
    persist();
  }

  function removeRecentSearch(q) {
    state.recentSearches = state.recentSearches.filter((x) => x !== q);
    try { localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(state.recentSearches)); } catch (_) {}
    persist();
  }

  function clearRecentSearches() {
    state.recentSearches = [];
    try { localStorage.setItem(RECENT_SEARCH_KEY, "[]"); } catch (_) {}
    persist();
  }

  function init() {
    const seed = window.BITANIME_SEED || {};
    state.exploreBanner = seed.exploreBanner || "";
    state.trendingOrderIds = Array.isArray(seed.trendingOrderIds) ? seed.trendingOrderIds.slice() : [];
    state.heroPool = seed.heroPool || { trending: [], popular: [], classic: [] };
    state.hindiCatalog = Array.isArray(seed.hindiDubCatalog) ? seed.hindiDubCatalog.slice() : [];
    state.trailers = Array.isArray(seed.trailersSeed) ? seed.trailersSeed.slice() : [];

    (seed.catalog || []).forEach((item) => {
      const copy = JSON.parse(JSON.stringify(item));
      if (isBleachTitle(copy.title)) ensureBleach2026Season(copy);
      state.catalog.push(copy);
      indexAnime(copy);
    });

    // Load saved v176 state
    const saved = safeJsonParse(localStorage.getItem(STORE_KEY), null);
    if (saved && typeof saved === "object") {
      if (Array.isArray(saved.myList)) state.myList = saved.myList;
      if (saved.watchedMap && typeof saved.watchedMap === "object") state.watchedMap = saved.watchedMap;
      if (saved.resumeMap && typeof saved.resumeMap === "object") state.resumeMap = saved.resumeMap;
      if (Array.isArray(saved.weeklyUserIds)) state.weeklyUserIds = saved.weeklyUserIds;
      if (Array.isArray(saved.weeklyRemovedIds)) state.weeklyRemovedIds = saved.weeklyRemovedIds;
      if (Array.isArray(saved.cloudEpisodes)) state.cloudEpisodes = saved.cloudEpisodes;
      if (Array.isArray(saved.downloads)) state.downloads = saved.downloads;
      if (Array.isArray(saved.recentSearches)) state.recentSearches = saved.recentSearches;
      state.autoAddSeasonal = !!saved.autoAddSeasonal;
    }

    migrateLegacyStorage();
    reconcileCloudEpisodes();

    // Ensure non-empty sensible default My List ONLY on a completely fresh install (never overwrite user data)
    if (!saved && !state.myList.length && state.trendingOrderIds.length) {
      // Keep My List honest (empty until user adds or restores from Cloud), no fake 155 items
    }

    // Mark counts ready synchronously so bottom nav badges paint real numbers immediately (never "0" — P61!)
    state.countsReady = true;
  }

  window.Store = {
    APP_VERSION,
    APP_BUILD,
    BLEACH_2026_AL_ID,
    state,
    init,
    escHtml,
    normTitle,
    cleanSynopsis,
    isBleachTitle,
    isBleach2026Episode,
    ensureBleach2026Season,
    getNativeBridge,
    findAnime,
    upsertAnime,
    seasonKey,
    getWatched,
    isEpisodeWatched,
    setEpisodeWatched,
    toggleEpisodeWatched,
    getMyListItem,
    setMyListStatus,
    removeFromMyList,
    isInWeeklyUser,
    toggleWeeklyUser,
    removeFromWeekly,
    setCloudOverride,
    persistOverridesAtomic,
    resolveCloudEpisodeTarget,
    reconcileCloudEpisodes,
    getCloudEpisodesFor,
    getDownloadsFor,
    buildUserSyncPayload,
    mergeUserSyncPayload,
    addRecentSearch,
    removeRecentSearch,
    clearRecentSearches,
    persist,
    emit,
    subscribe,
    setTmdbKey(k) {
      state.tmdbApiKey = String(k || "").trim();
      try { localStorage.setItem(TMDB_KEY_STORAGE, state.tmdbApiKey); } catch (_) {}
    },
    setWifiOnly(flag) {
      state.wifiOnly = !!flag;
      try { localStorage.setItem(WIFI_ONLY_KEY, state.wifiOnly ? "1" : "0"); } catch (_) {}
      const b = getNativeBridge();
      if (b && typeof b.driveSetWifiOnly === "function") {
        try { b.driveSetWifiOnly(state.wifiOnly); } catch (_) {}
      }
    },
  };
})();
