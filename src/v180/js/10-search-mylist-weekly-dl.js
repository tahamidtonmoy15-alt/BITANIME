/* 10-search-mylist-weekly-dl.js — Search (Two x Buttons), My List, Weekly (User-Selected Only) & Downloads */
const VIEWS_UI = {
  searchOriginTab: "home",
  searchDebounce: null,
  myListTab: "All",
  myListSort: "curated",
  myListGenre: "All",
  weeklyMode: "mine", // "mine" | "hindi" | "eos"
  weeklyDay: "ALL"
};

/* ---------- SEARCH ---------- */
function openSearch() {
  const overlay = document.getElementById("searchOverlay");
  const input = document.getElementById("searchInput");
  const smallX = document.getElementById("btnSearchClearSmallX");
  if (!overlay) return;
  VIEWS_UI.searchOriginTab = APP_STATE.activeTab || "home";
  document.body.classList.add("search-open");
  overlay.hidden = false;
  if (input) {
    // NEVER auto-focus on open (PDF §7 p.8: keyboard opens ONLY when user taps input!)
    input.blur();
    if (smallX) smallX.hidden = !input.value;
  }
  renderSearchQuickChips();
  renderSearchResults(input ? input.value : "");
}

function closeSearch(silent) {
  const overlay = document.getElementById("searchOverlay");
  if (!overlay || overlay.hidden) return;
  overlay.hidden = true;
  document.body.classList.remove("search-open");
  if (!silent && VIEWS_UI.searchOriginTab && VIEWS_UI.searchOriginTab !== APP_STATE.activeTab) {
    if (BA.switchTab) BA.switchTab(VIEWS_UI.searchOriginTab);
  }
}

function renderSearchQuickChips() {
  const box = document.getElementById("searchQuickChips");
  if (!box) return;
  const picks = ["Solo Leveling", "Frieren", "Jujutsu Kaisen", "Bleach", "Totoro", "Naruto", "Hindi Dub"];
  box.innerHTML = picks.map((p) =>
    '<button type="button" class="pill-btn" data-search-chip="' + escHtml(p) + '">' + escHtml(p) + '</button>'
  ).join("");
}

function renderSearchResults(queryText, extraRemote) {
  const root = document.getElementById("searchResultsRoot");
  if (!root) return;
  const q = String(queryText || "").trim();
  const qLow = q.toLowerCase();
  const all = getCatalog();
  let matches;
  if (!q) {
    matches = all.slice().sort((a, b) => (b.trending - a.trending) || (b.popularity - a.popularity)).slice(0, 14);
  } else if (qLow === "hindi" || qLow === "hindi dub") {
    matches = all.filter((a) => a.hindiDub);
  } else {
    matches = all.filter((a) =>
      a.title.toLowerCase().includes(qLow) ||
      (a.romaji && a.romaji.toLowerCase().includes(qLow)) ||
      (a.nativeTitle && a.nativeTitle.includes(q)) ||
      (a.aliases || []).some((al) => al.toLowerCase().includes(qLow)) ||
      (a.genres || []).some((g) => g.toLowerCase().includes(qLow))
    );
  }
  if (Array.isArray(extraRemote) && extraRemote.length) {
    const seen = new Set(matches.map((x) => x.id));
    extraRemote.forEach((r) => { if (!seen.has(r.id)) matches.push(r); });
  }

  if (!matches.length) {
    root.innerHTML = '<div class="empty-state-box"><div class="empty-state-title">No titles matched "' + escHtml(q) + '"</div><div class="empty-state-sub">Try another title, Japanese name, or genre.</div></div>';
    return;
  }

  root.innerHTML = matches.slice(0, 30).map((a) => {
    const season = getActiveSeasonForAnime(a);
    const meta = [a.year, (a.genres && a.genres[0]) || a.format, getSeasonEpisodeCount(season) + " EP", a.hindiDub ? "Hindi Dub" : ""].filter(Boolean).join(" · ");
    return (
      '<div class="search-row" data-search-anime="' + escHtml(a.id) + '" role="button" tabindex="0">' +
        '<img class="search-row-img" loading="lazy" src="' + escHtml(getDisplayPosterForAnime(a)) + '" alt="' + escHtml(a.title) + '">' +
        '<div class="search-row-info">' +
          '<div class="search-row-title">' + escHtml(a.title) + '</div>' +
          '<div class="search-row-meta">' + escHtml(meta) + ' · &#9733; ' + Number(a.score || 8.0).toFixed(1) + '</div>' +
        '</div>' +
      '</div>'
    );
  }).join("");
}

