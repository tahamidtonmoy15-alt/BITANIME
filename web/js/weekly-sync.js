(function initWeeklySync() {
  var BA = (window.__BA178 = window.__BA178 || {});
  var DHAKA_OFFSET_MS = 6 * 3600 * 1000;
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
  }

  BA.weeklySync = {
    init: init,
    runSync: runSync,
    arm: arm,
    getLastSync: function () { return lastSync; },
    getNextSyncAt: function () { return nextSyncAt; },
    msUntilNextSync: function () { return Math.max(0, nextSyncAt - Date.now()); }
  };
})();
