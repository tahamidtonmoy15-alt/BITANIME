(function initWeeklySync() {
  var BA = (window.__BA178 = window.__BA178 || {});
  var DHAKA_OFFSET_MS = 6 * 3600 * 1000;
  var WEEK_KEY = "bitanime_weekly_sync_week_v178";
  var timer = 0;
  var lastSync = 0;
  var nextSyncAt = 0;
  var inited = false;

  function msUntilNextSundayMidnight(fromMs) {
    var now = Number(fromMs || Date.now());
    var dhaka = new Date(now + DHAKA_OFFSET_MS);
    var add = (7 - dhaka.getUTCDay()) % 7;
    if (add === 0) add = 7;
    var target = Date.UTC(dhaka.getUTCFullYear(), dhaka.getUTCMonth(), dhaka.getUTCDate() + add, 0, 0, 0) - DHAKA_OFFSET_MS;
    return Math.max(0, target - now);
  }

  function dhakaWeekKey(fromMs) {
    var now = Number(fromMs || Date.now());
    var dh = new Date(now + DHAKA_OFFSET_MS);
    var sun = new Date(Date.UTC(dh.getUTCFullYear(), dh.getUTCMonth(), dh.getUTCDate() - dh.getUTCDay()));
    return sun.getUTCFullYear() + "-" + String(sun.getUTCMonth() + 1).padStart(2, "0") + "-" + String(sun.getUTCDate()).padStart(2, "0");
  }

  function storedWeek() {
    try { return localStorage.getItem(WEEK_KEY) || ""; } catch (_) { return ""; }
  }

  function storeWeek(k) {
    try { localStorage.setItem(WEEK_KEY, k); } catch (_) {}
  }

  function maybeSyncNow() {
    if (storedWeek() !== dhakaWeekKey(Date.now())) runSync();
  }

  function arm() {
    if (timer) clearTimeout(timer);
    var delay = msUntilNextSundayMidnight(Date.now());
    nextSyncAt = Date.now() + delay;
    timer = setTimeout(runSync, delay);
  }

  async function runSync() {
    try {
      if (typeof navigator !== "undefined" && navigator.onLine === false) { arm(); return; }
      var list = (BA.weekly && typeof BA.weekly.getHindiList === "function") ? BA.weekly.getHindiList() : [];
      for (var i = 0; i < list.length; i += 1) {
        var e = list[i];
        var a = BA.catalog ? BA.catalog.getAnimeById(e.id) : null;
        var running = a ? (a.status === "RELEASING") : (e.status === "RELEASING");
        if (!running) continue;
        try { if (BA.api) await BA.api.enrichAnimeById(e.id); } catch (_) {}
      }
      lastSync = Date.now();
      storeWeek(dhakaWeekKey(Date.now()));
      if (BA.state) BA.state.savePersistedState({ weeklyLastSync: lastSync });
    } catch (_) {}
    arm();
  }

  function init() {
    if (inited) return;
    inited = true;
    try {
      var p = BA.state && BA.state.data && BA.state.data.persisted;
      if (p && Number(p.weeklyLastSync) > 0) lastSync = Number(p.weeklyLastSync);
    } catch (_) {}
    arm();
    if (typeof document !== "undefined" && document.addEventListener) {
      document.addEventListener("visibilitychange", function () {
        if (!document.hidden) maybeSyncNow();
      });
    }
    maybeSyncNow();
  }

  BA.weeklySync = {
    init: init,
    runSync: runSync,
    arm: arm,
    getWeekKey: dhakaWeekKey,
    checkWeek: maybeSyncNow,
    getLastSync: function () { return lastSync; },
    getNextSyncAt: function () { return nextSyncAt; },
    msUntilNextSync: function () { return Math.max(0, nextSyncAt - Date.now()); }
  };
})();
