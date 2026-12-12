import fs from "node:fs";
import path from "node:path";

const root = process.argv[2] || process.cwd();
const htmlPath = path.join(root, "android/app/src/main/assets/public/index.html");

function once(source, from, to, label) {
  const n = source.split(from).length - 1;
  if (n !== 1) throw new Error("Expected one HTML anchor for " + label + ", found " + n);
  return source.replace(from, to);
}
function rangeOnce(source, start, end, replacement, label) {
  const a = source.indexOf(start);
  if (a < 0 || source.indexOf(start, a + start.length) >= 0) throw new Error("Missing or ambiguous start for " + label);
  const b = source.indexOf(end, a + start.length);
  if (b < 0) throw new Error("Missing end for " + label);
  return source.slice(0, a) + replacement + source.slice(b);
}
let html = fs.readFileSync(htmlPath, "utf8");

const style = [
'<style id="v15112CloudUploadPremiumUI">',
'#v150DriveLibraryList{overflow-anchor:none;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;}',
'.v15112-cloud-row{content-visibility:auto;contain-intrinsic-size:58px;contain:layout paint;}',
'.v15112-cloud-delete{min-width:54px;min-height:34px;border:1px solid rgba(251,113,133,.30);background:rgba(244,63,94,.10);color:#fda4af;border-radius:10px;font-size:9px;font-weight:800;letter-spacing:.04em;}',
'.v15112-cloud-delete:disabled{opacity:.45;}',
'.v15112-dl-status{font:800 9px "JetBrains Mono",monospace;letter-spacing:.02em;}',
'#v15112UploadPanel{border:1px solid rgba(52,211,153,.24);background:linear-gradient(145deg,rgba(16,185,129,.10),rgba(15,23,42,.74) 55%,rgba(8,12,20,.94));box-shadow:0 12px 30px rgba(0,0,0,.20),inset 0 1px rgba(255,255,255,.035);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);}',
'#v15112UploadFill{background:linear-gradient(90deg,#34d399,#67e8f9);box-shadow:0 0 12px rgba(52,211,153,.35);}',
'@media(max-width:767px){#v15112UploadPanel{backdrop-filter:none;-webkit-backdrop-filter:none;}}',
'</style>'
].join("\n");
html = once(html, "</head>", style + "\n</head>", "premium Cloud styles");

const oldTrack = [
'            <div id="v150DriveProgressTrack" class="hidden h-1.5 rounded-full bg-white/10 overflow-hidden">',
'              <div id="v150DriveProgressFill" class="h-full w-0 rounded-full bg-emerald-400 transition-[width] duration-200"></div>',
'            </div>'
].join("\n");
const uploadPanel = [
'            <div id="v150DriveProgressTrack" class="hidden h-1.5 rounded-full bg-white/10 overflow-hidden"><div id="v150DriveProgressFill" class="h-full w-0 rounded-full bg-emerald-400 transition-[width] duration-200"></div></div>',
'            <section id="v15112UploadPanel" class="hidden mt-3 rounded-2xl p-3.5 space-y-3" aria-live="polite">',
'              <div class="flex items-start justify-between gap-3"><div class="min-w-0 flex-1"><p class="text-[10px] font-extrabold uppercase tracking-[.16em] text-emerald-300">Cloud transfer</p><p id="v15112UploadMessage" class="mt-1 text-[11px] font-semibold text-white truncate">Preparing upload…</p><p id="v15112UploadFile" class="mt-1 text-[10px] text-slate-400 truncate">Waiting for file</p></div><div class="text-right shrink-0"><p id="v15112UploadPercent" class="text-xl font-black tabular-nums text-emerald-300">0%</p><p id="v15112UploadBatch" class="mt-0.5 text-[9px] text-slate-500">0 / 0 files</p></div></div>',
'              <div class="h-2 rounded-full overflow-hidden bg-white/10"><div id="v15112UploadFill" class="h-full rounded-full transition-[width] duration-200" style="width:0%"></div></div>',
'              <div class="grid grid-cols-3 gap-2"><div class="rounded-xl bg-black/20 border border-white/[.06] p-2"><p class="text-[8px] text-slate-500 uppercase tracking-wider">Sent</p><p id="v15112UploadBytes" class="mt-1 text-[10px] font-bold text-white tabular-nums">0 MB / 0 MB</p></div><div class="rounded-xl bg-black/20 border border-white/[.06] p-2"><p class="text-[8px] text-slate-500 uppercase tracking-wider">Speed</p><p id="v15112UploadSpeed" class="mt-1 text-[10px] font-bold text-white tabular-nums">—</p></div><div class="rounded-xl bg-black/20 border border-white/[.06] p-2"><p class="text-[8px] text-slate-500 uppercase tracking-wider">Remaining</p><p id="v15112UploadEta" class="mt-1 text-[10px] font-bold text-white tabular-nums">—</p></div></div>',
'              <div class="flex items-center justify-between gap-2"><p id="v15112UploadConfirmed" class="text-[9px] text-slate-500">Drive confirmed: 0 MB</p><div class="flex items-center gap-2"><button id="v15112UploadRetry" type="button" class="hidden px-3 py-1.5 rounded-full bg-emerald-400 text-slate-950 text-[9px] font-extrabold">RESUME / RETRY</button><button id="v15112UploadDismiss" type="button" class="px-2.5 py-1.5 rounded-full bg-white/[.07] border border-white/10 text-[9px] font-semibold text-slate-400">Hide</button></div></div>',
'            </section>'
].join("\n");
html = once(html, oldTrack, uploadPanel, "premium live upload panel");

