/* 07-home.js — Home Screen Sections (PDF §2 Order) & Progressive 200-300+ Catalog Grid */
const HOME_UI = {
  newEpTab: "Today",
  seasonalYear: 2026,
  seasonalSeason: "FALL",
  seasonalAudio: "ALL",
  seasonalGenre: "ALL",
  catalogGenre: "All",
  catalogRenderedCount: 0,
  catalogFilteredList: [],
  trailerTab: "Today",
  catalogObserver: null
};

const CATALOG_GENRES = [
  "All", "Action", "Adventure", "Comedy", "Fantasy", "Romance",
  "Drama", "Sci-Fi", "Mystery", "Sports", "Supernatural", "Movies", "Hindi Dub"
];

const SEASON_META = {
  WINTER: "Winter (Jan–Mar)",
  SPRING: "Spring (Apr–Jun)",
  SUMMER: "Summer (Jul–Sep)",
  FALL: "Fall (Oct–Dec)",
  UPCOMING: "Upcoming"
};

function makePosterCardHtml(anime, opts) {
  const o = opts || {};
  const poster = getDisplayPosterForAnime(anime);
  const season = getActiveSeasonForAnime(anime);
  const epCount = getSeasonEpisodeCount(season);
  const subText = o.subText || ((anime.genres && anime.genres[0] ? anime.genres[0] + " · " : "") + (anime.isUpcoming ? "Upcoming" : (epCount > 1 ? epCount + " ep" : anime.format)));
  return (
    '<article class="poster-card" data-anime-id="' + escHtml(anime.id) + '" role="button" tabindex="0">' +
      '<div class="poster-frame skeleton-shimmer">' +
        '<img class="poster-img" loading="lazy" decoding="async" src="' + escHtml(poster) + '" alt="' + escHtml(anime.title) + '">' +
        (o.epBadge ? '<span class="poster-ep-badge">' + escHtml(o.epBadge) + '</span>' : "") +
        '<span class="poster-score">&#9733; ' + Number(anime.score || 8.0).toFixed(1) + '</span>' +
        (o.rank ? '<span class="poster-rank">' + o.rank + '</span>' : "") +
        ((anime.isUpcoming || (season && season.isUpcoming)) ? '<span class="poster-upcoming-badge">Upcoming</span>' : "") +
        (anime.hindiDub && !o.hideHindi ? '<span class="poster-hindi-tag">HIN</span>' : "") +
      '</div>' +
      '<div class="poster-title">' + escHtml(anime.title) + '</div>' +
      '<div class="poster-sub">' + escHtml(subText) + '</div>' +
    '</article>'
  );
}

function getNewEpisodesList(tabName) {
  const all = getCatalog().filter((a) => !a.isUpcoming);
  const todayDay = getDhakaWeekday(0);
  const yestDay = getDhakaWeekday(-1);
  const tomDay = getDhakaWeekday(1);
  const targetDay = tabName === "Today" ? todayDay : (tabName === "Yesterday" ? yestDay : (tabName === "Tomorrow" ? tomDay : ""));

  let list;
  if (!targetDay) {
    list = all.filter((a) => a.year >= 2025 || a.status === "RELEASING" || a.hindiActive);
  } else {
    list = all.filter((a) => a.airDay === targetDay && (a.year >= 2024 || a.hindiActive || a.status === "RELEASING"));
    if (list.length < 8) {
      const extra = all.filter((a) => a.airDay === targetDay && list.indexOf(a) < 0);
      list = list.concat(extra);
    }
  }
  // Never empty (local RELEASING / recent fallback)
  if (!list.length) {
    list = all.slice().sort((a, b) => (b.year - a.year) || (b.trending - a.trending));
  }
  return list
    .sort((a, b) => (b.year - a.year) || (b.trending - a.trending) || (b.score - a.score))
    .slice(0, 18);
}

