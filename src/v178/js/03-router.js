// BitAnime Pro v178.0 (Build 260) — Tap-Only Router, Overlay Stack & Universal Back/X Contract
(function initRouter() {
  const BA = (window.__BA178 = window.__BA178 || {});
  const cfg = BA.config;
  const store = BA.state;

  const TAB_TO_VIEW_ID = Object.freeze({
    HOME: "view-home",
    WEEKLY: "view-weekly",
    DOWNLOADS: "view-downloads",
    MYLIST: "view-mylist",
    CLOUD: "view-cloud"
  });

  const OVERLAY_ORDER = ["trailerModal", "settingsModal", "searchOverlay", "detailModal"];

  function getEl(id) {
    return document.getElementById(id);
  }

  function isOverlayOpen(id) {
    const el = getEl(id);
    return Boolean(el && !el.hidden);
  }

  function openOverlay(id) {
    const el = getEl(id);
    if (!el) return false;
    el.hidden = false;
    if (!store.data.openOverlays.includes(id)) {
      store.data.openOverlays.push(id);
    }
    if (id === "searchOverlay") {
      const inp = getEl("searchInput");
      if (inp) {
        try { inp.focus(); } catch (_) {}
      }
    }
    if (id === "detailModal") {
      el.scrollTop = 0;
    }
    store.emit("overlay-open:" + id);
    return true;
  }

  function closeOverlay(id) {
    const el = getEl(id);
    if (!el) return false;
    const wasOpen = !el.hidden;
    el.hidden = true;
    store.data.openOverlays = store.data.openOverlays.filter((x) => x !== id);
    if (id === "searchOverlay") {
      const inp = getEl("searchInput");
      if (inp) inp.blur();
    }
    if (wasOpen) store.emit("overlay-close:" + id);
    return wasOpen;
  }

  function closeAllOverlays() {
    OVERLAY_ORDER.forEach((id) => closeOverlay(id));
  }

  function switchTab(tabId) {
    const next = String(tabId || "").toUpperCase();
    if (!cfg.TABS.includes(next)) return false;

    closeAllOverlays();

    if (store.data.activeTab !== next) {
      store.data.previousTab = store.data.activeTab;
      store.data.activeTab = next;
    }

    // Update tab views
    cfg.TABS.forEach((t) => {
      const view = getEl(TAB_TO_VIEW_ID[t]);
      if (view) view.classList.toggle("is-active", t === next);
    });

    // Update flat black fixed bottom bar buttons (strict tap-only state)
    const nav = getEl("bottomNav");
    if (nav) {
      nav.querySelectorAll(".bottom-nav-btn").forEach((btn) => {
        const isAct = btn.getAttribute("data-tab") === next;
        btn.classList.toggle("is-active", isAct);
        if (isAct) btn.setAttribute("aria-current", "page");
        else btn.removeAttribute("aria-current");
      });
    }

    window.scrollTo(0, 0);
    store.emit("tab:" + next);
    return true;
  }

  function handleBack() {
    for (let i = 0; i < OVERLAY_ORDER.length; i += 1) {
      const id = OVERLAY_ORDER[i];
      if (isOverlayOpen(id)) {
        closeOverlay(id);
        return "handled";
      }
    }
    if (store.data.activeTab !== "HOME") {
      switchTab("HOME");
      return "handled";
    }
    return "exit";
  }

  function bindNavigation() {
    // 1. Tap-only bottom navigation (ZERO swipe listeners!)
    const nav = getEl("bottomNav");
    if (nav && !nav.dataset.bound) {
      nav.dataset.bound = "1";
      nav.addEventListener("click", (e) => {
        const btn = e.target && e.target.closest ? e.target.closest(".bottom-nav-btn[data-tab]") : null;
        if (!btn) return;
        switchTab(btn.getAttribute("data-tab"));
      });
    }

    // 2. Top header bar actions
    const brandBtn = getEl("brandHomeBtn");
    if (brandBtn) brandBtn.addEventListener("click", () => switchTab("HOME"));

    const addBtn = getEl("topAddBtn");
    if (addBtn) addBtn.addEventListener("click", () => switchTab("CLOUD"));

    const settingsBtn = getEl("topSettingsBtn");
    if (settingsBtn) settingsBtn.addEventListener("click", () => openOverlay("settingsModal"));

    const searchBtn = getEl("topSearchBtn");
    if (searchBtn) searchBtn.addEventListener("click", () => openOverlay("searchOverlay"));

    // 3. Universal X / close buttons audit (P88)
    // Search top-corner X ALWAYS closes Search and returns to previous screen (never merely clears text!)
    const searchBackClose = getEl("searchBackCloseBtn");
    if (searchBackClose) {
      searchBackClose.addEventListener("click", () => closeOverlay("searchOverlay"));
    }

    // Separate inline input clear button (only clears query text when non-empty)
    const searchInput = getEl("searchInput");
    const searchClear = getEl("searchClearTextBtn");
    if (searchInput && searchClear) {
      const syncClearBtn = () => {
        searchClear.hidden = searchInput.value.length === 0;
      };
      searchInput.addEventListener("input", syncClearBtn);
      searchClear.addEventListener("click", () => {
        searchInput.value = "";
        syncClearBtn();
        searchInput.focus();
      });
    }

    const detailClose = getEl("detailCloseBtn");
    if (detailClose) detailClose.addEventListener("click", () => closeOverlay("detailModal"));

    const trailerClose = getEl("trailerCloseBtn");
    if (trailerClose) trailerClose.addEventListener("click", () => closeOverlay("trailerModal"));

    const settingsClose = getEl("settingsCloseBtn");
    if (settingsClose) settingsClose.addEventListener("click", () => closeOverlay("settingsModal"));

    const purgeBtn = getEl("settingsPurgeCacheBtn");
    if (purgeBtn) {
      purgeBtn.addEventListener("click", () => {
        store.resetLocalUiCache();
        cfg.showToast("Local UI cache reset (Cloud locks preserved)");
      });
    }

    // Keyboard Escape mirrors Android hardware Back
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") handleBack();
    });

    // Expose Android hardware back hook required by MainActivity.java
    window.__bitAnimeHandleBack = handleBack;
  }

  BA.router = {
    switchTab,
    openOverlay,
    closeOverlay,
    closeAllOverlays,
    isOverlayOpen,
    handleBack,
    bindNavigation
  };
})();
