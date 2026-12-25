/* BitAnime Pro v180.0 (Build 262) */
(function(){
"use strict";
/* 01-config.js — Constants, Version Metadata, Helpers & SVG Icons */
const APP_VERSION = "180.0";
const APP_BUILD = 262;
const STATE_VERSION = "v180.0_b262";
const STORAGE_KEYS = {
STATE: "bitanime_state_v180",
LIBRARY: "bitanime_library_v180",
CLOUD_LOCKS: "bitanime_cloud_locks_v180",
BOOT_VER: "bitanime_boot_ver"
};
const BLEACH_2026_LOCK = Object.freeze({
anilistId: 185874,
malId: 60636,
year: 2026,
episodes: 10,
status: "FINISHED",
title: "Bleach: Thousand-Year Blood War - The Calamity"
});
const FALLBACK_PV_IDS = ["H6HOnlTnVwc", "pkKu9hLT-t8", "a9tq0aS5Zu8"];
const WEEKDAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const JS_DAY_TO_WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SVG_ICONS = {
play: '<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
trailer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5"/><polygon points="10 8.5 16.5 12 10 15.5 10 8.5" fill="currentColor" stroke="none"/></svg>',
close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>',
back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>',
upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><polyline points="6 11 12 5 18 11"/><path d="M5 19h14"/></svg>',
download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><polyline points="7 10 12 15 17 10"/><path d="M5 19h14"/></svg>',
check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>',
settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>'
};
window.__BITANIME_BUILD_META = Object.freeze({
app: "BitAnime Pro",
versionName: APP_VERSION,
versionCode: APP_BUILD,
stateVersion: STATE_VERSION,
branch: "antigravity-v180"
});
const BA = (window.__BITANIME_V180 = window.__BITANIME_V180 || {});
BA.version = APP_VERSION;
BA.build = APP_BUILD;
BA.icons = SVG_ICONS;
function escHtml(v) {
return String(v == null ? "" : v)
.replace(/&/g, "&amp;")
.replace(/</g, "&lt;")
.replace(/>/g, "&gt;")
.replace(/"/g, "&quot;")
.replace(/'/g, "&#39;");
}
function normTitle(s) {
return String(s || "")
.toLowerCase()
.replace(/[\u2019'`":!?.,()[\]{}\-–—_/]+/g, " ")
.replace(/\s+/g, " ")
.trim();
}
function getDhakaNow() {
const utc = Date.now();
return new Date(utc + 6 * 3600 * 1000);
}
function getDhakaWeekday(offsetDays) {
const d = new Date(Date.now() + (6 * 3600 + (offsetDays || 0) * 86400) * 1000);
return JS_DAY_TO_WEEKDAY[d.getUTCDay()];
}
function formatBytes(bytes) {
const n = Number(bytes) || 0;
if (n >= 1099511627776) return (n / 1099511627776).toFixed(2) + " TB";
if (n >= 1073741824) return (n / 1073741824).toFixed(2) + " GB";
if (n >= 1048576) return (n / 1048576).toFixed(1) + " MB";
if (n >= 1024) return Math.round(n / 1024) + " KB";
return n + " B";
}
function formatExactPct(used, total) {
if (!total || total <= 0) return "0.0%";
const pct = (Math.max(0, used) / total) * 100;
if (pct > 0 && pct < 0.1) return pct.toFixed(2) + "%";
return pct.toFixed(1) + "%";
}
function formatTimeSec(sec) {
const s = Math.max(0, Math.floor(Number(sec) || 0));
const m = Math.floor(s / 60);
const r = s % 60;
return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
}
function clamp(n, lo, hi) {
return Math.max(lo, Math.min(hi, n));
}
function hashStr(str) {
let h = 2166136261;
const s = String(str || "");
for (let i = 0; i < s.length; i++) {
h ^= s.charCodeAt(i);
h = Math.imul(h, 16777619);
}
return h >>> 0;
}
function shuffleArr(arr) {
const out = arr.slice();
for (let i = out.length - 1; i > 0; i--) {
const j = Math.floor(Math.random() * (i + 1));
const tmp = out[i];
out[i] = out[j];
out[j] = tmp;
}
return out;
}
BA.esc = escHtml;
BA.normTitle = normTitle;
BA.getDhakaWeekday = getDhakaWeekday;
BA.formatBytes = formatBytes;
BA.formatExactPct = formatExactPct;
BA.formatTimeSec = formatTimeSec;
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
/* 03-bridge.js — Native Android HybridPlayer & Google Drive v3 Bridge */
const NATIVE_BRIDGE = {
get drive() {
return window.BitAnimeDrive || window.BitAnimeAndroid || null;
},
isNative() {
return !!(window.BitAnimeDrive || window.BitAnimeAndroid);
},
haptic(style) {
try {
const b = this.drive;
if (b && typeof b.performHaptic === "function") b.performHaptic(style || "light");
} catch (_) {}
},
loadPermanentCloudLocks() {
try {
const b = this.drive;
if (b && typeof b.loadPermanentCloudOverrides === "function") {
const raw = b.loadPermanentCloudOverrides();
if (raw && raw.trim()) {
const parsed = JSON.parse(raw);
if (parsed && typeof parsed === "object") {
APP_STATE.cloudLocks = Object.assign({}, APP_STATE.cloudLocks, parsed);
saveState();
}
}
}
} catch (_) {}
},
persistCloudLocks3Layer() {
const locksJson = JSON.stringify(APP_STATE.cloudLocks || {});
try {
localStorage.setItem(STORAGE_KEYS.CLOUD_LOCKS, locksJson);
} catch (_) {}
try {
const b = this.drive;
if (b && typeof b.savePermanentCloudOverrides === "function") {
b.savePermanentCloudOverrides(locksJson);
}
if (b && typeof b.driveBackupUserSync === "function" && APP_STATE.driveProfile.connected) {
const syncPayload = JSON.stringify({
version: STATE_VERSION,
updatedAt: Date.now(),
selectedSeasonByAnimeId: APP_STATE.selectedSeasonByAnimeId,
myList: APP_STATE.myList,
weeklySelected: APP_STATE.weeklySelected,
watchedEpisodes: APP_STATE.watchedEpisodes,
cloudLocks: APP_STATE.cloudLocks
});
b.driveBackupUserSync(syncPayload, APP_STATE.driveProfile.folderName || "BITANIME CLOUD");
}
} catch (_) {}
},
playCloudEpisode(driveFileId, title, resumeMs) {
try {
const b = this.drive;
if (b && typeof b.drivePlayEpisode === "function" && driveFileId) {
return !!b.drivePlayEpisode(String(driveFileId), String(title || "BitAnime Episode"), Number(resumeMs) || 0);
}
} catch (_) {}
return false;
},
playLocalVideo(pathOrUri, title, resumeMs) {
try {
const b = this.drive;
if (b && typeof b.playInlineNativeVideo === "function" && pathOrUri) {
return !!b.playInlineNativeVideo(String(pathOrUri), String(title || "BitAnime Episode"), Number(resumeMs) || 0, "auto");
}
} catch (_) {}
return false;
},
minimizeNativePlayer() {
try {
const b = this.drive;
if (b && typeof b.nativeMinimizePlayer === "function") b.nativeMinimizePlayer();
} catch (_) {}
},
expandNativePlayer() {
try {
const b = this.drive;
if (b && typeof b.nativeExpandPlayer === "function") b.nativeExpandPlayer();
} catch (_) {}
},
closeNativePlayer() {
try {
const b = this.drive;
if (b && typeof b.nativeClosePlayer === "function") b.nativeClosePlayer();
} catch (_) {}
},
toggleNativeFullscreen() {
try {
const b = this.drive;
if (b && typeof b.nativeToggleFullscreen === "function") b.nativeToggleFullscreen();
} catch (_) {}
}
};
BA.bridge = NATIVE_BRIDGE;
window.__bitAnimeHandleBack = function () {
const lightbox = document.getElementById("lightboxModal");
if (lightbox && !lightbox.hidden) {
lightbox.hidden = true;
return "handled";
}
const sheet = document.getElementById("sheetModal");
if (sheet && !sheet.hidden) {
if (BA.closeSheet) BA.closeSheet();
return "handled";
}
const trailer = document.getElementById("trailerModal");
if (trailer && !trailer.hidden) {
if (BA.closeTrailerModal) BA.closeTrailerModal();
return "handled";
}
const search = document.getElementById("searchOverlay");
if (search && !search.hidden) {
if (BA.closeSearch) BA.closeSearch();
return "handled";
}
const detail = document.getElementById("detailModal");
if (detail && !detail.hidden) {
if (BA.closeDetail) BA.closeDetail();
return "handled";
}
if (APP_STATE.activeTab !== "home") {
if (BA.switchTab) BA.switchTab("home");
return "handled";
}
return "exit";
};
window.__bitAnimeNativeStateChanged = function (stateName) {
if (BA.onNativePlayerState) BA.onNativePlayerState(stateName);
};
window.__bitAnimeNativeProgress = function (posMs, durMs, isPlaying) {
if (BA.onNativePlayerProgress) BA.onNativePlayerProgress(posMs, durMs, isPlaying);
};
window.__bitAnimeNativePlayerNav = function (dir) {
if (BA.onNativePlayerNav) BA.onNativePlayerNav(dir);
};
window.__bitAnimeRequestNativeEpPicker = function () {
if (BA.onNativeEpPicker) BA.onNativeEpPicker();
};
window.__bitAnimeNativeVlcReturned = function (posMs, durMs) {
if (BA.onNativePlayerClosed) BA.onNativePlayerClosed(posMs, durMs);
};
window.__onBitAnimeDriveStatus = function (status) {
if (BA.onDriveStatus) BA.onDriveStatus(status);
};
window.__onBitAnimeDriveSynced = function (payload) {
if (BA.onDriveSynced) BA.onDriveSynced(payload);
};
window.__onBitAnimeDriveUploadProgress = function (progress) {
if (BA.onDriveUploadProgress) BA.onDriveUploadProgress(progress);
};
window.__onBitAnimeDriveError = function (msg) {
if (msg) showToast(String(msg));
};
window.__onBitAnimeDriveDownloadProgress = function (progress) {
if (BA.onDriveDownloadProgress) BA.onDriveDownloadProgress(progress);
};
window.__onBitAnimeDriveOfflineReady = function (rec) {
if (BA.onDriveOfflineReady) BA.onDriveOfflineReady(rec);
};
window.__onBitAnimeDriveFileDeleted = function (res) {
if (BA.onDriveFileDeleted) BA.onDriveFileDeleted(res);
};
window.__onBitAnimeDriveStorageQuota = function (quota) {
if (BA.onDriveQuota) BA.onDriveQuota(quota);
};
window.__onBitAnimeDriveUserSyncRestored = function (payload) {
if (BA.onDriveUserSyncRestored) BA.onDriveUserSyncRestored(payload);
};
window.__bitAnimeOnNetworkChange = function (online) {
BA.isOnline = !!online;
};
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
})();
