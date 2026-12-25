// BitAnime Pro v178.0 (Build 260) — Home Rows (M4): Trending, New Episodes, Top Rated, Popular, Trailers, Seasonal
(function initHome() {
  const BA = (window.__BA178 = window.__BA178 || {});
  const cfg = BA.config;
  const SEASONS = ["WINTER", "SPRING", "SUMMER", "FALL"];
  const SEASON_LABEL = { WINTER: "Winter", SPRING: "Spring", SUMMER: "Summer", FALL: "Fall" };
  const EP_TABS = [["today", "Today"], ["yesterday", "Yesterday"], ["tomorrow", "Tomorrow"], ["all", "All"]];

  let mount = null;
  let inited = false;
  let schedule = null;
  let epTab = "today";
  let curSeason = "FALL";
  let curYear = 2026;

  function dhakaParts() {
    try {
      const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", year: "numeric", month: "numeric" }).formatToParts(new Date());
      const out = {};
      parts.forEach((p) => { out[p.type] = Number(p.value); });
      return out;
    } catch (_) {
      const d = new Date();
      return { year: d.getFullYear(), month: d.getMonth() + 1 };
    }
  }

  function currentSeason() {
    const p = dhakaParts();
    const m = p.month || 1;
    curYear = p.year || 2026;
    curSeason = (m === 12 || m <= 2) ? "WINTER" : (m <= 5 ? "SPRING" : (m <= 8 ? "SUMMER" : "FALL"));
  }

  function seasonLabel(season, year) {
    return SEASON_LABEL[season] + " " + year;
  }

  function dedup(list) {
    const seen = new Set();
    const out = [];
    (list || []).forEach((a) => {
      if (a && a.id && !seen.has(a.id)) { seen.add(a.id); out.push(a); }
    });
    return out;
  }

  function epCard(item) {
    const anime = item.animeId ? BA.catalog.getAnimeById(item.animeId) : null;
    const id = anime ? anime.id : String(item.animeId || "");
    const title = anime ? anime.title : (item.title || "");
    const poster = anime ? anime.poster : (item.poster || "");
    const hindi = (anime ? anime.hindiDub : item.hindiDub) ? '<span class="ba-card-hindi">Hindi Dub</span>' : "";
    const day = item.day ? '<span class="ba-card-sub">' + cfg.esc(item.day) + "</span>" : "";
    return [
      '<article class="ba-card ba-ep-card" data-anime-id="' + cfg.esc(id) + '" data-title="' + cfg.esc(title) + '" tabindex="0" role="button" aria-label="' + cfg.esc(title) + '">',
      '  <div class="ba-card-art">',
      '    <img class="ba-card-img" src="' + cfg.esc(poster) + '" alt="' + cfg.esc(title) + '" loading="lazy" decoding="async" referrerpolicy="no-referrer">',
      '    <span class="ba-ep-pill">EP ' + cfg.esc(String(Math.max(1, Number(item.episode) || 1))) + "</span>",
      "  </div>",
      '  <h3 class="ba-card-title">' + cfg.esc(title) + "</h3>",
      '  <p class="ba-card-meta">' + hindi + day + "</p>",
      "</article>"
    ].join("\n");
  }

  function trailerCard(anime) {
    const yt = String(anime.trailerYtId || "").trim();
    const thumb = yt ? "https://i.ytimg.com/vi/" + encodeURIComponent(yt) + "/mqdefault.jpg" : (anime.banner || anime.poster || "");
    return [
      '<article class="ba-card ba-trailer-card" data-trailer-id="' + cfg.esc(anime.id) + '" data-anime-id="' + cfg.esc(anime.id) + '" data-title="' + cfg.esc(anime.title) + '" tabindex="0" role="button" aria-label="' + cfg.esc(anime.title) + ' trailer">',
      '  <div class="ba-trailer-art">',
      '    <img class="ba-trailer-img" src="' + cfg.esc(thumb) + '" alt="' + cfg.esc(anime.title) + '" loading="lazy" decoding="async" referrerpolicy="no-referrer">',
      '    <span class="ba-trailer-pill">YouTube PV (HD)</span>',
      '    <span class="ba-trailer-play">' + BA.ui.icon("play") + "</span>",
      "  </div>",
      '  <h3 class="ba-card-title">' + cfg.esc(anime.title) + "</h3>",
      '  <p class="ba-card-meta"><span class="ba-card-sub">' + cfg.esc([anime.year > 0 ? String(anime.year) : "", "Official PV"].filter(Boolean).join(" \u00b7 ")) + "</span></p>",
      "</article>"
    ].join("\n");
  }

  function pillRow(kind, items, active) {
    return '<div class="ba-pill-row" role="tablist">' + items.map((it) => {
      const val = it[0];
      const label = it[1];
      return '<button type="button" class="ba-pill' + (val === active ? " is-active" : "") + '" data-' + kind + '="' + cfg.esc(val) + '" aria-selected="' + (val === active ? "true" : "false") + '">' + cfg.esc(label) + "</button>";
    }).join("") + "</div>";
  }

  function seasonalList(season, year) {
    let list = BA.catalog.getSeasonalAnime(season, year) || [];
    if (list.length < 8) {
      const extra = BA.catalog.getAllAnime().filter((a) => a.season === season && a.year !== year)
        .sort((a, b) => (b.year - a.year) || (b.popularity - a.popularity));
      list = dedup(list.concat(extra));
    }
    return list.slice(0, 12);
  }

  function renderSeasonal() {
    const sec = mount.querySelector("#homeSeasonalSec");
    if (!sec) return;
    const list = seasonalList(curSeason, curYear);
    const head = sec.querySelector(".ba-sec-head");
    if (head) head.outerHTML = BA.ui.sectionHead(seasonLabel(curSeason, curYear), { count: list.length });
    const pills = sec.querySelector(".ba-pill-row");
    if (pills) pills.outerHTML = pillRow("season-pill", SEASONS.map((s) => [s, SEASON_LABEL[s]]), curSeason);
    const body = sec.querySelector("#homeSeasonalRow");
    if (body) body.innerHTML = list.map((a) => BA.ui.posterCard(a, { sub: (a.year > 0 ? String(a.year) : "") })).join("\n");
  }

  function epListFor(tab) {
    if (!schedule) return [];
    if (tab === "today") return schedule.today || [];
    if (tab === "yesterday") return schedule.yesterday || [];
    if (tab === "tomorrow") return schedule.tomorrow || [];
    return schedule.all || [];
  }

  function renderEpisodes() {
    const sec = mount.querySelector("#homeEpisodesSec");
    if (!sec) return;
    const pills = sec.querySelector(".ba-pill-row");
    if (pills) pills.outerHTML = pillRow("ep-tab", EP_TABS, epTab);
    const body = sec.querySelector("#homeEpisodesRow");
    if (!body) return;
    const list = epListFor(epTab);
    body.innerHTML = list.length ? list.map(epCard).join("\n") : BA.ui.skeletonCards(6);
    if (!list.length && schedule) {
      const fb = BA.catalog.buildLocalScheduleFallback();
      schedule = fb;
      body.innerHTML = epListFor(epTab).map(epCard).join("\n");
    }
  }

  function loadEpisodes() {
    try {
      const res = BA.api.fetchLiveAiringSchedule();
      if (res && typeof res.then === "function") {
        res.then((r) => {
          schedule = (r && r.schedule && ((r.schedule.today || []).length + (r.schedule.all || []).length > 0)) ? r.schedule : BA.catalog.buildLocalScheduleFallback();
          renderEpisodes();
        }).catch(() => {
          schedule = BA.catalog.buildLocalScheduleFallback();
          renderEpisodes();
        });
      } else {
        schedule = BA.catalog.buildLocalScheduleFallback();
        renderEpisodes();
      }
    } catch (_) {
      schedule = BA.catalog.buildLocalScheduleFallback();
      renderEpisodes();
    }
  }

  function renderTopRated() {
    const body = mount.querySelector("#homeTopRatedRow");
    if (!body) return;
    const all = BA.catalog.getAllAnime();
    const rated = all.filter((a) => Number(a.score) >= 8.0).sort((a, b) => (b.score - a.score) || (b.popularity - a.popularity));
    const rest = all.filter((a) => Number(a.score) < 8.0).sort((a, b) => (b.score - a.score) || (b.popularity - a.popularity));
    const list = dedup(rated.concat(rest)).slice(0, 12);
    body.innerHTML = list.map((a, i) => BA.ui.posterCard(a, { rank: i + 1, sub: (a.year > 0 ? String(a.year) : "") })).join("\n");
  }

  function renderStatic() {
    const pool = BA.catalog.getHeroPool();
    const trending = dedup((pool.trending || []).concat(pool.popular || [])).slice(0, 12);
    const popular = BA.catalog.getAllAnime().slice().sort((a, b) => b.popularity - a.popularity).slice(0, 12);
    const trailers = BA.catalog.getTrailersPool().slice(0, 8);
    const seasonal = seasonalList(curSeason, curYear);
    mount.innerHTML = [
      '<section class="ba-home-sec" id="homeTrendingSec" aria-label="Trending Now">',
      BA.ui.sectionHead("Trending Now", { count: trending.length }),
      '<div class="ba-row" id="homeTrendingRow">' + trending.map((a) => BA.ui.posterCard(a)).join("\n") + "</div>",
      "</section>",
      '<section class="ba-home-sec" id="homeEpisodesSec" aria-label="New Episodes">',
      BA.ui.sectionHead("New Episodes", { count: "" }),
      pillRow("ep-tab", EP_TABS, epTab),
      '<div class="ba-row" id="homeEpisodesRow">' + BA.ui.skeletonCards(6) + "</div>",
      "</section>",
      '<section class="ba-home-sec" id="homeTopRatedSec" aria-label="Top Rated">',
      BA.ui.sectionHead("Top Rated", { count: 12 }),
      '<div class="ba-row" id="homeTopRatedRow">' + BA.ui.skeletonCards(6) + "</div>",
      "</section>",
      '<section class="ba-home-sec" id="homePopularSec" aria-label="All-Time Popular">',
      BA.ui.sectionHead("All-Time Popular", { count: popular.length }),
      '<div class="ba-row" id="homePopularRow">' + popular.map((a, i) => BA.ui.posterCard(a, { rank: i + 1 })).join("\n") + "</div>",
      "</section>",
      '<section class="ba-home-sec" id="homeTrailersSec" aria-label="Trailers and Viral Clips">',
      BA.ui.sectionHead("Trailers & Viral Clips", { count: trailers.length }),
      '<div class="ba-row" id="homeTrailersRow">' + trailers.map(trailerCard).join("\n") + "</div>",
      "</section>",
      '<section class="ba-home-sec" id="homeSeasonalSec" aria-label="Seasonal">',
      BA.ui.sectionHead(seasonLabel(curSeason, curYear), { count: seasonal.length }),
      pillRow("season-pill", SEASONS.map((s) => [s, SEASON_LABEL[s]]), curSeason),
      '<div class="ba-row" id="homeSeasonalRow">' + seasonal.map((a) => BA.ui.posterCard(a, { sub: (a.year > 0 ? String(a.year) : "") })).join("\n") + "</div>",
      "</section>"
    ].join("\n");
  }

  function bind() {
    if (mount.dataset.bound) return;
    mount.dataset.bound = "1";
    mount.addEventListener("click", (e) => {
      const t = e.target && e.target.closest ? e.target : null;
      if (!t) return;
      const epBtn = t.closest("[data-ep-tab]");
      if (epBtn) {
        epTab = epBtn.getAttribute("data-ep-tab") || "today";
        renderEpisodes();
        return;
      }
      const seasonBtn = t.closest("[data-season-pill]");
      if (seasonBtn) {
        curSeason = seasonBtn.getAttribute("data-season-pill") || curSeason;
        renderSeasonal();
        return;
      }
      const tr = t.closest("[data-trailer-id]");
      if (tr) {
        const id = tr.getAttribute("data-trailer-id");
        if (BA.trailers && typeof BA.trailers.open === "function") BA.trailers.open(id);
        return;
      }
      const card = t.closest("[data-anime-id]");
      if (card) BA.ui.openDetail(card.getAttribute("data-anime-id"));
    });
  }

  function init() {
    if (inited) return;
    mount = document.getElementById("homeRowsMount");
    if (!mount || !BA.catalog || !BA.ui) return;
    inited = true;
    currentSeason();
    renderStatic();
    bind();
    setTimeout(renderTopRated, 0);
    loadEpisodes();
  }

  BA.home = { init };
})();