const cloudRenderer = [
'      let _v15112CloudSorted = [];',
'      let _v15112CloudRendered = 0;',
'      const _V15112_CLOUD_PAGE_SIZE = 28;',
'      function _v15112AppendCloudRows(list) {',
'        if (!list || _v15112CloudRendered >= _v15112CloudSorted.length) return;',
'        const end = Math.min(_v15112CloudSorted.length, _v15112CloudRendered + _V15112_CLOUD_PAGE_SIZE);',
'        const chunk = _v15112CloudSorted.slice(_v15112CloudRendered,end).map(file => {',
'          const id=_hxEscape(file.id||""),title=_hxEscape(file.animeTitle||file.name||"Anime"),season=String(file.season||1).padStart(2,"0"),episode=String(file.episode||1).padStart(2,"0"),name=_hxEscape(file.name||"Video");',
'          return \'<div class="v15112-cloud-row flex items-center gap-2 rounded-xl bg-white/[.045] border border-white/[.07] px-2.5 py-2"><button type="button" data-cloud-file-id="\' + id + \'" class="min-w-0 flex-1 flex items-center justify-between gap-2 text-left"><span class="min-w-0 flex-1"><span class="block text-[11px] font-semibold text-slate-100 truncate">\' + title + \'</span><span class="block text-[9.5px] text-slate-400 mt-0.5 truncate">S\' + season + \' · EP \' + episode + \' · \' + name + \'</span></span><span class="text-[10px] font-bold text-emerald-300 shrink-0">PLAY ↗</span></button><button type="button" data-cloud-delete-id="\' + id + \'" class="v15112-cloud-delete shrink-0" aria-label="Permanently delete \' + name + \'">DELETE</button></div>\';',
'        }).join("");',
'        if(chunk)list.insertAdjacentHTML("beforeend",chunk);',
'        _v15112CloudRendered=end;',
'      }',
'      function renderDriveCloudLibrary() {',
'        const list=document.getElementById("v150DriveLibraryList"),count=document.getElementById("v150DriveLibraryCount");',
'        if(count)count.textContent=cloudFiles.length+" video"+(cloudFiles.length===1?"":"s");',
'        if(!list)return;',
'        if(!cloudFiles.length){_v15112CloudSorted=[];_v15112CloudRendered=0;list.innerHTML=\'<p class="text-[10px] text-slate-500 py-2">Your synced Drive episodes will appear here.</p>\';return;}',
'        _v15112CloudSorted=[...cloudFiles].sort((a,b)=>String(a.animeTitle).localeCompare(String(b.animeTitle))||Number(a.season)-Number(b.season)||Number(a.episode)-Number(b.episode));',
'        _v15112CloudRendered=0;list.innerHTML="";',
'        if(list.dataset.v15112ScrollBound!=="1"){list.addEventListener("scroll",()=>{if(list.scrollTop+list.clientHeight>=list.scrollHeight-150)_v15112AppendCloudRows(list);},{passive:true});list.dataset.v15112ScrollBound="1";}',
'        _v15112AppendCloudRows(list);',
'      }',
'      async function requestPermanentCloudDelete(fileId,button){',
'        const id=String(fileId||"").trim();',
'        if(!id||!window.BitAnimeAndroid||typeof window.BitAnimeAndroid.deleteGoogleDriveFile!=="function"){if(typeof showToast==="function")showToast("Permanent Cloud deletion is available in the Android app.");return;}',
'        const item=cloudFiles.find(file=>String(file.id)===id);if(!item)return;',
'        const title=item.name||(item.animeTitle+" S"+item.season+"E"+item.episode);',
'        const ok=window.BitAnimeV99?.confirmAction?await window.BitAnimeV99.confirmAction("Permanently delete from Cloud?","This permanently removes "+title+" from your Google Drive. It cannot be undone.","Delete permanently"):confirm("Permanently delete "+title+" from Google Drive?");',
'        if(!ok)return;if(button){button.disabled=true;button.textContent="WAIT…";}',
'        try{window.BitAnimeAndroid.deleteGoogleDriveFile(id);if(typeof showToast==="function")showToast("Delete request sent to Google Drive…");}',
'        catch(error){if(button){button.disabled=false;button.textContent="DELETE";}if(typeof showToast==="function")showToast("Could not start Cloud delete: "+(error?.message||"Unknown error"));}',
'      }',
'      function _v15112FormatBytes(bytes){const n=Math.max(0,Number(bytes)||0);if(typeof formatVaultSize==="function")return formatVaultSize(n);if(n>=1073741824)return(n/1073741824).toFixed(2)+" GB";if(n>=1048576)return(n/1048576).toFixed(1)+" MB";return(n/1024).toFixed(1)+" KB";}',
'      function _v15112FormatRate(bytesPerSecond){const n=Math.max(0,Number(bytesPerSecond)||0);return n>0?_v15112FormatBytes(n)+"/s":"—";}',
'      function _v15112RenderUploadState(data,message){',
'        const panel=document.getElementById("v15112UploadPanel");if(!panel||!data)return;panel.classList.remove("hidden");',
'        const status=String(data.status||"uploading"),total=Math.max(0,Number(data.totalBytes)||0),sent=Math.max(0,Number(data.sentBytes)||Number(data.uploadedBytes)||0),confirmed=Math.max(0,Number(data.uploadedBytes)||0),percent=Math.max(0,Math.min(100,Number(data.percent)||0));',
'        const setText=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value;};',
'        setText("v15112UploadMessage",String(message||data.message||"Cloud upload"));setText("v15112UploadFile",String(data.currentFileName||"Preparing selected videos…"));',
'        setText("v15112UploadPercent",percent+"%");setText("v15112UploadBatch",Math.min(Number(data.currentIndex)||0,Number(data.totalFiles)||0)+" / "+(Number(data.totalFiles)||0)+" files · "+(Number(data.processedFiles)||0)+" processed");',
'        setText("v15112UploadBytes",_v15112FormatBytes(sent)+" / "+_v15112FormatBytes(total));setText("v15112UploadSpeed",_v15112FormatRate(data.speedBytesPerSecond));',
'        const eta=Number(data.etaSeconds);setText("v15112UploadEta",Number.isFinite(eta)&&eta>=0?(typeof formatClockShort==="function"?formatClockShort(eta):eta+"s"):"Calculating…");',
'        setText("v15112UploadConfirmed","Drive confirmed: "+_v15112FormatBytes(confirmed)+(Number(data.duplicateFiles)?" · "+data.duplicateFiles+" already in Cloud":"")+(Number(data.skippedFiles)?" · "+data.skippedFiles+" skipped":"")+(Number(data.failedFiles)?" · "+data.failedFiles+" failed":""));',
'        const fill=document.getElementById("v15112UploadFill");if(fill)fill.style.width=percent+"%";',
'        const retry=document.getElementById("v15112UploadRetry");if(retry){const canResume=["failed","needs_auth","paused_timeout","completed_with_errors"].includes(status);retry.classList.toggle("hidden",!canResume);retry.textContent=status==="needs_auth"?"RECONNECT & RESUME":"RESUME / RETRY";}',
'        panel.dataset.status=status;if(status==="completed")setText("v15112UploadMessage","Upload complete ✓ "+(Number(data.totalFiles)||0)+" files processed");',
'      }',
'      window.__bitAnimeDriveEvent = function(event) {'
].join("\n");
html = rangeOnce(html,"      function renderDriveCloudLibrary() {","      window.__bitAnimeDriveEvent = function(event) {",cloudRenderer,"Cloud paginated list and upload panel renderer");

