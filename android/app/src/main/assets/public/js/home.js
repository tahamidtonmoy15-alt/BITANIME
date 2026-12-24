/* BitAnime Pro v176.1 (Build 257) — Home Tab matching PDF screenshots 100%
 * Order: Hero -> Trending Now -> New Episodes -> All-Time Popular -> Hindi Dub -> Trailers -> Seasonal -> Explore/Studio
 */
(function () {
  "use strict";

  const { escHtml } = window.Store;
  let newEpTab = "today";     // Exact order: today -> yesterday -> tomorrow -> all (P13!)
  let trailerTab = "today";   // today | official | viral
  let seasonalYear = 2026;
  let seasonalSeason = "FALL"; // WINTER | SPRING | SUMMER | FALL | UPCOMING
  let seasonalAudio = "ALL";   // ALL | HINDI | SUB
  let seasonalGenre = "ALL";
  let seasonalCache = new Map();
  let seasonalLoading = false;
  let popularExpanded = false;
  let catalogLimit = 24;
  let isFetchingNewEps = false;
  let showAllHindi = false;

  function renderTrendingSection() {
    const ids = window.Store.state.trendingOrderIds || [];
    const items = ids.map((id) => window.Store.findAnime(id)).filter(Boolean);
    const fallback = items.length ? items : window.Store.state.catalog.slice().sort((a, b) => (b.popularity || 0) - (a.popularity || 0)).slice(0, 14);
    return `
      <section class="section">
        <div class="section-hdr">
          <div class="section-title-wrap"><span class="section-bar"></span><h2 class="section-title">Trending Now</h2></div>
          <span class="section-meta">${fallback.length} titles</span>
        </div>
        <div class="h-rail no-scrollbar">
          ${fallback.slice(0, 16).map((a, i) => window.UI.renderPosterCard(a, { variant: "trending", rank: i + 1 })).join("")}
        </div>
      </section>`;
  }

  function getNewEpisodesForTab(tab) {
    const live = window.Store.state.liveAiring || [];
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const t0 = Math.floor(todayStart.getTime() / 1000);
    const yest0 = t0 - 86400;
    const tmrw0 = t0 + 86400;
    const tmrwEnd = t0 + 86400 * 2;

    let rows = [];
    if (live.length) {
      if (tab === "today") rows = live.filter((r) => r.airingAt >= t0 && r.airingAt < tmrw0);
      else if (tab === "yesterday") rows = live.filter((r) => r.airingAt >= yest0 && r.airingAt < t0);
      else if (tab === "tomorrow") rows = live.filter((r) => r.airingAt >= tmrw0 && r.airingAt < tmrwEnd);
      else rows = live.slice();
    }

    // Strict 2025-2026 airing/recent fallback — never shows old EP 500 classics, never empty-episodes banner (P12!)
    if (!rows.length) {
      const todayIdx = new Date().getDay();
      const targetDay = tab === "today" ? todayIdx : tab === "yesterday" ? (todayIdx + 6) % 7 : tab === "tomorrow" ? (todayIdx + 1) % 7 : -1;
      const airingPool = (window.Store.state.hindiCatalog || []).filter((h) => h.status === "RELEASING" && (Number(h.episodes) || 0) <= 60);
      const matched = targetDay >= 0 ? airingPool.filter((h) => Number(h.airDay) === targetDay) : airingPool;
      const recent26 = window.Store.state.catalog.filter((a) => (a.status === "RELEASING" || a.year >= 2025) && (Number(a.episodes) || 0) <= 60);
      const combined = [];
      const seen = new Set();
      [...matched, ...airingPool, ...recent26].forEach((x) => {
        const a = x.animeId ? (window.Store.findAnime(x.animeId) || x) : x;
        if (!a || !a.id || seen.has(a.id)) return;
        seen.add(a.id);
        const ep = Number(x.latestEp || (a.nextAiring && Math.max(1, a.nextAiring.episode - 1)) || Math.min(24, a.episodes || 1));
        combined.push({ anime: a, episode: Math.max(1, ep) });
      });
      rows = combined;
    }
    return rows.slice(0, 14);
  }

  function renderNewEpisodesSection() {
    const rows = getNewEpisodesForTab(newEpTab);
    const tabs = [
      { key: "today", label: "Today" },
      { key: "yesterday", label: "Yesterday" },
      { key: "tomorrow", label: "Tomorrow" },
      { key: "all", label: "All" },
    ];
    return `
      <section class="section" id="homeNewEpisodesSec">
        <div class="section-hdr">
          <div class="section-title-wrap"><span class="section-bar"></span><h2 class="section-title">New Episodes</h2></div>
          <span class="section-meta">${rows.length} releases</span>
        </div>
        <div class="pill-fit-row">
          ${tabs.map((t) => `<button type="button" class="pill ${newEpTab === t.key ? "active" : ""}" data-ne-tab="${t.key}">${t.label}</button>`).join("")}
          <button type="button" class="pill is-icon" id="neRefreshBtn" aria-label="Refresh">↻</button>
        </div>
        ${isFetchingNewEps ? `<div class="fetch-banner"><span class="mini-spinner"></span><span>Fetching live airing schedule...</span></div>` : ""}
        <div class="h-rail no-scrollbar">
          ${rows.map((r) => window.UI.renderPosterCard(r.anime, { variant: "newep", epNum: r.episode })).join("")}
        </div>
      </section>`;
  }

  // Positioned right under New Episodes matching PDF page 26!
  function renderPopularCatalogSection() {
    const all = window.Store.state.catalog.slice().sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    const shown = popularExpanded ? all.slice(0, catalogLimit) : all.slice(0, 16);
    return `
      <section class="section" id="homeCatalogSec">
        <div class="section-hdr">
          <div class="section-title-wrap"><span class="section-bar"></span><h2 class="section-title">All-Time Popular</h2></div>
          <button type="button" class="section-link" id="popularToggleBtn">${popularExpanded ? "Collapse" : "See all"}</button>
        </div>
        ${popularExpanded
          ? `<div class="poster-grid cols-3">${shown.map((a) => window.UI.renderPosterCard(a, { grid: true, showListPill: false })).join("")}</div>
             ${catalogLimit < all.length ? `<div style="text-align:center;padding:14px 14px 2px;"><button type="button" class="btn-dark" id="loadMoreCatalogBtn">Load more (${all.length - catalogLimit} remaining)</button></div>` : ""}`
          : `<div class="h-rail no-scrollbar">${shown.map((a) => window.UI.renderPosterCard(a, { showListPill: false })).join("")}</div>`
        }
      </section>`;
  }

  function renderHindiSection() {
    const allHindi = (window.Store.state.hindiCatalog || []).map((h) => window.Store.findAnime(h.animeId)).filter(Boolean);
    const shown = showAllHindi ? allHindi : allHindi.slice(0, 14);
    const runningCount = (window.Store.state.hindiCatalog || []).filter((h) => h.status === "RELEASING").length;
    return `
      <section class="section" id="homeHindiSec">
        <div class="section-hdr">
          <div class="section-title-wrap">
            <span class="section-bar"></span>
            <h2 class="section-title">Hindi Dub</h2>
            <span class="section-badge">${allHindi.length}</span>
          </div>
          <button type="button" class="section-link" id="hindiToggleAllBtn">${showAllHindi ? "Show less" : `View all (${allHindi.length})`}</button>
        </div>
        <div class="seasonal-count-bar" style="padding-top:0;">
          <span>${runningCount} currently airing · Weekly schedule</span>
          <span class="seasonal-count-right">Complete catalog</span>
        </div>
        ${showAllHindi
          ? `<div class="poster-grid cols-3">${shown.map((a) => window.UI.renderPosterCard(a, { grid: true, badgeText: "HINDI", showListPill: false })).join("")}</div>`
          : `<div class="h-rail no-scrollbar">${shown.map((a) => window.UI.renderPosterCard(a, { badgeText: "HINDI", showListPill: false })).join("")}</div>`
        }
      </section>`;
  }

  // Exact PDF page 14 Trailers & Viral Clips: centered play circle, circular anime avatar, single HD badge!
  function renderTrailersSection() {
    const all = window.Store.state.trailers || [];
    const list = all.filter((t) => t.tab === trailerTab);
    const shown = list.length ? list : all.slice(0, 10);
    return `
      <section class="section" id="homeTrailersSec">
        <div class="section-hdr">
          <div class="section-title-wrap"><span class="section-bar"></span><h2 class="section-title">Trailers &amp; Viral Clips</h2></div>
          <span class="section-meta">${shown.length} clips</span>
        </div>
        <div class="pill-fit-row">
          <button type="button" class="pill ${trailerTab === "today" ? "active" : ""}" data-tr-tab="today">Today</button>
          <button type="button" class="pill ${trailerTab === "official" ? "active" : ""}" data-tr-tab="official">Official Trailers</button>
          <button type="button" class="pill ${trailerTab === "viral" ? "active" : ""}" data-tr-tab="viral">Viral Clips</button>
        </div>
        <div class="h-rail no-scrollbar">
          ${shown.map((clip, i) => `
            <article class="rail-card is-wide" data-play-trailer-idx="${i}">
              <div class="poster-frame is-wide is-loading">
                <img src="${escHtml(clip.thumb)}" alt="${escHtml(clip.title)}" data-fallback="${escHtml(clip.fallbackThumb || "")}" loading="lazy">
                <div class="card-top-left"><span class="tag-badge">${escHtml(clip.badge || "OFFICIAL")}</span></div>
                <div class="trailer-play-circle">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                </div>
                <div class="card-bot-right"><span class="tag-badge dark">${escHtml(clip.duration || "1:45")}</span></div>
              </div>
              <div class="trailer-meta-row">
                <img class="trailer-avatar" src="${escHtml(clip.animePoster || clip.fallbackThumb || clip.thumb)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
                <div style="min-width:0;flex:1;">
                  <div style="display:flex;align-items:center;gap:5px;">
                    <h3 class="card-title" style="flex:1;">${escHtml(clip.title)}</h3>
                    ${clip.isHd ? `<span class="tag-badge">HD</span>` : ""}
                  </div>
                  <p class="card-sub">${escHtml(clip.subtitle || "Official Preview")}</p>
                </div>
              </div>
            </article>`).join("")}
        </div>
      </section>`;
  }

  function getSeasonalList() {
    const ck = `${seasonalYear}_${seasonalSeason}`;
    let list = seasonalCache.get(ck);
    if (!list) {
      if (seasonalSeason === "UPCOMING") {
        list = window.Store.state.catalog.filter((a) => a.status === "NOT_YET_RELEASED" || a.year >= 2027);
      } else {
        list = window.Store.state.catalog.filter((a) => a.year === seasonalYear);
      }
      if (!list.length) list = window.Store.state.catalog.slice(0, 24);
    }
    if (seasonalAudio === "HINDI") list = list.filter((a) => a.hindiDub);
    else if (seasonalAudio === "SUB") list = list.filter((a) => !a.hindiDub);
    if (seasonalGenre !== "ALL") list = list.filter((a) => (a.genres || []).some((g) => g.toLowerCase() === seasonalGenre.toLowerCase()));
    return list;
  }

  // Exact PDF page 15 Seasonal Releases — ZERO duplicate row, ALL controls fit inside 360px with ZERO clipping!
  function renderSeasonalSection() {
    const list = getSeasonalList();
    const hindiCount = list.filter((a) => a.hindiDub).length;
    const seasonNames = { WINTER: "Winter (Jan–Mar)", SPRING: "Spring (Apr–Jun)", SUMMER: "Summer (Jul–Sep)", FALL: "Fall (Oct–Dec)", UPCOMING: "Upcoming" };
    return `
      <section class="section" id="homeSeasonalSec">
        <div class="section-hdr">
          <div class="section-title-wrap">
            <span class="section-bar"></span>
            <h2 class="section-title">Seasonal Releases</h2>
            <span class="section-badge">Live</span>
          </div>
          <button type="button" class="section-link" id="seasonalSeeAllBtn">See All</button>
        </div>
        <div class="seasonal-ctrl-bar">
          <button type="button" class="pill ${window.Store.state.autoAddSeasonal ? "active" : ""}" id="seasonalAutoBtn">• Auto-Add: ${window.Store.state.autoAddSeasonal ? "ON" : "OFF"}</button>
          <button type="button" class="pill" id="seasonalSyncBtn">↻ Sync All</button>
        </div>
        <div class="pill-fit-row">
          <select id="seasonalYearSel" class="seasonal-select" aria-label="Year" style="flex:0 0 60px;">
            <option value="2026" ${seasonalYear === 2026 ? "selected" : ""}>2026</option>
            <option value="2027" ${seasonalYear === 2027 ? "selected" : ""}>2027</option>
            <option value="2025" ${seasonalYear === 2025 ? "selected" : ""}>2025</option>
          </select>
          ${["WINTER", "SPRING", "SUMMER", "FALL", "UPCOMING"].map((s) => `
            <button type="button" class="pill ${seasonalSeason === s ? "active" : ""}" data-ss-season="${s}">${s === "UPCOMING" ? "Soon" : s[0] + s.slice(1).toLowerCase()}</button>
          `).join("")}
        </div>
        <div class="pill-fit-row">
          <button type="button" class="pill ${seasonalAudio === "ALL" ? "active" : ""}" data-ss-audio="ALL">All Audio</button>
          <button type="button" class="pill ${seasonalAudio === "HINDI" ? "active" : ""}" data-ss-audio="HINDI">Hindi Dub</button>
          <button type="button" class="pill ${seasonalAudio === "SUB" ? "active" : ""}" data-ss-audio="SUB">Sub Only</button>
          <select id="seasonalGenreSel" class="seasonal-select" aria-label="Genre">
            ${["ALL", "Action", "Adventure", "Comedy", "Drama", "Fantasy", "Mystery", "Romance", "Sci-Fi", "Sports"].map((g) => `<option value="${g}" ${seasonalGenre === g ? "selected" : ""}>${g === "ALL" ? "All Genres" : g}</option>`).join("")}
          </select>
        </div>
        <div class="seasonal-count-bar">
          <strong>${seasonNames[seasonalSeason]} · ${seasonalSeason === "UPCOMING" ? "2026–2027" : seasonalYear}</strong>
          <span class="seasonal-count-right">${list.length} titles · ${hindiCount} Hindi</span>
        </div>
        ${seasonalLoading ? `<div class="fetch-banner"><span class="mini-spinner"></span><span>Loading seasonal lineup...</span></div>` : ""}
        <div class="h-rail no-scrollbar">
          ${list.slice(0, 20).map((a) => window.UI.renderPosterCard(a, { badgeText: a.status === "NOT_YET_RELEASED" ? "UPCOMING" : "", showListPill: false })).join("")}
        </div>
      </section>`;
  }

  function wireInteractions(view) {
    view.querySelectorAll("[data-ne-tab]").forEach((btn) => {
      btn.onclick = () => {
        newEpTab = btn.dataset.neTab;
        refreshSection("#homeNewEpisodesSec", renderNewEpisodesSection());
      };
    });
    const neRef = view.querySelector("#neRefreshBtn");
    if (neRef) {
      neRef.onclick = async () => {
        isFetchingNewEps = true;
        refreshSection("#homeNewEpisodesSec", renderNewEpisodesSection());
        try {
          const nowSec = Math.floor(Date.now() / 1000);
          const rows = await window.Api.fetchLiveAiringRange(nowSec - 86400 * 1.5, nowSec + 86400 * 1.5);
          if (rows.length) window.Store.state.liveAiring = rows;
          window.showToast(`Updated ${rows.length} airing schedules`);
        } catch (_) {
          window.showToast("Using cached release schedule");
        }
        isFetchingNewEps = false;
        refreshSection("#homeNewEpisodesSec", renderNewEpisodesSection());
      };
    }

    const popBtn = view.querySelector("#popularToggleBtn");
    if (popBtn) {
      popBtn.onclick = () => {
        popularExpanded = !popularExpanded;
        refreshSection("#homeCatalogSec", renderPopularCatalogSection());
      };
    }
    const moreBtn = view.querySelector("#loadMoreCatalogBtn");
    if (moreBtn) {
      moreBtn.onclick = () => {
        catalogLimit += 36;
        refreshSection("#homeCatalogSec", renderPopularCatalogSection());
      };
    }

    const hBtn = view.querySelector("#hindiToggleAllBtn");
    if (hBtn) {
      hBtn.onclick = () => {
        showAllHindi = !showAllHindi;
        refreshSection("#homeHindiSec", renderHindiSection());
      };
    }

    view.querySelectorAll("[data-tr-tab]").forEach((btn) => {
      btn.onclick = () => {
        trailerTab = btn.dataset.trTab;
        refreshSection("#homeTrailersSec", renderTrailersSection());
      };
    });
    view.querySelectorAll("[data-play-trailer-idx]").forEach((card) => {
      card.onclick = () => {
        const all = window.Store.state.trailers || [];
        const list = all.filter((t) => t.tab === trailerTab);
        const shown = list.length ? list : all.slice(0, 10);
        const clip = shown[Number(card.dataset.playTrailerIdx)];
        if (clip && window.Trailers) window.Trailers.open(clip, shown);
      };
    });

    const sAuto = view.querySelector("#seasonalAutoBtn");
    if (sAuto) {
      sAuto.onclick = () => {
        window.Store.state.autoAddSeasonal = !window.Store.state.autoAddSeasonal;
        window.Store.persist();
        refreshSection("#homeSeasonalSec", renderSeasonalSection());
        window.showToast(`Auto-Add Seasonal: ${window.Store.state.autoAddSeasonal ? "ON" : "OFF"}`);
      };
    }
    const sSeeAll = view.querySelector("#seasonalSeeAllBtn");
    if (sSeeAll) {
      sSeeAll.onclick = () => {
        popularExpanded = true;
        refreshSection("#homeCatalogSec", renderPopularCatalogSection());
        const el = view.querySelector("#homeCatalogSec");
        if (el) el.scrollIntoView({ behavior: "smooth" });
      };
    }
    const ySel = view.querySelector("#seasonalYearSel");
    if (ySel) ySel.onchange = () => { seasonalYear = Number(ySel.value); loadSeasonalLive(); };
    view.querySelectorAll("[data-ss-season]").forEach((btn) => {
      btn.onclick = () => { seasonalSeason = btn.dataset.ssSeason; loadSeasonalLive(); };
    });
    view.querySelectorAll("[data-ss-audio]").forEach((btn) => {
      btn.onclick = () => { seasonalAudio = btn.dataset.ssAudio; refreshSection("#homeSeasonalSec", renderSeasonalSection()); };
    });
    const gSel = view.querySelector("#seasonalGenreSel");
    if (gSel) gSel.onchange = () => { seasonalGenre = gSel.value; refreshSection("#homeSeasonalSec", renderSeasonalSection()); };
    const sSync = view.querySelector("#seasonalSyncBtn");
    if (sSync) sSync.onclick = () => loadSeasonalLive(true);

    window.Api.hydratePosters(view);
  }

  function refreshSection(selector, html) {
    const view = document.getElementById("view-home");
    if (!view) return;
    const old = view.querySelector(selector);
    if (!old) return;
    old.outerHTML = html;
    wireInteractions(view);
  }

  async function loadSeasonalLive(force = false) {
    const ck = `${seasonalYear}_${seasonalSeason}`;
    if (!force && seasonalCache.has(ck)) {
      refreshSection("#homeSeasonalSec", renderSeasonalSection());
      return;
    }
    seasonalLoading = true;
    refreshSection("#homeSeasonalSec", renderSeasonalSection());
    try {
      const items = await window.Api.fetchSeasonal(seasonalSeason, seasonalYear);
      if (items.length) seasonalCache.set(ck, items);
    } catch (_) {}
    seasonalLoading = false;
    refreshSection("#homeSeasonalSec", renderSeasonalSection());
  }

  function render() {
    const view = document.getElementById("view-home");
    if (!view) return;
    view.innerHTML = `
      <div id="homeHeroMount"></div>
      ${renderTrendingSection()}
      ${renderNewEpisodesSection()}
      ${renderPopularCatalogSection()}
      ${renderHindiSection()}
      ${renderTrailersSection()}
      ${renderSeasonalSection()}
      ${window.UI.renderExploreAndStudioFooter()}
    `;
    window.Hero.mount(view.querySelector("#homeHeroMount"));
    wireInteractions(view);
  }

  window.Store.subscribe((topic) => {
    if (topic === "live-feeds") {
      window.Hero.refreshDeck();
    } else if (topic === "airing" && window.Store.state.activeTab === "home") {
      refreshSection("#homeNewEpisodesSec", renderNewEpisodesSection());
    }
  });

  window.Home = { render, loadSeasonalLive };
})();
