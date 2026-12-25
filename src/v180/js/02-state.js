/* 02-state.js — Versioned Persistent State, 3-Layer Cloud Locks & Badges */
function defaultState() {
  return {
    version: STATE_VERSION,
    activeTab: "home",
    selectedSeasonByAnimeId: {},
    myList: {},
    weeklySelected: {},
    watchedEpisodes: {},
    resumeMap: {},
    downloads: [],
    cloudFiles: [],
    cloudLocks: {},
    driveProfile: {
      connected: false,
      name: "",
      email: "",
      photoUrl: "",
      folderName: "BITANIME CLOUD"
    },
    driveQuota: {
      bitanimeBytes: 0,
      otherDriveBytes: 0,
      limitBytes: 0,
      usageBytes: 0
    },
    settings: {
      wifiOnly: false,
      autoAddSeasonal: false,
      optionalTmdbKey: ""
    }
  };
}

function purgeLegacyPreV180Cache() {
  try {
    const prev = localStorage.getItem(STORAGE_KEYS.BOOT_VER);
    if (prev !== STATE_VERSION) {
      const keep = new Set([
        STORAGE_KEYS.STATE,
        STORAGE_KEYS.LIBRARY,
        STORAGE_KEYS.CLOUD_LOCKS,
        STORAGE_KEYS.BOOT_VER
      ]);
      const keysToDrop = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && !keep.has(k) && /bitanime|anilist|jikan|v15|v17|v178/i.test(k)) {
          keysToDrop.push(k);
        }
      }
      keysToDrop.forEach((k) => {
        try { localStorage.removeItem(k); } catch (_) {}
      });
      localStorage.setItem(STORAGE_KEYS.BOOT_VER, STATE_VERSION);
    }
  } catch (_) {}
}

function loadState() {
  purgeLegacyPreV180Cache();
  const base = defaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.STATE);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        Object.assign(base, parsed);
        base.selectedSeasonByAnimeId = parsed.selectedSeasonByAnimeId || {};
        base.myList = parsed.myList || {};
        base.weeklySelected = parsed.weeklySelected || {};
        base.watchedEpisodes = parsed.watchedEpisodes || {};
        base.resumeMap = parsed.resumeMap || {};
        base.downloads = Array.isArray(parsed.downloads) ? parsed.downloads : [];
        base.cloudFiles = Array.isArray(parsed.cloudFiles) ? parsed.cloudFiles : [];
        base.driveProfile = Object.assign(defaultState().driveProfile, parsed.driveProfile || {});
        base.driveQuota = Object.assign(defaultState().driveQuota, parsed.driveQuota || {});
        base.settings = Object.assign(defaultState().settings, parsed.settings || {});
      }
    }
  } catch (_) {}
  try {
    const rawLocks = localStorage.getItem(STORAGE_KEYS.CLOUD_LOCKS);
    if (rawLocks) {
      const parsedLocks = JSON.parse(rawLocks);
      if (parsedLocks && typeof parsedLocks === "object") {
        base.cloudLocks = Object.assign({}, base.cloudLocks, parsedLocks);
      }
    }
  } catch (_) {}
  base.version = STATE_VERSION;
  return base;
}

const APP_STATE = loadState();
BA.state = APP_STATE;

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEYS.STATE, JSON.stringify(APP_STATE));
    localStorage.setItem(STORAGE_KEYS.CLOUD_LOCKS, JSON.stringify(APP_STATE.cloudLocks || {}));
  } catch (_) {}
  updateNavBadges();
}

function getSeasonKey(animeId, seasonIdx) {
  return String(animeId) + "::s" + String(Math.max(0, Number(seasonIdx) || 0));
}

function getSelectedSeasonIndex(animeId) {
  const val = APP_STATE.selectedSeasonByAnimeId[String(animeId)];
  return typeof val === "number" && val >= 0 ? val : 0;
}

function setSelectedSeasonIndex(animeId, seasonIdx) {
  const idx = Math.max(0, Number(seasonIdx) || 0);
  APP_STATE.selectedSeasonByAnimeId[String(animeId)] = idx;
  saveState();
}

function getWatchedSet(animeId, seasonIdx) {
  const arr = APP_STATE.watchedEpisodes[getSeasonKey(animeId, seasonIdx)];
  return new Set(Array.isArray(arr) ? arr.map(Number) : []);
}

function setEpisodeWatched(animeId, seasonIdx, epNum, watched) {
  const key = getSeasonKey(animeId, seasonIdx);
  const set = getWatchedSet(animeId, seasonIdx);
  if (watched) set.add(Number(epNum));
  else set.delete(Number(epNum));
  APP_STATE.watchedEpisodes[key] = Array.from(set).sort((a, b) => a - b);
  saveState();
}

function setMyListStatus(animeId, status) {
  const id = String(animeId);
  if (!status || status === "Not Watched") {
    delete APP_STATE.myList[id];
  } else {
    APP_STATE.myList[id] = {
      status: status,
      addedAt: (APP_STATE.myList[id] && APP_STATE.myList[id].addedAt) || Date.now()
    };
  }
  saveState();
}

function removeFromMyList(animeId) {
  delete APP_STATE.myList[String(animeId)];
  saveState();
}

function setWeeklyEntry(animeId, dayName, seasonIdx) {
  const id = String(animeId);
  if (!dayName || dayName === "Off") {
    delete APP_STATE.weeklySelected[id];
  } else {
    APP_STATE.weeklySelected[id] = {
      day: dayName,
      seasonIdx: typeof seasonIdx === "number" ? seasonIdx : getSelectedSeasonIndex(id),
      updatedAt: Date.now()
    };
  }
  saveState();
}

function updateNavBadges() {
  const counts = {
    home: 0,
    weekly: Object.keys(APP_STATE.weeklySelected || {}).length,
    download: (APP_STATE.downloads || []).length,
    mylist: Object.keys(APP_STATE.myList || {}).length,
    cloud: (APP_STATE.cloudFiles || []).length
  };
  Object.keys(counts).forEach((tab) => {
    const el = document.getElementById("badge-" + tab);
    if (!el) return;
    const n = counts[tab];
    if (n > 0) {
      el.textContent = String(n);
      el.hidden = false;
    } else {
      el.textContent = "";
      el.hidden = true;
    }
  });
}

let toastTimer = null;
function showToast(msg) {
  const host = document.getElementById("toastHost");
  if (!host || !msg) return;
  host.innerHTML = '<div class="toast-pill">' + escHtml(msg) + "</div>";
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    host.innerHTML = "";
  }, 2400);
}

BA.saveState = saveState;
BA.getSelectedSeasonIndex = getSelectedSeasonIndex;
BA.setSelectedSeasonIndex = setSelectedSeasonIndex;
BA.getWatchedSet = getWatchedSet;
BA.setEpisodeWatched = setEpisodeWatched;
BA.setMyListStatus = setMyListStatus;
BA.removeFromMyList = removeFromMyList;
BA.setWeeklyEntry = setWeeklyEntry;
BA.updateNavBadges = updateNavBadges;
BA.showToast = showToast;