html = once(html,
  '        if (status && message) status.textContent = message;\n        if (type === "connected") {',
  '        if (status && message) status.textContent = message;\n        if (type === "upload_state" || type === "upload_progress" || type === "upload_complete") {\n          _v15112RenderUploadState(event.data || {}, message);\n          if (type === "upload_complete" && typeof showToast === "function") showToast(message || "Cloud upload batch finished.");\n        } else if (type === "cloud_file_deleted") {\n          const deletedId = String(event.data?.id || ""); cloudFiles = cloudFiles.filter(file => String(file.id) !== deletedId);\n          saveCloudFiles(); renderDriveCloudLibrary(); renderDownloadsSection();\n          if (typeof showToast === "function") showToast(message || "Video permanently deleted from Google Drive ✓");\n        } else if (type === "cloud_delete_error") {\n          if (typeof showToast === "function") showToast(message || "Cloud delete failed. Your video was not removed."); renderDriveCloudLibrary();\n        } else if (type === "connected") {',
  "upload state and Cloud delete event handling");

html = once(html,
  '      document.getElementById("v150DriveLibraryList")?.addEventListener("click", (e) => {\n        const button = e.target.closest("[data-cloud-file-id]");',
  '      document.getElementById("v150DriveLibraryList")?.addEventListener("click", async (e) => {\n        const delButton = e.target.closest("[data-cloud-delete-id]");\n        if (delButton) { e.preventDefault(); e.stopPropagation(); await requestPermanentCloudDelete(delButton.getAttribute("data-cloud-delete-id"), delButton); return; }\n        const button = e.target.closest("[data-cloud-file-id]");',
  "Cloud permanent delete click handler");

