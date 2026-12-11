import fs from "node:fs";
import path from "node:path";

const root = process.argv[2] || process.cwd();
const htmlPath = path.join(root, "android/app/src/main/assets/public/index.html");
const gradlePath = path.join(root, "android/app/build.gradle");

function replaceOnce(source, from, to, label) {
  const at = source.indexOf(from);
  if (at < 0) throw new Error("Missing anchor: " + label);
  if (source.indexOf(from, at + from.length) >= 0) throw new Error("Ambiguous anchor: " + label);
  return source.slice(0, at) + to + source.slice(at + from.length);
}

let html = fs.readFileSync(htmlPath, "utf8");

const css = [
  '<style id="v1519CloudScrollAndAndroidPerfFix">',
  '#v1517CloudAnimeModal{position:fixed!important;inset:0!important;z-index:100000!important;display:flex;align-items:flex-end!important;justify-content:center!important;padding:0!important;overflow:hidden!important;overscroll-behavior:contain!important;touch-action:pan-y!important;}',
  '#v1517CloudAnimeModal.hidden{display:none!important;}',
  '#v1517CloudAnimeModal>.liquid-sheet{display:flex!important;flex-direction:column!important;width:100%!important;max-width:640px!important;height:min(86dvh,780px)!important;max-height:86dvh!important;min-height:0!important;margin:auto 0 0!important;overflow:hidden!important;flex:0 1 auto!important;}',
  '#v1517CloudAnimeModal>.liquid-sheet>div:first-child{flex:0 0 auto!important;}',
  '#v1517CloudSheetBody{display:block!important;flex:1 1 auto!important;min-height:0!important;max-height:none!important;height:auto!important;overflow-x:hidden!important;overflow-y:auto!important;-webkit-overflow-scrolling:touch!important;overscroll-behavior-y:contain!important;touch-action:pan-y!important;padding-bottom:max(20px,env(safe-area-inset-bottom,0px))!important;}',
  '@media(min-width:640px){#v1517CloudAnimeModal{align-items:center!important;padding:20px!important;}#v1517CloudAnimeModal>.liquid-sheet{width:min(100%,520px)!important;height:min(80dvh,760px)!important;max-height:80dvh!important;margin:auto!important;border-radius:24px!important;}}',
  '@media(max-width:767px){body.is-android-apk .liquid-glass-header,body.is-android-apk .liquid-glass-dock,body.is-android-apk .liquid-glass-panel,body.is-android-apk .liquid-modal-backdrop,body.is-android-apk #v1517CloudAnimeModal>.liquid-sheet{-webkit-backdrop-filter:none!important;backdrop-filter:none!important;}body.is-android-apk .liquid-glass-header,body.is-android-apk .liquid-glass-dock{box-shadow:0 4px 18px rgba(0,0,0,.42)!important;}}',
  '</style>'
].join("\n");
if (!html.includes('id="v1519CloudScrollAndAndroidPerfFix"')) {
  html = replaceOnce(html, "</head>", css + "\n</head>", "head style insertion");
}

html = replaceOnce(
  html,
  '        "v150HindiQuickAddModal",\n        "v150DownloadEpisodesModal"\n      ];',
  '        "v150HindiQuickAddModal",\n        "v150DownloadEpisodesModal",\n        "v1517CloudAnimeModal"\n      ];',
  "body scroll lock modal list"
);

html = replaceOnce(
  html,
  '          || !document.getElementById("addAnimeModal")?.classList.contains("hidden");',
  '          || !document.getElementById("addAnimeModal")?.classList.contains("hidden")\n          || !document.getElementById("v1517CloudAnimeModal")?.classList.contains("hidden");',
  "pull to refresh modal guard"
);

html = replaceOnce(
  html,
  '          const sp = document.getElementById("topSettingsPopover");',
  '          const cloudSheet = document.getElementById("v1517CloudAnimeModal");\n          if (cloudSheet && !cloudSheet.classList.contains("hidden")) {\n            if (typeof window.__v1519CloseCloudAnimeEpisodesSheet === "function") window.__v1519CloseCloudAnimeEpisodesSheet();\n            return "handled";\n          }\n          const sp = document.getElementById("topSettingsPopover");',
  "Android Back closes Cloud sheet"
);

