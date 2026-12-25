// BitAnime Pro v178.0 (Build 260) — Config, Theme, Hue Guard, Icons (old-app verbatim) // BitAnime Pro v178.0 (Build 260) — Configuration, Theme Constants & Hue/Contrast Guard Shared UI Kit
(function initUiKit() {
  const BA = (window.__BA178 = window.__BA178 || {});

  const APP_VERSION = "178.0";
  const APP_BUILD = 260;
  const STATE_SCHEMA_VERSION = "v178.0_b260";

  const THEME = Object.freeze({
    bgBlack: "#000000",
    bgSurface: "#0A0B0E",
    bgCard: "#121319",
    bgElevated: "#191B23",
    pinkPrimary: "#FF4081",
    pinkDeep: "#C2185B",
    pinkSoft: "#FF80AB",
    textPrimary: "#FFFFFF",
    textSecondary: "#C9CCD6",
    textMuted: "#8A8E9E"
  });

  const TABS = Object.freeze(["HOME", "WEEKLY", "DOWNLOADS", "MYLIST", "CLOUD"]);

  window.__BITANIME_BUILD_META = Object.freeze({
    version: "v" + APP_VERSION,
    versionNum: APP_VERSION,
    build: String(APP_BUILD)
  });

  function hexToRgb(hex) {
    const clean = String(hex || "").trim().replace(/^#/, "");
    if (!/^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(clean)) return null;
    const full = clean.length === 3
      ? clean.split("").map((c) => c + c).join("")
      : clean;
    const num = parseInt(full, 16);
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255
    };
  }

  function rgbToHex(r, g, b) {
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    return "#" + [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
  }

  function rgbToHsl(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rn) h = ((gn - bn) / d) + (gn < bn ? 6 : 0);
      else if (max === gn) h = ((bn - rn) / d) + 2;
      else h = ((rn - gn) / d) + 4;
      h *= 60;
    }
    return { h: Math.round(h) % 360, s: s * 100, l: l * 100 };
  }

  function hslToRgb(h, s, l) {
    const hn = (((h % 360) + 360) % 360) / 360;
    const sn = Math.max(0, Math.min(100, s)) / 100;
    const ln = Math.max(0, Math.min(100, l)) / 100;
    if (sn === 0) {
      const v = Math.round(ln * 255);
      return { r: v, g: v, b: v };
    }
    const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
    const p = 2 * ln - q;
    const hue2rgb = (t) => {
      let tn = t;
      if (tn < 0) tn += 1;
      if (tn > 1) tn -= 1;
      if (tn < 1 / 6) return p + (q - p) * 6 * tn;
      if (tn < 1 / 2) return q;
      if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
      return p;
    };
    return {
      r: Math.round(hue2rgb(hn + 1 / 3) * 255),
      g: Math.round(hue2rgb(hn) * 255),
      b: Math.round(hue2rgb(hn - 1 / 3) * 255)
    };
  }

  function relativeLuminance(rgb) {
    const toLin = (c) => {
      const n = c / 255;
      return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLin(rgb.r) + 0.7152 * toLin(rgb.g) + 0.0722 * toLin(rgb.b);
  }

  function contrastRatio(hexA, hexB) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    if (!a || !b) return 1;
    const la = relativeLuminance(a);
    const lb = relativeLuminance(b);
    const hi = Math.max(la, lb);
    const lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }

  // Mandatory No-Orange Hue Guard (remaps 18-62 deg to rose-crimson/mauve/burgundy)
  // + WCAG AA (>= 4.5:1) contrast sanitizer against dark surfaces
  function sanitizeAccentHex(inputHex, bgHex) {
    const bg = bgHex || THEME.bgCard;
    const parsed = hexToRgb(inputHex);
    if (!parsed) return THEME.pinkPrimary;

    let { h, s, l } = rgbToHsl(parsed.r, parsed.g, parsed.b);

    // Hard no-orange guard: remap hue 18..62 deg to rose-crimson (338 deg) or dusty rose (342 deg)
    if (h >= 18 && h <= 62) {
      h = s >= 45 ? 338 : 344;
      s = Math.max(55, Math.min(82, s));
      l = Math.max(58, Math.min(72, l));
    }

    // Ensure chromatic readability against dark background (WCAG AA >= 4.5:1)
    let rgb = hslToRgb(h, s, l);
    let hex = rgbToHex(rgb.r, rgb.g, rgb.b);
    let tries = 0;
    while (contrastRatio(hex, bg) < 4.5 && l < 88 && tries < 24) {
      l = Math.min(88, l + 3);
      rgb = hslToRgb(h, s, l);
      hex = rgbToHex(rgb.r, rgb.g, rgb.b);
      tries += 1;
    }

    // Re-check final RGB hue to guarantee zero drift back into 18..62 deg
    const finalHsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    if (finalHsl.h >= 18 && finalHsl.h <= 62) {
      return THEME.pinkPrimary;
    }
    return contrastRatio(hex, bg) >= 4.5 ? hex : THEME.pinkSoft;
  }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  let toastTimer = 0;
  function showToast(message, durationMs) {
    const host = document.getElementById("toastHost");
    if (!host || !message) return;
    host.textContent = "";
    const el = document.createElement("div");
    el.className = "ba-toast";
    el.textContent = String(message);
    host.appendChild(el);
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (host.contains(el)) el.remove();
    }, Number(durationMs) || 2400);
  }

  BA.config = Object.freeze({
    APP_VERSION,
    APP_BUILD,
    STATE_SCHEMA_VERSION,
    THEME,
    TABS,
    hexToRgb,
    rgbToHex,
    rgbToHsl,
    hslToRgb,
    contrastRatio,
    sanitizeAccentHex,
    esc,
    showToast
  });
})();