html = once(html,
  '      document.getElementById("v150ClearDownloadsBtn")?.addEventListener("click", async () => {',
  '      document.getElementById("v15112UploadRetry")?.addEventListener("click", () => {\n        if (!window.BitAnimeAndroid || typeof window.BitAnimeAndroid.resumeCloudUpload !== "function") { if (typeof showToast === "function") showToast("Resume is available in the Android app."); return; }\n        window.BitAnimeAndroid.resumeCloudUpload();\n      });\n      document.getElementById("v15112UploadDismiss")?.addEventListener("click", () => document.getElementById("v15112UploadPanel")?.classList.add("hidden"));\n\n      document.getElementById("v150ClearDownloadsBtn")?.addEventListener("click", async () => {',
  "wire Cloud resume and progress panel hide");

// Local vault deletes must report real storage failures and not remove a row prematurely.
const nativeDelete = [
'    function removeNativeUriRecord(key) {',
'      if (!key || !nativeUriMap[key]) return true;',
'      const oldUri = String(nativeUriMap[key].uri || "");',
'      if (oldUri) {',
'        const bridge = window.BitAnimeAndroid;',
'        if (!bridge || typeof bridge.deleteNativeVaultVideo !== "function") return false;',
'        try {',
'          const exists = typeof bridge.isNativeVaultFileExists === "function" ? Boolean(bridge.isNativeVaultFileExists(oldUri)) : true;',
'          if (exists && !bridge.deleteNativeVaultVideo(oldUri)) return false;',
'        } catch (_) { return false; }',
'      }',
'      delete nativeUriMap[key]; saveNativeUriMap(); return true;',
'    }'
].join("\n");
html = rangeOnce(html,"    function removeNativeUriRecord(key) {","    function mergeNativeUriKeysIntoVault()",nativeDelete+"\n","native URI deletion result");

const deleteVault = [
'    async function deleteVideoFromVault(key) {',
'      if (!key) throw new Error("Missing downloaded episode key.");',
'      if (typeof removeNativeUriRecord === "function" && !removeNativeUriRecord(key)) throw new Error("The private video file could not be deleted from device storage.");',
'      const db = await openVaultDB();',
'      if (!db) throw new Error("Downloads database is unavailable. The episode was not removed from the list.");',
'      const rec = await new Promise((resolve,reject)=>{try{const tx=db.transaction("videos","readonly");const rq=tx.objectStore("videos").get(key);rq.onsuccess=()=>resolve(rq.result||null);rq.onerror=()=>reject(rq.error||new Error("Could not read saved download metadata."));tx.onabort=()=>reject(tx.error||new Error("Could not inspect saved download metadata."));}catch(error){reject(error);}});',
'      if(rec?.storageMode==="opfs"&&rec.opfsName){const dir=await getOpfsVaultDir();if(!dir)throw new Error("Private storage is unavailable; the downloaded file was not deleted.");try{await dir.removeEntry(rec.opfsName);}catch(error){if(error?.name!=="NotFoundError")throw new Error("Could not remove the downloaded file from device storage.");}}',
'      if(rec?.chunkCount||rec?.storageMode==="idb-chunks"){const chunksDeleted=await deleteIdbChunksForKey(db,key,rec.chunkCount||0);if(chunksDeleted===false)throw new Error("Could not remove all stored video chunks.");}',
'      await new Promise((resolve,reject)=>{try{const tx=db.transaction("videos","readwrite");tx.objectStore("videos").delete(key);tx.oncomplete=()=>resolve(true);tx.onerror=()=>reject(tx.error||new Error("Could not remove the download record."));tx.onabort=()=>reject(tx.error||new Error("Download removal was cancelled."));}catch(error){reject(error);}});',
'      const legDb=await openLegacyVaultDBReadonly();',
'      if(legDb){try{if(legDb.objectStoreNames.contains("videos"))await new Promise((resolve,reject)=>{try{const tx=legDb.transaction("videos","readwrite");tx.objectStore("videos").delete(key);tx.oncomplete=()=>resolve(true);tx.onerror=()=>reject(tx.error||new Error("Could not remove the legacy download entry."));tx.onabort=()=>reject(tx.error||new Error("Legacy download removal was aborted."));}catch(error){reject(error);}});}finally{try{legDb.close();}catch(_){}}}',
'      vaultKeys.delete(key);await refreshVaultStats();return true;',
'    }',
''
].join("\n");
html = rangeOnce(html,"    async function deleteVideoFromVault(key) {","    /*************************************************************************\n     * 3. NETWORK HELPERS",deleteVault,"strict physical storage delete");

