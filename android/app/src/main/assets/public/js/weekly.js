/* BitAnime Pro v176.1 (Build 257) — Weekly Schedule matching PDF pages 19 & 23 (P33-P37, P43, P66, P70, P73, P74) */
(function () {
  "use strict";

  const { escHtml } = window.Store;
  const DAY_SHORT = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  let selectedDay = "today";

  function getTodayIdx() {
    return new Date().getDay();
  }

  function getScheduledEntries() {
    const removed = new Set(window.Store.state.weeklyRemovedIds || []);
    const seen = new Set();
    const list = [];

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

    (window.Store.state.hindiCatalog || []).forEach((h) => {
      if (h.status !== "RELEASING") return;
      if (removed.has(h.animeId) || seen.has(h.animeId)) return;
      const a = window.Store.findAnime(h.animeId) || window.Store.upsertAnime({ ...h, id: h.animeId, hindiDub: true });
      if (!a) return;
      seen.add(a.id);
      const sIdx = Number(h.seasonIdx) || 0;
      const sObj = (a.seasons && a.seasons[sIdx]) || {};
      const total = Number(h.episodes || sObj.episodes || a.episodes) || 12;
      const latest = Math.min(total, Math.max(1, Number(h.latestEp) || 1));
      list.push({
        anime: a,
        seasonIdx: sIdx,
        seasonName: h.seasonName || sObj.name || "Season 1",
        airDay: Number(h.airDay) || 0,
        totalEps: total,
        latestEp: latest,
        isHindi: true,
        source: "hindi-auto",
      });
    });

    return list;
  }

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

  function plural(n, word) {
    return `${n} ${n === 1 ? word : word + "s"}`;
  }

  function render() {
    const view = document.getElementById("view-weekly");
    if (!view) return;
    const all = getScheduledEntries();
    const todayIdx = getTodayIdx();
    const filterDay = resolveDayFilter(selectedDay);
    const filtered = filterDay < 0 ? all : all.filter((e) => e.airDay === filterDay);

    const heroEntry = all.find((e) => e.airDay === todayIdx && e.anime.banner) || all.find((e) => e.anime.banner) || all[0];
    const heroAnime = heroEntry ? heroEntry.anime : (window.Store.state.heroPool.trending[0] || window.Store.state.catalog[0]);
    const totalAvailableEps = filtered.reduce((sum, e) => sum + Math.max(0, Number(e.latestEp) || 0), 0);

    const yIdx = (todayIdx + 6) % 7;
    const tmrwIdx = (todayIdx + 1) % 7;
    const top4 = [
      { key: "today", top: "TODAY", mid: DAY_SHORT[todayIdx], bot: plural(all.filter((x) => x.airDay === todayIdx).length, "show") },
      { key: "yesterday", top: "YEST", mid: DAY_SHORT[yIdx], bot: plural(all.filter((x) => x.airDay === yIdx).length, "show") },
      { key: "tomorrow", top: "TMRW", mid: DAY_SHORT[tmrwIdx], bot: plural(all.filter((x) => x.airDay === tmrwIdx).length, "show") },
      { key: "all", top: "ALL", mid: String(all.length), bot: "Shows" },
    ];

    const listHtml = filtered.length
      ? filtered.map((entry) => {
          const a = entry.anime;
          const watched = window.Store.getWatched(a.id, entry.seasonIdx).length;
          const nextEp = Math.min(entry.totalEps, watched + 1);
          const poster = (a.seasons && a.seasons[entry.seasonIdx] && a.seasons[entry.seasonIdx].poster) || a.poster || "";
          const myItem = window.Store.getMyListItem(a.id);
          const statusLbl = myItem ? (myItem.status[0].toUpperCase() + myItem.status.slice(1)) : (watched > 0 ? "Watching" : "Unwatched");
          return `
            <article class="weekly-card" data-open-anime-id="${escHtml(a.id)}" data-open-season-idx="${entry.seasonIdx}">
              <div class="weekly-day-col">${DAY_SHORT[entry.airDay]}</div>
              <div class="poster-frame ${poster ? "is-loading" : "is-fallback"}" style="width:58px;">
                ${poster ? `<img src="${escHtml(poster)}" alt="${escHtml(a.title)}" data-title="${escHtml(a.title)}" data-al-id="${a.anilistId || ""}" loading="lazy">` : ""}
              </div>
              <div class="weekly-card-body">
                <h3 class="weekly-card-title">${escHtml(a.title)}</h3>
                <div class="weekly-progress-line">Latest EP ${entry.latestEp} · Next EP ${nextEp}</div>
                <div class="weekly-meta-line">
                  <span>${escHtml(a.format || "TV")}</span>
                  ${window.UI.scorePillHtml(a.score)}
                  <span>${watched}/${entry.totalEps} watched</span>
                </div>
                <span class="weekly-season-pill">${escHtml(entry.seasonName)} · ${entry.totalEps} EP</span>
              </div>
              <div class="weekly-card-side">
                <span class="status-mini-pill ${myItem || watched > 0 ? "active" : ""}">${escHtml(statusLbl)}</span>
                <button type="button" class="card-remove-btn" data-remove-id="${escHtml(a.id)}" data-remove-scope="weekly" aria-label="Remove">×</button>
              </div>
            </article>`;
        }).join("")
      : `<div class="empty-state"><strong>No shows scheduled for this day</strong>Tap "+ Add Show" or add any anime from a poster.</div>`;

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
              <div class="weekly-day-col">END</div>
              <div class="poster-frame ${e.anime.poster ? "is-loading" : "is-fallback"}" style="width:58px;">
                ${e.anime.poster ? `<img src="${escHtml(e.anime.poster)}" alt="${escHtml(e.anime.title)}" loading="lazy">` : ""}
              </div>
              <div class="weekly-card-body">
                <h3 class="weekly-card-title">${escHtml(e.anime.title)}</h3>
                <div class="weekly-progress-line">${e.watched} watched · ${e.remaining} unwatched</div>
                <span class="weekly-season-pill">${escHtml(e.seasonName)} · ${e.total} EP</span>
              </div>
              <div class="weekly-card-side"><span class="status-mini-pill">Partial</span></div>
            </article>`).join("")}
        </div>
      </section>` : "";

    view.innerHTML = `
      ${heroAnime ? `
        <div class="hero-shell" style="height:clamp(330px,46svh,410px);">
          <img class="hero-bg-img" src="${escHtml(heroAnime.banner || heroAnime.poster)}" alt="${escHtml(heroAnime.title)}">
          <div class="hero-scrim-top"></div>
          <div class="hero-scrim-side"></div>
          <div class="hero-content">
            <div class="hero-eyebrow"><span class="hero-eyebrow-dot"></span><span>TODAY · ${DAY_SHORT[todayIdx]}</span></div>
            <h1 class="hero-title">${escHtml(heroAnime.title)}</h1>
            <div class="hero-meta-row">
              ${window.UI.scorePillHtml(heroAnime.score)}
              <span class="hero-meta-pill">${escHtml((heroEntry && heroEntry.seasonName) || "Season 1")} · ${escHtml((heroEntry && heroEntry.totalEps) || 12)} EP</span>
              ${heroAnime.hindiDub ? `<span class="hero-meta-pill">Hindi Dub</span>` : ""}
            </div>
            <div class="hero-actions">
              <button type="button" class="btn-pink" data-open-anime-id="${escHtml(heroAnime.id)}">▶ Watch Now</button>
            </div>
          </div>
          <div class="hero-progress-track"><div class="hero-progress-fill" style="width:100%;"></div></div>
        </div>` : ""}

      <section class="section">
        <div class="section-hdr">
          <div>
            <div class="section-title-wrap"><span class="section-bar"></span><h2 class="section-title">Schedule</h2></div>
            <div class="section-meta" style="padding-left:10px;">${all.length} scheduled · Asia/Dhaka</div>
          </div>
          <button type="button" class="btn-pink" id="weeklyAddShowBtn" style="height:34px;padding:0 13px;font-size:12px;">+ Add Show</button>
        </div>
        <div class="day-grid-4">
          ${top4.map((dc) => `
            <button type="button" class="day-card ${selectedDay === dc.key ? "active" : ""}" data-wk-day="${dc.key}">
              <span class="day-card-top">${dc.top}</span>
              <span class="day-card-mid">${dc.mid}</span>
              <span class="day-card-bot">${dc.bot}</span>
            </button>`).join("")}
        </div>
        <div class="weekday-grid-7">
          ${DAY_SHORT.map((d, i) => `
            <button type="button" class="wk-mini-pill ${selectedDay === String(i) ? "active" : ""}" data-wk-day="${i}">${d[0] + d.slice(1).toLowerCase()}</button>
          `).join("")}
        </div>
        <div class="seasonal-count-bar">
          <strong>${plural(filtered.length, "show")}</strong>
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
