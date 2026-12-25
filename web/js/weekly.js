(function initWeekly() {
  var BA = (window.__BA178 = window.__BA178 || {});
  var cfg = BA.config;
  var pc = BA.ui.posterCard;
  var lib = BA.catalog.getLibraryRecord;
  var BLEACH_AL = 185874;
  var BLEACH_MAL = 60636;
  var BLEACH_POSTER = "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx185874-aU3e6tBT6wwA.jpg";
  var BLEACH_BANNER = "https://s4.anilist.co/file/anilistcdn/media/anime/banner/185874-IdGyh1EBG91I.jpg";
  var BLUE_BOX_ID = "seed_blue_box";
  var hindiList = [];
  var hindiReady = false;
  var hindiPromise = null;
  var scheduleCache = null;
  var schedulePromise = null;
  var mount = null;
  var mgMt = null;
  var sel = "";
  var inited = false;

  function st(t, n) { return '<h3 class="ba-sec-title">' + cfg.esc(t) + ' <span class="ba-sec-count">' + n + "</span></h3>"; }
  function cards(l, s) { return l.map(function (a) { return s(a); }).join("\n"); }
  function dayOf(a) {
    var rec = lib(a.id);
    return (rec && rec.weeklyDay) || a.airDay || "";
  }
  function sources() {
    var out = [], seen = {};
    function add(a) { if (!seen[a.id]) { seen[a.id] = 1; out.push(a); } }
    BA.catalog.getAllAnime().forEach(function (a) {
      var rec = lib(a.id);
      if ((rec && rec.inWeekly) || a.defaultWeekly) add(a);
    });
    BA.catalog.getRunningHindiDubAnime().forEach(add);
    return out;
  }
  function hindiSectionHtml() {
    var counts = getHindiCounts();
    var sched = getHindiSchedule(), today = sched.today;
    var html = [];
    html.push('<section class="ba-home-sec">');
    html.push(BA.ui.sectionHead("Hindi Dub", { count: counts.total + " titles \u00b7 " + counts.running + " running" }));
    sched.order.forEach(function (day) {
      var list = sched.byWeekday[day] || [];
      if (!list.length) return;
      html.push(st(day + (day === today ? " \u00b7 Today" : ""), list.length));
      html.push('<div class="ba-row">' + cards(list, function (e) {
        var a = BA.catalog ? BA.catalog.getAnimeById(e.id) : null;
        return pc(a || e, { sub: (day === today ? "Today \u00b7 " : "") + e.status });
      }) + "</div>");
    });
    html.push("</section>");
    return html.join("\n");
  }
  function rW() {
    if (!mount) return;
    var today = dhakaWeekday();
    if (!sel) sel = today;
    var src = sources();
    var eos = src.filter(function (a) {
      if (a.status !== "FINISHED") return false;
      var p = computeAnimeProgress(a);
      return p.watched > 0 && p.watched < p.total;
    });
    var live = src.filter(function (a) { return a.status !== "FINISHED" || computeAnimeProgress(a).watched === 0; });
    var dayList = live.filter(function (a) { return dayOf(a) === sel; });
    var html = [];
    html.push('<section class="ba-home-sec">');
    html.push(BA.ui.sectionHead("Weekly", { count: src.length + " titles", actionHtml: '<button type="button" class="ba-pill" data-action="manage-weekly">Manage</button>' }));
    html.push('<div class="ba-pill-row">' + getHindiSchedule().order.map(function (d) { return '<button type="button" class="ba-pill' + (d === sel ? " is-active" : "") + '" data-day="' + d + '">' + d.slice(0, 3) + "</button>"; }).join("") + "</div>");
    html.push(st(sel + (sel === today ? " \u00b7 Today" : ""), dayList.length));
    if (dayList.length) {
      html.push('<div class="ba-row">' + cards(dayList, function (a) { var p = computeAnimeProgress(a); return pc(a, { sub: p.watched > 0 ? p.watched + "/" + p.total + " watched" : (a.hindiDub ? "Hindi Dub" : a.status) }); }) + "</div>");
    } else {
      html.push('<p class="shell-card-copy">Nothing on ' + cfg.esc(sel) + ".</p>");
    }
    if (eos.length) {
      html.push(st("End of Season", eos.length));
      html.push('<div class="ba-row">' + cards(eos, function (a) { var p = computeAnimeProgress(a); return pc(a, { sub: "Watched " + p.watched + " of " + p.total + " \u00b7 " + (p.total - p.watched) + " left" }); }) + "</div>");
    }
    html.push("</section>");
    html.push(hindiSectionHtml());
    mount.innerHTML = html.join("\n");
  }
  function rM() {
    if (!mgMt) return;
    var src = sources();
    if (!src.length) { mgMt.innerHTML = '<p class="shell-card-copy">Nothing in Weekly.</p>'; return; }
    mgMt.innerHTML = src.map(function (a) {
      var day = dayOf(a);
      var pills = getHindiSchedule().order.map(function (d) {
        return '<button type="button" class="ba-pill' + (d === day ? " is-active" : "") + '" data-mid="' + cfg.esc(a.id) + '" data-mday="' + d + '">' + d.slice(0, 3) + "</button>";
      }).join("");
      return '<strong>' + cfg.esc(a.title) + '</strong><div class="ba-pill-row">' + pills + "</div>";
    }).join("\n");
  }
  function openM() { rM(); BA.router.openOverlay("weeklyManageModal"); }
  function togW(id) {
    var a = BA.catalog.getAnimeById(id);
    if (!a) return false;
    var rec = lib(a.id);
    var on = !(rec && rec.inWeekly);
    BA.catalog.setLibraryRecord(a.id, { inWeekly: on, weeklyDay: on ? (rec.weeklyDay || a.airDay || dhakaWeekday()) : "" });
    rW();
    return on;
  }

  function dhakaWeekday() {
    try {
      return new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Dhaka", weekday: "long" }).format(new Date());
    } catch (_) {
      return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date().getDay()];
    }
  }

  function cleanHindiEntry(e) {
    if (!e || typeof e !== "object" || !e.id || !e.title) return null;
    var malId = Number(e.malId || 0);
    if (Number(e.anilistId) === BLEACH_AL) malId = BLEACH_MAL;
    else if (malId === 60602) malId = 0;
    return {
      id: String(e.id),
      anilistId: Number(e.anilistId || 0),
      malId: malId,
      title: String(e.title),
      poster: String(e.poster || ""),
      status: String(e.status || "FINISHED"),
      airDay: String(e.airDay || "") || null,
      episodes: Math.max(1, Number(e.episodes || 1)),
      hindiDub: true
    };
  }

  function dedupHindi(list) {
    var seen = {};
    var out = [];
    (list || []).forEach(function (e) {
      var c = cleanHindiEntry(e);
      if (!c || seen[c.id] || seen["al" + c.anilistId]) return;
      seen[c.id] = 1;
      if (c.anilistId) seen["al" + c.anilistId] = 1;
      out.push(c);
    });
    return out;
  }

  function seedHindiList() {
    if (!BA.catalog || typeof BA.catalog.getHindiDubAnime !== "function") return [];
    return dedupHindi(BA.catalog.getHindiDubAnime().map(function (a) {
      return { id: a.id, anilistId: a.anilistId, malId: a.malId, title: a.title, poster: a.poster, status: a.status, airDay: a.airDay, episodes: a.episodes, hindiDub: true };
    }));
  }

  function loadHindiList() {
    if (hindiPromise) return hindiPromise;
    hindiPromise = (async function () {
      var isFile = false;
      try { isFile = (typeof location !== "undefined" && location.protocol === "file:"); } catch (_) {}
      if (!isFile) {
      try {
        var res = await fetch("./data/hindi-dub.json", { cache: "no-cache" });
        if (res && res.ok) {
          var data = await res.json();
          var list = dedupHindi(Array.isArray(data) ? data : []);
          if (list.length) {
            hindiList = list;
            hindiReady = true;
            renderHindi();
            return hindiList.slice();
          }
        }
      } catch (_) {}
      }
      if (!hindiList.length) hindiList = seedHindiList();
      hindiReady = true;
      renderHindi();
      return hindiList.slice();
    })();
    return hindiPromise;
  }

  function getHindiList() {
    return hindiList.slice();
  }

  function getHindiCounts() {
    var total = hindiList.length;
    var running = 0;
    var inMyList = 0;
    hindiList.forEach(function (e) {
      var a = BA.catalog ? BA.catalog.getAnimeById(e.id) : null;
      var isRunning = a ? (a.status === "RELEASING" || Number(a.year) >= 2025) : (e.status === "RELEASING");
      if (isRunning) running += 1;
      if (BA.catalog) {
        var rec = BA.catalog.getLibraryRecord(e.id);
        if (rec && rec.listStatus) inMyList += 1;
      }
    });
    return { total: total, running: running, inMyList: inMyList };
  }

  function getHindiByWeekday(day) {
    var d = String(day || "");
    return hindiList.filter(function (e) { return e.airDay === d; });
  }

  function getHindiSchedule() {
    var byWeekday = {};
    var order = (BA.catalog && BA.catalog.WEEKDAYS_ORDER) || ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
    order.forEach(function (d) { byWeekday[d] = getHindiByWeekday(d); });
    var unassigned = hindiList.filter(function (e) { return !e.airDay || order.indexOf(e.airDay) < 0; });
    return { order: order, byWeekday: byWeekday, unassigned: unassigned, today: dhakaWeekday() };
  }

  function getBleach2026() {
    if (!BA.catalog || typeof BA.catalog.getAnimeByAnilistId !== "function") return null;
    var a = BA.catalog.getAnimeByAnilistId(BLEACH_AL);
    if (!a || Number(a.malId) !== BLEACH_MAL) return null;
    var locked = Object.assign({}, a, { anilistId: BLEACH_AL, malId: BLEACH_MAL, episodes: 10, status: "FINISHED", poster: BLEACH_POSTER, banner: BLEACH_BANNER });
    var s4 = (a.seasons || []).filter(function (s) { return Number(s.anilistId) === BLEACH_AL; })[0];
    if (s4) locked.seasons = (a.seasons || []).map(function (s) {
      return Number(s.anilistId) === BLEACH_AL ? Object.assign({}, s, { malId: BLEACH_MAL, episodes: 10, status: "FINISHED", poster: BLEACH_POSTER, banner: BLEACH_BANNER }) : s;
    });
    return locked;
  }

  function isBleach2026(anime) {
    return Boolean(anime && Number(anime.anilistId) === BLEACH_AL && Number(anime.malId) === BLEACH_MAL);
  }

  function totalEpisodesFor(a) {
    if (!a) return 1;
    if (String(a.id) === BLUE_BOX_ID || String(a.title) === "Blue Box") return 25;
    return Math.max(1, Number(a.episodes || 1));
  }

  function computeAnimeProgress(animeOrId) {
    var a = null;
    if (animeOrId && typeof animeOrId === "object") a = animeOrId;
    else if (BA.catalog) a = BA.catalog.getAnimeById(String(animeOrId || ""));
    if (!a) return { watched: 0, total: 1, percent: 0, nextEpisode: 1 };
    var total = totalEpisodesFor(a);
    var watchedSet = {};
    var rec = BA.catalog ? lib(a.id) : null;
    var watchedEps = (rec && rec.watchedEps) || {};
    Object.keys(watchedEps).forEach(function (k) {
      var arr = watchedEps[k];
      if (Array.isArray(arr)) arr.forEach(function (n) { if (Number(n) > 0) watchedSet[Number(n)] = 1; });
    });
    var watched = Math.min(total, Object.keys(watchedSet).length);
    return { watched: watched, total: total, percent: total ? Math.round((watched / total) * 100) : 0, nextEpisode: watched < total ? watched + 1 : total };
  }

  function getSchedule() {
    if (schedulePromise) return schedulePromise;
    schedulePromise = (async function () {
      try {
        var r = await BA.api.fetchLiveAiringSchedule();
        var s = r && r.schedule;
        var n = s ? ((s.today || []).length + (s.all || []).length) : 0;
        scheduleCache = (s && n > 0) ? s : BA.catalog.buildLocalScheduleFallback();
      } catch (_) {
        scheduleCache = BA.catalog.buildLocalScheduleFallback();
      }
      return scheduleCache;
    })();
    return schedulePromise;
  }

  function getScheduleSync() {
    if (!scheduleCache) scheduleCache = BA.catalog.buildLocalScheduleFallback();
    return scheduleCache;
  }

  function getEpisodesFor(tab) {
    var s = getScheduleSync();
    if (tab === "yesterday") return s.yesterday || [];
    if (tab === "tomorrow") return s.tomorrow || [];
    if (tab === "all") return s.all || [];
    return s.today || [];
  }

  function renderHindi() {
    rW();
  }

  function init() {
    if (inited) return;
    mount = document.getElementById("weeklyMount");
    mgMt = document.getElementById("weeklyManageContent");
    if (!mount || !BA.catalog || !BA.ui) return;
    inited = true;
    hindiList = seedHindiList();
    document.addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target : null;
      if (!t) return;
      var pill = t.closest("[data-day]");
      if (pill) { sel = pill.getAttribute("data-day"); rW(); return; }
      if (t.closest('[data-action="manage-weekly"]')) { openM(); return; }
      if (t.closest("#weeklyManageCloseBtn")) { BA.router.closeOverlay("weeklyManageModal"); return; }
      var mp = t.closest("[data-mday]");
      if (mp) {
        var id = mp.getAttribute("data-mid");
        var day = mp.getAttribute("data-mday");
        if (dayOf(BA.catalog.getAnimeById(id)) === day) BA.catalog.setLibraryRecord(id, { inWeekly: false, weeklyDay: "" });
        else BA.catalog.setLibraryRecord(id, { inWeekly: true, weeklyDay: day });
        rM();
        rW();
        return;
      }
      if (mount.contains(t)) {
        var card = t.closest("[data-anime-id]");
        if (card) BA.ui.openDetail(card.getAttribute("data-anime-id"));
      }
    });
    if (BA.state && BA.state.subscribe) {
      BA.state.subscribe(function (_st, reason) {
        if (reason === "tab:WEEKLY") rW();
      });
    }
    rW();
    loadHindiList();
    getSchedule();
  }

  BA.weekly = {
    init: init,
    loadHindiList: loadHindiList,
    getHindiList: getHindiList,
    getHindiCounts: getHindiCounts,
    getHindiByWeekday: getHindiByWeekday,
    getHindiSchedule: getHindiSchedule,
    getSchedule: getSchedule,
    getScheduleSync: getScheduleSync,
    getEpisodesFor: getEpisodesFor,
    computeAnimeProgress: computeAnimeProgress,
    getBleach2026: getBleach2026,
    isBleach2026: isBleach2026,
    renderWeekly: rW,
    toggleWeekly: togW,
  };
})();