const deleteOne = [
'      async function deleteDownloadedEpisode(key) {',
'        const item=downloadsMap[key];if(!item)return;',
'        const ok=window.BitAnimeV99?.confirmAction?await window.BitAnimeV99.confirmAction("Delete Downloaded EP "+item.epNum+"?","Removes "+item.animeTitle+" ("+item.seasonName+" · EP "+item.epNum+") from device storage.","Delete Download"):confirm("Delete downloaded video for "+item.animeTitle+" EP "+item.epNum+"?");',
'        if(!ok)return;',
'        try{if(typeof deleteVideoFromVault==="function")await deleteVideoFromVault(key);delete downloadsMap[key];saveDownloadsMap();}',
'        catch(error){if(typeof showToast==="function")showToast("Delete failed: "+(error?.message||"The saved video could not be removed."));return;}',
'        if(typeof currentPlayingContext!=="undefined"&&currentPlayingContext.animeId===item.animeId&&currentPlayingContext.seasonIdx===item.seasonIdx&&currentPlayingContext.epNum===item.epNum){if(typeof stopInAppPlayer==="function")stopInAppPlayer(true);}',
'        syncDownloadsBadge();renderDownloadsSection();',
'        if(typeof currentDetailAnimeId!=="undefined"&&currentDetailAnimeId===item.animeId&&typeof refreshDetailModalUI==="function")refreshDetailModalUI();',
'        if(typeof showToast==="function")showToast("Deleted "+item.animeTitle+" EP "+item.epNum+" from Downloads ✓");',
'      }',
''
].join("\n");
html = rangeOnce(html,"      async function deleteDownloadedEpisode(key) {","      async function handleDownloadEpisodeAction()",deleteOne+"\n      async function handleDownloadEpisodeAction()","single offline delete");
const deleteAll = [
'      async function deleteAllDownloadsForAnime(animeId) {',
'        const eps=Object.values(downloadsMap).filter(x=>String(x.animeId)===String(animeId));if(!eps.length)return;',
'        const title=eps[0].animeTitle||"this anime";',
'        const ok=window.BitAnimeV99?.confirmAction?await window.BitAnimeV99.confirmAction("Delete "+eps.length+" Download"+(eps.length===1?"":"s")+"?","Removes all "+eps.length+" downloaded episode(s) of "+title+" from device storage.","Delete All"):confirm("Delete all "+eps.length+" downloaded episodes of "+title+"?");',
'        if(!ok)return;',
'        let failedDeletes=0;',
'        for(const ep of eps){try{if(typeof deleteVideoFromVault==="function")await deleteVideoFromVault(ep.key);delete downloadsMap[ep.key];}catch(_){failedDeletes++;}}',
'        saveDownloadsMap();if(String(activeDlSheetAnimeId)===String(animeId))closeDownloadEpisodesSheet();renderDownloadsSection();',
'        if(typeof currentDetailAnimeId!=="undefined"&&String(currentDetailAnimeId)===String(animeId)&&typeof refreshDetailModalUI==="function")refreshDetailModalUI();',
'        if(typeof showToast==="function")showToast(failedDeletes?(failedDeletes+" download(s) could not be deleted. Those entries were kept."):"Removed downloads for "+title+" ✓");',
'      }',
''
].join("\n");
html = rangeOnce(html,"      async function deleteAllDownloadsForAnime(animeId) {","      function renderDownloadsSection()",deleteAll+"\n      function renderDownloadsSection()","delete all local videos");
html = once(html,
  '        for (const k of keys) {\n          delete downloadsMap[k];\n          if (typeof removeNativeUriRecord === "function") removeNativeUriRecord(k);\n          if (typeof vaultKeys !== "undefined") vaultKeys.delete(k);\n          if (typeof deleteVideoFromVault === "function") await deleteVideoFromVault(k).catch(() => {});\n        }\n        saveDownloadsMap();',
  '        let failedDeletes = 0;\n        for (const k of keys) { try { if (typeof deleteVideoFromVault === "function") await deleteVideoFromVault(k); delete downloadsMap[k]; } catch (_) { failedDeletes++; } }\n        saveDownloadsMap();',
  "clear all downloads only after physical deletion");