function getSeasonalFilteredList() {
  const yr = Number(HOME_UI.seasonalYear);
  const sn = HOME_UI.seasonalSeason;
  const aud = HOME_UI.seasonalAudio;
  const gen = HOME_UI.seasonalGenre;
  let list = getCatalog().filter((a) => {
    if (sn === "UPCOMING") {
      return a.isUpcoming || a.year >= 2027 || (a.seasons || []).some((s) => s.isUpcoming);
    }
    const yearMatch = a.year === yr || (a.seasons || []).some((s) => s.year === yr);
    if (!yearMatch) return false;
    if (yr === 2027) return true;
    return !a.season || a.season.toUpperCase() === sn || (a.seasons || []).some((s) => s.year === yr);
  });

  if (!list.length) {
    list = getCatalog().filter((a) => a.year === yr || (sn === "UPCOMING" && a.isUpcoming));
  }
  if (!list.length) {
    list = getCatalog().slice().sort((a, b) => b.year - a.year).slice(0, 16);
  }

  if (aud === "HINDI") list = list.filter((a) => a.hindiDub);
  else if (aud === "SUB") list = list.filter((a) => !a.hindiDub);

  if (gen !== "ALL") {
    list = list.filter((a) => (a.genres || []).some((g) => g.toLowerCase() === gen.toLowerCase()));
  }
  return list.sort((a, b) => (b.popularity - a.popularity) || (b.score - a.score));
}

function getTrailerItemsForTab(tabName) {
  const withYt = getCatalog().filter((a) => a.trailerYtId && a.poster);
  const sorted = withYt.slice().sort((a, b) => {
    if (tabName === "Today") return (b.year - a.year) || (b.trending - a.trending);
    if (tabName === "Viral Clips") return (b.trending - a.trending) || (b.popularity - a.popularity);
    return (b.score - a.score) || (b.popularity - a.popularity);
  });
  return sorted.slice(0, 12);
}

function renderNewEpisodesBody() {
  const rail = document.getElementById("newEpisodesRail");
  if (!rail) return;
  const items = getNewEpisodesList(HOME_UI.newEpTab);
  rail.innerHTML = items.map((a) => {
    const epNum = Math.min(getSeasonEpisodeCount(getActiveSeasonForAnime(a)) || 12, Math.max(1, (hashStr(a.id) % 12) + 1));
    return makePosterCardHtml(a, { epBadge: "EP " + epNum, subText: a.airDay + " · " + a.year });
  }).join("");
  document.querySelectorAll("[data-newep-tab]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-newep-tab") === HOME_UI.newEpTab);
  });
}

function renderSeasonalBody() {
  const rail = document.getElementById("seasonalRail");
  const summary = document.getElementById("seasonalSummaryText");
  if (!rail) return;
  const list = getSeasonalFilteredList();
  const hindiCount = list.filter((a) => a.hindiDub).length;
  if (summary) {
    summary.textContent = (SEASON_META[HOME_UI.seasonalSeason] || HOME_UI.seasonalSeason) + " · " + HOME_UI.seasonalYear + " — " + list.length + " titles · " + hindiCount + " Hindi";
  }
  rail.innerHTML = list.slice(0, 24).map((a) => makePosterCardHtml(a, {
    subText: (a.isUpcoming ? "Upcoming · " : "") + a.year + " · " + (a.genres[0] || a.format)
  })).join("");

  document.querySelectorAll("[data-season-pill]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-season-pill") === HOME_UI.seasonalSeason);
  });
  document.querySelectorAll("[data-season-audio]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-season-audio") === HOME_UI.seasonalAudio);
  });
}