html = replaceOnce(
  html,
  '          const anyOpen = ["detailModal", "mobileSearchOverlay", "newsHubModal", "weeklyPickerModal", "heroCustomModal", "trailerModal", "addAnimeModal"]',
  '          const anyOpen = ["detailModal", "mobileSearchOverlay", "newsHubModal", "weeklyPickerModal", "heroCustomModal", "trailerModal", "addAnimeModal", "v1517CloudAnimeModal"]',
  "visibility recovery modal list"
);

const helpers = [
'      let _v1519CloudSheetEpisodes = [];',
'      let _v1519CloudSheetAnime = null;',
'      let _v1519CloudSheetCursor = 0;',
'      let _v1519CloudSheetScrollTarget = null;',
'      const _V1519_CLOUD_SHEET_BATCH = 24;',
'',
'      function _v1519RenderCloudEpisodeRow(ep) {',
'        const matched = _v1519CloudSheetAnime;',
'        const sIdx = matched ? resolveSeasonIdxForCloud(matched, ep) : 0;',
'        const sName = matched?.seasons?.[sIdx]?.name || ep.sTag;',
'        const dlKey = matched ? (String(matched.id) + "_s" + sIdx + "_ep" + ep.epNum) : "";',
'        const saved = Boolean(dlKey && typeof window.__v150IsDownloadedKey === "function" && window.__v150IsDownloadedKey(dlKey));',
'        const prog = ep.driveFileId ? _activeDownloadProgress.get(String(ep.driveFileId)) : null;',
'        const downloading = Boolean(prog && prog.state === "downloading");',
'        const epLine = (ep.isMovie || String(matched?.seasons?.[sIdx]?.format || "").toUpperCase() === "MOVIE") ? sName : (sName + " · Episode " + ep.epNum);',
'        const status = downloading ? ("Downloading " + prog.percent + "%") : (saved ? "Offline ✓" : "");',
'        const statusClass = downloading ? "text-cyan-300" : "text-emerald-300";',
'        return \'<div class="flex items-center justify-between gap-2.5 p-3 rounded-2xl bg-white/[0.05] border border-white/10" data-cloud-row-id="\' + _hxEscape(ep.id) + \'">\' +',
'          \'<div class="min-w-0 flex-1 space-y-0.5"><p class="text-[13px] font-bold text-white truncate">\' + _hxEscape(epLine) + \'</p>\' +',
'          \'<p class="font-mono-tech text-[10px] text-slate-400 truncate">\' + _hxEscape(ep.epTag) + \' · \' + formatBytesReadable(ep.size) + \' <span data-cloud-ep-status class="\' + statusClass + \'">\' + status + \'</span></p></div>\' +',
'          \'<div class="flex items-center gap-1.5 shrink-0">\' +',
'          \'<button type="button" data-cloud-play-id="\' + _hxEscape(ep.id) + \'" class="v151-cloud-play-btn">▶ PLAY</button>\' +',
'          \'<button type="button" data-cloud-offline-id="\' + _hxEscape(ep.id) + \'" title="Download Offline Copy" class="v151-cloud-mini-btn" style="\' + (saved ? "color:#34D399;border-color:rgba(52,211,153,0.45);" : "") + \'">\' + (downloading ? (prog.percent + "%") : (saved ? "✓" : "↓")) + \'</button>\' +',
'          \'<button type="button" data-cloud-del-id="\' + _hxEscape(ep.id) + \'" title="Permanently Delete from Google Drive" class="v151-cloud-mini-btn" style="color:#FDA4AF;border-color:rgba(244,63,94,0.35);">🗑</button></div></div>\';',
'      }',
'',
'      function _v1519AppendCloudEpisodeBatch(bodyEl) {',
'        if (!bodyEl || _v1519CloudSheetCursor >= _v1519CloudSheetEpisodes.length) return;',
'        const end = Math.min(_v1519CloudSheetEpisodes.length, _v1519CloudSheetCursor + _V1519_CLOUD_SHEET_BATCH);',
'        const chunk = _v1519CloudSheetEpisodes.slice(_v1519CloudSheetCursor, end).map(_v1519RenderCloudEpisodeRow).join("");',
'        if (chunk) { const range = document.createRange(); bodyEl.appendChild(range.createContextualFragment(chunk)); }',
'        _v1519CloudSheetCursor = end;',
'      }',
'',
'      function _v1519OnCloudSheetScroll() {',
'        const bodyEl = _v1519CloudSheetScrollTarget;',
'        if (!bodyEl || _v1519CloudSheetCursor >= _v1519CloudSheetEpisodes.length) return;',
'        if (bodyEl.scrollTop + bodyEl.clientHeight >= bodyEl.scrollHeight - 220) _v1519AppendCloudEpisodeBatch(bodyEl);',
'      }',
'',
'      function closeCloudAnimeEpisodesSheet() {',
'        const modal = document.getElementById("v1517CloudAnimeModal");',
'        const bodyEl = document.getElementById("v1517CloudSheetBody");',
'        if (modal) { modal.classList.add("hidden"); modal.classList.remove("flex"); }',
'        if (bodyEl) { bodyEl.innerHTML = ""; bodyEl.scrollTop = 0; }',
'        _activeCloudSheetKey = ""; _v1519CloudSheetEpisodes = []; _v1519CloudSheetAnime = null; _v1519CloudSheetCursor = 0; _v1519CloudSheetScrollTarget = null;',
'        if (typeof syncBodyScrollLock === "function") syncBodyScrollLock();',
'      }',
'      window.__v1519CloseCloudAnimeEpisodesSheet = closeCloudAnimeEpisodesSheet;',
'',
'      function openCloudAnimeEpisodesSheet(groupKey) {'
].join("\n");