/* ---------- MY LIST ---------- */
function renderMyList() {
  const root = document.getElementById("mylistRoot");
  if (!root) return;
  const entries = Object.keys(APP_STATE.myList || {})
    .map((id) => ({ anime: getAnimeById(id), meta: APP_STATE.myList[id] }))
    .filter((x) => x.anime);

  const countAll = entries.length;
  const countW = entries.filter((x) => x.meta.status === "Watching").length;
  const countC = entries.filter((x) => x.meta.status === "Completed").length;
  const countP = entries.filter((x) => x.meta.status === "Plan to Watch").length;

  let filtered = entries.slice();
  if (VIEWS_UI.myListTab !== "All") {
    filtered = filtered.filter((x) => x.meta.status === VIEWS_UI.myListTab);
  }
  if (VIEWS_UI.myListGenre === "Hindi Dub") {
    filtered = filtered.filter((x) => x.anime.hindiDub);
  } else if (VIEWS_UI.myListGenre !== "All") {
    const gl = VIEWS_UI.myListGenre.toLowerCase();
    filtered = filtered.filter((x) => (x.anime.genres || []).some((g) => g.toLowerCase() === gl));
  }

  if (VIEWS_UI.myListSort === "score") filtered.sort((a, b) => b.anime.score - a.anime.score);
  else if (VIEWS_UI.myListSort === "year") filtered.sort((a, b) => b.anime.year - a.anime.year);
  else if (VIEWS_UI.myListSort === "title") filtered.sort((a, b) => a.anime.title.localeCompare(b.anime.title));
  else filtered.sort((a, b) => (b.meta.addedAt || 0) - (a.meta.addedAt || 0));

  const genres = ["All", "Action", "Adventure", "Comedy", "Fantasy", "Romance", "Hindi Dub"];

  root.innerHTML =
    '<div class="view-head-row">' +
      '<h1 class="view-heading">My List</h1>' +
      '<span class="view-sub-count" id="myListTotalCount">' + countAll + ' titles</span>' +
    '</div>' +
    '<div class="mylist-tabs">' +
      [
        { k: "All", l: "All (" + countAll + ")" },
        { k: "Watching", l: "Watching (" + countW + ")" },
        { k: "Completed", l: "Completed (" + countC + ")" },
        { k: "Plan to Watch", l: "Plan to Watch (" + countP + ")" }
      ].map((t) =>
        '<button type="button" class="pill-btn' + (VIEWS_UI.myListTab === t.k ? " is-active" : "") + '" data-ml-tab="' + escHtml(t.k) + '">' + escHtml(t.l) + '</button>'
      ).join("") +
    '</div>' +
    '<div class="mylist-sort-row">' +
      '<select id="selMyListSort" class="pill-select" aria-label="Sort My List">' +
        '<option value="curated"' + (VIEWS_UI.myListSort === "curated" ? " selected" : "") + '>Sort: Curated</option>' +
        '<option value="score"' + (VIEWS_UI.myListSort === "score" ? " selected" : "") + '>Sort: Score</option>' +
        '<option value="year"' + (VIEWS_UI.myListSort === "year" ? " selected" : "") + '>Sort: Year</option>' +
        '<option value="title"' + (VIEWS_UI.myListSort === "title" ? " selected" : "") + '>Sort: Title</option>' +
      '</select>' +
      '<button type="button" class="pill-btn" id="btnMyListAddTitle">+ Add Anime</button>' +
    '</div>' +
    '<div class="mylist-tabs">' +
      genres.map((g) =>
        '<button type="button" class="pill-btn' + (VIEWS_UI.myListGenre === g ? " is-active" : "") + '" data-ml-genre="' + escHtml(g) + '">' + escHtml(g) + '</button>'
      ).join("") +
    '</div>' +
    (filtered.length
      ? '<div class="mylist-grid">' +
          filtered.map(({ anime, meta }) => {
            const sIdx = getSelectedSeasonIndex(anime.id);
            const season = getActiveSeasonForAnime(anime);
            const epMax = getSeasonEpisodeCount(season);
            const wCount = Array.from(getWatchedSet(anime.id, sIdx)).filter((n) => n >= 1 && n <= epMax).length;
            const shortStatus = meta.status === "Plan to Watch" ? "Plan" : meta.status;
            return (
              '<article class="mylist-card" data-ml-anime="' + escHtml(anime.id) + '" role="button" tabindex="0">' +
                '<div class="mylist-poster-wrap">' +
                  '<img loading="lazy" src="' + escHtml(getDisplayPosterForAnime(anime)) + '" alt="' + escHtml(anime.title) + '">' +
                  '<span class="mylist-status-pill">' + escHtml(shortStatus) + '</span>' +
                  '<button type="button" class="mylist-remove-x" data-ml-remove="' + escHtml(anime.id) + '" aria-label="Remove from My List">' + SVG_ICONS.close + '</button>' +
                  '<div class="mylist-bottom-bar">' +
                    '<span>' + escHtml(season ? season.shortBadge : "S1") + ' · &#9733; ' + Number(anime.score || 8.0).toFixed(1) + '</span>' +
                    '<span>' + wCount + '/' + epMax + '</span>' +
                  '</div>' +
                '</div>' +
                '<div class="poster-title">' + escHtml(anime.title) + '</div>' +
                '<div class="poster-sub">' + escHtml(meta.status + (anime.genres[0] ? " · " + anime.genres[0] : "")) + '</div>' +
              '</article>'
            );
          }).join("") +
        '</div>'
      : '<div class="empty-state-box">' +
          '<div class="empty-state-title">Your My List is empty</div>' +
          '<div class="empty-state-sub">Open any anime poster and tap Watching, Completed, or Plan to Watch to save it here.</div>' +
          '<button type="button" class="btn-rose-solid" id="btnMyListBrowseHome">Browse Catalog</button>' +
        '</div>');

  updateNavBadges();
}

