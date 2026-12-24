// BitAnime Pro v178.0 (Build 260) — Key-Free 4-Provider Live API Layer (AniList / Jikan / AniZip / Kitsu)
// Treats network timeouts, 429s, 5xx, and offline state as normal conditions — NEVER uncaught errors.
(function initApiLayer() {
  const BA = (window.__BA178 = window.__BA178 || {});

  const ENDPOINTS = Object.freeze({
    ANILIST: "https://graphql.anilist.co",
    JIKAN: "https://api.jikan.moe/v4",
    ANIZIP: "https://api.ani.zip/mappings",
    KITSU: "https://kitsu.io/api/edge/anime"
  });

  const apiConfig = {
    timeoutMs: 4200,
    retries: 1,
    backoffMs: 300,
    cacheTtlMs: 10 * 60 * 1000
  };

  const responseCache = new Map();
  const inflightMap = new Map();

  function setConfig(patch) {
    if (!patch || typeof patch !== "object") return;
    if (Number(patch.timeoutMs) > 0) apiConfig.timeoutMs = Number(patch.timeoutMs);
    if (patch.retries !== undefined && Number(patch.retries) >= 0) apiConfig.retries = Number(patch.retries);
    if (patch.backoffMs !== undefined && Number(patch.backoffMs) >= 0) apiConfig.backoffMs = Number(patch.backoffMs);
    if (Number(patch.cacheTtlMs) > 0) apiConfig.cacheTtlMs = Number(patch.cacheTtlMs);
  }

  function clearCache() {
    responseCache.clear();
  }

  function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function isOnline() {
    try {
      return navigator.onLine !== false;
    } catch (_) {
      return true;
    }
  }

  async function fetchJsonWithRetry(url, init, opts) {
    if (!isOnline()) {
      return { ok: false, status: 0, reason: "offline", data: null };
    }
    const timeoutMs = (opts && opts.timeoutMs) || apiConfig.timeoutMs;
    const retries = (opts && opts.retries !== undefined) ? opts.retries : apiConfig.retries;
    const backoffMs = (opts && opts.backoffMs !== undefined) ? opts.backoffMs : apiConfig.backoffMs;
    const cacheKey = (opts && opts.cacheKey) || ((init && init.method === "POST") ? (url + "::" + String(init.body || "")) : url);

    const cached = responseCache.get(cacheKey);
    if (cached && (Date.now() - cached.at) < apiConfig.cacheTtlMs) {
      return { ok: true, status: 200, cached: true, data: cached.data };
    }

    if (inflightMap.has(cacheKey)) {
      return inflightMap.get(cacheKey);
    }

    const runner = (async () => {
      let lastStatus = 0;
      let lastReason = "network-error";

      for (let attempt = 0; attempt <= retries; attempt += 1) {
        const ctrl = typeof AbortController === "function" ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, timeoutMs) : 0;
        try {
          const reqInit = Object.assign({}, init || {}, ctrl ? { signal: ctrl.signal } : {});
          const res = await fetch(url, reqInit);
          if (timer) clearTimeout(timer);
          lastStatus = res.status;

          if (res.ok) {
            const json = await res.json();
            responseCache.set(cacheKey, { at: Date.now(), data: json });
            return { ok: true, status: res.status, cached: false, data: json };
          }
          lastReason = "http-" + res.status;
          const retryable = res.status === 429 || res.status >= 500;
          if (!retryable || attempt >= retries) {
            return { ok: false, status: res.status, reason: lastReason, data: null };
          }
        } catch (err) {
          if (timer) clearTimeout(timer);
          lastReason = (err && err.name === "AbortError") ? "timeout" : "network-error";
          if (attempt >= retries) {
            return { ok: false, status: 0, reason: lastReason, data: null };
          }
        }
        if (backoffMs > 0) await delay(backoffMs * (attempt + 1));
      }
      return { ok: false, status: lastStatus, reason: lastReason, data: null };
    })();

    inflightMap.set(cacheKey, runner);
    try {
      return await runner;
    } finally {
      inflightMap.delete(cacheKey);
    }
  }

  // Provider 1: AniList GraphQL (key-free)
  async function queryAniList(query, variables) {
    return fetchJsonWithRetry(
      ENDPOINTS.ANILIST,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query, variables: variables || {} })
      }
    );
  }

  // Provider 2: Ani.zip episode titles & thumbnail stills (key-free)
  async function fetchAniZip(anilistId) {
    const id = Number(anilistId || 0);
    if (!id) return { ok: false, reason: "no-id", data: null };
    return fetchJsonWithRetry(
      ENDPOINTS.ANIZIP + "?anilist_id=" + encodeURIComponent(String(id)),
      { method: "GET", headers: { Accept: "application/json" } }
    );
  }

  // Provider 3: Jikan v4 (MAL mirror, key-free)
  async function fetchJikanAnime(malId, subpath) {
    const id = Number(malId || 0);
    if (!id || id === 60602) return { ok: false, reason: "invalid-mal-id", data: null };
    const tail = subpath ? ("/" + subpath.replace(/^\/+/, "")) : "";
    return fetchJsonWithRetry(
      ENDPOINTS.JIKAN + "/anime/" + encodeURIComponent(String(id)) + tail,
      { method: "GET", headers: { Accept: "application/json" } }
    );
  }

  // Provider 4: Kitsu (key-free)
  async function fetchKitsuByTitle(title) {
    const t = String(title || "").trim();
    if (!t) return { ok: false, reason: "no-title", data: null };
    return fetchJsonWithRetry(
      ENDPOINTS.KITSU + "?filter[text]=" + encodeURIComponent(t) + "&page[limit]=3",
      { method: "GET", headers: { Accept: "application/vnd.api+json" } }
    );
  }

  function buildLocalEpisodes(anime, seasonIdx) {
    if (!anime) return [];
    const seasons = anime.seasons || [];
    const s = seasons[Math.max(0, Math.min(seasons.length - 1, Number(seasonIdx) || 0))] || {
      episodes: anime.episodes || 1,
      name: "Season 1",
      banner: anime.banner,
      poster: anime.poster
    };
    const count = Math.max(1, Number(s.episodes || anime.episodes || 1));
    const list = [];
    for (let ep = 1; ep <= count; ep += 1) {
      list.push({
        ep,
        title: count === 1 && anime.format === "MOVIE" ? anime.title : ("Episode " + ep),
        thumb: s.banner || anime.banner || s.poster || anime.poster || "",
        airDate: ""
      });
    }
    return list;
  }

  function buildLocalStills(anime, seasonIdx) {
    if (!anime) return [];
    const out = [];
    const seen = new Set();
    const push = (url, label, wide) => {
      if (!url || typeof url !== "string" || !/^https?:\/\//i.test(url) || seen.has(url)) return;
      seen.add(url);
      out.push({ url, label, wide: Boolean(wide) });
    };
    const seasons = anime.seasons || [];
    const cur = seasons[Math.max(0, Math.min(seasons.length - 1, Number(seasonIdx) || 0))];
    if (cur && cur.banner) push(cur.banner, cur.name + " · Banner", true);
    if (anime.banner) push(anime.banner, anime.title + " · Key Visual", true);
    if (cur && cur.poster) push(cur.poster, cur.name + " · Poster", false);
    for (let i = 0; i < seasons.length && out.length < 6; i += 1) {
      if (seasons[i].banner) push(seasons[i].banner, seasons[i].name, true);
      if (seasons[i].poster) push(seasons[i].poster, seasons[i].name, false);
    }
    if (anime.poster) push(anime.poster, anime.title, false);
    return out.slice(0, 6);
  }

  function extractAniListMediaCandidate(media) {
    if (!media || typeof media !== "object") return null;
    const studios = (media.studios && media.studios.nodes) || [];
    let studio = "";
    for (let i = 0; i < studios.length; i += 1) {
      if (studios[i] && studios[i].name) {
        studio = studios[i].name;
        if (studios[i].isAnimationStudio) break;
      }
    }
    let director = "";
    const staffEdges = (media.staff && media.staff.edges) || [];
    for (let i = 0; i < staffEdges.length; i += 1) {
      const role = String(staffEdges[i].role || "").toLowerCase();
      const nm = staffEdges[i].node && staffEdges[i].node.name && staffEdges[i].node.name.full;
      if (nm && /director|original creator/i.test(role)) {
        director = nm;
        if (/^director$/i.test(role)) break;
      }
    }
    const cast = [];
    const charEdges = (media.characters && media.characters.edges) || [];
    for (let i = 0; i < charEdges.length && cast.length < 3; i += 1) {
      const roles = charEdges[i].voiceActorRoles || [];
      const va = roles[0] && roles[0].voiceActor && roles[0].voiceActor.name && roles[0].voiceActor.name.full;
      if (va && !cast.includes(va)) cast.push(va);
    }
    const stills = (media.streamingEpisodes || [])
      .map((ep) => ep && ep.thumbnail)
      .filter((u) => typeof u === "string" && /^https?:\/\//i.test(u))
      .slice(0, 8);

    return {
      anilistId: Number(media.id || 0),
      malId: Number(media.idMal || 0),
      title: media.title,
      synonyms: media.synonyms || [],
      banner: media.bannerImage || "",
      coverColor: (media.coverImage && media.coverImage.color) || "",
      duration: Number(media.duration || 0),
      trending: Number(media.trending || 0),
      nextAiring: media.nextAiringEpisode
        ? { episode: Number(media.nextAiringEpisode.episode || 0), airingAt: Number(media.nextAiringEpisode.airingAt || 0) }
        : null,
      studio,
      director,
      cast,
      episodeStills: stills
    };
  }

  /**
   * Enrich an anime by ID with strict exact-title guard and graceful 4-provider fallback -> local seed.
   */
  async function enrichAnimeById(animeId) {
    const cat = BA.catalog;
    const seed = cat && cat.getSeedById(animeId);
    if (!seed) return { ok: false, source: "none", anime: null, episodes: [] };

    // 1. Try AniList by exact anilistId
    if (seed.anilistId) {
      const q = `query($id:Int){Media(id:$id,type:ANIME){id idMal duration trending bannerImage coverImage{color} title{english romaji} synonyms nextAiringEpisode{episode airingAt} studios(isMain:true){nodes{name isAnimationStudio}} staff(perPage:6,sort:[RELEVANCE,ROLE]){edges{role node{name{full}}}} characters(perPage:3,role:MAIN,sort:[FAVOURITES_DESC]){edges{node{id} voiceActorRoles(language:JAPANESE){voiceActor{name{full}}}}} streamingEpisodes{title thumbnail}}}`;
      const res = await queryAniList(q, { id: seed.anilistId });
      const media = res.ok && res.data && res.data.data && res.data.data.Media;
      if (media) {
        const cand = extractAniListMediaCandidate(media);
        const applied = cat.applyEnrichmentPayload(seed.id, cand);
        if (applied.accepted) {
          return { ok: true, source: "anilist", anime: applied.anime, episodes: buildLocalEpisodes(applied.anime, 0) };
        }
      }
    }

    // 2. Try AniZip (episode thumbnails + mapping)
    if (seed.anilistId) {
      const az = await fetchAniZip(seed.anilistId);
      if (az.ok && az.data && az.data.episodes) {
        const epVals = Object.values(az.data.episodes).filter((e) => e && Number(e.episodeNumber) > 0);
        const stills = epVals.map((e) => e.image).filter((u) => typeof u === "string" && /^https?:\/\//i.test(u)).slice(0, 8);
        if (stills.length) {
          cat.applyEnrichmentPayload(seed.id, { anilistId: seed.anilistId, title: seed.title, episodeStills: stills });
          const updated = cat.getAnimeById(seed.id);
          return { ok: true, source: "anizip", anime: updated, episodes: buildLocalEpisodes(updated, 0) };
        }
      }
    }

    // 3. Try Jikan (by verified malId)
    if (seed.malId && seed.malId !== 60602) {
      const jk = await fetchJikanAnime(seed.malId, "");
      const d = jk.ok && jk.data && jk.data.data;
      if (d) {
        const cand = {
          malId: Number(d.mal_id || 0),
          title: d.title_english || d.title,
          aliases: [d.title, d.title_english].filter(Boolean),
          studio: (d.studios && d.studios[0] && d.studios[0].name) || ""
        };
        const applied = cat.applyEnrichmentPayload(seed.id, cand);
        if (applied.accepted) {
          return { ok: true, source: "jikan", anime: applied.anime, episodes: buildLocalEpisodes(applied.anime, 0) };
        }
      }
    }

    // 4. Try Kitsu (strict exact-title match)
    const kt = await fetchKitsuByTitle(seed.title);
    const kList = kt.ok && kt.data && Array.isArray(kt.data.data) ? kt.data.data : [];
    for (let i = 0; i < kList.length; i += 1) {
      const attr = kList[i] && kList[i].attributes;
      if (!attr) continue;
      const cand = {
        title: attr.canonicalTitle || (attr.titles && (attr.titles.en || attr.titles.en_jp)) || "",
        aliases: attr.titles ? Object.values(attr.titles).filter(Boolean) : [],
        banner: (attr.coverImage && (attr.coverImage.original || attr.coverImage.large)) || "",
        duration: Number(attr.episodeLength || 0)
      };
      const applied = cat.applyEnrichmentPayload(seed.id, cand);
      if (applied.accepted) {
        return { ok: true, source: "kitsu", anime: applied.anime, episodes: buildLocalEpisodes(applied.anime, 0) };
      }
    }

    // 5. Guaranteed Local Seed Fallback (NEVER an error!)
    const localAnime = cat.getAnimeById(seed.id);
    return {
      ok: true,
      source: "local-seed",
      anime: localAnime,
      episodes: buildLocalEpisodes(localAnime, 0)
    };
  }

  /**
   * Fetch season-specific episode titles & gallery stills: AniZip -> Jikan -> Local Seed Stills.
   */
  async function fetchEpisodeMetaAndStills(animeId, seasonIdx) {
    const cat = BA.catalog;
    const anime = cat && cat.getAnimeById(animeId);
    if (!anime) return { ok: false, source: "none", episodes: [], stills: [] };

    const seasons = anime.seasons || [];
    const sIdx = Math.max(0, Math.min(seasons.length - 1, Number(seasonIdx) || 0));
    const seasonObj = seasons[sIdx] || { anilistId: anime.anilistId, malId: anime.malId, name: "Season 1" };

    // 1. Try AniZip for this exact season's anilistId
    if (seasonObj.anilistId) {
      const az = await fetchAniZip(seasonObj.anilistId);
      if (az.ok && az.data && az.data.episodes) {
        const rows = Object.values(az.data.episodes)
          .filter((e) => e && Number(e.episodeNumber) > 0)
          .sort((a, b) => Number(a.episodeNumber) - Number(b.episodeNumber));
        if (rows.length) {
          const episodes = rows.map((e) => ({
            ep: Number(e.episodeNumber),
            title: (e.title && (e.title.en || e.title["x-jat"])) || ("Episode " + e.episodeNumber),
            thumb: (typeof e.image === "string" && /^https?:\/\//i.test(e.image)) ? e.image : (seasonObj.banner || anime.banner || anime.poster),
            airDate: String(e.airDate || "")
          }));
          const stills = rows
            .filter((e) => typeof e.image === "string" && /^https?:\/\//i.test(e.image))
            .slice(0, 8)
            .map((e) => ({ url: e.image, label: "EP " + e.episodeNumber, wide: true }));
          return {
            ok: true,
            source: "anizip",
            episodes,
            stills: stills.length ? stills : buildLocalStills(anime, sIdx)
          };
        }
      }
    }

    // 2. Try Jikan pictures/episodes for this season's malId
    if (seasonObj.malId && seasonObj.malId !== 60602) {
      const picRes = await fetchJikanAnime(seasonObj.malId, "pictures");
      const pics = picRes.ok && picRes.data && Array.isArray(picRes.data.data) ? picRes.data.data : [];
      if (pics.length) {
        const stills = pics
          .map((p, idx) => ({
            url: (p.jpg && (p.jpg.large_image_url || p.jpg.image_url)) || "",
            label: seasonObj.name + " · Art " + (idx + 1),
            wide: false
          }))
          .filter((x) => /^https?:\/\//i.test(x.url))
          .slice(0, 6);
        if (stills.length) {
          return {
            ok: true,
            source: "jikan",
            episodes: buildLocalEpisodes(anime, sIdx),
            stills
          };
        }
      }
    }

    // 3. Guaranteed local seed fallback
    return {
      ok: true,
      source: "local-seed",
      episodes: buildLocalEpisodes(anime, sIdx),
      stills: buildLocalStills(anime, sIdx)
    };
  }

  /**
   * Fetch live airing schedule from AniList with automatic local seed fallback (zero error box ever!).
   */
  async function fetchLiveAiringSchedule() {
    const cat = BA.catalog;
    const localFallback = cat.buildLocalScheduleFallback();
    const nowSec = Math.floor(Date.now() / 1000);
    const startSec = nowSec - 36 * 3600;
    const endSec = nowSec + 5 * 24 * 3600;

    const q = `query($s:Int,$e:Int){Page(perPage:50){airingSchedules(airingAt_greater:$s,airingAt_lesser:$e,sort:TIME){episode airingAt media{id idMal isAdult averageScore episodes title{english romaji} coverImage{large}}}}}`;
    const res = await queryAniList(q, { s: startSec, e: endSec });
    const list = res.ok && res.data && res.data.data && res.data.data.Page && res.data.data.Page.airingSchedules;

    if (!Array.isArray(list) || !list.length) {
      return { ok: true, source: "local-fallback", schedule: localFallback };
    }

    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const nowDay = new Date().getDay();
    const todayName = dayNames[nowDay];
    const yesterdayName = dayNames[(nowDay + 6) % 7];
    const tomorrowName = dayNames[(nowDay + 1) % 7];

    const byWeekday = {};
    cat.WEEKDAYS_ORDER.forEach((d) => { byWeekday[d] = []; });

    for (let i = 0; i < list.length; i += 1) {
      const row = list[i];
      const m = row && row.media;
      if (!m || m.isAdult) continue;
      const dObj = new Date(Number(row.airingAt || 0) * 1000);
      const dayName = dayNames[dObj.getDay()];
      const localMatch = cat.getAnimeByAnilistId(m.id);
      const item = {
        animeId: localMatch ? localMatch.id : ("al_" + m.id),
        anilistId: Number(m.id || 0),
        title: localMatch ? localMatch.title : ((m.title && (m.title.english || m.title.romaji)) || ""),
        poster: (localMatch && localMatch.poster) || (m.coverImage && m.coverImage.large) || "",
        episode: Number(row.episode || 1),
        totalEpisodes: Number(m.episodes || (localMatch && localMatch.episodes) || 12),
        score: m.averageScore ? Number((m.averageScore / 10).toFixed(1)) : (localMatch ? localMatch.score : 0),
        hindiDub: Boolean(localMatch && localMatch.hindiDub),
        airingAt: Number(row.airingAt || 0),
        day: dayName,
        source: "anilist"
      };
      if (item.title && item.poster && byWeekday[dayName]) {
        byWeekday[dayName].push(item);
      }
    }

    // Backfill any empty day bucket from local seed so Today/Yesterday/Tomorrow always stay populated
    cat.WEEKDAYS_ORDER.forEach((d) => {
      if (!byWeekday[d].length) byWeekday[d] = localFallback.byWeekday[d] || [];
    });

    return {
      ok: true,
      source: "anilist",
      schedule: {
        todayDay: todayName,
        yesterdayDay: yesterdayName,
        tomorrowDay: tomorrowName,
        today: byWeekday[todayName],
        yesterday: byWeekday[yesterdayName],
        tomorrow: byWeekday[tomorrowName],
        all: cat.WEEKDAYS_ORDER.reduce((acc, d) => acc.concat(byWeekday[d]), []),
        byWeekday
      }
    };
  }

  BA.api = {
    ENDPOINTS,
    setConfig,
    clearCache,
    fetchJsonWithRetry,
    queryAniList,
    fetchAniZip,
    fetchJikanAnime,
    fetchKitsuByTitle,
    enrichAnimeById,
    fetchEpisodeMetaAndStills,
    fetchLiveAiringSchedule,
    buildLocalEpisodes,
    buildLocalStills
  };
})();
