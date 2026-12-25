/* 05-api.js — Key-Free 4-Provider Client (AniList, Jikan v4, AniZip, Kitsu) + Graceful Local Fallback */
const API_CACHE = {
  gallery: new Map(),
  seasonal: new Map(),
  search: new Map(),
  schedule: null
};

async function fetchJsonWithTimeout(url, options, timeoutMs) {
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs || 4500) : null;
  try {
    const res = await fetch(url, Object.assign({}, options || {}, ctrl ? { signal: ctrl.signal } : {}));
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function queryAniList(query, variables) {
  const data = await fetchJsonWithTimeout("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({ query: query, variables: variables || {} })
  }, 4500);
  return data && data.data ? data.data : null;
}

function normalizeAniListMedia(m) {
  if (!m || !m.id) return null;
  const title = (m.title && (m.title.english || m.title.romaji || m.title.native)) || "";
  if (!title) return null;
  const poster = (m.coverImage && (m.coverImage.extraLarge || m.coverImage.large)) || "";
  if (!poster) return null;
  const yr = Number(m.seasonYear) || (m.startDate && Number(m.startDate.year)) || 2026;
  const fmt = m.format || "TV";
  const st = m.status || (yr >= 2027 ? "NOT_YET_RELEASED" : "FINISHED");
  const isUp = st === "NOT_YET_RELEASED";
  const desc = String(m.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const studio = (m.studios && m.studios.nodes && m.studios.nodes[0] && m.studios.nodes[0].name) || "";
  const yt = m.trailer && m.trailer.site === "youtube" ? m.trailer.id : "";
  const id = "al_" + String(m.id);
  const seasonObj = {
    index: 0,
    step: 1,
    label: fmt === "MOVIE" ? "Feature Film" : "Season 1",
    shortBadge: isUp ? "Upcoming" : (fmt === "MOVIE" ? "MOVIE" : "S1"),
    anilistId: Number(m.id),
    malId: Number(m.idMal) || 0,
    year: yr,
    episodes: isUp ? 0 : (Number(m.episodes) || (fmt === "MOVIE" ? 1 : 12)),
    format: fmt,
    status: st,
    isUpcoming: isUp,
    score: m.averageScore ? Number((m.averageScore / 10).toFixed(1)) : 8.0,
    poster: poster,
    banner: m.bannerImage || poster
  };
  return {
    id: id,
    anilistId: Number(m.id),
    malId: Number(m.idMal) || 0,
    title: title,
    romaji: (m.title && m.title.romaji) || "",
    nativeTitle: (m.title && m.title.native) || "",
    aliases: [],
    category: fmt === "MOVIE" ? "movies" : "action",
    poster: poster,
    banner: m.bannerImage || "",
    coverColor: sanitizeThemeAccent(m.coverImage && m.coverImage.color),
    year: yr,
    season: m.season || "WINTER",
    episodes: seasonObj.episodes,
    duration: Number(m.duration) || (fmt === "MOVIE" ? 105 : 24),
    format: fmt,
    status: st,
    isUpcoming: isUp,
    score: seasonObj.score,
    popularity: Number(m.popularity) || 0,
    trending: Number(m.trending) || 0,
    genres: Array.isArray(m.genres) ? m.genres.slice(0, 4) : [],
    synopsis: desc.slice(0, 320),
    studio: studio,
    director: "",
    cast: [],
    quote: "",
    trailerYtId: yt,
    hindiDub: false,
    hindiActive: false,
    airDay: getDhakaWeekday(0),
    seasons: [seasonObj]
  };
}

async function fetchSeasonGalleryStills(anime, season) {
  const alId = Number((season && season.anilistId) || (anime && anime.anilistId) || 0);
  const malId = Number((season && season.malId) || (anime && anime.malId) || 0);
  const cacheKey = "g_" + alId + "_" + malId;
  if (API_CACHE.gallery.has(cacheKey)) return API_CACHE.gallery.get(cacheKey);

  const urls = [];
  const pushUnique = (u) => {
    if (u && /^https?:\/\//i.test(u) && urls.indexOf(u) < 0 && !/default\.jpg$/i.test(u)) {
      urls.push(u);
    }
  };

  // Instant official art for that exact season
  if (season) {
    if (season.banner && season.banner !== season.poster) pushUnique(season.banner);
    pushUnique(season.poster);
  }

  // Provider 1: AniList streamingEpisodes thumbnails
  if (alId > 0) {
    const q = "query($id:Int){Media(id:$id,type:ANIME){bannerImage streamingEpisodes{thumbnail}}}";
    const d = await queryAniList(q, { id: alId });
    if (d && d.Media) {
      pushUnique(d.Media.bannerImage);
      (d.Media.streamingEpisodes || []).slice(0, 8).forEach((ep) => pushUnique(ep && ep.thumbnail));
    }
  }

  // Provider 2: AniZip episode-level 16:9 stills
  if (urls.length < 6 && alId > 0) {
    const az = await fetchJsonWithTimeout("https://api.ani.zip/mappings?anilist_id=" + alId, null, 3800);
    if (az) {
      if (Array.isArray(az.images)) {
        az.images.forEach((im) => {
          if (im && im.url && /fanart|clearart|banner|thumb/i.test(im.coverType || "")) pushUnique(im.url);
        });
      }
      if (az.episodes && typeof az.episodes === "object") {
        Object.keys(az.episodes).slice(0, 8).forEach((k) => {
          const ep = az.episodes[k];
          if (ep && ep.image) pushUnique(ep.image);
        });
      }
    }
  }

  // Provider 3: Jikan v4 /pictures fallback
  if (urls.length < 6 && malId > 0) {
    const jk = await fetchJsonWithTimeout("https://api.jikan.moe/v4/anime/" + malId + "/pictures", null, 3800);
    if (jk && Array.isArray(jk.data)) {
      jk.data.slice(0, 8).forEach((p) => pushUnique(p && p.jpg && (p.jpg.large_image_url || p.jpg.image_url)));
    }
  }

  const finalList = urls.slice(0, 9);
  API_CACHE.gallery.set(cacheKey, finalList);
  return finalList;
}

async function syncSeasonalLive(year, seasonName) {
  const key = String(year) + "_" + String(seasonName);
  if (API_CACHE.seasonal.has(key)) return API_CACHE.seasonal.get(key);
  const isUp = String(seasonName).toUpperCase() === "UPCOMING";
  const q = isUp
    ? "query($y:Int){Page(page:1,perPage:24){media(type:ANIME,status:NOT_YET_RELEASED,seasonYear:$y,sort:POPULARITY_DESC){id idMal title{english romaji native}coverImage{extraLarge color}bannerImage season seasonYear episodes duration format status averageScore popularity trending genres description(asHtml:false)studios(isMain:true){nodes{name}}trailer{id site}}}}"
    : "query($y:Int,$s:MediaSeason){Page(page:1,perPage:24){media(type:ANIME,seasonYear:$y,season:$s,sort:POPULARITY_DESC){id idMal title{english romaji native}coverImage{extraLarge color}bannerImage season seasonYear episodes duration format status averageScore popularity trending genres description(asHtml:false)studios(isMain:true){nodes{name}}trailer{id site}}}}";
  const d = await queryAniList(q, isUp ? { y: Number(year) } : { y: Number(year), s: String(seasonName).toUpperCase() });
  const added = [];
  if (d && d.Page && Array.isArray(d.Page.media)) {
    d.Page.media.forEach((m) => {
      const norm = normalizeAniListMedia(m);
      if (norm) {
        const stored = addRuntimeAnime(norm);
        if (stored) added.push(stored);
      }
    });
  }
  API_CACHE.seasonal.set(key, added);
  return added;
}

async function searchLiveAniList(term) {
  const clean = String(term || "").trim();
  if (clean.length < 2) return [];
  const key = clean.toLowerCase();
  if (API_CACHE.search.has(key)) return API_CACHE.search.get(key);

  const q = "query($s:String){Page(page:1,perPage:14){media(type:ANIME,search:$s,sort:POPULARITY_DESC){id idMal title{english romaji native}coverImage{extraLarge color}bannerImage season seasonYear episodes duration format status averageScore popularity trending genres description(asHtml:false)studios(isMain:true){nodes{name}}trailer{id site}}}}";
  const d = await queryAniList(q, { s: clean });
  let list = [];
  if (d && d.Page && Array.isArray(d.Page.media)) {
    list = d.Page.media.map(normalizeAniListMedia).filter(Boolean).map((m) => addRuntimeAnime(m)).filter(Boolean);
  } else {
    // Fallback to Jikan v4 then Kitsu
    const jk = await fetchJsonWithTimeout("https://api.jikan.moe/v4/anime?q=" + encodeURIComponent(clean) + "&limit=10", null, 3800);
    if (jk && Array.isArray(jk.data)) {
      list = jk.data.map((m) => {
        const poster = m.images && m.images.jpg && (m.images.jpg.large_image_url || m.images.jpg.image_url);
        if (!poster) return null;
        return addRuntimeAnime({
          id: "mal_" + String(m.mal_id),
          anilistId: 0,
          malId: Number(m.mal_id),
          title: m.title_english || m.title,
          romaji: m.title || "",
          nativeTitle: m.title_japanese || "",
          aliases: [],
          category: m.type === "Movie" ? "movies" : "action",
          poster: poster,
          banner: "",
          coverColor: "#FF4081",
          year: Number(m.year) || 2026,
          season: "WINTER",
          episodes: Number(m.episodes) || 12,
          duration: 24,
          format: m.type === "Movie" ? "MOVIE" : "TV",
          status: m.airing ? "RELEASING" : "FINISHED",
          isUpcoming: false,
          score: Number(m.score) || 7.8,
          popularity: 25000,
          trending: 0,
          genres: (m.genres || []).map((g) => g.name).slice(0, 4),
          synopsis: String(m.synopsis || "").slice(0, 280),
          studio: (m.studios && m.studios[0] && m.studios[0].name) || "",
          director: "",
          cast: [],
          quote: "",
          trailerYtId: (m.trailer && m.trailer.youtube_id) || "",
          hindiDub: false,
          hindiActive: false,
          airDay: getDhakaWeekday(0),
          seasons: [{
            index: 0,
            step: 1,
            label: m.type === "Movie" ? "Feature Film" : "Season 1",
            shortBadge: m.type === "Movie" ? "MOVIE" : "S1",
            anilistId: 0,
            malId: Number(m.mal_id),
            year: Number(m.year) || 2026,
            episodes: Number(m.episodes) || 12,
            format: m.type === "Movie" ? "MOVIE" : "TV",
            status: m.airing ? "RELEASING" : "FINISHED",
            isUpcoming: false,
            score: Number(m.score) || 7.8,
            poster: poster,
            banner: poster
          }]
        });
      }).filter(Boolean);
    } else {
      const kt = await fetchJsonWithTimeout("https://kitsu.io/api/edge/anime?filter[text]=" + encodeURIComponent(clean) + "&page[limit]=8", null, 3800);
      if (kt && Array.isArray(kt.data)) {
        list = kt.data.map((row) => {
          const at = row.attributes || {};
          const poster = at.posterImage && (at.posterImage.large || at.posterImage.medium);
          if (!poster) return null;
          return addRuntimeAnime({
            id: "kitsu_" + String(row.id),
            anilistId: 0,
            malId: 0,
            title: at.canonicalTitle || (at.titles && (at.titles.en || at.titles.en_jp)) || "",
            romaji: (at.titles && at.titles.en_jp) || "",
            nativeTitle: (at.titles && at.titles.ja_jp) || "",
            aliases: [],
            category: "action",
            poster: poster,
            banner: (at.coverImage && at.coverImage.large) || "",
            coverColor: "#FF4081",
            year: Number(String(at.startDate || "2026").slice(0, 4)) || 2026,
            season: "WINTER",
            episodes: Number(at.episodeCount) || 12,
            duration: Number(at.episodeLength) || 24,
            format: at.subtype === "movie" ? "MOVIE" : "TV",
            status: at.status === "current" ? "RELEASING" : "FINISHED",
            isUpcoming: false,
            score: at.averageRating ? Number((Number(at.averageRating) / 10).toFixed(1)) : 7.8,
            popularity: 10000,
            trending: 0,
            genres: [],
            synopsis: String(at.synopsis || "").slice(0, 260),
            studio: "",
            director: "",
            cast: [],
            quote: "",
            trailerYtId: at.youtubeVideoId || "",
            hindiDub: false,
            hindiActive: false,
            airDay: getDhakaWeekday(0),
            seasons: [{
              index: 0,
              step: 1,
              label: "Season 1",
              shortBadge: "S1",
              anilistId: 0,
              malId: 0,
              year: Number(String(at.startDate || "2026").slice(0, 4)) || 2026,
              episodes: Number(at.episodeCount) || 12,
              format: "TV",
              status: "FINISHED",
              isUpcoming: false,
              score: 7.8,
              poster: poster,
              banner: poster
            }]
          });
        }).filter(Boolean);
      }
    }
  }
  API_CACHE.search.set(key, list);
  return list;
}

BA.api = {
  fetchSeasonGalleryStills,
  syncSeasonalLive,
  searchLiveAniList
};