/* ---------- WEEKLY (ONLY USER-SELECTED + HINDI DUBS + END OF SEASON) ---------- */
function getEndOfSeasonItems() {
  const out = [];
  getCatalog().forEach((anime) => {
    const seasons = getWatchOrderForAnime(anime);
    seasons.forEach((s, idx) => {
      if (s.isUpcoming || s.status !== "FINISHED") return;
      const total = getSeasonEpisodeCount(s);
      if (total <= 1) return;
      const wSet = getWatchedSet(anime.id, idx);
      const watched = Array.from(wSet).filter((n) => n >= 1 && n <= total).length;
      // STRICT PDF §7 rule: ONLY partially-watched finished seasons (never 0% unwatched, NEVER 100% fully watched!)
      if (watched > 0 && watched < total) {
        out.push({ anime, season: s, seasonIdx: idx, watched, unwatched: total - watched, total });
      }
    });
  });
  return out;
}

function openWeeklyManageSheet() {
  const all = getCatalog().slice(0, 60);
  const html =
    '<input id="weeklyManageSearch" class="sheet-input" type="text" placeholder="Filter anime to schedule...">' +
    '<div id="weeklyManageList" style="margin-top:10px;display:flex;flex-direction:column;gap:8px;max-height:52vh;overflow-y:auto">' +
      all.map((a) => {
        const cur = APP_STATE.weeklySelected[a.id];
        const curDay = cur ? cur.day : "Off";
        return (
          '<div class="settings-row" data-wm-title="' + escHtml(a.title.toLowerCase()) + '">' +
            '<div style="min-width:0;flex:1"><div class="settings-k" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + escHtml(a.title) + '</div><div class="settings-v">' + a.year + '</div></div>' +
            '<select class="pill-select" data-wm-select="' + escHtml(a.id) + '">' +
              ['Off'].concat(WEEKDAYS).map((d) => '<option value="' + d + '"' + (curDay === d ? " selected" : "") + '>' + d + '</option>').join("") +
            '</select>' +
          '</div>'
        );
      }).join("") +
    '</div>';
  openSheet("Manage My Weekly Schedule", html);
  const inp = document.getElementById("weeklyManageSearch");
  if (inp) {
    inp.addEventListener("input", () => {
      const q = inp.value.trim().toLowerCase();
      document.querySelectorAll("#weeklyManageList [data-wm-title]").forEach((row) => {
        row.hidden = q && !row.getAttribute("data-wm-title").includes(q);
      });
    });
  }
  document.querySelectorAll("#weeklyManageList [data-wm-select]").forEach((sel) => {
    sel.addEventListener("change", () => {
      const aid = sel.getAttribute("data-wm-select");
      setWeeklyEntry(aid, sel.value);
      renderWeekly();
    });
  });
}