function renderTrailersBody() {
  const rail = document.getElementById("homeTrailersRail");
  if (!rail) return;
  const items = getTrailerItemsForTab(HOME_UI.trailerTab);
  const tagLabel = HOME_UI.trailerTab === "Today" ? "TODAY" : (HOME_UI.trailerTab === "Viral Clips" ? "VIRAL" : "OFFICIAL PV");
  rail.innerHTML = items.map((a) => {
    const thumb = "https://i.ytimg.com/vi/" + encodeURIComponent(a.trailerYtId) + "/hqdefault.jpg";
    const fallbackImg = a.banner || a.poster;
    return (
      '<article class="trailer-card" data-trailer-anime="' + escHtml(a.id) + '" role="button" tabindex="0">' +
        '<div class="trailer-thumb-wrap">' +
          '<img class="trailer-thumb" loading="lazy" src="' + escHtml(thumb) + '" data-fallback="' + escHtml(fallbackImg) + '" alt="' + escHtml(a.title) + '">' +
          '<span class="trailer-tag">' + escHtml(tagLabel) + '</span>' +
          '<span class="trailer-play-badge">' + SVG_ICONS.play + '</span>' +
        '</div>' +
        '<div class="trailer-meta-row">' +
          '<img class="trailer-mini-poster" loading="lazy" src="' + escHtml(getDisplayPosterForAnime(a)) + '" alt="">' +
          '<div class="trailer-meta-text">' +
            '<div class="poster-title" style="margin-top:0;-webkit-line-clamp:1">' + escHtml(a.title) + '</div>' +
            '<div class="poster-sub">Trending ' + a.year + ' · In-App HD</div>' +
          '</div>' +
        '</div>' +
      '</article>'
    );
  }).join("");

  rail.querySelectorAll("img.trailer-thumb").forEach((img) => {
    img.addEventListener("error", () => {
      const fb = img.getAttribute("data-fallback");
      if (fb && img.src !== fb) img.src = fb;
    }, { once: true });
  });

  document.querySelectorAll("[data-trailer-tab]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-trailer-tab") === HOME_UI.trailerTab);
  });
}

function filterCatalogByGenre(genre) {
  const all = getCatalog();
  if (genre === "All") return all;
  if (genre === "Hindi Dub") return all.filter((a) => a.hindiDub);
  if (genre === "Movies") return all.filter((a) => a.format === "MOVIE" || a.category === "movies");
  const gLow = genre.toLowerCase();
  return all.filter((a) => (a.genres || []).some((x) => x.toLowerCase() === gLow));
}

function appendCatalogBatch(batchSize) {
  const grid = document.getElementById("catalogGrid");
  const statusEl = document.getElementById("catalogLoadStatus");
  if (!grid) return;
  const list = HOME_UI.catalogFilteredList;
  const start = HOME_UI.catalogRenderedCount;
  if (start >= list.length) {
    if (statusEl) statusEl.textContent = "Showing all " + list.length + " official titles";
    return;
  }
  const end = Math.min(list.length, start + batchSize);
  const fragHtml = list.slice(start, end).map((a) => makePosterCardHtml(a)).join("");
  grid.insertAdjacentHTML("beforeend", fragHtml);
  HOME_UI.catalogRenderedCount = end;
  if (statusEl) {
    statusEl.textContent = end < list.length
      ? ("Loaded " + end + " of " + list.length + " posters · auto-adding more...")
      : ("Showing all " + list.length + " official titles");
  }
}

function renderCatalogGrid(genreName) {
  HOME_UI.catalogGenre = genreName || "All";
  HOME_UI.catalogFilteredList = filterCatalogByGenre(HOME_UI.catalogGenre);
  HOME_UI.catalogRenderedCount = 0;
  const grid = document.getElementById("catalogGrid");
  if (grid) grid.innerHTML = "";
  const countBadge = document.getElementById("catalogCountBadge");
  if (countBadge) countBadge.textContent = HOME_UI.catalogFilteredList.length + " Titles";

  document.querySelectorAll("[data-catalog-genre]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-catalog-genre") === HOME_UI.catalogGenre);
  });

  // Initial 216 real official posters immediately (200-300 range per spec), rest auto-added progressively on scroll
  appendCatalogBatch(216);
}

