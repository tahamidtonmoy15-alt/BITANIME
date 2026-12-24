/* BitAnime Pro v176.0 (Build 256) — App Orchestrator, Tab Routing, Badges & Modals */
(function () {
  "use strict";

  const { escHtml } = window.Store;

  function updateBadges() {
    if (!window.Store.state.countsReady) return;
    const setBadge = (id, count) => {
      const el = document.getElementById(id);
      if (!el) return;
      const n = Number(count) || 0;
      if (n <= 0) {
        el.classList.add("is-empty");
        el.textContent = "";
      } else {
        // Exact counts everywhere — NEVER "capped-badge" cap, NEVER "0" flash (P61, P62!)
        el.classList.remove("is-empty");
        el.textContent = String(n);
      }
    };
    setBadge("badge-weekly", window.Weekly ? window.Weekly.getCount() : 0);
    setBadge("badge-mylist", (window.Store.state.myList || []).length);
    setBadge("badge-cloud", (window.Store.state.cloudEpisodes || []).length);
  }

  function updateNavHighlight() {
    const cur = window.Store.state.activeTab;
    // Active state derives STRICTLY from current tab route (P67!)
    document.querySelectorAll("#bottomNav .nav-btn[data-tab]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.tab === cur);
    });
  }

  function renderActiveTab() {
    const tab = window.Store.state.activeTab;
    if (tab === "home" && window.Home) window.Home.render();
    else if (tab === "weekly" && window.Weekly) window.Weekly.render();
    else if (tab === "downloads" && window.Downloads) window.Downloads.render();
    else if (tab === "mylist" && window.MyList) window.MyList.render();
    else if (tab === "cloud" && window.Cloud) window.Cloud.render();
  }

  function switchTab(tab) {
    if (!tab) return;
    // Always close overlays (Detail/Trailer) when switching bottom bar tabs (P50!)
    if (window.Detail) window.Detail.close();
    if (window.Trailers) window.Trailers.close();
    if (window.Search) window.Search.close();

    window.Store.state.activeTab = tab;
    document.querySelectorAll(".app-view").forEach((v) => {
      v.classList.toggle("active", v.id === `view-${tab}`);
    });
    updateNavHighlight();
    renderActiveTab();
    window.scrollTo(0, 0);
    updateHeaderScroll();
  }

  function updateHeaderScroll() {
    const hdr = document.getElementById("topHeader");
    if (!hdr) return;
    const isHeroTab = window.Store.state.activeTab === "home" || window.Store.state.activeTab === "weekly";
    hdr.classList.toggle("is-scrolled", !isHeroTab || window.scrollY > 40);
  }

  function openSettings() {
    const modal = document.getElementById("settingsModal");
    const body = document.getElementById("settingsBody");
    if (!modal || !body) return;
    const s = window.Store.state;
    body.innerHTML = `
      <div class="settings-group">
        <div class="settings-row">
          <div>
            <strong style="font-size:14px;">BitAnime Pro</strong>
            <div class="studio-version">BitAnime.pro · v${window.Store.APP_VERSION} (Build ${window.Store.APP_BUILD})</div>
          </div>
          <button type="button" class="pill active" id="setOtaBtn">Check Update</button>
        </div>
      </div>
      <div class="settings-group">
        <div class="settings-row">
          <div>
            <strong>Wi-Fi Only Transfers</strong>
            <div class="card-sub">Pause uploads &amp; offline downloads on mobile data</div>
          </div>
          <button type="button" class="pill ${s.wifiOnly ? "active" : ""}" id="setWifiBtn">${s.wifiOnly ? "ON" : "OFF"}</button>
        </div>
      </div>
      <div class="settings-group">
        <strong style="font-size:13px;">Optional TMDB API Key (4K Backdrops)</strong>
        <input type="text" id="setTmdbInput" class="text-input" value="${escHtml(s.tmdbApiKey)}" placeholder="Enter TMDB v3 API key (optional)">
        <button type="button" class="btn-pink" id="setTmdbSaveBtn">Save Key</button>
      </div>
      <div class="settings-group">
        <div class="settings-row">
          <div>
            <strong>Permanent Cloud Locks</strong>
            <div class="card-sub">${Object.keys(s.cloudOverrides || {}).length} locked episode assignment(s)</div>
          </div>
          <button type="button" class="pill" id="setSyncBackupBtn">Back Up</button>
        </div>
      </div>`;
    modal.classList.remove("hidden");
    body.querySelector("#setOtaBtn").onclick = () => window.Bridge.checkOta();
    body.querySelector("#setWifiBtn").onclick = (e) => {
      window.Store.setWifiOnly(!window.Store.state.wifiOnly);
      e.target.classList.toggle("active", window.Store.state.wifiOnly);
      e.target.textContent = window.Store.state.wifiOnly ? "ON" : "OFF";
    };
    body.querySelector("#setTmdbSaveBtn").onclick = () => {
      window.Store.setTmdbKey(body.querySelector("#setTmdbInput").value);
      window.showToast("TMDB API key saved");
    };
    body.querySelector("#setSyncBackupBtn").onclick = () => window.Bridge.backupUserSync();
  }

  function openNews() {
    const modal = document.getElementById("newsModal");
    const body = document.getElementById("newsBody");
    if (!modal || !body) return;
    const trending = (window.Store.state.trendingOrderIds || []).slice(0, 10).map((id) => window.Store.findAnime(id)).filter(Boolean);
    const upcoming = window.Store.state.catalog.filter((a) => a.status === "NOT_YET_RELEASED" || a.year >= 2027).slice(0, 10);
    body.innerHTML = `
      <div class="section-hdr" style="padding:0 0 10px;"><span class="section-title">Trending Radar</span></div>
      <div class="weekly-list" style="padding:0 0 16px;">
        ${trending.map((a, i) => `
          <div class="weekly-card" data-news-open="${escHtml(a.id)}">
            <div class="poster-frame is-loading" style="width:68px;"><img src="${escHtml(a.poster)}" alt="${escHtml(a.title)}" loading="lazy"></div>
            <div class="weekly-card-body">
              <div class="weekly-card-day-row"><span class="weekly-day-tag">#${i + 1}</span>${window.UI.scorePillHtml(a.score)}</div>
              <h3 class="weekly-card-title">${escHtml(a.title)}</h3>
              <p class="card-sub">${escHtml(a.year || "2026")} · ${escHtml(a.status || "AIRING")}</p>
            </div>
            <div></div>
          </div>`).join("")}
      </div>
      ${upcoming.length ? `
        <div class="section-hdr" style="padding:0 0 10px;"><span class="section-title">Upcoming 2026–2027</span></div>
        <div class="weekly-list" style="padding:0;">
          ${upcoming.map((a) => `
            <div class="weekly-card" data-news-open="${escHtml(a.id)}">
              <div class="poster-frame is-loading" style="width:68px;"><img src="${escHtml(a.poster)}" alt="${escHtml(a.title)}" loading="lazy"></div>
              <div class="weekly-card-body">
                <span class="weekly-day-tag">UPCOMING</span>
                <h3 class="weekly-card-title">${escHtml(a.title)}</h3>
                <p class="card-sub">${escHtml(a.year || "2027")} · ${escHtml(a.format || "TV")}</p>
              </div>
              <div></div>
            </div>`).join("")}
        </div>` : ""}`;
    modal.classList.remove("hidden");
    body.querySelectorAll("[data-news-open]").forEach((el) => {
      el.onclick = () => {
        modal.classList.add("hidden");
        window.Detail.open(el.dataset.newsOpen);
      };
    });
    window.Api.hydratePosters(body);
  }

  function openAddTitle() {
    const modal = document.getElementById("addTitleModal");
    const body = document.getElementById("addTitleBody");
    if (!modal || !body) return;
    body.innerHTML = `
      <div class="settings-group">
        <strong style="font-size:13.5px;">Add Custom Anime / Add to Weekly</strong>
        <input type="text" id="addTitleInput" class="text-input" placeholder="Title (e.g. Solo Leveling Season 2)">
        <input type="number" id="addEpInput" class="text-input" placeholder="Episodes (e.g. 12)" min="1" max="2000">
        <select id="addDaySel" class="seasonal-select" style="height:40px;padding:0 14px;">
          ${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d) => `<option value="${d}">${d}</option>`).join("")}
        </select>
        <button type="button" class="btn-pink" id="addTitleConfirmBtn">Add to My List &amp; Weekly</button>
      </div>`;
    modal.classList.remove("hidden");
    body.querySelector("#addTitleConfirmBtn").onclick = () => {
      const title = body.querySelector("#addTitleInput").value.trim();
      if (!title) return window.showToast("Enter a title first");
      const eps = Number(body.querySelector("#addEpInput").value) || 12;
      const day = body.querySelector("#addDaySel").value;
      const anime = window.Store.upsertAnime({ title, episodes: eps, defaultDay: day, status: "RELEASING", year: 2026 });
      window.Store.setMyListStatus(anime, "watching");
      if (!window.Store.isInWeeklyUser(anime.id)) window.Store.toggleWeeklyUser(anime.id);
      modal.classList.add("hidden");
      window.showToast(`Added "${anime.title}" to My List & Weekly`);
      window.Detail.open(anime);
    };
  }

  function boot() {
    window.Store.init();
    window.UI.wireGlobalDelegation();
    window.Search.init();

    // Wire top header controls
    document.getElementById("brandHomeBtn").onclick = () => switchTab("home");
    document.getElementById("openNewsBtn").onclick = openNews;
    document.getElementById("openSearchBtn").onclick = () => window.Search.open();
    document.getElementById("openSettingsBtn").onclick = openSettings;
    document.getElementById("openAddTitleBtn").onclick = openAddTitle;

    // Wire modal close buttons
    document.getElementById("settingsCloseBtn").onclick = () => document.getElementById("settingsModal").classList.add("hidden");
    document.getElementById("reassignCloseBtn").onclick = () => window.Cloud.closeReassign();
    document.getElementById("newsCloseBtn").onclick = () => document.getElementById("newsModal").classList.add("hidden");
    document.getElementById("addTitleCloseBtn").onclick = () => document.getElementById("addTitleModal").classList.add("hidden");
    document.getElementById("lightboxCloseBtn").onclick = () => document.getElementById("lightboxModal").classList.add("hidden");
    document.getElementById("lightboxModal").onclick = (e) => {
      if (e.target.id === "lightboxModal") e.target.classList.add("hidden");
    };

    // Tap-only Crunchyroll bottom bar navigation (NO horizontal swipe!)
    document.querySelectorAll("#bottomNav .nav-btn[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    window.addEventListener("scroll", updateHeaderScroll, { passive: true });
    window.Store.subscribe(() => updateBadges());

    // Synchronous frame-0 paint (ZERO black screen, ZERO spinner — P1!)
    window.Home.render();
    updateNavHighlight();
    updateBadges();
    updateHeaderScroll();

    // Background live hydration
    setTimeout(() => {
      window.Bridge.syncInitialDriveState();
      window.Api.fetchLiveHomeFeeds();
    }, 300);
  }

  window.App = { switchTab, openSettings, openNews, openAddTitle, updateBadges };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