function renderWeekly() {
  const root = document.getElementById("weeklyRoot");
  if (!root) return;
  const userIds = Object.keys(APP_STATE.weeklySelected || {});
  const userItems = userIds
    .map((id) => ({ anime: getAnimeById(id), cfg: APP_STATE.weeklySelected[id] }))
    .filter((x) => x.anime && x.cfg && x.cfg.day);
  const hindiActive = getHindiStats().activeList;
  const eosItems = getEndOfSeasonItems();

  let bodyHtml = "";
  if (VIEWS_UI.weeklyMode === "mine") {
    const filtered = VIEWS_UI.weeklyDay === "ALL"
      ? userItems
      : userItems.filter((x) => x.cfg.day === VIEWS_UI.weeklyDay);

    bodyHtml =
      '<div class="weekly-day-strip">' +
        '<button type="button" class="weekly-day-pill' + (VIEWS_UI.weeklyDay === "ALL" ? " is-active" : "") + '" data-wk-day="ALL">ALL<br>' + userItems.length + '</button>' +
        WEEKDAYS.map((d) => {
          const c = userItems.filter((x) => x.cfg.day === d).length;
          return '<button type="button" class="weekly-day-pill' + (VIEWS_UI.weeklyDay === d ? " is-active" : "") + '" data-wk-day="' + d + '">' + d.slice(0, 3).toUpperCase() + '<br>' + c + '</button>';
        }).join("") +
      '</div>' +
      (filtered.length
        ? filtered.map(({ anime, cfg }) => {
            const sIdx = typeof cfg.seasonIdx === "number" ? cfg.seasonIdx : getSelectedSeasonIndex(anime.id);
            const season = (getWatchOrderForAnime(anime)[sIdx]) || getActiveSeasonForAnime(anime);
            const total = getSeasonEpisodeCount(season);
            const watched = Array.from(getWatchedSet(anime.id, sIdx)).filter((n) => n >= 1 && n <= total).length;
            return (
              '<div class="weekly-row" data-wk-anime="' + escHtml(anime.id) + '">' +
                '<span class="weekly-day-tag">' + escHtml(cfg.day.slice(0, 3)) + '</span>' +
                '<img class="weekly-row-img" loading="lazy" src="' + escHtml(getDisplayPosterForAnime(anime)) + '" alt="' + escHtml(anime.title) + '">' +
                '<div class="weekly-row-main">' +
                  '<div class="search-row-title">' + escHtml(anime.title) + '</div>' +
                  '<div class="search-row-meta">' + escHtml((season ? season.shortBadge : "S1") + " · " + watched + "/" + total + " watched · " + cfg.day) + '</div>' +
                '</div>' +
                '<button type="button" class="weekly-row-x" data-wk-remove="' + escHtml(anime.id) + '" aria-label="Remove from Weekly">' + SVG_ICONS.close + '</button>' +
              '</div>'
            );
          }).join("")
        : '<div class="empty-state-box">' +
            '<div class="empty-state-title">Your personal Weekly schedule is empty</div>' +
            '<div class="empty-state-sub">Only anime you explicitly select appear here. Tap + Add Show or Manage on any anime Detail page.</div>' +
            '<button type="button" class="btn-rose-solid" id="btnWeeklyAddEmpty">+ Add Show</button>' +
          '</div>');
  } else if (VIEWS_UI.weeklyMode === "hindi") {
    const filtered = VIEWS_UI.weeklyDay === "ALL"
      ? hindiActive
      : hindiActive.filter((a) => a.airDay === VIEWS_UI.weeklyDay);
    bodyHtml =
      '<div class="weekly-day-strip">' +
        '<button type="button" class="weekly-day-pill' + (VIEWS_UI.weeklyDay === "ALL" ? " is-active" : "") + '" data-wk-day="ALL">ALL<br>' + hindiActive.length + '</button>' +
        WEEKDAYS.map((d) => {
          const c = hindiActive.filter((a) => a.airDay === d).length;
          return '<button type="button" class="weekly-day-pill' + (VIEWS_UI.weeklyDay === d ? " is-active" : "") + '" data-wk-day="' + d + '">' + d.slice(0, 3).toUpperCase() + '<br>' + c + '</button>';
        }).join("") +
      '</div>' +
      filtered.map((anime) =>
        '<div class="weekly-row" data-wk-anime="' + escHtml(anime.id) + '">' +
          '<span class="weekly-day-tag">' + escHtml((anime.airDay || "Sat").slice(0, 3)) + '</span>' +
          '<img class="weekly-row-img" loading="lazy" src="' + escHtml(getDisplayPosterForAnime(anime)) + '" alt="' + escHtml(anime.title) + '">' +
          '<div class="weekly-row-main">' +
            '<div class="search-row-title">' + escHtml(anime.title) + '</div>' +
            '<div class="search-row-meta">Hindi Dub · 1 EP / week · ' + escHtml(anime.airDay) + ' (Asia/Dhaka)</div>' +
          '</div>' +
        '</div>'
      ).join("");
  } else {
    bodyHtml = eosItems.length
      ? eosItems.map((it) =>
          '<div class="weekly-row" data-wk-anime="' + escHtml(it.anime.id) + '" data-wk-sidx="' + it.seasonIdx + '">' +
            '<span class="weekly-day-tag">' + escHtml(it.season.shortBadge) + '</span>' +
            '<img class="weekly-row-img" loading="lazy" src="' + escHtml(it.season.poster) + '" alt="' + escHtml(it.anime.title) + '">' +
            '<div class="weekly-row-main">' +
              '<div class="search-row-title">' + escHtml(it.anime.title + " · " + it.season.label) + '</div>' +
              '<div class="search-row-meta">' + it.watched + ' watched · ' + it.unwatched + ' unwatched</div>' +
            '</div>' +
          '</div>'
        ).join("")
      : '<div class="empty-state-box"><div class="empty-state-title">No partially-watched finished seasons</div><div class="empty-state-sub">Finished seasons you started (not yet 100% completed) appear here with watched &amp; unwatched counts.</div></div>';
  }

  root.innerHTML =
    '<div class="view-head-row">' +
      '<div><h1 class="view-heading">Schedule</h1><div class="view-sub-count">Asia/Dhaka · UTC+6</div></div>' +
      '<div style="display:flex;gap:6px">' +
        '<button type="button" class="pill-btn is-active" id="btnWeeklyAddShow">+ Add Show</button>' +
        '<button type="button" class="pill-btn" id="btnWeeklyManage">Manage</button>' +
      '</div>' +
    '</div>' +
    '<div class="weekly-mode-pills">' +
      '<button type="button" class="pill-btn' + (VIEWS_UI.weeklyMode === "mine" ? " is-active" : "") + '" data-wk-mode="mine">My Weekly (' + userItems.length + ')</button>' +
      '<button type="button" class="pill-btn' + (VIEWS_UI.weeklyMode === "hindi" ? " is-active" : "") + '" data-wk-mode="hindi">Hindi Dubs (' + hindiActive.length + ')</button>' +
      '<button type="button" class="pill-btn' + (VIEWS_UI.weeklyMode === "eos" ? " is-active" : "") + '" data-wk-mode="eos">End of Season (' + eosItems.length + ')</button>' +
    '</div>' +
    bodyHtml;

  updateNavBadges();
}