/* Old-app icons, reused byte-for-byte (same viewBox 0 0 24 24, same stroke width, same path data).
   Source: origin/gemini-v177 android/app/src/main/assets/public/index.html (bottom nav + header).
   NEVER redraw, never redesign, never substitute a different icon set. */
(function initIconsAndUiKit() {
  const BA = (window.__BA178 = window.__BA178 || {});
  const cfg = BA.config;

  const ICONS = Object.freeze({
    home: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11.47 3.84a.75.75 0 011.06 0l8.69 8.69a.75.75 0 101.06-1.06l-8.689-8.69a2.25 2.25 0 00-3.182 0l-8.69 8.69a.75.75 0 001.061 1.06l8.69-8.69z"/><path d="M12 5.432l8.159 8.159c.03.03.06.058.091.086v6.198c0 1.035-.84 1.875-1.875 1.875H15a.75.75 0 01-.75-.75v-4.5a.75.75 0 00-.75-.75h-3a.75.75 0 00-.75.75V21a.75.75 0 01-.75.75H5.625a1.875 1.875 0 01-1.875-1.875v-6.198a2.29 2.29 0 00.091-.086L12 5.43z"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3.5" y="3.5" width="7.2" height="7.2" rx="1.8"/><rect x="13.3" y="3.5" width="7.2" height="7.2" rx="1.8"/><rect x="3.5" y="13.3" width="7.2" height="7.2" rx="1.8"/><rect x="13.3" y="13.3" width="7.2" height="7.2" rx="1.8"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><polyline points="7 10 12 15 17 10"/><path d="M5 19h14"/></svg>',
    collection: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7.5 3.5h9a1 1 0 010 2h-9a1 1 0 010-2zm-2 3.2h13a1 1 0 010 2h-13a1 1 0 010-2z"/><rect x="4" y="10" width="16" height="10.5" rx="2.5"/></svg>',
    cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7.5"/><path d="M20.5 20.5L16.65 16.65"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4.5v15m7.5-7.5h-15"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 18L18 6M6 6l12 12"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.35 6.65L21 11l-6.65 2.35L12 20l-2.35-6.65L3 11l6.65-2.35L12 2z"/></svg>',
    chevDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 9l-7 7-7-7"/></svg>',
    chevLeft: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 19l-7-7 7-7"/></svg>',
    chevRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 13.5"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.09a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>'
  });

  function icon(name) {
    return ICONS[name] || ICONS.play;
  }

  function posterCard(anime, opts) {
    if (!anime) return "";
    const o = opts || {};
    const rank = o.rank ? '<span class="ba-card-rank">' + cfg.esc(String(o.rank)) + '</span>' : "";
    const badge = o.badge ? '<span class="ba-card-badge">' + cfg.esc(String(o.badge)) + '</span>' : "";
    const score = Number(anime.score) > 0
      ? '<span class="ba-card-score">' + icon("star") + cfg.esc(Number(anime.score).toFixed(1)) + '</span>'
      : "";
    const hindi = anime.hindiDub ? '<span class="ba-card-hindi">Hindi Dub</span>' : "";
    const sub = o.sub || "";
    return [
      '<article class="ba-card" data-anime-id="' + cfg.esc(String(anime.id)) + '" data-title="' + cfg.esc(anime.title) + '" tabindex="0" role="button" aria-label="' + cfg.esc(anime.title) + '">',
      '  <div class="ba-card-art">' + rank + badge,
      '    <img class="ba-card-img" src="' + cfg.esc(anime.poster || "") + '" alt="' + cfg.esc(anime.title) + '" loading="' + (o.loading || "lazy") + '" decoding="async" referrerpolicy="no-referrer">',
      '    <span class="ba-card-play">' + icon("play") + '</span>',
      '  </div>',
      '  <h3 class="ba-card-title">' + cfg.esc(anime.title) + '</h3>',
      '  <p class="ba-card-meta">' + score + hindi + (sub ? '<span class="ba-card-sub">' + cfg.esc(sub) + '</span>' : '') + '</p>',
      '</article>'
    ].join("\n");
  }

  function skeletonCards(count) {
    const n = Math.max(1, Math.min(12, Number(count) || 6));
    const out = [];
    for (let i = 0; i < n; i += 1) {
      out.push('<div class="ba-card ba-skeleton" aria-hidden="true"><div class="ba-card-art ba-shimmer"></div><div class="ba-shimmer-line"></div><div class="ba-shimmer-line short"></div></div>');
    }
    return out.join("\n");
  }

  function sectionHead(title, opts) {
    const o = opts || {};
    const count = o.count ? '<span class="ba-sec-count">' + cfg.esc(String(o.count)) + '</span>' : "";
    const action = o.actionHtml || "";
    return '<div class="ba-sec-head"><h2 class="ba-sec-title">' + cfg.esc(title) + '</h2>' + count + action + '</div>';
  }

  function openDetail(animeId) {
    const id = String(animeId || "");
    if (!id) return false;
    if (BA.detail && typeof BA.detail.open === "function") {
      return BA.detail.open(id);
    }
    if (BA.hero && typeof BA.hero.openHeroDetail === "function") {
      return BA.hero.openHeroDetail(id);
    }
    return false;
  }

  BA.icons = ICONS;
  BA.ui = { icon, posterCard, skeletonCards, sectionHead, openDetail };
})();