html = once(html,
  '        if (typeof showToast === "function") showToast("All downloads cleared ✓");',
  '        if (typeof showToast === "function") showToast(failedDeletes ? (failedDeletes + " file(s) could not be deleted. Their entries were kept.") : "All downloads deleted from device storage ✓");',
  "report delete-all failures"
);

// Downloads list poster cards are virtualized; each card reports actual downloaded / known total episodes.
const posterGrid = [
'        if (window.__v15112PosterObserver) { window.__v15112PosterObserver.disconnect(); window.__v15112PosterObserver = null; }',
'        const cardEntries=Array.from(grouped.entries());let cardCursor=0;const pageSize=24;',
'        const renderCard=([aId,rawEps])=>{',
'          const eps=[...rawEps].sort((x,y)=>(x.seasonIdx-y.seasonIdx)||(x.epNum-y.epNum));',
'          const anime=animeList.find(x=>String(x.id)===String(aId)),title=anime?.title||eps[0].animeTitle;',
'          const actSIdx=anime?Math.min(Math.max(0,Number(anime.activeSeasonIndex)||0),Math.max(0,(anime.seasons?.length||1)-1)):0;',
'          const poster=anime?getPosterUrl(anime):"",cardBytes=eps.reduce((acc,x)=>acc+(Number(x.size)||0),0);',
'          const cardSizeTxt=cardBytes>0?(typeof formatVaultSize==="function"?formatVaultSize(cardBytes):(cardBytes/1048576).toFixed(1)+" MB"):"Offline";',
'          const seasons=new Set(eps.map(e=>e.seasonName||("S"+((e.seasonIdx||0)+1))));',
'          const seasonTxt=seasons.size===1?Array.from(seasons)[0]:(seasons.size+" Seasons"),cat=anime?.categoryShort||"Anime";',
'          const declared=anime?(anime.seasons||[]).reduce((sum,season)=>sum+Math.max(0,Number(season?.episodeCount||season?.episodesCount||season?.totalEpisodes||(Array.isArray(season?.episodes)?season.episodes.length:0)||0)),0):0;',
'          const total=declared>0?Math.max(declared,eps.reduce((m,e)=>Math.max(m,Number(e.epNum)||0),0)):0;',
'          const countLabel=total?(eps.length+"/"+total+" EP"):(eps.length+" EP"),pct=total?Math.min(100,Math.round(eps.length*100/total)):100;',
'          return \'<div class="poster-card v33-catalog-card v1503-dl-poster-card flex flex-col group" data-dl-anime-open="\' + _hxEscape(aId) + \'" data-dl-anime-card="\' + _hxEscape(aId) + \'" id="v15112-dl-card-\' + _hxEscape(aId) + \'"><div class="poster-wrap editorial-card-frame v33-poster-shell cursor-pointer"><img src="\' + _hxEscape(poster) + \'" alt="\' + _hxEscape(title) + \'" data-ps-anime-id="\' + _hxEscape(anime?.id||"") + \'" data-ps-season-idx="\' + actSIdx + \'" loading="lazy" decoding="async" width="160" height="240" referrerpolicy="no-referrer"/><div class="v33-poster-vignette pointer-events-none"></div><span class="v1503-dl-count-pill" data-dl-count>↓ \' + _hxEscape(countLabel) + \'</span><button type="button" data-dl-anime-del="\' + _hxEscape(aId) + \'" title="Delete All Downloads for \' + _hxEscape(title) + \'" aria-label="Delete Downloads" class="v87-card-cross-btn">✕</button><div class="absolute bottom-2 left-2 right-2 z-10 flex items-center justify-between gap-1 pointer-events-none"><span class="font-mono-tech text-[9.5px] font-medium text-[#ededed]/90 truncate">\' + _hxEscape(seasonTxt) + \'</span><span class="v33-ep-counter">\' + _hxEscape(cardSizeTxt) + \'</span></div><div class="absolute bottom-0 inset-x-0 h-[2.5px] bg-white/10 pointer-events-none"><div class="h-full bg-emerald-400" data-dl-card-fill style="width:\' + pct + \'%"></div></div></div><div class="mt-2 px-0.5 space-y-0.5 cursor-pointer"><h3 class="text-[12.5px] font-medium text-[#ededed] leading-snug line-clamp-1 group-hover:text-white transition">\' + _hxEscape(title) + \'</h3><div class="flex items-center justify-between gap-1 font-mono-tech text-[10px] text-[#85858b]"><span class="text-emerald-300/90" data-dl-active>\' + (total?(eps.length+"/"+total+" downloaded"):"Offline Ready") + \'</span><span>\' + _hxEscape(cat) + \'</span></div></div></div>\';',
'        };',
'        const appendPage=()=>{',
'          if(window.__v15112PosterObserver){window.__v15112PosterObserver.disconnect();window.__v15112PosterObserver=null;}',
'          const old=listEl.querySelector("[data-dl-poster-sentinel]");if(old)old.remove();',
'          const end=Math.min(cardEntries.length,cardCursor+pageSize),page=cardEntries.slice(cardCursor,end).map(renderCard).join("");',
'          if(page)listEl.insertAdjacentHTML("beforeend",page);cardCursor=end;',
'          if(cardCursor<cardEntries.length){const sentinel=document.createElement("div");sentinel.dataset.dlPosterSentinel="1";sentinel.className="col-span-full h-8";listEl.appendChild(sentinel);',
'            if(typeof IntersectionObserver==="function"){window.__v15112PosterObserver=new IntersectionObserver(entries=>{if(entries.some(x=>x.isIntersecting))appendPage();},{root:null,rootMargin:"420px 0px",threshold:0});window.__v15112PosterObserver.observe(sentinel);}',
'            else{sentinel.textContent="Load more";sentinel.addEventListener("click",appendPage,{once:true});}',
'          }',
'        };',
'        listEl.innerHTML="";appendPage();'
].join("\n");
html = rangeOnce(html,"        // Render exact Home-style vertical 2:3 Poster Cards!","      window.__v150RenderDownloadsSection = renderDownloadsSection;",posterGrid+"\n      }\n","lazy Downloads poster grid");