/* ---------- DOWNLOADS ---------- */
function renderDownloads() {
  const root = document.getElementById("downloadRoot");
  if (!root) return;
  const list = APP_STATE.downloads || [];
  root.innerHTML =
    '<div class="view-head-row">' +
      '<div><h1 class="view-heading">Downloads</h1><div class="view-sub-count">' + list.length + ' offline episodes</div></div>' +
      (list.length ? '<button type="button" class="pill-btn" id="btnDlClearAll">Clear All</button>' : "") +
    '</div>' +
    (list.length
      ? list.map((d) => {
          const anime = getAnimeById(d.animeId);
          const watched = anime && getWatchedSet(anime.id, d.seasonIdx || 0).has(Number(d.epNum));
          const pct = clamp(Number(d.progress) || (d.status === "completed" ? 100 : 0), 0, 100);
          return (
            '<div class="weekly-row" data-dl-play="' + escHtml(d.id) + '">' +
              '<img class="weekly-row-img" loading="lazy" src="' + escHtml(anime ? getDisplayPosterForAnime(anime) : "./icon.png") + '" alt="">' +
              '<div class="weekly-row-main">' +
                '<div class="search-row-title">' + escHtml(d.title || (anime ? anime.title : "Offline Episode")) + '</div>' +
                '<div class="search-row-meta">S' + ((Number(d.seasonIdx) || 0) + 1) + ' · EP ' + String(d.epNum || 1).padStart(2, "0") +
                  (watched ? " · Watched" : "") + (d.speedText ? " · " + d.speedText : "") + ' · ' + pct + '%</div>' +
                (pct < 100 ? '<div class="dl-progress-bar"><div class="dl-progress-fill" style="width:' + pct + '%"></div></div>' : "") +
              '</div>' +
              '<button type="button" class="weekly-row-x" data-dl-del="' + escHtml(d.id) + '" aria-label="Delete download">' + SVG_ICONS.close + '</button>' +
            '</div>'
          );
        }).join("")
      : '<div class="empty-state-box">' +
          '<div class="empty-state-title">No offline episodes downloaded yet</div>' +
          '<div class="empty-state-sub">Download episodes from BitAnime Cloud to watch completely offline with native ExoPlayer.</div>' +
          '<button type="button" class="btn-rose-solid" id="btnDlOpenCloud">Open Cloud Vault</button>' +
        '</div>');
}

