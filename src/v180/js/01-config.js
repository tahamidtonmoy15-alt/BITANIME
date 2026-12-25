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
