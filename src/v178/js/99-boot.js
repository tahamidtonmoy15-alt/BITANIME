// BitAnime Pro v178.0 (Build 260) — Application Entry Point
(function bootBitAnimeV178() {
  const BA = (window.__BA178 = window.__BA178 || {});

  function start() {
    BA.state.init();
    const repairStats = BA.catalog ? BA.catalog.init() : null;
    BA.bridge.installGlobalCallbacks();
    BA.router.bindNavigation();
    if (BA.hero) BA.hero.init();

    // Reflect live M2 runtime metrics in shell indicators (real data only, zero placeholders)
    const schemaEl = document.getElementById("m1SchemaStatus");
    if (schemaEl) schemaEl.textContent = BA.config.STATE_SCHEMA_VERSION;

    const bridgeEl = document.getElementById("m1BridgeStatus");
    if (bridgeEl) bridgeEl.textContent = BA.bridge.isNative() ? "Native Connected" : "Web Preview";

    if (BA.catalog) {
      const catEl = document.getElementById("m2CatalogCount");
      if (catEl) catEl.textContent = BA.catalog.getSeedCount() + " verified titles";

      const hindiEl = document.getElementById("m2HindiCount");
      if (hindiEl) {
        const hc = BA.catalog.getHindiCounts();
        hindiEl.textContent = hc.total + " Hindi Dub (" + hc.running + " active)";
      }

      const badgeWeekly = document.getElementById("badgeWeekly");
      if (badgeWeekly) {
        const sched = BA.catalog.buildLocalScheduleFallback();
        if (sched.today.length > 0) {
          badgeWeekly.textContent = String(sched.today.length);
          badgeWeekly.hidden = false;
        }
      }

      const badgeMyList = document.getElementById("badgeMyList");
      if (badgeMyList) {
        const listCount = BA.catalog.getAllAnime().filter((a) => Boolean(BA.catalog.getLibraryRecord(a.id).listStatus)).length;
        if (listCount > 0) {
          badgeMyList.textContent = String(listCount);
          badgeMyList.hidden = false;
        }
      }
    }

    if (repairStats) BA.state.data.repairStats = repairStats;
    window.__BITANIME_V178_READY = true;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
