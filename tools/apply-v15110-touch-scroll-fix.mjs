import fs from "node:fs";
import path from "node:path";

const root = process.argv[2] || process.cwd();
const htmlPath = path.join(root, "android/app/src/main/assets/public/index.html");
const gradlePath = path.join(root, "android/app/build.gradle");
const activityPath = path.join(root, "android/app/src/main/java/com/bitanime/pro/MainActivity.java");

function replaceOnce(source, from, to, label) {
  const at = source.indexOf(from);
  if (at < 0) throw new Error("Missing anchor: " + label);
  if (source.indexOf(from, at + from.length) >= 0) throw new Error("Ambiguous anchor: " + label);
  return source.slice(0, at) + to + source.slice(at + from.length);
}

let html = fs.readFileSync(htmlPath, "utf8");

const styles = [
'<style id="v15110CloudAndSearchHardening">',
'#v1517CloudAnimeModal{position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:auto!important;isolation:isolate!important;overflow:hidden!important;overscroll-behavior:none!important;touch-action:pan-y!important;}',
'#v1517CloudAnimeModal.hidden{display:none!important;}',
'#v1517CloudAnimeModal>.liquid-sheet{display:flex!important;flex-direction:column!important;min-height:0!important;overflow:hidden!important;width:100%!important;max-width:640px!important;height:min(86dvh,900px)!important;max-height:86dvh!important;margin:auto 0 0!important;flex:0 1 auto!important;}',
'#v1517CloudSheetBody{display:block!important;flex:1 1 0%!important;height:0!important;min-height:0!important;max-height:none!important;overflow-x:hidden!important;overflow-y:auto!important;-webkit-overflow-scrolling:touch!important;overscroll-behavior-y:contain!important;touch-action:pan-y!important;padding-bottom:max(28px,env(safe-area-inset-bottom,0px))!important;}',
'body.v15110-cloud-modal-open .liquid-glass-dock-shell{visibility:hidden!important;pointer-events:none!important;}',
'body.v15110-cloud-modal-open #appHeader{pointer-events:none!important;}',
'#mobileSearchOverlay{height:100dvh!important;max-height:100dvh!important;overflow:hidden!important;overscroll-behavior:contain!important;}',
'#mobileSearchInner{height:100%!important;min-height:0!important;max-height:100%!important;overflow:hidden!important;}',
'#mobileSearchScrollBody{flex:1 1 0%!important;height:0!important;min-height:0!important;overflow-x:hidden!important;overflow-y:auto!important;-webkit-overflow-scrolling:touch!important;overscroll-behavior-y:contain!important;touch-action:pan-y!important;padding-bottom:max(48px,env(safe-area-inset-bottom,0px))!important;}',
'@media(min-width:640px){#v1517CloudAnimeModal{align-items:center!important;padding:20px!important;}#v1517CloudAnimeModal>.liquid-sheet{width:min(100%,560px)!important;max-width:560px!important;height:min(82dvh,860px)!important;max-height:82dvh!important;margin:auto!important;border-radius:24px!important;}}',
'@media(max-width:767px){body.is-android-apk .liquid-glass-header,body.is-android-apk .liquid-glass-dock,body.is-android-apk .liquid-glass-panel,body.is-android-apk .liquid-modal-backdrop,body.is-android-apk .liquid-sheet{-webkit-backdrop-filter:none!important;backdrop-filter:none!important;}body.is-android-apk .liquid-glass-header,body.is-android-apk .liquid-glass-dock{box-shadow:0 4px 18px rgba(0,0,0,.42)!important;}}',
'</style>'
].join("\n");

if (!html.includes('id="v15110CloudAndSearchHardening"')) {
  html = replaceOnce(html, "</head>", styles + "\n</head>", "insert v151.10 scroll styles");
}

html = replaceOnce(
  html,
  "    function syncBodyScrollLock() {\n      const modalIds = [",
  '    function syncBodyScrollLock() {\n      const cloudSheetForLock = document.getElementById("v1517CloudAnimeModal");\n      if (cloudSheetForLock && !cloudSheetForLock.classList.contains("hidden") && typeof window.__v15110SetCloudSheetViewport === "function") {\n        window.__v15110SetCloudSheetViewport(true);\n        return;\n      }\n      const modalIds = [',
  "Cloud-aware syncBodyScrollLock"
);