html = replaceOnce(
  html,
  '      function openCloudAnimeEpisodesSheet(groupKey) {',
  helpers,
  "Cloud episode sheet helpers"
);

html = replaceOnce(
  html,
  '        if (!modal || !bodyEl) return;\n\n        _activeCloudSheetKey = groupKey;',
  '        if (!modal || !bodyEl) return;\n        if (modal.parentElement !== document.body) document.body.appendChild(modal);\n        if (typeof activeNav !== "undefined" && activeNav !== "CLOUD") { activeNav = "CLOUD"; if (typeof renderAll === "function") renderAll(); }\n        if (typeof window.__v150RestoreDockToActiveNav === "function") window.__v150RestoreDockToActiveNav();\n\n        _activeCloudSheetKey = groupKey;',
  "Cloud sheet portal and Cloud dock selection"
);

const eagerStart = '        bodyEl.innerHTML = eps.map(ep => {';
const eagerEnd = '        }).join("");';
const a = html.indexOf(eagerStart);
if (a < 0) throw new Error("Missing anchor: Cloud eager render start");
const b0 = html.indexOf(eagerEnd, a);
if (b0 < 0) throw new Error("Missing anchor: Cloud eager render end");
const b = b0 + eagerEnd.length;
const lazyRows = [
'        _v1519CloudSheetEpisodes = eps; _v1519CloudSheetAnime = matched; _v1519CloudSheetCursor = 0;',
'        bodyEl.innerHTML = ""; bodyEl.scrollTop = 0; _v1519CloudSheetScrollTarget = bodyEl;',
'        if (bodyEl.dataset.v1519ScrollBound !== "1") { bodyEl.addEventListener("scroll", _v1519OnCloudSheetScroll, { passive: true }); bodyEl.dataset.v1519ScrollBound = "1"; }',
'        _v1519AppendCloudEpisodeBatch(bodyEl);'
].join("\n");
html = html.slice(0, a) + lazyRows + html.slice(b);

html = replaceOnce(
  html,
  '      document.getElementById("v151CloseCloudSheetBtn")?.addEventListener("click", () => {\n        const m = document.getElementById("v1517CloudAnimeModal");\n        if (m) { m.classList.add("hidden"); m.classList.remove("flex"); }\n        _activeCloudSheetKey = "";\n      });',
  '      document.getElementById("v1517CloseCloudSheetBtn")?.addEventListener("click", closeCloudAnimeEpisodesSheet);',
  "Cloud close button ID"
);

html = replaceOnce(
  html,
  '          openCatBtn.onclick = () => {\n            modal.classList.add("hidden");\n            modal.classList.remove("flex");\n            if (matched && typeof openAnimeDetail === "function") {',
  '          openCatBtn.onclick = () => {\n            closeCloudAnimeEpisodesSheet();\n            if (matched && typeof openAnimeDetail === "function") {',
  "Cloud Open Page close path"
);

