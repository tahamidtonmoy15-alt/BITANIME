/* 99-boot.js — Application Shell Bootstrap & Navigation Coordinator */
function openSheet(title, bodyHtml) {
  const backdrop = document.getElementById("sheetModal");
  const card = document.getElementById("sheetCard");
  if (!backdrop || !card) return;
  card.innerHTML =
    '<div class="sheet-head">' +
      '<h3 class="sheet-title">' + escHtml(title) + '</h3>' +
      '<button type="button" class="sheet-close-btn" id="btnSheetCloseX" aria-label="Close">' + SVG_ICONS.close + '</button>' +
    '</div>' +
    '<div class="sheet-body">' + bodyHtml + '</div>';
  backdrop.hidden = false;
  document.body.classList.add("modal-locked");
  const closeBtn = document.getElementById("btnSheetCloseX");
  if (closeBtn) closeBtn.addEventListener("click", closeSheet);
}

function closeSheet() {
  const backdrop = document.getElementById("sheetModal");
  if (backdrop) backdrop.hidden = true;
  const detailOpen = document.getElementById("detailModal") && !document.getElementById("detailModal").hidden;
  const trailerOpen = document.getElementById("trailerModal") && !document.getElementById("trailerModal").hidden;
  if (!detailOpen && !trailerOpen) document.body.classList.remove("modal-locked");
}

function switchTab(tabName) {
  const valid = ["home", "weekly", "download", "mylist", "cloud"];
  const target = valid.indexOf(tabName) >= 0 ? tabName : "home";
  const detailEl = document.getElementById("detailModal");
  if (detailEl && !detailEl.hidden && BA.closeDetail) {
    BA.closeDetail();
  }
  const searchEl = document.getElementById("searchOverlay");
  if (searchEl && !searchEl.hidden && BA.closeSearch) {
    BA.closeSearch(true);
  }
  APP_STATE.activeTab = target;
  document.body.setAttribute("data-tab", target);

  valid.forEach((name) => {
    const sec = document.getElementById("view-" + name);
    if (sec) {
      const on = name === target;
      sec.hidden = !on;
      sec.classList.toggle("is-active", on);
    }
  });

  document.querySelectorAll("#bottomNav .nav-btn").forEach((btn) => {
    const on = btn.getAttribute("data-nav") === target;
    btn.classList.toggle("is-active", on);
    if (on) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  });

  window.scrollTo({ top: 0, behavior: "instant" });
  updateTopBarPin();

  if (target === "home" && BA.refreshHomePosters) BA.refreshHomePosters();
  if (target === "weekly" && BA.renderWeekly) BA.renderWeekly();
  if (target === "download" && BA.renderDownloads) BA.renderDownloads();
  if (target === "mylist" && BA.renderMyList) BA.renderMyList();
  if (target === "cloud" && BA.renderCloud) BA.renderCloud();
  saveState();
}

function updateTopBarPin() {
  const topBar = document.getElementById("appTopBar");
  if (!topBar) return;
  const scrolled = window.scrollY > 22 || APP_STATE.activeTab !== "home";
  topBar.classList.toggle("is-pinned", scrolled);
}

function openSettingsSheet() {
  const s = APP_STATE.settings || {};
  const html =
    '<div class="settings-list">' +
      '<div class="settings-row">' +
        '<div><div class="settings-k">Version</div><div class="settings-v">BitAnime Pro v' + APP_VERSION + ' (Build ' + APP_BUILD + ')</div></div>' +
        '<span class="pill-rose">Release</span>' +
      '</div>' +
      '<label class="settings-row settings-toggle">' +
        '<div><div class="settings-k">Wi-Fi Only Cloud Sync</div><div class="settings-v">Pause Cloud uploads &amp; downloads on mobile data</div></div>' +
        '<input type="checkbox" id="chkWifiOnly"' + (s.wifiOnly ? " checked" : "") + '>' +
      '</label>' +
      '<div class="settings-col">' +
        '<label class="settings-k" for="inpTmdbKey">Optional TMDB Key (User Provided)</label>' +
        '<input id="inpTmdbKey" class="sheet-input" type="text" placeholder="Optional — key-free APIs active by default" value="' + escHtml(s.optionalTmdbKey || "") + '">' +
      '</div>' +
      '<div class="settings-actions">' +
        '<button type="button" id="btnSaveSettings" class="btn-rose-solid">Save Settings</button>' +
        '<button type="button" id="btnResetState" class="btn-outline-rose">Reset Local Cache</button>' +
      '</div>' +
    '</div>';
  openSheet("Settings", html);
  const saveBtn = document.getElementById("btnSaveSettings");
  if (saveBtn) {
    saveBtn.addEventListener("click", () => {
      APP_STATE.settings.wifiOnly = !!(document.getElementById("chkWifiOnly") && document.getElementById("chkWifiOnly").checked);
      APP_STATE.settings.optionalTmdbKey = (document.getElementById("inpTmdbKey") ? document.getElementById("inpTmdbKey").value : "").trim();
      if (NATIVE_BRIDGE.drive && typeof NATIVE_BRIDGE.drive.driveSetWifiOnly === "function") {
        try { NATIVE_BRIDGE.drive.driveSetWifiOnly(APP_STATE.settings.wifiOnly); } catch (_) {}
      }
      saveState();
      closeSheet();
      showToast("Settings saved");
    });
  }
  const resetBtn = document.getElementById("btnResetState");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      try { sessionStorage.clear(); } catch (_) {}
      showToast("Runtime cache refreshed");
      closeSheet();
    });
  }
}