function initViews() {
  // Search controls — BIG x = BACK, SMALL x = clear text ONLY
  const bigX = document.getElementById("btnSearchBackBigX");
  const smallX = document.getElementById("btnSearchClearSmallX");
  const input = document.getElementById("searchInput");
  const chips = document.getElementById("searchQuickChips");
  const results = document.getElementById("searchResultsRoot");

  if (bigX) bigX.addEventListener("click", () => closeSearch(false));
  if (smallX && input) {
    smallX.addEventListener("click", () => {
      input.value = "";
      smallX.hidden = true;
      renderSearchResults("");
    });
  }
  if (input) {
    input.addEventListener("input", () => {
      if (smallX) smallX.hidden = !input.value;
      const val = input.value;
      renderSearchResults(val);
      if (VIEWS_UI.searchDebounce) clearTimeout(VIEWS_UI.searchDebounce);
      if (val.trim().length >= 2) {
        VIEWS_UI.searchDebounce = setTimeout(async () => {
          const remote = await BA.api.searchLiveAniList(val);
          if (input.value === val) renderSearchResults(val, remote);
        }, 380);
      }
    });
  }
  if (chips && input) {
    chips.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-search-chip]");
      if (!btn) return;
      input.value = btn.getAttribute("data-search-chip");
      if (smallX) smallX.hidden = false;
      renderSearchResults(input.value);
    });
  }
  if (results) {
    results.addEventListener("click", (e) => {
      const row = e.target.closest("[data-search-anime]");
      if (!row) return;
      const id = row.getAttribute("data-search-anime");
      if (id && BA.openDetail) BA.openDetail(id);
    });
  }

  // Delegated My List events
  const mlRoot = document.getElementById("mylistRoot");
  if (mlRoot) {
    mlRoot.addEventListener("click", (e) => {
      const rm = e.target.closest("[data-ml-remove]");
      if (rm) {
        e.stopPropagation();
        e.preventDefault();
        removeFromMyList(rm.getAttribute("data-ml-remove"));
        renderMyList();
        showToast("Removed from My List");
        return;
      }
      const tab = e.target.closest("[data-ml-tab]");
      if (tab) { VIEWS_UI.myListTab = tab.getAttribute("data-ml-tab"); renderMyList(); return; }
      const gen = e.target.closest("[data-ml-genre]");
      if (gen) { VIEWS_UI.myListGenre = gen.getAttribute("data-ml-genre"); renderMyList(); return; }
      if (e.target.closest("#btnMyListAddTitle")) { openSearch(); return; }
      if (e.target.closest("#btnMyListBrowseHome")) { switchTab("home"); return; }
      const card = e.target.closest("[data-ml-anime]");
      if (card && BA.openDetail) BA.openDetail(card.getAttribute("data-ml-anime"));
    });
    mlRoot.addEventListener("change", (e) => {
      if (e.target && e.target.id === "selMyListSort") {
        VIEWS_UI.myListSort = e.target.value;
        renderMyList();
      }
    });
  }

  // Delegated Weekly events
  const wkRoot = document.getElementById("weeklyRoot");
  if (wkRoot) {
    wkRoot.addEventListener("click", (e) => {
      const rm = e.target.closest("[data-wk-remove]");
      if (rm) {
        e.stopPropagation();
        e.preventDefault();
        setWeeklyEntry(rm.getAttribute("data-wk-remove"), "Off");
        renderWeekly();
        showToast("Removed from Weekly");
        return;
      }
      const modeBtn = e.target.closest("[data-wk-mode]");
      if (modeBtn) { VIEWS_UI.weeklyMode = modeBtn.getAttribute("data-wk-mode"); VIEWS_UI.weeklyDay = "ALL"; renderWeekly(); return; }
      const dayBtn = e.target.closest("[data-wk-day]");
      if (dayBtn) { VIEWS_UI.weeklyDay = dayBtn.getAttribute("data-wk-day"); renderWeekly(); return; }
      if (e.target.closest("#btnWeeklyAddShow") || e.target.closest("#btnWeeklyManage") || e.target.closest("#btnWeeklyAddEmpty")) {
        openWeeklyManageSheet();
        return;
      }
      const row = e.target.closest("[data-wk-anime]");
      if (row && BA.openDetail) {
        const sAttr = row.getAttribute("data-wk-sidx");
        BA.openDetail(row.getAttribute("data-wk-anime"), sAttr !== null ? { seasonIdx: Number(sAttr) } : undefined);
      }
    });
  }

  // Delegated Downloads events
  const dlRoot = document.getElementById("downloadRoot");
  if (dlRoot) {
    dlRoot.addEventListener("click", (e) => {
      const del = e.target.closest("[data-dl-del]");
      if (del) {
        e.stopPropagation();
        const id = del.getAttribute("data-dl-del");
        const rec = (APP_STATE.downloads || []).find((x) => x.id === id);
        if (rec && rec.localPath && NATIVE_BRIDGE.drive && typeof NATIVE_BRIDGE.drive.deleteLocalVaultFile === "function") {
          try { NATIVE_BRIDGE.drive.deleteLocalVaultFile(rec.localPath); } catch (_) {}
        }
        APP_STATE.downloads = (APP_STATE.downloads || []).filter((x) => x.id !== id);
        saveState();
        renderDownloads();
        showToast("Download deleted");
        return;
      }
      if (e.target.closest("#btnDlClearAll")) {
        if (NATIVE_BRIDGE.drive && typeof NATIVE_BRIDGE.drive.clearAllNativeVaultVideos === "function") {
          try { NATIVE_BRIDGE.drive.clearAllNativeVaultVideos(); } catch (_) {}
        }
        APP_STATE.downloads = [];
        saveState();
        renderDownloads();
        showToast("All offline downloads cleared");
        return;
      }
      if (e.target.closest("#btnDlOpenCloud")) { switchTab("cloud"); return; }
      const row = e.target.closest("[data-dl-play]");
      if (row) {
        const rec = (APP_STATE.downloads || []).find((x) => x.id === row.getAttribute("data-dl-play"));
        if (rec && BA.openDetail) {
          BA.openDetail(rec.animeId, { seasonIdx: rec.seasonIdx || 0, autoPlayEpisode: rec.epNum || 1 });
        }
      }
    });
  }
}