// Enhanced local download progress banner: poster, bytes, speed, ETA and per-anime live status.
html = once(html,
  '<span id="v73CopyTitle" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">Saving to Private App Vault...</span>\n            <span id="v73CopyPct" style="font-family:\'JetBrains Mono\',monospace;color:#2FD68B;flex-shrink:0;">1%</span>',
  '<span class="flex items-center gap-2 min-w-0"><img id="v73CopyPoster" class="hidden w-9 h-12 rounded-lg object-cover border border-white/10 shrink-0" alt="Download poster" loading="lazy" decoding="async"/><span id="v73CopyTitle" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">Saving to Private App Vault...</span></span>\n            <span id="v73CopyPct" style="font-family:\'JetBrains Mono\',monospace;color:#2FD68B;flex-shrink:0;">1%</span>',
  "offline copy poster image");
html = once(html,
  '<div style="font-size:10.5px;color:#94a3b8;">Copying securely into app — safe to delete from Gallery once done.</div>',
  '<div id="v73CopyMeta" style="font-size:10px;color:#94a3b8;font-family:\'JetBrains Mono\',monospace;">0 MB / 0 MB · — · ETA calculating</div><div style="font-size:9.5px;color:#64748b;">Saving securely inside this device.</div>',
  "offline copy bytes and speed meta");