html = replaceOnce(
  html,
  '        _activeCloudSheetKey = ""; _v1519CloudSheetEpisodes = []; _v1519CloudSheetAnime = null; _v1519CloudSheetCursor = 0; _v1519CloudSheetScrollTarget = null;\n        if (typeof syncBodyScrollLock === "function") syncBodyScrollLock();',
  '        _activeCloudSheetKey = ""; _v1519CloudSheetEpisodes = []; _v1519CloudSheetAnime = null; _v1519CloudSheetCursor = 0; _v1519CloudSheetScrollTarget = null;\n        if (typeof window.__v15110SetCloudSheetViewport === "function") window.__v15110SetCloudSheetViewport(false);',
  "Cloud sheet close viewport restore"
);

html = replaceOnce(
  html,
  '        modal.classList.remove("hidden");\n        modal.classList.add("flex");\n        if (typeof syncBodyScrollLock === "function") syncBodyScrollLock();\n        requestAnimationFrame(() => { if (bodyEl.isConnected) bodyEl.scrollTop = 0; });',
  '        modal.classList.remove("hidden");\n        modal.classList.add("flex");\n        if (typeof window.__v15110SetCloudSheetViewport === "function") window.__v15110SetCloudSheetViewport(true);\n        requestAnimationFrame(() => { if (bodyEl.isConnected) bodyEl.scrollTop = 0; });',
  "Cloud sheet open viewport manager"
);

const backAnchor = '      window.__bitAnimeHandleBack = function() {\n        try {\n          const ytWrap = document.getElementById("ytStickyVideoWrapper");';
const backReplacement = '      window.__bitAnimeHandleBack = function() {\n        try {\n          const cloudSheetFirst = document.getElementById("v1517CloudAnimeModal");\n          if (cloudSheetFirst && !cloudSheetFirst.classList.contains("hidden")) {\n            if (typeof window.__v1519CloseCloudAnimeEpisodesSheet === "function") window.__v1519CloseCloudAnimeEpisodesSheet();\n            return "handled";\n          }\n          const ytWrap = document.getElementById("ytStickyVideoWrapper");';
html = replaceOnce(html, backAnchor, backReplacement, "Android Back prioritizes Cloud sheet");