BA.initViews = initViews;
BA.openSearch = openSearch;
BA.closeSearch = closeSearch;
BA.renderMyList = renderMyList;
BA.renderWeekly = renderWeekly;
BA.renderDownloads = renderDownloads;
BA.onDriveDownloadProgress = function (p) {
  if (!p || !p.driveFileId) return;
  let item = (APP_STATE.downloads || []).find((d) => d.driveFileId === p.driveFileId);
  if (!item) {
    item = { id: "dl_" + p.driveFileId, driveFileId: p.driveFileId, animeId: p.animeId || "", seasonIdx: p.seasonIdx || 0, epNum: p.epNum || 1, title: p.animeTitle || "Episode", progress: 0, status: "downloading" };
    APP_STATE.downloads.push(item);
  }
  item.progress = Number(p.percent) || 0;
  item.speedText = p.speedText || "";
  saveState();
  if (APP_STATE.activeTab === "download") renderDownloads();
};
BA.onDriveOfflineReady = function (rec) {
  if (!rec) return;
  let item = (APP_STATE.downloads || []).find((d) => d.driveFileId === rec.driveFileId);
  if (!item) {
    item = { id: "dl_" + (rec.driveFileId || Date.now()), driveFileId: rec.driveFileId || "", animeId: rec.animeId || "", seasonIdx: rec.seasonIdx || 0, epNum: rec.epNum || 1, title: rec.animeTitle || "Episode" };
    APP_STATE.downloads.push(item);
  }
  item.localPath = rec.localPath || "";
  item.progress = 100;
  item.status = "completed";
  saveState();
  if (APP_STATE.activeTab === "download") renderDownloads();
  showToast("Saved offline: " + item.title);
};