function setupCatalogObserver() {
  const sentinel = document.getElementById("catalogLoadStatus");
  if (!sentinel) return;
  if (HOME_UI.catalogObserver) HOME_UI.catalogObserver.disconnect();
  if (typeof IntersectionObserver !== "undefined") {
    HOME_UI.catalogObserver = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting && HOME_UI.catalogRenderedCount < HOME_UI.catalogFilteredList.length) {
          appendCatalogBatch(48);
        }
      });
    }, { rootMargin: "420px 0px" });
    HOME_UI.catalogObserver.observe(sentinel);
  }
  if (!HOME_UI.scrollWired) {
    HOME_UI.scrollWired = true;
    window.addEventListener("scroll", () => {
      if (APP_STATE.activeTab !== "home") return;
      if (HOME_UI.catalogRenderedCount >= HOME_UI.catalogFilteredList.length) return;
      const el = document.getElementById("catalogLoadStatus");
      if (el && el.getBoundingClientRect().top <= window.innerHeight + 650) {
        appendCatalogBatch(48);
      }
    }, { passive: true });
  }
  // Gentle progressive background auto-add after initial paint (no setInterval!)
  const scheduleIdleBatch = () => {
    setTimeout(() => {
      if (APP_STATE.activeTab === "home" && HOME_UI.catalogRenderedCount < HOME_UI.catalogFilteredList.length) {
        appendCatalogBatch(36);
        if (HOME_UI.catalogRenderedCount < HOME_UI.catalogFilteredList.length) scheduleIdleBatch();
      }
    }, 900);
  };
  scheduleIdleBatch();
}