const copyStart = "      window.__bitAnimeVaultCopyProgress = function(epKey, pct, fileName) {";
const copyEnd = "      window.__bitAnimeVaultCopyError = function(epKey, errMsg) {";
const newCopyProgress = [
'      window.__v15112ActiveVaultDownloads = window.__v15112ActiveVaultDownloads || {};',
'      window.__bitAnimeVaultCopyProgress = function(epKey,pct,fileName,copiedBytes,totalBytes,speedBytesPerSecond,etaSeconds){',
'        const el=ensureBanner(),p=Math.max(0,Math.min(100,Number(pct)||0));',
'        const copied=Math.max(0,Number(copiedBytes)||0),total=Math.max(0,Number(totalBytes)||0),speed=Math.max(0,Number(speedBytesPerSecond)||0),eta=Number(etaSeconds),key=String(epKey||"");',
'        const state={pct:p,fileName:String(fileName||"Video"),copiedBytes:copied,totalBytes:total,speedBytesPerSecond:speed,etaSeconds:eta,updatedAt:Date.now()};',
'        if(key&&p<100)window.__v15112ActiveVaultDownloads[key]=state;else if(key&&p>=100)delete window.__v15112ActiveVaultDownloads[key];',
'        el.style.display="flex";',
'        const t=document.getElementById("v73CopyTitle"),pctEl=document.getElementById("v73CopyPct"),fill=document.getElementById("v73CopyFill"),meta=document.getElementById("v73CopyMeta"),posterEl=document.getElementById("v73CopyPoster");',
'        let anime=null;const match=key.match(/_s(\\d+)_ep(\\d+)$/);',
'        if(match&&Array.isArray(animeList)){const animeId=key.slice(0,match.index);anime=animeList.find(a=>String(a.id)===String(animeId))||null;}',
'        const poster=anime&&typeof getPosterUrl==="function"?getPosterUrl(anime):"";',
'        if(posterEl){posterEl.src=poster||"";posterEl.classList.toggle("hidden",!poster);}',
'        if(t)t.textContent=p>=100?"Saved: "+(fileName||"Video"):"Saving: "+(fileName||"Video");if(pctEl)pctEl.textContent=p+"%";if(fill)fill.style.width=p+"%";',
'        const fmt=v=>{const n=Math.max(0,Number(v)||0);if(typeof formatVaultSize==="function")return formatVaultSize(n);return n>=1048576?(n/1048576).toFixed(1)+" MB":(n/1024).toFixed(1)+" KB";};',
'        const rate=speed>0?fmt(speed)+"/s":"—",etaText=Number.isFinite(eta)&&eta>=0?(typeof formatClockShort==="function"?formatClockShort(eta):eta+"s"):"Calculating…";',
'        if(meta)meta.textContent=fmt(copied)+" / "+fmt(total)+" · "+rate+" · ETA "+etaText;',
'        if(anime){const card=document.getElementById("v15112-dl-card-"+anime.id);if(card){const label=card.querySelector("[data-dl-active]");if(label)label.textContent="Saving EP "+(match?match[2]:"")+" · "+p+"%";}}',
'        if(p>=100)setTimeout(()=>{if(el)el.style.display="none";},900);',
'      };',
''
].join("\n");
html = rangeOnce(html,copyStart,copyEnd,newCopyProgress,"offline copy progress callback");
html = once(html,
  '      window.__bitAnimeVaultCopyError = function(epKey, errMsg) {\n        if (bannerEl) bannerEl.style.display = "none";',
  '      window.__bitAnimeVaultCopyError = function(epKey, errMsg) {\n        if (window.__v15112ActiveVaultDownloads) delete window.__v15112ActiveVaultDownloads[String(epKey || "")];\n        if (bannerEl) bannerEl.style.display = "none";',
  "remove failed local copy progress state");

const oldReportStart="      const report = (written) => {";
const oldReportEnd="\n\n      const db = await openVaultDB();";
const newReport=[
'      let reportSampleTs=Date.now(),reportSampleBytes=0,smoothedCopySpeed=0;',
'      const report = (written) => {',
'        const now=Date.now(),pct=Math.min(100,Math.round((written/totalSize)*100));',
'        const elapsed=Math.max(1,now-reportSampleTs),delta=Math.max(0,written-reportSampleBytes);',
'        if(elapsed>=350&&delta>0){const instant=delta*1000/elapsed;smoothedCopySpeed=smoothedCopySpeed<=0?instant:(smoothedCopySpeed*.65+instant*.35);reportSampleTs=now;reportSampleBytes=written;}',
'        const speed=Math.max(0,Math.round(smoothedCopySpeed)),eta=speed>0&&totalSize>written?Math.ceil((totalSize-written)/speed):-1;',
'        showVaultUploadProgress("Saving "+formatVaultSize(written)+" / "+formatVaultSize(totalSize),pct,true);',
'        if(typeof window.__bitAnimeVaultCopyProgress==="function")window.__bitAnimeVaultCopyProgress(key,pct,fileName,written,totalSize,speed,eta);',
'        if(typeof onProgress==="function")onProgress(pct,written,totalSize);',
'      };'
].join("\n");
html = rangeOnce(html,oldReportStart,oldReportEnd,newReport+oldReportEnd,"local Vault copy speed and ETA");

fs.writeFileSync(htmlPath,html,"utf8");
console.log("Applied v151.12 premium Cloud upload dashboard, paginated Cloud rows and permanent delete, persistent download status sheet, lazy poster grid, strict disk deletion and live offline progress.");