function openNewsSheet() {
  const items = (BA.getNewsItems ? BA.getNewsItems() : [
    { tag: "2026–2027", title: "BitAnime Pro v180.0 Ready", body: "Key-free AniList, Jikan, AniZip & Kitsu schedules active with 2026 and 2027 seasonal lineups." },
    { tag: "BLEACH 2026", title: "Bleach TYBW Part 4 — The Calamity", body: "Locked to AniList 185874 / MAL 60636 (10 Episodes, Finished) across Cloud syncs." },
    { tag: "HINDI DUB", title: "Weekly Hindi Dub Schedule Active", body: "Asia/Dhaka weekly release times synced across Home, Seasonal, and Weekly tabs." }
  ]);
  const html = '<div class="news-list">' + items.map((it) =>
    '<div class="news-item" data-news-id="' + escHtml(it.animeId || "") + '">' +
      '<span class="pill-rose">' + escHtml(it.tag || "UPDATE") + '</span>' +
      '<div class="news-item-title">' + escHtml(it.title) + '</div>' +
      '<div class="news-item-body">' + escHtml(it.body) + '</div>' +
    '</div>'
  ).join("") + '</div>';
  openSheet("BitAnime News & Schedule Updates", html);
  document.querySelectorAll("#sheetCard .news-item[data-news-id]").forEach((row) => {
    const id = row.getAttribute("data-news-id");
    if (id) {
      row.addEventListener("click", () => {
        closeSheet();
        if (BA.openDetail) BA.openDetail(id);
      });
    }
  });
}

function openAddTitleSheet() {
  const html =
    '<div class="add-title-wrap">' +
      '<p class="settings-v">Search and add any anime from the live key-free AniList catalog into your library, My List, or Weekly schedule.</p>' +
      '<button type="button" id="btnAddOpenSearch" class="btn-rose-solid">Open Live Anime Search</button>' +
    '</div>';
  openSheet("Add Anime Title", html);
  const btn = document.getElementById("btnAddOpenSearch");
  if (btn) {
    btn.addEventListener("click", () => {
      closeSheet();
      if (BA.openSearch) BA.openSearch();
    });
  }
}

function bootApp() {
  NATIVE_BRIDGE.loadPermanentCloudLocks();
  updateNavBadges();

  // Bottom bar: tap-only, zero horizontal swipe between tabs
  document.querySelectorAll("#bottomNav .nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      NATIVE_BRIDGE.haptic("light");
      switchTab(btn.getAttribute("data-nav"));
    });
  });

  const brandBtn = document.getElementById("brandHomeBtn");
  if (brandBtn) brandBtn.addEventListener("click", () => switchTab("home"));

  const newsBtn = document.getElementById("topNewsPill");
  if (newsBtn) newsBtn.addEventListener("click", openNewsSheet);

  const bannerBtn = document.getElementById("topLaunchBanner");
  if (bannerBtn) bannerBtn.addEventListener("click", openNewsSheet);

  const addBtn = document.getElementById("btnTopAdd");
  if (addBtn) addBtn.addEventListener("click", openAddTitleSheet);

  const settingsBtn = document.getElementById("btnTopSettings");
  if (settingsBtn) settingsBtn.addEventListener("click", openSettingsSheet);

  const searchBtn = document.getElementById("btnTopSearch");
  if (searchBtn) searchBtn.addEventListener("click", () => {
    if (BA.openSearch) BA.openSearch();
  });

  const sheetModal = document.getElementById("sheetModal");
  if (sheetModal) {
    sheetModal.addEventListener("click", (e) => {
      if (e.target === sheetModal) closeSheet();
    });
  }

  const lbClose = document.getElementById("btnLightboxClose");
  const lbModal = document.getElementById("lightboxModal");
  if (lbClose && lbModal) {
    lbClose.addEventListener("click", () => { lbModal.hidden = true; });
    lbModal.addEventListener("click", (e) => { if (e.target === lbModal) lbModal.hidden = true; });
  }

  window.addEventListener("scroll", updateTopBarPin, { passive: true });

  if (BA.initCatalog) BA.initCatalog();
  if (BA.initHero) BA.initHero();
  if (BA.initHome) BA.initHome();
  if (BA.initDetail) BA.initDetail();
  if (BA.initPlayer) BA.initPlayer();
  if (BA.initViews) BA.initViews();
  if (BA.initTrailersAndModals) BA.initTrailersAndModals();
  if (BA.initCloud) BA.initCloud();

  switchTab("home");
}

BA.openSheet = openSheet;
BA.closeSheet = closeSheet;
BA.switchTab = switchTab;

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootApp);
} else {
  bootApp();
}
