(function initDetail() {
const BA = (window.__BA178 = window.__BA178 || {});
const cfg = BA.config;
let seq = 0, cur = null, inited = false, pTimer = 0;
function el(id) { return document.getElementById(id); }
function content() { return el("detailContent"); }
function esc(s) { return cfg.esc(s); }
function seasons(a) {
if (Array.isArray(a.seasons) && a.seasons.length) return a.seasons;
return [{ idx: 0, name: "Season 1", format: a.format || "TV", year: a.year || 0, episodes: a.episodes || 1, status: a.status || "FINISHED", poster: a.poster, banner: a.banner }];
}
function woIdx(s) { return String(s.format || "").toUpperCase() === "MOVIE" ? -1 : Number(s.idx || 0); }
function resSeason(a, v) {
const list = seasons(a);
if (Number(v) === -1) { for (let i = 0; i < list.length; i += 1) if (String(list[i].format || "").toUpperCase() === "MOVIE") return list[i]; return list[0]; }
for (let i = 0; i < list.length; i += 1) if (Number(list[i].idx) === Number(v)) return list[i];
return list[0];
}
function fIdx(a, v) { return Number(resSeason(a, v).idx || 0); }
function applyTheme(a) {
if (BA.theme && typeof BA.theme.applyToDetail === "function") { BA.theme.applyToDetail(a); }
else { const m = el("detailModal"); if (m) m.style.setProperty("--detail-accent", "#FF4081"); }
if (String(a.coverColor || "").toUpperCase() === "#FF4081" && a.poster) posterAccent(a);
}
function posterAccent(a) {
const token = cur ? cur.t : 0;
const img = new Image();
img.crossOrigin = "anonymous";
img.onload = function () {
try {
if (!cur || cur.t !== token || String(cur.i) !== String(a.id)) return;
const cv = document.createElement("canvas");
cv.width = 16; cv.height = 16;
const ctx = cv.getContext("2d");
if (!ctx) return;
ctx.drawImage(img, 0, 0, 16, 16);
const d = ctx.getImageData(0, 0, 16, 16).data;
let r = 0, g = 0, b = 0;
for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
const rr = Math.round(r / 256), gg = Math.round(g / 256), bb = Math.round(b / 256);
const hex = cfg.rgbToHex(rr, gg, bb);
if (BA.theme && typeof BA.theme.applyToDetail === "function") BA.theme.applyToDetail({ coverColor: hex });
} catch (_) {}
};
img.src = a.poster;
}
function metaLine(a) {
let p = (a.year > 0 ? a.year + " \u00b7 " : "") + String(a.format || "TV").toUpperCase();
if (Number(a.duration) > 0) p += " \u00b7 " + a.duration + " min";
p += " \u00b7 " + (a.hindiDub ? "Hindi Dub | Sub" : "Sub");
if (a.status === "RELEASING") p += " \u00b7 Ongoing";
else if (a.status === "NOT_YET_RELEASED") p += " \u00b7 Upcoming";
return p;
}
function creditsHtml(a) {
const rows = [];
if (a.studio) rows.push('<div class="dt-credit"><span>Studio</span><strong>' + esc(a.studio) + "</strong></div>");
if (a.director) rows.push('<div class="dt-credit"><span>Director</span><strong>' + esc(a.director) + "</strong></div>");
if (a.cast && a.cast.length) rows.push('<div class="dt-credit"><span>Cast</span><strong>' + esc(a.cast.join(", ")) + "</strong></div>");
return '<div id="detailCredits" class="dt-credits">' + rows.join("") + "</div>";
}
function listLabel(a) { try { var r = BA.catalog.getLibraryRecord(a.id); return r && r.listStatus ? "Watching" : "+ List"; } catch (_) { return "+ List"; } }
function weeklyLabel(a) { try { var r = BA.catalog.getLibraryRecord(a.id); return r && r.inWeekly ? "In Weekly" : "+ Weekly"; } catch (_) { return "+ Weekly"; } }
function infoHtml(a) {
const genres = (a.genres || []).map(function (g) { return '<span class="dt-genre">' + esc(g) + "</span>"; }).join("");
return '<section id="detailInfo" class="dt-info">'
+ '<div class="dt-art"><img id="detailBannerImg" class="dt-banner" src="' + esc(a.banner || a.poster) + '" alt="" referrerpolicy="no-referrer"><div class="dt-tint"></div></div>'
+ '<div class="dt-head"><img id="detailPosterImg" class="dt-poster" src="' + esc(a.poster || "") + '" alt="' + esc(a.title) + '" referrerpolicy="no-referrer">'
+ '<div class="dt-head-copy"><h2 id="detailTitle" class="dt-title">' + esc(a.title) + "</h2>"
+ '<p id="detailMetaLine" class="dt-meta">' + esc(metaLine(a)) + "</p>"
+ (Number(a.score) > 0 ? '<p class="dt-score">' + BA.ui.icon("star") + "<strong>" + Number(a.score).toFixed(1) + "</strong><span>/ 10</span></p>" : "")
+ "</div></div>"
+ (genres ? '<div class="dt-genres">' + genres + "</div>" : "")
+ (a.synopsis ? '<p id="detailSynopsis" class="dt-syn">' + esc(a.synopsis) + "</p>" : "")
+ creditsHtml(a)
+ '<div class="dt-actions">'
+ '<button type="button" class="dt-cta" data-action="watch-e1">' + BA.ui.icon("play") + "<span>Start Watching E1</span></button>"
+ (a.trailerYtId ? '<button type="button" class="dt-ghost" data-action="trailer">' + BA.ui.icon("play") + "<span>Trailer</span></button>" : "")
+ '<button type="button" class="dt-ghost" data-action="toggle-list"><span>' + esc(listLabel(a)) + "</span></button>"
+ '<button type="button" class="dt-ghost" data-action="toggle-weekly"><span>' + esc(weeklyLabel(a)) + "</span></button>"
+ "</div></section>";
}
function woHtml(a, act) {
const items = seasons(a).map(function (s) {
const v = woIdx(s);
const up = String(s.status || "") === "NOT_YET_RELEASED" || Number(s.year) >= 2027;
const on = Number(v) === Number(act);
return '<button type="button" class="dt-wo-item' + (on ? " is-active" : "") + '" data-wo-sidx="' + v + '">'
+ '<img class="dt-wo-p" src="' + esc(s.poster || a.poster) + '" alt="' + esc(s.name) + '" loading="lazy" referrerpolicy="no-referrer">'
+ '<span class="dt-wo-c"><span class="dt-wo-n">' + esc(s.name) + "</span>"
+ '<span class="dt-wo-s">' + esc((s.year > 0 ? s.year + " \u00b7 " : "") + String(s.format || "TV").toUpperCase() + " \u00b7 " + Math.max(1, Number(s.episodes || 1)) + " EP") + "</span></span>"
+ (up ? '<span class="dt-wo-u">Upcoming</span>' : "") + "</button>";
}).join("\n");
return '<section id="detailWatchOrder" class="dt-sec"><h3 class="dt-sec-t">Watch Order</h3><div class="dt-wo">' + items + "</div></section>";
}
function galCards(stills) {
return (stills || []).map(function (st, i) {
return '<figure class="dt-gal-item"><img src="' + esc(st.url) + '" alt="' + esc(st.label || "") + '" loading="' + (i < 2 ? "eager" : "lazy") + '" referrerpolicy="no-referrer"><figcaption>' + esc(st.label || "") + "</figcaption></figure>";
}).join("\n");
}
function galHtml(a, v, stills) {
const cards = galCards(stills);
const body = cards || '<div class="dt-shimmer"></div><div class="dt-shimmer"></div><div class="dt-shimmer"></div>';
return '<section id="detailGallery" class="dt-sec"><h3 class="dt-sec-t">Gallery</h3><div id="dtGalGrid" class="dt-gal" data-gallery-key="' + esc(a.id + "::" + v) + '">' + body + "</div></section>";
}
function epRows(a, v, eps) {
const fi = String(fIdx(a, v));
const lib = BA.catalog.getLibraryRecord(a.id);
const watched = (lib && lib.watchedEps && Array.isArray(lib.watchedEps[fi])) ? lib.watchedEps[fi] : [];
return (eps || []).map(function (e) {
const done = watched.indexOf(Number(e.ep)) !== -1;
return '<button type="button" class="dt-ep' + (done ? " is-watched" : "") + '" data-ep="' + Number(e.ep) + '"><img class="dt-ep-t" src="' + esc(e.thumb || a.poster) + '" alt="" loading="lazy" referrerpolicy="no-referrer"><span class="dt-ep-c"><span class="dt-ep-n">' + esc(e.title || ("Episode " + e.ep)) + '</span><span class="dt-ep-s">Episode ' + Number(e.ep) + (done ? " \u00b7 Watched" : "") + '</span></span><span class="dt-ep-p">' + BA.ui.icon("play") + "</span></button>";
}).join("\n");
}
function epsHtml(a, v, eps) {
return '<section id="detailEpisodes" class="dt-sec"><h3 class="dt-sec-t">Episodes \u00b7 ' + esc(resSeason(a, v).name) + '</h3><div id="dtEpList" class="dt-ep-list">' + epRows(a, v, eps) + "</div></section>";
}
function videoHtml(a, v, epNum) {
const season = resSeason(a, v);
const eps = BA.api.buildLocalEpisodes(a, Number(season.idx || 0));
const ep = eps.filter(function (e) { return Number(e.ep) === Number(epNum); })[0] || eps[0] || { ep: 1, title: "Episode 1", thumb: a.banner || a.poster };
return '<section id="detailVideo" class="dt-video">'
+ '<div class="dt-player is-player-active" id="detailPlayer"><img class="dt-player-art" src="' + esc(ep.thumb || a.banner || a.poster) + '" alt="' + esc(ep.title || "") + '" referrerpolicy="no-referrer">'
+ '<button type="button" class="dt-player-btn" data-action="play-video">' + BA.ui.icon("play") + "</button></div>"
+ '<h2 id="detailTitle" class="dt-title">' + esc(a.title) + "</h2>"
+ '<p class="dt-meta">' + esc(season.name + " \u00b7 Episode " + Number(ep.ep) + (ep.title ? " \u00b7 " + ep.title : "")) + "</p>"
+ '<button type="button" class="dt-ghost" data-action="back-detail"><span>Back to details</span></button></section>';
}
function verify(a) {
const t = el("detailTitle");
if (!t || t.textContent !== a.title) return false;
if (cur.m === "video") return true;
const p = el("detailPosterImg");
return Boolean(p) && p.getAttribute("src") === a.poster;
}
function render() {
if (!cur) return false;
const a = cur.a, c = content();
if (!c) return false;
const prev = c.innerHTML, fi = fIdx(a, cur.v);
const body = cur.m === "video" ? videoHtml(a, cur.v, cur.e)
: infoHtml(a) + woHtml(a, cur.v) + galHtml(a, cur.v, BA.api.buildLocalStills(a, fi)) + epsHtml(a, cur.v, BA.api.buildLocalEpisodes(a, fi));
c.innerHTML = '<div id="detailSheet" class="dt-sheet" data-anime-id="' + esc(a.id) + '" data-mode="' + cur.m + '">' + body + "</div>";
if (!verify(a)) {
c.innerHTML = prev;
console.error("v178 detail guard: painted anime mismatch for " + a.id);
return false;
}
const head = el("detailHeaderTitle");
if (head) head.textContent = a.title;
return true;
}
function refresh(token) {
if (!cur || cur.t !== token || cur.m !== "detail") return;
const a = cur.a, v = cur.v, fi = fIdx(a, v);
let res = null;
try { res = BA.api.fetchEpisodeMetaAndStills(a.id, fi); } catch (_) { res = null; }
if (!res || typeof res.then !== "function") return;
res.then(function (r) {
if (!cur || cur.t !== token || cur.m !== "detail") return;
if (String(cur.v) !== String(v) || String(cur.i) !== String(a.id)) return;
const grid = el("dtGalGrid");
if (grid) {
const stills = (r && Array.isArray(r.stills) && r.stills.length) ? r.stills : BA.api.buildLocalStills(cur.a, fIdx(cur.a, cur.v));
grid.setAttribute("data-gallery-key", a.id + "::" + v);
grid.innerHTML = galCards(stills);
}
const list = el("dtEpList");
if (list) {
const eps = (r && Array.isArray(r.episodes) && r.episodes.length) ? r.episodes : BA.api.buildLocalEpisodes(cur.a, fIdx(cur.a, cur.v));
list.innerHTML = epRows(cur.a, cur.v, eps);
}
}).catch(function () {});
}
function enrich(token) {
if (!cur || cur.t !== token) return;
const id = cur.i;
let res = null;
try { res = BA.api.enrichAnimeById(id); } catch (_) { res = null; }
if (!res || typeof res.then !== "function") return;
res.then(function (r) {
if (!cur || cur.t !== token || String(cur.i) !== String(id)) return;
const f = r && r.anime;
if (!f || !BA.catalog.verifyRenderTarget(id, f)) return;
cur.a = f;
const cr = el("detailCredits");
if (cr) cr.outerHTML = creditsHtml(f);
const syn = el("detailSynopsis");
if (syn && f.synopsis) syn.textContent = f.synopsis;
const meta = el("detailMetaLine");
if (meta) meta.textContent = metaLine(f);
}).catch(function () {});
}
function open(id, opts) {
const o = opts || {};
if (!BA.catalog || !BA.router) return false;
const tid = String(id || "");
if (!tid) return false;
const a = BA.catalog.getAnimeById(tid);
if (!a || !BA.catalog.verifyRenderTarget(tid, a)) return false;
if (cur && cur.c) { try { cur.c.abort(); } catch (_) {} }
if (pTimer) { clearTimeout(pTimer); pTimer = 0; }
const token = ++seq;
cur = { i: tid, a: a, v: (o.seasonIdx !== undefined && o.seasonIdx !== null) ? Number(o.seasonIdx) : 0, m: o.episode ? "video" : "detail", e: Number(o.episode || 0), t: token, c: typeof AbortController === "function" ? new AbortController() : null };
applyTheme(a);
if (!render()) { cur = null; return false; }
BA.router.openOverlay("detailModal");
try { if (window.BitAnimeAndroid && BitAnimeAndroid.setDetailEdgeExclusion) BitAnimeAndroid.setDetailEdgeExclusion(true); } catch (_) {}
const sh = el("detailSheet");
if (sh) sh.scrollTop = 0;
if (cur.m === "detail") { refresh(token); enrich(token); }
return true;
}
function selectSeason(v) {
if (!cur || cur.m !== "detail") return false;
const val = Number(v);
if (!seasons(cur.a).some(function (s) { return woIdx(s) === val; })) return false;
cur.v = val;
const wo = el("detailWatchOrder");
if (wo) wo.outerHTML = woHtml(cur.a, val);
const gal = el("detailGallery");
if (gal) gal.outerHTML = galHtml(cur.a, val, BA.api.buildLocalStills(cur.a, fIdx(cur.a, val)));
const eps = el("detailEpisodes");
if (eps) eps.outerHTML = epsHtml(cur.a, val, BA.api.buildLocalEpisodes(cur.a, fIdx(cur.a, val)));
refresh(cur.t);
return true;
}
function dropPlayer() {
if (pTimer) clearTimeout(pTimer);
pTimer = setTimeout(function () {
if (!cur || cur.m !== "video") return;
const p = el("detailPlayer");
if (p) p.classList.remove("is-player-active");
}, 500);
}
function hasVideo(a, v, epNum) {
try {
if (!BA.cloud || typeof BA.cloud.getAssignments !== "function") return false;
const asg = BA.cloud.getAssignments();
const al = String(Number(a.anilistId || 0));
const si = String(fIdx(a, v));
const rec = asg && asg.episodes && asg.episodes[al] && asg.episodes[al][si] && asg.episodes[al][si][String(Math.max(1, Number(epNum) || 1))];
return Boolean(rec && rec.driveFileId);
} catch (_) { return false; }
}
function playEpisode(epNum) {
if (!cur) return false;
const ep = Math.max(1, Number(epNum) || 1);
if (!hasVideo(cur.a, cur.v, ep)) { cfg.showToast("No video uploaded for this episode yet"); return false; }
cur.m = "video";
cur.e = ep;
try {
const lib = BA.catalog.getLibraryRecord(cur.i);
const fi = String(fIdx(cur.a, cur.v));
const w = (lib.watchedEps && Array.isArray(lib.watchedEps[fi])) ? lib.watchedEps[fi] : [];
if (w.indexOf(ep) === -1) w.push(ep);
const next = Object.assign({}, lib.watchedEps || {});
next[fi] = w;
BA.catalog.setLibraryRecord(cur.i, { watchedEps: next });
} catch (_) {}
if (!render()) { cur.m = "detail"; render(); return false; }
dropPlayer();
return true;
}
function backToDetail() {
if (!cur) return false;
cur.m = "detail";
cur.e = 0;
if (!render()) return false;
refresh(cur.t);
return true;
}
function init() {
if (inited) return true;
const c = content();
if (!c || !BA.catalog) return false;
inited = true;
c.addEventListener("click", function (e) {
if (!cur) return;
const t = e.target && e.target.closest ? e.target : null;
if (!t) return;
const wo = t.closest("[data-wo-sidx]");
if (wo) { selectSeason(wo.getAttribute("data-wo-sidx")); return; }
const epBtn = t.closest("[data-ep]");
if (epBtn) { playEpisode(epBtn.getAttribute("data-ep")); return; }
const act = t.closest("[data-action]");
if (!act) return;
const a = act.getAttribute("data-action");
if (a === "watch-e1") playEpisode(1);
else if (a === "trailer") { if (BA.trailers) BA.trailers.open(cur.i); }
else if (a === "toggle-list") { if (BA.mylist) { var ns = BA.mylist.toggleList(cur.i); var sp = act.querySelector("span"); if (sp) sp.textContent = ns ? "Watching" : "+ List"; } }
else if (a === "toggle-weekly") { if (BA.weekly) { var on = BA.weekly.toggleWeekly(cur.i); var sp2 = act.querySelector("span"); if (sp2) sp2.textContent = on ? "In Weekly" : "+ Weekly"; } }
else if (a === "back-detail") backToDetail();
else if (a === "play-video") {
const p = el("detailPlayer");
if (p) { p.classList.add("is-player-active"); dropPlayer(); }
}
});
if (BA.state && BA.state.subscribe) {
BA.state.subscribe(function (_st, reason) {
if (reason === "overlay-close:detailModal") {
if (pTimer) { clearTimeout(pTimer); pTimer = 0; }
if (cur && cur.c) { try { cur.c.abort(); } catch (_) {} }
if (BA.theme && typeof BA.theme.resetDetail === "function") BA.theme.resetDetail();
try { if (window.BitAnimeAndroid && BitAnimeAndroid.setDetailEdgeExclusion) BitAnimeAndroid.setDetailEdgeExclusion(false); } catch (_) {}
cur = null;
}
});
}
return true;
}
BA.detail = {
init: init,
open: open,
selectSeason: selectSeason,
playEpisode: playEpisode,
getCurrentId: function () { return cur ? cur.i : ""; },
};
})();
