/* BitAnime Pro v176.0 (Build 256) — AniList / Jikan / Kitsu API Client + Fast Gallery & Poster Fallback */
(function () {
  "use strict";

  const AL_URL = "https://graphql.anilist.co";
  const cache = new Map();
  const galleryCache = new Map();
  const posterRetrySet = new WeakSet();

  async function fetchWithTimeout(url, opts = {}, timeoutMs = 8000) {
    const ctrl = new AbortController();
    const outerSig = opts.signal;
    const onOuterAbort = () => ctrl.abort();
    if (outerSig) {
      if (outerSig.aborted) ctrl.abort();
      else outerSig.addEventListener("abort", onOuterAbort, { once: true });
    }
    const tid = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...opts, signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(tid);
      if (outerSig) outerSig.removeEventListener("abort", onOuterAbort);
    }
  }

  async function aniList(query, variables = {}, signal = null, timeoutMs = 8000) {
    const ck = query.slice(0, 80) + JSON.stringify(variables);
    if (cache.has(ck)) return cache.get(ck);
    const json = await fetchWithTimeout(AL_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables }),
      signal,
    }, timeoutMs);
    const data = json && json.data ? json.data : {};
    cache.set(ck, data);
    return data;
  }

  function mediaToAnime(m) {
    if (!m || !m.id) return null;
    const cov = m.coverImage || {};
    const tr = m.trailer || {};
    const score10 = m.averageScore ? Math.round((m.averageScore / 10) * 10) / 10 : 0;
    const title = (m.title && (m.title.english || m.title.romaji)) || `Anime ${m.id}`;
    return window.Store.upsertAnime({
      anilistId: m.id,
      malId: m.idMal || null,
      title,
      alias: (m.title && m.title.romaji && m.title.romaji !== title) ? m.title.romaji : "",
      format: m.format || "TV",
      status: m.status || "FINISHED",
      episodes: m.episodes || 0,
      year: m.seasonYear || 0,
      score: score10,
      popularity: m.popularity || 0,
      trending: m.trending || 0,
      color: cov.color || "#FF4081",
      poster: cov.extraLarge || cov.large || "",
      banner: m.bannerImage || "",
      genres: (m.genres || []).slice(0, 4),
      synopsis: window.Store.cleanSynopsis(m.description || "", 800),
      trailerYtId: (tr.site === "youtube" && tr.id) ? tr.id : "",
      nextAiring: m.nextAiringEpisode || null,
    });
  }

  async function fetchLiveAiringRange(startSec, endSec) {
    const q = `query($s:Int,$e:Int){
      Page(page:1,perPage:50){
        airingSchedules(airingAt_greater:$s,airingAt_lesser:$e,sort:TIME){
          episode airingAt
          media{
            id idMal format status averageScore episodes seasonYear genres isAdult
            title{english romaji}
            coverImage{extraLarge large color}
            bannerImage
            trailer{id site}
          }
        }
      }
    }`;
    const data = await aniList(q, { s: startSec, e: endSec }, null, 7500);
    const rows = (data.Page && data.Page.airingSchedules) || [];
    return rows
      .filter((r) => r && r.media && !r.media.isAdult)
      .map((r) => ({
        episode: Number(r.episode) || 1,
        airingAt: Number(r.airingAt) || 0,
        anime: mediaToAnime(r.media),
      }))
      .filter((r) => r.anime && r.anime.poster);
  }

  async function fetchSeasonal(season, year, signal) {
    const q = season === "UPCOMING"
      ? `query{ Page(page:1,perPage:36){ media(type:ANIME,status:NOT_YET_RELEASED,format_in:[TV,MOVIE,ONA],sort:[POPULARITY_DESC],isAdult:false){ id idMal format status averageScore episodes seasonYear genres title{english romaji} coverImage{extraLarge large color} bannerImage description(asHtml:false) trailer{id site} } } }`
      : `query($s:MediaSeason,$y:Int){ Page(page:1,perPage:36){ media(type:ANIME,season:$s,seasonYear:$y,status_in:[RELEASING,FINISHED,NOT_YET_RELEASED],format_in:[TV,MOVIE,ONA],sort:[POPULARITY_DESC,TRENDING_DESC],isAdult:false){ id idMal format status averageScore episodes seasonYear genres title{english romaji} coverImage{extraLarge large color} bannerImage description(asHtml:false) trailer{id site} } } }`;
    const data = await aniList(q, season === "UPCOMING" ? {} : { s: season, y: Number(year) }, signal, 8000);
    return ((data.Page && data.Page.media) || []).map(mediaToAnime).filter(Boolean);
  }

  async function fetchSearch(query, signal) {
    const q = `query($s:String){ Page(page:1,perPage:20){ media(search:$s,type:ANIME,isAdult:false,sort:[SEARCH_MATCH,POPULARITY_DESC]){ id idMal format status averageScore episodes seasonYear genres title{english romaji} coverImage{extraLarge large color} bannerImage description(asHtml:false) trailer{id site} } } }`;
    const data = await aniList(q, { s: query }, signal, 7000);
    return ((data.Page && data.Page.media) || []).map(mediaToAnime).filter(Boolean);
  }

  async function fetchDetailBundle(anime, targetAlId, signal) {
    const q = targetAlId
      ? `query($id:Int){ Media(id:$id,type:ANIME){ id idMal format status episodes seasonYear averageScore genres description(asHtml:false) coverImage{extraLarge large color} bannerImage trailer{id site} streamingEpisodes{title thumbnail} nextAiringEpisode{episode airingAt} relations{ edges{ relationType node{ id idMal type format status episodes seasonYear averageScore title{english romaji} coverImage{extraLarge large} bannerImage } } } } }`
      : `query($s:String){ Media(search:$s,type:ANIME,isAdult:false){ id idMal format status episodes seasonYear averageScore genres description(asHtml:false) coverImage{extraLarge large color} bannerImage trailer{id site} streamingEpisodes{title thumbnail} nextAiringEpisode{episode airingAt} relations{ edges{ relationType node{ id idMal type format status episodes seasonYear averageScore title{english romaji} coverImage{extraLarge large} bannerImage } } } } }`;
    const data = await aniList(q, targetAlId ? { id: Number(targetAlId) } : { s: anime.title }, signal, 7500);
    const m = data && data.Media;
    if (!m) return null;

    // Build chronological Watch Order from relations (keep Bleach 2026 185874 intact!)
    const allowedRel = new Set(["PREQUEL", "SEQUEL", "SIDE_STORY", "PARENT", "ALTERNATIVE", "SUMMARY"]);
    const relMap = new Map();
    const selfCov = (m.coverImage && (m.coverImage.extraLarge || m.coverImage.large)) || anime.poster || "";
    relMap.set(Number(m.id), {
      anilistId: Number(m.id),
      malId: m.idMal || null,
      name: (m.title && (m.title.english || m.title.romaji)) || anime.title,
      fullLabel: (m.title && (m.title.english || m.title.romaji)) || anime.title,
      format: m.format || "TV",
      year: m.seasonYear || 0,
      episodes: m.episodes || 0,
      status: m.status || "FINISHED",
      score: m.averageScore ? Math.round(m.averageScore) / 10 : 0,
      poster: selfCov,
      banner: m.bannerImage || "",
    });
    ((m.relations && m.relations.edges) || []).forEach((edge) => {
      if (!edge || !edge.node || edge.node.type !== "ANIME") return;
      if (!allowedRel.has(edge.relationType)) return;
      const n = edge.node;
      if (!["TV", "MOVIE", "OVA", "ONA", "TV_SHORT"].includes(n.format)) return;
      if (relMap.has(Number(n.id))) return;
      relMap.set(Number(n.id), {
        anilistId: Number(n.id),
        malId: n.idMal || null,
        name: (n.title && (n.title.english || n.title.romaji)) || "Related",
        fullLabel: (n.title && (n.title.english || n.title.romaji)) || "Related",
        format: n.format || "TV",
        year: n.seasonYear || 0,
        episodes: n.episodes || 0,
        status: n.status || "FINISHED",
        score: n.averageScore ? Math.round(n.averageScore) / 10 : 0,
        poster: (n.coverImage && (n.coverImage.extraLarge || n.coverImage.large)) || "",
        banner: n.bannerImage || "",
      });
    });

    return {
      media: m,
      streamingThumbs: ((m.streamingEpisodes || []).map((x) => ({ url: x.thumbnail, title: x.title || "" })).filter((x) => x.url)),
      relations: Array.from(relMap.values()).sort((a, b) => (a.year || 9999) - (b.year || 9999)),
    };
  }

  // Fast multi-source season gallery with progressive paint & 3.5s hard deadline (Priority Fix #1, P28, P29)
  async function fetchSeasonGallery(seasonObj, anime, signal, onProgress) {
    const alId = Number((seasonObj && seasonObj.anilistId) || (anime && anime.anilistId) || 0);
    const malId = Number((seasonObj && seasonObj.malId) || (anime && anime.malId) || 0);
    const key = `gal_${alId}_${malId}_${(seasonObj && seasonObj.name) || anime.title}`;
    if (galleryCache.has(key)) {
      const cached = galleryCache.get(key);
      if (typeof onProgress === "function") onProgress(cached);
      return cached;
    }

    const out = [];
    const seen = new Set();
    const emit = () => {
      if (out.length && typeof onProgress === "function") onProgress(out.slice(0, 12));
    };
    const pushImg = (url, label) => {
      if (!url || typeof url !== "string" || !/^https?:\/\//.test(url)) return false;
      if (seen.has(url)) return false;
      seen.add(url);
      out.push({ url, label: label || (seasonObj && seasonObj.name) || anime.title });
      return true;
    };

    // Instant paint from THIS season's banner/poster (never blank shimmer!)
    if (seasonObj && seasonObj.banner) pushImg(seasonObj.banner, `${seasonObj.name} · Key Art`);
    else if (anime && anime.banner) pushImg(anime.banner, `${anime.title} · Banner`);
    if (seasonObj && seasonObj.poster) pushImg(seasonObj.poster, `${seasonObj.name} · Poster`);
    else if (anime && anime.poster) pushImg(anime.poster, `${anime.title} · Poster`);
    emit();

    const tasks = [];

    // 1. AniList streamingEpisodes for THIS season's exact anilistId
    if (alId > 0) {
      tasks.push(
        aniList(`query($id:Int){ Media(id:$id,type:ANIME){ bannerImage streamingEpisodes{thumbnail title} } }`, { id: alId }, signal, 3200)
          .then((d) => {
            const m = d && d.Media;
            if (!m) return;
            let added = false;
            if (m.bannerImage && pushImg(m.bannerImage, "Key Visual")) added = true;
            (m.streamingEpisodes || []).slice(0, 10).forEach((se) => {
              if (pushImg(se.thumbnail, se.title || "Scene")) added = true;
            });
            if (added) emit();
          })
          .catch(() => {})
      );
    }

    // 2. Jikan pictures for THIS season's exact malId
    if (malId > 0) {
      tasks.push(
        fetchWithTimeout(`https://api.jikan.moe/v4/anime/${malId}/pictures`, { signal }, 3200)
          .then((j) => {
            let added = false;
            ((j && j.data) || []).slice(0, 8).forEach((p) => {
              const u = (p.jpg && (p.jpg.large_image_url || p.jpg.image_url)) || "";
              if (pushImg(u, "Official Visual")) added = true;
            });
            if (added) emit();
          })
          .catch(() => {})
      );
    }

    // 3. Kitsu episode thumbnails fallback by season title
    const searchName = (seasonObj && seasonObj.fullLabel) || (seasonObj && seasonObj.name) || anime.title;
    if (searchName) {
      tasks.push(
        fetchWithTimeout(`https://kitsu.io/api/edge/anime?filter[text]=${encodeURIComponent(searchName)}&page[limit]=1`, { signal }, 3200)
          .then((k) => {
            const item = (k && k.data && k.data[0]) || null;
            if (!item || !item.id) return;
            const cover = item.attributes && item.attributes.coverImage && (item.attributes.coverImage.large || item.attributes.coverImage.original);
            if (cover && pushImg(cover, "Key Art")) emit();
            return fetchWithTimeout(`https://kitsu.io/api/edge/anime/${item.id}/episodes?page[limit]=6`, { signal }, 2600)
              .then((er) => {
                let added = false;
                ((er && er.data) || []).forEach((ep) => {
                  const u = ep.attributes && ep.attributes.thumbnail && (ep.attributes.thumbnail.original || ep.attributes.thumbnail.large);
                  if (u && pushImg(u, ep.attributes.canonicalTitle || `EP ${ep.attributes.number || ""}`)) added = true;
                });
                if (added) emit();
              })
              .catch(() => {});
          })
          .catch(() => {})
      );
    }

    // Hard 3.5s deadline — NEVER hang on Loading!
    await Promise.race([
      Promise.allSettled(tasks),
      new Promise((resolve) => setTimeout(resolve, 3500)),
    ]);

    if (out.length) galleryCache.set(key, out.slice(0, 12));
    return out.slice(0, 12);
  }

  // Fast poster loader with 2.4s watchdog + AniList/Jikan fallback (P3, P15, P16, P46)
  async function lookupMissingPoster(title, alId) {
    try {
      const d = alId
        ? await aniList(`query($id:Int){ Media(id:$id,type:ANIME){ coverImage{extraLarge large} } }`, { id: Number(alId) }, null, 3500)
        : await aniList(`query($s:String){ Media(search:$s,type:ANIME){ coverImage{extraLarge large} } }`, { s: title }, null, 3500);
      const cov = d && d.Media && d.Media.coverImage;
      if (cov && (cov.extraLarge || cov.large)) return cov.extraLarge || cov.large;
    } catch (_) {}
    try {
      const j = await fetchWithTimeout(`https://api.jikan.moe/v4/anime?q=${encodeURIComponent(title)}&limit=1&sfw=true`, {}, 3500);
      const img = j && j.data && j.data[0] && j.data[0].images && j.data[0].images.jpg;
      if (img && (img.large_image_url || img.image_url)) return img.large_image_url || img.image_url;
    } catch (_) {}
    return "";
  }

  function wirePosterImg(img) {
    if (!img || posterRetrySet.has(img)) return;
    posterRetrySet.add(img);
    const frame = img.closest(".poster-frame, .gallery-tile");
    if (!frame) return;

    let timer = null;
    const done = () => {
      frame.classList.remove("is-loading");
      if (timer) clearTimeout(timer);
    };

    const fail = async () => {
      if (timer) clearTimeout(timer);
      const title = img.dataset.title || img.alt || "";
      const alId = img.dataset.alId || "";
      const fallback = img.dataset.fallback || "";
      if (fallback && img.src !== fallback) {
        img.dataset.fallback = "";
        img.src = fallback;
        return;
      }
      if (!img.dataset.retried && title) {
        img.dataset.retried = "1";
        const found = await lookupMissingPoster(title, alId);
        if (found && found !== img.src) {
          img.src = found;
          const a = window.Store.findAnime(alId || title);
          if (a) a.poster = found;
          return;
        }
      }
      frame.classList.remove("is-loading");
      frame.classList.add("is-fallback");
    };

    if (img.complete && img.naturalWidth > 0) {
      done();
      return;
    }

    timer = setTimeout(() => {
      if (!(img.complete && img.naturalWidth > 0)) fail();
    }, 2400);

    img.addEventListener("load", done, { once: true });
    img.addEventListener("error", fail, { once: true });
  }

  function hydratePosters(root = document) {
    root.querySelectorAll(".poster-frame img, .gallery-tile img").forEach(wirePosterImg);
  }

  async function fetchLiveHomeFeeds() {
    try {
      const nowSec = Math.floor(Date.now() / 1000);
      const q = `query{
        trending: Page(page:1,perPage:24){
          media(type:ANIME,startDate_greater:20240101,status_in:[RELEASING,FINISHED],format_in:[TV,MOVIE,ONA],sort:[TRENDING_DESC,POPULARITY_DESC],isAdult:false){
            id idMal format status episodes seasonYear averageScore popularity trending
            title{english romaji} coverImage{extraLarge large color} bannerImage genres description(asHtml:false) trailer{id site}
            nextAiringEpisode{episode airingAt}
          }
        }
        popular: Page(page:1,perPage:24){
          media(type:ANIME,status_in:[RELEASING,FINISHED],format_in:[TV,MOVIE],sort:[POPULARITY_DESC],isAdult:false){
            id idMal format status episodes seasonYear averageScore popularity trending
            title{english romaji} coverImage{extraLarge large color} bannerImage genres description(asHtml:false) trailer{id site}
          }
        }
      }`;
      const data = await aniList(q, {}, null, 8000);
      const tr = ((data.trending && data.trending.media) || []).map(mediaToAnime).filter(Boolean);
      const pop = ((data.popular && data.popular.media) || []).map(mediaToAnime).filter(Boolean);
      if (tr.length) {
        window.Store.state.trendingOrderIds = tr.slice(0, 20).map((a) => a.id);
        window.Store.state.heroPool.trending = tr.filter((a) => a.banner && a.year > 1960 && a.score > 0).slice(0, 12);
      }
      if (pop.length) {
        window.Store.state.heroPool.popular = pop.filter((a) => a.banner && a.year > 1960 && a.score > 0).slice(0, 12);
      }
      window.Store.emit("live-feeds");
      // Also fetch today's airing range quietly
      const yest = await fetchLiveAiringRange(nowSec - 86400 * 1.5, nowSec + 86400 * 1.5);
      if (yest.length) {
        window.Store.state.liveAiring = yest;
        window.Store.emit("airing");
      }
    } catch (_) {}
  }

  window.Api = {
    aniList,
    mediaToAnime,
    fetchLiveAiringRange,
    fetchSeasonal,
    fetchSearch,
    fetchDetailBundle,
    fetchSeasonGallery,
    lookupMissingPoster,
    hydratePosters,
    fetchLiveHomeFeeds,
  };
})();
