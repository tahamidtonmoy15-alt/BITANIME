/* BitAnime Pro v176.0 (Build 256) — Weekly Schedule, Hindi Dub Live Rule & End of Season (P33-P37, P43, P66, P70, P73, P74) */
(function () {
  "use strict";

  const { escHtml } = window.Store;
  const DAY_SHORT = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  let selectedDay = "today"; // "today" | "yesterday" | "tomorrow" | "all" | 0..6

  function getTodayIdx() {
    return new Date().getDay(); // 0=Sun..6=Sat
  }

  // Strict P33 inclusion rule:
  // (a) anything user explicitly added from any poster (Store.weeklyUserIds)
  // (b) currently running (RELEASING) Hindi-dubbed seasons arriving automatically
  // Non-airing titles never appear unless user added them!
  function getScheduledEntries() {
    const removed = new Set(window.Store.state.weeklyRemovedIds || []);
    const seen = new Set();
    const list = [];

    // (a) User-added shows
    (window.Store.state.weeklyUserIds || []).forEach((id) => {
      if (removed.has(id) || seen.has(id)) return;
      const a = window.Store.findAnime(id);
      if (!a) return;
      seen.add(a.id);
      const dayMap = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
      const airDay = (a.nextAiring && a.nextAiring.airingAt)
        ? new Date(a.nextAiring.airingAt * 1000).getDay()
        : (dayMap[String(a.defaultDay || "Sunday").toLowerCase()] ?? 0);
      const sIdx = Math.max(0, (a.seasons || []).length - 1);
      const sObj = (a.seasons && a.seasons[sIdx]) || {};
      const total = Number(sObj.episodes || a.episodes) || 12;
      const latest = (a.nextAiring && a.nextAiring.episode)
        ? Math.max(1, Number(a.nextAiring.episode) - 1)
        : (a.status === "FINISHED" ? total : 1);
      list.push({
        anime: a,
        seasonIdx: sIdx,
        seasonName: sObj.name || "Season 1",
        airDay,
        totalEps: total,
        latestEp: latest,
        isHindi: !!a.hindiDub,
        source: "user",
      });
    });

    // (b) Currently running Hindi-dubbed seasons (auto-added!)
    (window.Store.state.hindiCatalog || []).forEach((h) => {
      if (h.status !== "RELEASING") return;
      if (removed.has(h.animeId) || seen.has(h.animeId)) return;
      const a = window.Store.findAnime(h.animeId) || window.Store.upsertAnime({ ...h, id: h.animeId, hindiDub: true });
      if (!a) return;
      seen.add(a.id);
      const sIdx = Number(h.seasonIdx) || 0;
      const sObj = (a.seasons && a.seasons[sIdx]) || {};
      const total = Number(sObj.episodes || h.episodes || a.episodes) || 12;
      const latest = Number(h.latestEp) || 1;
      list.push({
        anime: a,
        seasonIdx: sIdx,
        seasonName: h.seasonName || sObj.name || "Season 1",
        airDay: Number(h.airDay) || 0,
        totalEps: total,
        latestEp: Math.min(total, latest),
        isHindi: true,
        source: "hindi-auto",
      });
    });

    return list;
  }

  // End of Season rule (P33):
  // Partially-watched finished seasons appear here with watched/unwatched counts.
  // Fully-watched seasons (watched >= total) DO NOT appear here!
  function getEndOfSeasonEntries() {
    const out = [];
    const seen = new Set();
    window.Store.state.catalog.forEach((a) => {
      if (!a || seen.has(a.id)) return;
      const seasons = a.seasons || [{ idx: 0, name: "Season 1", episodes: a.episodes, status: a.status }];
      seasons.forEach((s, sIdx) => {
        if (String(s.status || a.status) !== "FINISHED") return;
        const total = Number(s.episodes || a.episodes) || 0;
        if (total <= 0) return;
        const watched = window.Store.getWatched(a.id, sIdx).length;
        if (watched > 0 && watched < total) {
          seen.add(a.id);
          out.push({
            anime: a,
            seasonIdx: sIdx,
            seasonName: s.name || `Season ${sIdx + 1}`,
            watched,
            remaining: total - watched,
            total,
          });
        }
      });
    });
    return out;
  }

  function resolveDayFilter(val) {
    const today = getTodayIdx();
    if (val === "all") return -1;
    if (val === "today") return today;
    if (val === "yesterday") return (today + 6) % 7;
    if (val === "tomorrow") return (today + 1) % 7;
    return Number(val);
  }

  function render() {
    const view = document.getElementById("view-weekly");
    if (!view) return;
    const all = getScheduledEntries();
    const todayIdx = getTodayIdx();
    const filterDay = resolveDayFilter(selectedDay);
    const filtered = filterDay < 0 ? all : all.filter((e) => e.airDay === filterDay);

    // Hero uses FULL-BLEED Home hero style (NOT rounded bordered card — P36!)
    const heroEntry = all.find((e) => e.airDay === todayIdx && e.anime.banner) || all.find((e) => e.anime.banner) || all[0];
    const heroAnime = heroEntry ? heroEntry.anime : (window.Store.state.heroPool.trending[0] || window.Store.state.catalog[0]);

    // Honest distinct episode count sum (never copies show count — P74!)
    const totalAvailableEps = filtered.reduce((sum, e) => sum + Math.max(0, Number(e.latestEp) || 0), 0);

    const dayCards = [
      { key: "today", top: "TODAY", mid: DAY_SHORT[todayIdx], bot: all.filter((x) => x.airDay === todayIdx).length + " show" },
      { key: "yesterday", top: "YEST", mid: DAY_SHORT[(todayIdx + 6) % 7], bot: all.filter((x) => x.airDay === (todayIdx + 6) % 7).length + " show" },
      { key: "tomorrow", top: "TMRW", mid: DAY_SHORT[(todayIdx + 1) % 7], bot: all.filter((x) => x.airDay === (todayIdx + 1) % 7).length + " show" },
      { key: "all", top: "ALL", mid: String(all.length), bot: "Shows" },
      ...DAY_SHORT.map((d, i) => ({ key: String(i), top: d, mid: String(all.filter((x) => x.airDay === i).length), bot: "Shows" })),
    ];

    const listHtml = filtered.length
      ? filtered.map((entry) => {
          const a = entry.anime;
          const watched = window.Store.getWatched(a.id, entry.seasonIdx).length;
          const nextEp = Math.min(entry.totalEps, watched + 1);
          const poster = (a.seasons && a.seasons[entry.seasonIdx] && a.seasons[entry.seasonIdx].poster) || a.poster || "";
          // Consistent pink season pill on ALL Weekly cards (P66!), unambiguous progress (P73!), zero dangling dots (P70!)
          return `
            <article class="weekly-card" data-open-anime-id="${escHtml(a.id)}" data-open-season-idx="${entry.seasonIdx}">
              <div class="poster-frame ${poster ? "is-loading" : "is-fallback"}" style="width:76px;">
                ${poster ? `<img src="${escHtml(poster)}" alt="${escHtml(a.title)}" data-title="${escHtml(a.title)}" data-al-id="${a.anilistId || ""}" loading="lazy">` : ""}
              </div>
              <div class="weekly-card-body">
                <div class="weekly-card-day-row">
                  <span class="weekly-day-tag">${DAY_SHORT[entry.airDay]}</span>
                  ${entry.isHindi ? `<span class="meta-chip pink">Hindi Dub</span>` : ""}
                  ${window.UI.scorePillHtml(a.score)}
                </div>
                <h3 class="weekly-card-title">${escHtml(a.title)}</h3>
                <div class="weekly-progress-line">Latest EP ${entry.latestEp} · Next EP ${nextEp} · ${watched}/${entry.totalEps} watched</div>
                <div class="weekly-meta-line">
                  <span>${escHtml(a.format || "TV")}</span>
                  <span>${escHtml((a.genres || []).slice(0, 2).join(" / "))}</span>
                </div>
                <span class="weekly-season-pill">${escHtml(entry.seasonName)} · ${entry.totalEps} EP</span>
              </div>
              <div class="weekly-card-side">
                <button type="button" class="card-remove-btn" data-remove-id="${escHtml(a.id)}" data-remove-scope="weekly" aria-label="Remove">×</button>
              </div>
            </article>`;
        }).join("")
      : `<div class="empty-state"><strong>No shows scheduled for this day</strong>Tap "+ Add Show" or add any Hindi-dubbed / airing anime from a poster.</div>`;

    const eos = getEndOfSeasonEntries();
    const eosHtml = eos.length ? `
      <section class="section">
        <div class="section-hdr">
          <div class="section-title-wrap"><span class="section-bar"></span><h2 class="section-title">End of Season</h2></div>
          <span class="section-badge">${eos.length} partial</span>
        </div>
        <div class="weekly-list">
          ${eos.map((e) => `
            <article class="weekly-card" data-open-anime-id="${escHtml(e.anime.id)}" data-open-season-idx="${e.seasonIdx}">
              <div class="poster-frame ${e.anime.poster ? "is-loading" : "is-fallback"}" style="width:76px;">
                ${e.anime.poster ? `<img src="${escHtml(e.anime.poster)}" alt="${escHtml(e.anime.title)}" loading="lazy">` : ""}
              </div>
              <div class="weekly-card-body">
                <h3 class="weekly-card-title">${escHtml(e.anime.title)}</h3>
                <div class="weekly-progress-line">${e.watched} watched · ${e.remaining} unwatched</div>
                <span class="weekly-season-pill">${escHtml(e.seasonName)} · ${e.total} EP</span>
              </div>
              <div class="weekly-card-side"></div>
            </article>`).join("")}
        </div>
      </section>` : "";

    view.innerHTML = `
      ${heroAnime ? `
        <div class="hero-shell" style="height:clamp(330px,46svh,420px);">
          <img class="hero-bg-img" src="${escHtml(heroAnime.banner || heroAnime.poster)}" alt="${escHtml(heroAnime.title)}">
          <div class="hero-scrim-top"></div>
          <div class="hero-scrim-side"></div>
          <div class="hero-content">
            <div class="hero-eyebrow"><span class="hero-eyebrow-dot"></span><span>WEEKLY SPOTLIGHT · ${DAY_SHORT[todayIdx]}</span></div>
            <h1 class="hero-title">${escHtml(heroAnime.title)}</h1>
            <div class="hero-meta-row">
              ${window.UI.scorePillHtml(heroAnime.score)}
              <span>${escHtml((heroEntry && heroEntry.seasonName) || "Season 1")}</span>
              ${heroAnime.hindiDub ? `<span class="meta-chip pink">Hindi Dub</span>` : ""}
            </div>
            <div class="hero-actions">
              <button type="button" class="btn-pink" data-open-anime-id="${escHtml(heroAnime.id)}">▶ Watch Now</button>
              <button type="button" class="btn-pink-outline" id="weeklyAddShowBtn">+ Add Show</button>
            </div>
          </div>
          <div class="hero-progress-track"><div class="hero-progress-fill" style="width:100%;"></div></div>
        </div>` : ""}

      <section class="section">
        <div class="section-hdr">
          <div class="section-title-wrap"><span class="section-bar"></span><h2 class="section-title">Schedule</h2></div>
          <span class="section-meta">${all.length} scheduled · Asia/Dhaka</span>
        </div>
        <div class="day-card-strip no-scrollbar">
          ${dayCards.map((dc) => `
            <button type="button" class="day-card ${selectedDay === dc.key ? "active" : ""}" data-wk-day="${dc.key}">
              <span class="day-card-top">${dc.top}</span>
              <span class="day-card-mid">${dc.mid}</span>
              <span class="day-card-bot">${dc.bot}</span>
            </button>`).join("")}
        </div>
        <div class="seasonal-count-bar">
          <strong>${filtered.length} ${filtered.length === 1 ? "show" : "shows"}</strong>
          <span class="seasonal-count-right">${totalAvailableEps} aired episodes</span>
        </div>
        <div class="weekly-list">${listHtml}</div>
      </section>

      ${eosHtml}
      ${window.UI.renderExploreAndStudioFooter()}
    `;

    view.querySelectorAll("[data-wk-day]").forEach((btn) => {
      btn.onclick = () => {
        selectedDay = btn.dataset.wkDay;
        render();
      };
    });
    const addBtn = view.querySelector("#weeklyAddShowBtn");
    if (addBtn && window.App) addBtn.onclick = () => window.App.openAddTitle();

    window.Api.hydratePosters(view);
  }

  function getCount() {
    return getScheduledEntries().length;
  }

  window.Store.subscribe((topic) => {
    if ((topic === "weekly" || topic === "watched") && window.Store.state.activeTab === "weekly") {
      render();
    }
  });

  window.Weekly = { render, getCount, getScheduledEntries };
})();
