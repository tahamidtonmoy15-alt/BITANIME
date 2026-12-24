// BitAnime Pro v178.0 (Build 260) — Configuration, Theme Constants & Hue/Contrast Guard
(function initConfig() {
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