html = replaceOnce(
  html,
  '        modal.classList.remove("hidden");\n        modal.classList.add("flex");\n      }\n\n      document.getElementById("v1517CloseCloudSheetBtn")?.addEventListener("click", closeCloudAnimeEpisodesSheet);',
  '        modal.classList.remove("hidden");\n        modal.classList.add("flex");\n        if (typeof syncBodyScrollLock === "function") syncBodyScrollLock();\n        requestAnimationFrame(() => { if (bodyEl.isConnected) bodyEl.scrollTop = 0; });\n      }\n\n      document.getElementById("v1517CloseCloudSheetBtn")?.addEventListener("click", closeCloudAnimeEpisodesSheet);',
  "Cloud show and body lock"
);

html = replaceOnce(
  html,
  '        if (e.target && e.target.id === "v1517CloudAnimeModal") {\n          e.target.classList.add("hidden");\n          e.target.classList.remove("flex");\n          _activeCloudSheetKey = "";\n          return;\n        }',
  '        if (e.target && e.target.id === "v1517CloudAnimeModal") { closeCloudAnimeEpisodesSheet(); return; }',
  "Cloud backdrop close"
);

const progressStart = '          const dlLbl = document.getElementById("v150BelowDownloadLabel");';
const progressAt = html.indexOf(progressStart, html.indexOf('window.__onBitAnimeDriveDownloadProgress = function(ev)'));
if (progressAt < 0) throw new Error("Missing anchor: Cloud download progress start");
const progressEndText = '          renderCloudSection();';
const progressEnd0 = html.indexOf(progressEndText, progressAt);
if (progressEnd0 < 0) throw new Error("Missing anchor: Cloud progress render call");
const progressEnd = progressEnd0 + progressEndText.length;
const progressPatch = [
'          const dlLbl = document.getElementById("v150BelowDownloadLabel");',
'          if (dlLbl && p.animeId && String(p.animeId) === String(currentDetailAnimeId) && p.state === "downloading") dlLbl.textContent = "Downloading " + p.percent + "%…";',
'          // Update the visible episode row only; do not rebuild the Cloud grid on each progress tick.',
'          const rows = document.querySelectorAll("#v1517CloudSheetBody [data-cloud-row-id]");',
'          for (const row of rows) {',
'            if (row.getAttribute("data-cloud-row-id") !== fid) continue;',
'            const statusEl = row.querySelector("[data-cloud-ep-status]");',
'            const offBtn = row.querySelector("[data-cloud-offline-id]");',
'            if (p.state === "downloading") {',
'              const pct = Math.max(1, Math.min(100, Number(p.percent) || 1));',
'              if (statusEl) { statusEl.textContent = "Downloading " + pct + "%"; statusEl.className = "text-cyan-300"; }',
'              if (offBtn) offBtn.textContent = pct + "%";',
'            } else {',
'              const rec = cloudEpisodes.find(x => String(x.id) === fid);',
'              const anime = rec ? findCatalogAnimeForCloud(rec.animeTitle) : null;',
'              const sIdx = rec && anime ? resolveSeasonIdxForCloud(anime, rec) : 0;',
'              const key = rec && anime ? String(anime.id) + "_s" + sIdx + "_ep" + rec.epNum : "";',
'              const saved = Boolean(key && typeof window.__v150IsDownloadedKey === "function" && window.__v150IsDownloadedKey(key));',
'              if (statusEl) { statusEl.textContent = saved ? "Offline ✓" : ""; statusEl.className = saved ? "text-emerald-300" : "text-slate-400"; }',
'              if (offBtn) offBtn.textContent = saved ? "✓" : "↓";',
'            }',
'            break;',
'          }'
].join("\n");
html = html.slice(0, progressAt) + progressPatch + html.slice(progressEnd);

fs.writeFileSync(htmlPath, html, "utf8");

let gradle = fs.readFileSync(gradlePath, "utf8");
gradle = replaceOnce(gradle, "versionCode 193", "versionCode 194", "Gradle versionCode 193");
gradle = replaceOnce(gradle, 'versionName "151.8"', 'versionName "151.9"', "Gradle versionName 151.8");
fs.writeFileSync(gradlePath, gradle, "utf8");

console.log("Applied v151.9 Cloud modal scroll/portal fix, correct close and Back handling, Cloud dock state, incremental episodes, in-place download progress updates, Android blur reduction, and Build 194 version bump.");