const runtime = [
'<script id="v15110CloudTouchAndViewportController">',
'(function installV15110CloudViewportController(){',
'  "use strict";',
'  let saved = null;',
'  function getEls(){',
'    const modal=document.getElementById("v1517CloudAnimeModal");',
'    return {modal:modal,sheet:modal?modal.querySelector(":scope > .liquid-sheet"):null,body:document.getElementById("v1517CloudSheetBody"),dock:document.querySelector(".liquid-glass-dock-shell"),header:document.getElementById("appHeader")};',
'  }',
'  window.__v15110SetCloudSheetViewport=function(open){',
'    const e=getEls(); const modal=e.modal, sheet=e.sheet, body=e.body, dock=e.dock, header=e.header;',
'    if(!modal||!sheet||!body)return;',
'    if(open){',
'      if(!saved)saved={y:window.scrollY||window.pageYOffset||0,htmlOverflow:document.documentElement.style.overflow,bodyOverflow:document.body.style.overflow,bodyPosition:document.body.style.position,bodyTop:document.body.style.top,bodyLeft:document.body.style.left,bodyRight:document.body.style.right,bodyWidth:document.body.style.width,dockVisibility:dock?dock.style.visibility:"",dockPointer:dock?dock.style.pointerEvents:"",headerPointer:header?header.style.pointerEvents:""};',
'      if(modal.parentElement!==document.body)document.body.appendChild(modal);',
'      document.body.classList.add("v15110-cloud-modal-open");',
'      document.documentElement.style.setProperty("overflow","hidden","important");',
'      document.body.style.setProperty("overflow","hidden","important");',
'      document.body.style.removeProperty("position");document.body.style.removeProperty("top");document.body.style.removeProperty("left");document.body.style.removeProperty("right");document.body.style.removeProperty("width");',
'      modal.style.setProperty("position","fixed","important");modal.style.setProperty("inset","0","important");modal.style.setProperty("z-index","2147483647","important");modal.style.setProperty("display","flex","important");modal.style.setProperty("align-items","flex-end","important");modal.style.setProperty("justify-content","center","important");modal.style.setProperty("overflow","hidden","important");modal.style.setProperty("pointer-events","auto","important");modal.style.setProperty("isolation","isolate","important");modal.style.setProperty("background","rgba(3,5,9,.72)","important");modal.style.setProperty("touch-action","pan-y","important");',
'      sheet.style.setProperty("display","flex","important");sheet.style.setProperty("position","relative","important");sheet.style.setProperty("flex-direction","column","important");sheet.style.setProperty("flex","0 1 auto","important");sheet.style.setProperty("width","100%","important");sheet.style.setProperty("max-width","640px","important");sheet.style.setProperty("height","min(86dvh,900px)","important");sheet.style.setProperty("max-height","86dvh","important");sheet.style.setProperty("min-height","0","important");sheet.style.setProperty("margin","auto 0 0","important");sheet.style.setProperty("overflow","hidden","important");sheet.style.setProperty("pointer-events","auto","important");',
'      body.style.setProperty("display","block","important");body.style.setProperty("flex","1 1 0%","important");body.style.setProperty("height","0px","important");body.style.setProperty("min-height","0","important");body.style.setProperty("max-height","none","important");body.style.setProperty("overflow-x","hidden","important");body.style.setProperty("overflow-y","auto","important");body.style.setProperty("-webkit-overflow-scrolling","touch","important");body.style.setProperty("overscroll-behavior-y","contain","important");body.style.setProperty("touch-action","pan-y","important");body.style.setProperty("pointer-events","auto","important");',
'      if(dock){dock.style.setProperty("visibility","hidden","important");dock.style.setProperty("pointer-events","none","important");}',
'      if(header)header.style.setProperty("pointer-events","none","important");',
'      if(typeof window.__v1506SyncMiniPlayerVisibility==="function")window.__v1506SyncMiniPlayerVisibility(true);',
'      requestAnimationFrame(function(){body.scrollTop=0;});',
'    }else{',
'      document.body.classList.remove("v15110-cloud-modal-open");modal.style.setProperty("display","none","important");',
'      if(saved){',
'        document.documentElement.style.overflow=saved.htmlOverflow;document.body.style.overflow=saved.bodyOverflow;document.body.style.position=saved.bodyPosition;document.body.style.top=saved.bodyTop;document.body.style.left=saved.bodyLeft;document.body.style.right=saved.bodyRight;document.body.style.width=saved.bodyWidth;',
'        if(dock){dock.style.visibility=saved.dockVisibility;dock.style.pointerEvents=saved.dockPointer;}if(header)header.style.pointerEvents=saved.headerPointer;',
'        const y=saved.y;saved=null;window.scrollTo(0,y);',
'      }',
'      if(typeof window.__v1506SyncMiniPlayerVisibility==="function")window.__v1506SyncMiniPlayerVisibility();',
'    }',
'  };',
'  function isOpen(){const m=document.getElementById("v1517CloudAnimeModal");return Boolean(m&&!m.classList.contains("hidden"));}',
'  document.addEventListener("click",function(ev){if(!isOpen())return;const m=document.getElementById("v1517CloudAnimeModal");if(m&&!m.contains(ev.target)){ev.preventDefault();ev.stopPropagation();ev.stopImmediatePropagation();}},true);',
'  document.addEventListener("touchmove",function(ev){if(!isOpen())return;const m=document.getElementById("v1517CloudAnimeModal");if(m&&!m.contains(ev.target)){ev.preventDefault();ev.stopPropagation();}},{capture:true,passive:false});',
'  document.addEventListener("wheel",function(ev){if(!isOpen())return;const m=document.getElementById("v1517CloudAnimeModal");if(m&&!m.contains(ev.target)){ev.preventDefault();ev.stopPropagation();}},{capture:true,passive:false});',
'})();',
'</script>'
].join("\n");

if (!html.includes('id="v15110CloudTouchAndViewportController"')) {
  html = replaceOnce(html, "</body>", runtime + "\n</body>", "insert Cloud touch shield controller");
}

fs.writeFileSync(htmlPath, html, "utf8");

let activity = fs.readFileSync(activityPath, "utf8");
const preraster = '        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {\n            try { ws.setOffscreenPreRaster(true); } catch (Exception ignored) {}\n        }\n        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);';
const noPreraster = '        // AndroidManifest already enables hardware acceleration. Avoid a second offscreen\n        // raster buffer / forced hardware layer for the full WebView page on low-memory phones.\n        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {\n            try { ws.setOffscreenPreRaster(false); } catch (Exception ignored) {}\n        }';
if (activity.includes(preraster)) activity = replaceOnce(activity, preraster, noPreraster, "disable offscreen preraster");
else if (activity.includes("ws.setOffscreenPreRaster(true)")) throw new Error("Unexpected offscreen preraster block");
fs.writeFileSync(activityPath, activity, "utf8");

let gradle = fs.readFileSync(gradlePath, "utf8");
gradle = replaceOnce(gradle, "versionCode 194", "versionCode 195", "Gradle versionCode 194");
gradle = replaceOnce(gradle, 'versionName "151.9"', 'versionName "151.10"', "Gradle versionName 151.9");
fs.writeFileSync(gradlePath, gradle, "utf8");

console.log("Applied v151.10 Cloud top-layer input shield, dedicated scroll lock, Android Back priority, inner touch scrolling, Search IME scroll viewport, WebView raster-memory reduction, and Build 195 metadata.");