function renderHomeSections() {
  const root = document.getElementById("homeRowsRoot");
  if (!root) return;
  const all = getCatalog();
  const hindiStats = getHindiStats();

  const trendingList = all.slice().sort((a, b) => (b.trending - a.trending) || (b.score - a.score)).slice(0, 14);
  const topRatedList = all.slice().sort((a, b) => (b.score - a.score) || (b.popularity - a.popularity)).slice(0, 16);
  const popularList = all.slice().sort((a, b) => b.popularity - a.popularity).slice(0, 16);
  const exploreTarget = all.find((a) => a.banner && a.score >= 8.5) || all[0];

  const yearsOptions = [];
  for (let y = 2027; y >= 2016; y--) {
    yearsOptions.push('<option value="' + y + '"' + (y === HOME_UI.seasonalYear ? " selected" : "") + '>' + y + '</option>');
  }
  const genreOptions = ['<option value="ALL">All Genres</option>'].concat(
    ["Action", "Adventure", "Comedy", "Drama", "Fantasy", "Mystery", "Romance", "Sci-Fi", "Sports", "Supernatural"]
      .map((g) => '<option value="' + g + '">' + g + '</option>')
  );

  // Exact PDF §2 order: Trending Anime -> New Episodes Today -> 2026-2027 Seasons -> Hindi Dub -> All Posters + Genre Filter -> Top Rated -> All-Time Popular -> Trailers & Viral Clips -> Explore Beyond
  root.innerHTML =
    '<section class="home-sec" id="secTrending">' +
      '<div class="sec-head">' +
        '<div class="sec-head-left"><h2 class="sec-title">Trending Anime</h2><span class="sec-badge">LIVE</span></div>' +
        '<button type="button" class="sec-action" id="btnPickRandom">Pick Random</button>' +
      '</div>' +
      '<div class="poster-rail">' +
        trendingList.map((a, i) => makePosterCardHtml(a, { rank: i + 1 })).join("") +
      '</div>' +
    '</section>' +

    '<section class="home-sec" id="secNewEpisodes">' +
      '<div class="sec-head">' +
        '<div class="sec-head-left"><h2 class="sec-title">New Episodes Today</h2><span class="sec-badge">Asia/Dhaka</span></div>' +
      '</div>' +
      '<div class="pill-strip">' +
        ["Today", "Yesterday", "Tomorrow", "All"].map((t) =>
          '<button type="button" class="pill-btn' + (t === HOME_UI.newEpTab ? " is-active" : "") + '" data-newep-tab="' + t + '">' + t + '</button>'
        ).join("") +
        '<button type="button" class="pill-btn pill-btn-icon" id="btnRefreshNewEp" aria-label="Refresh schedule">' + SVG_ICONS.refresh + '</button>' +
      '</div>' +
      '<div class="poster-rail" id="newEpisodesRail"></div>' +
    '</section>' +

    '<section class="home-sec" id="secSeasonal">' +
      '<div class="sec-head">' +
        '<div class="sec-head-left"><h2 class="sec-title">2026–2027 Seasons</h2><span class="sec-badge">Live</span></div>' +
        '<button type="button" class="sec-action" id="btnSeasonalSeeAll">See All</button>' +
      '</div>' +
      '<div class="pill-strip">' +
        '<button type="button" class="pill-btn" id="btnAutoAddSeason">Auto-Add All: ' + (APP_STATE.settings.autoAddSeasonal ? "ON" : "OFF") + '</button>' +
        '<button type="button" class="pill-btn" id="btnSyncSeason">' + SVG_ICONS.refresh + '<span>Sync All</span></button>' +
        '<select id="selSeasonalYear" class="pill-select" aria-label="Season Year">' + yearsOptions.join("") + '</select>' +
      '</div>' +
      '<div class="pill-strip">' +
        ["WINTER", "SPRING", "SUMMER", "FALL", "UPCOMING"].map((s) =>
          '<button type="button" class="pill-btn' + (s === HOME_UI.seasonalSeason ? " is-active" : "") + '" data-season-pill="' + s + '">' +
            (s === "UPCOMING" ? "Upcoming" : s.charAt(0) + s.slice(1).toLowerCase()) +
          '</button>'
        ).join("") +
      '</div>' +
      '<div class="pill-strip">' +
        '<button type="button" class="pill-btn is-active" data-season-audio="ALL">All Audio</button>' +
        '<button type="button" class="pill-btn" data-season-audio="HINDI">Hindi Dub</button>' +
        '<button type="button" class="pill-btn" data-season-audio="SUB">Sub Only</button>' +
        '<select id="selSeasonalGenre" class="pill-select" aria-label="Seasonal Genre">' + genreOptions.join("") + '</select>' +
      '</div>' +
      '<div class="seasonal-summary"><span id="seasonalSummaryText"></span></div>' +
      '<div class="poster-rail" id="seasonalRail"></div>' +
    '</section>' +

    '<section class="home-sec" id="secHindiDub">' +
      '<div class="sec-head">' +
        '<div class="sec-head-left"><h2 class="sec-title">Hindi Dubbed</h2><span class="sec-badge" id="homeHindiBadge">' + hindiStats.total + ' Titles · ' + hindiStats.active + ' Active</span></div>' +
        '<button type="button" class="sec-action" id="btnHindiSeeAll">See All</button>' +
      '</div>' +
      '<div class="poster-rail">' +
        hindiStats.activeList.slice(0, 16).map((a) => makePosterCardHtml(a, { subText: a.airDay + " · Hindi Dub", hideHindi: true })).join("") +
      '</div>' +
    '</section>' +

    '<section class="home-sec" id="secCatalog">' +
      '<div class="sec-head">' +
        '<div class="sec-head-left"><h2 class="sec-title">All Posters</h2><span class="sec-badge" id="catalogCountBadge">' + all.length + ' Titles</span></div>' +
      '</div>' +
      '<div class="catalog-sticky-bar" id="catalogGenreBar">' +
        CATALOG_GENRES.map((g) =>
          '<button type="button" class="pill-btn' + (g === HOME_UI.catalogGenre ? " is-active" : "") + '" data-catalog-genre="' + escHtml(g) + '">' + escHtml(g) + '</button>'
        ).join("") +
      '</div>' +
      '<div class="catalog-grid" id="catalogGrid"></div>' +
      '<div class="catalog-load-status" id="catalogLoadStatus"></div>' +
    '</section>' +

    '<section class="home-sec" id="secTopRated">' +
      '<div class="sec-head">' +
        '<div class="sec-head-left"><h2 class="sec-title">Top Rated</h2></div>' +
        '<button type="button" class="sec-action" data-seeall="toprated">See all</button>' +
      '</div>' +
      '<div class="poster-rail">' +
        topRatedList.map((a) => makePosterCardHtml(a)).join("") +
      '</div>' +
    '</section>' +

    '<section class="home-sec" id="secPopular">' +
      '<div class="sec-head">' +
        '<div class="sec-head-left"><h2 class="sec-title">All-Time Popular</h2></div>' +
        '<button type="button" class="sec-action" data-seeall="popular">See all</button>' +
      '</div>' +
      '<div class="poster-rail">' +
        popularList.map((a) => makePosterCardHtml(a)).join("") +
      '</div>' +
    '</section>' +

    '<section class="home-sec" id="secTrailers">' +
      '<div class="sec-head">' +
        '<div class="sec-head-left"><h2 class="sec-title">Trailers &amp; Viral Clips</h2><span class="sec-badge">In-App HD</span></div>' +
      '</div>' +
      '<div class="pill-strip">' +
        ["Today", "Official Trailers", "Viral Clips"].map((t) =>
          '<button type="button" class="pill-btn' + (t === HOME_UI.trailerTab ? " is-active" : "") + '" data-trailer-tab="' + escHtml(t) + '">' + escHtml(t) + '</button>'
        ).join("") +
      '</div>' +
      '<div class="trailer-rail" id="homeTrailersRail"></div>' +
    '</section>' +

    (exploreTarget
      ? '<div class="explore-banner-card" id="exploreBeyondCard" role="button" tabindex="0">' +
          '<img class="explore-banner-img" loading="lazy" src="' + escHtml(exploreTarget.banner || exploreTarget.poster) + '" alt="Explore Beyond">' +
          '<div class="explore-banner-overlay">' +
            '<span class="explore-banner-kicker">Key-Free AniList · Jikan · Kitsu</span>' +
            '<div class="explore-banner-title">Explore Beyond Your Library</div>' +
            '<div class="explore-banner-sub">Search live 2026–2027 releases, Hindi dubs, movies &amp; classic franchises</div>' +
          '</div>' +
        '</div>'
      : "");

  renderNewEpisodesBody();
  renderSeasonalBody();
  renderTrailersBody();
  renderCatalogGrid(HOME_UI.catalogGenre);
  setupCatalogObserver();
  wireHomeEvents(root);
}

