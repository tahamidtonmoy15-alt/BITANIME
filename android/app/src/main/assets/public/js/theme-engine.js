(function initThemeEngine() {
const BA = (window.__BA178 = window.__BA178 || {});
const cfg = BA.config;
const PRESETS = {
523: { bgTop: "#0B2115", bgMid: "#07140D", accent: "#34A874" },
106286: { bgTop: "#0A1D35", bgMid: "#071322", accent: "#4DA8F0" },
199: { bgTop: "#231516", bgMid: "#130B0C", accent: "#A66E68" },
578: { bgTop: "#1E1013", bgMid: "#10080A", accent: "#8B5D66" }
};
const PRESET_TITLES = {
myneighbortotoro: 523,
weatheringwithyou: 106286,
spiritedaway: 199,
graveofthefireflies: 578
};
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function hexOf(h, s, l) {
const c = cfg.hslToRgb(h, s, l);
return cfg.rgbToHex(c.r, c.g, c.b);
}
function rgbaOf(hex, a) {
const c = cfg.hexToRgb(hex) || { r: 255, g: 64, b: 129 };
return "rgba(" + c.r + "," + c.g + "," + c.b + "," + a + ")";
}
function normTitle(t) { return String(t || "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
function deriveFromHex(rawHex) {
const rgb = cfg.hexToRgb(String(rawHex || ""));
let h = 338, s = 70, l = 59;
if (rgb) {
const x = cfg.rgbToHsl(rgb.r, rgb.g, rgb.b);
h = x.h; s = x.s; l = x.l;
}
let accent;
if (h >= 18 && h <= 55 && s > 38) {
accent = l < 30 ? hexOf(354, 38, 55) : "#FF4081";
} else {
const aS = (h >= 18 && h <= 62) ? Math.min(s, 29) : clamp(s, 45, 72);
accent = hexOf(h, aS, clamp(l, 48, 62));
}
const bS = clamp(s, 28, 50);
let bL = clamp(l, 10, 15);
if (h >= 18 && h <= 62 && s >= 30) bL = Math.min(bL, 13);
const bgTop = hexOf(h, bS, bL);
const bgMid = hexOf(h, bS, Math.max(8, bL - 2));
return { bgTop: bgTop, bgMid: bgMid, accent: accent };
}
function themeFor(a) {
const al = Number((a && a.anilistId) || 0);
const preset = PRESETS[al] || PRESETS[PRESET_TITLES[normTitle(a && a.title)] || 0];
if (preset) return { bgTop: preset.bgTop, bgMid: preset.bgMid, accent: preset.accent };
return deriveFromHex(a && a.coverColor);
}
function applyToDetail(a) {
const m = document.getElementById("detailModal");
if (!m) return null;
const t = themeFor(a);
m.style.setProperty("--dt-bg-top", t.bgTop);
m.style.setProperty("--dt-surface", t.bgMid);
m.style.setProperty("--dt-accent", t.accent);
m.style.setProperty("--dt-tint", rgbaOf(t.accent, 0.10));
m.style.setProperty("--dt-chip-border", rgbaOf(t.accent, 0.35));
m.style.setProperty("--detail-bg", t.bgTop);
m.style.setProperty("--detail-accent", "#FF4081");
m.style.setProperty("--detail-accent-deep", "#C2185B");
m.style.setProperty("--detail-accent-soft", "#FF80AB");
m.style.setProperty("--detail-tint", rgbaOf(t.accent, 0.10));
return t;
}
function resetDetail() {
const m = document.getElementById("detailModal");
if (!m) return;
["--dt-bg-top", "--dt-surface", "--dt-accent", "--dt-tint", "--dt-chip-border"].forEach(function (k) {
m.style.removeProperty(k);
});
m.style.setProperty("--detail-bg", "#000000");
m.style.setProperty("--detail-accent", "#FF4081");
m.style.setProperty("--detail-tint", "rgba(255,64,129,0.10)");
}
BA.theme = { themeFor: themeFor, deriveFromHex: deriveFromHex, applyToDetail: applyToDetail, resetDetail: resetDetail, PRESETS: PRESETS };
})();