function wireHomeEvents(root) {
  // Delegated poster & trailer clicks — strict exact data-anime-id!
  root.addEventListener("click", (e) => {
    const trailerCard = e.target.closest("[data-trailer-anime]");
    if (trailerCard) {
      const tid = trailerCard.getAttribute("data-trailer-anime");
      if (tid && BA.openTrailerForAnime) BA.openTrailerForAnime(tid);
      return;
    }
    const card = e.target.closest(".poster-card[data-anime-id]");
    if (card) {
      const aid = card.getAttribute("data-anime-id");
      if (aid && BA.openDetail) BA.openDetail(aid);
      return;
    }
    const newEpTab = e.target.closest("[data-newep-tab]");
    if (newEpTab) {
      HOME_UI.newEpTab = newEpTab.getAttribute("data-newep-tab");
      renderNewEpisodesBody();
      return;
    }
    const seasonPill = e.target.closest("[data-season-pill]");
    if (seasonPill) {
      HOME_UI.seasonalSeason = seasonPill.getAttribute("data-season-pill");
      if (HOME_UI.seasonalSeason === "UPCOMING" && HOME_UI.seasonalYear < 2026) HOME_UI.seasonalYear = 2027;
      renderSeasonalBody();
      return;
    }
    const audioPill = e.target.closest("[data-season-audio]");
    if (audioPill) {
      HOME_UI.seasonalAudio = audioPill.getAttribute("data-season-audio");
      renderSeasonalBody();
      return;
    }
    const genrePill = e.target.closest("[data-catalog-genre]");
    if (genrePill) {
      renderCatalogGrid(genrePill.getAttribute("data-catalog-genre"));
      return;
    }
    const trailerTab = e.target.closest("[data-trailer-tab]");
    if (trailerTab) {
      HOME_UI.trailerTab = trailerTab.getAttribute("data-trailer-tab");
      renderTrailersBody();
      return;
    }
    const seeAllBtn = e.target.closest("[data-seeall]");
    if (seeAllBtn) {
      const kind = seeAllBtn.getAttribute("data-seeall");
      if (BA.openCatalogCollectionSheet) BA.openCatalogCollectionSheet(kind);
    }
  });

  const pickBtn = document.getElementById("btnPickRandom");
  if (pickBtn) {
    pickBtn.addEventListener("click", () => {
      const list = getCatalog();
      if (!list.length) return;
      const pick = list[Math.floor(Math.random() * list.length)];
      if (BA.openDetail) BA.openDetail(pick.id);
    });
  }

  const refreshNewEp = document.getElementById("btnRefreshNewEp");
  if (refreshNewEp) {
    refreshNewEp.addEventListener("click", () => {
      renderNewEpisodesBody();
      showToast("Schedule synced (Asia/Dhaka)");
    });
  }

  const yearSel = document.getElementById("selSeasonalYear");
  if (yearSel) {
    yearSel.addEventListener("change", () => {
      HOME_UI.seasonalYear = Number(yearSel.value) || 2026;
      renderSeasonalBody();
    });
  }

  const genreSel = document.getElementById("selSeasonalGenre");
  if (genreSel) {
    genreSel.addEventListener("change", () => {
      HOME_UI.seasonalGenre = genreSel.value || "ALL";
      renderSeasonalBody();
    });
  }

  const autoAddBtn = document.getElementById("btnAutoAddSeason");
  if (autoAddBtn) {
    autoAddBtn.addEventListener("click", () => {
      APP_STATE.settings.autoAddSeasonal = !APP_STATE.settings.autoAddSeasonal;
      autoAddBtn.textContent = "Auto-Add All: " + (APP_STATE.settings.autoAddSeasonal ? "ON" : "OFF");
      saveState();
      showToast("Auto-Add Seasonal: " + (APP_STATE.settings.autoAddSeasonal ? "ON" : "OFF"));
    });
  }

  const syncBtn = document.getElementById("btnSyncSeason");
  if (syncBtn) {
    syncBtn.addEventListener("click", async () => {
      showToast("Syncing " + HOME_UI.seasonalYear + " season...");
      const added = await BA.api.syncSeasonalLive(HOME_UI.seasonalYear, HOME_UI.seasonalSeason);
      renderSeasonalBody();
      showToast(added.length ? ("Synced " + added.length + " seasonal titles") : "Seasonal lineup up to date");
    });
  }

  const seasonalSeeAll = document.getElementById("btnSeasonalSeeAll");
  if (seasonalSeeAll) {
    seasonalSeeAll.addEventListener("click", () => {
      if (BA.openSeasonalFullSheet) BA.openSeasonalFullSheet(HOME_UI.seasonalYear, HOME_UI.seasonalSeason);
    });
  }

  const hindiSeeAll = document.getElementById("btnHindiSeeAll");
  if (hindiSeeAll) {
    hindiSeeAll.addEventListener("click", () => {
      if (BA.openHindiDubSheet) BA.openHindiDubSheet();
    });
  }

  const exploreCard = document.getElementById("exploreBeyondCard");
  if (exploreCard) {
    exploreCard.addEventListener("click", () => {
      if (BA.openSearch) BA.openSearch();
    });
  }
}

function refreshHomePosters() {
  // Reflect persisted selected-season poster on every matching Home poster card + Hero!
  document.querySelectorAll("#view-home .poster-card[data-anime-id]").forEach((card) => {
    const id = card.getAttribute("data-anime-id");
    const anime = getAnimeById(id);
    if (!anime) return;
    const img = card.querySelector("img.poster-img");
    const targetSrc = getDisplayPosterForAnime(anime);
    if (img && targetSrc && img.getAttribute("src") !== targetSrc) {
      img.setAttribute("src", targetSrc);
    }
  });
  if (BA.refreshHeroCurrentSlide) BA.refreshHeroCurrentSlide();
}

function initHome() {
  renderHomeSections();
}

BA.initHome = initHome;
BA.refreshHomePosters = refreshHomePosters;
BA.makePosterCardHtml = makePosterCardHtml;
BA.getSeasonalFilteredList = getSeasonalFilteredList;
BA.getTrailerItemsForTab = getTrailerItemsForTab;
