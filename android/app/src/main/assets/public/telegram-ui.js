(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const bridge = () => window.BitAnimeAndroid || window.BitAnimeDrive || null;
  const MAP_KEY = "bitanime_telegram_episode_map_v1";
  let videos = [];
  let authPhase = "phone";

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
  }
  function bytes(value) {
    const n = Number(value || 0);
    if (!n) return "Size pending";
    const units = ["B", "KB", "MB", "GB"];
    let v = n, i = 0;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return (i ? v.toFixed(1) : String(Math.round(v))) + " " + units[i];
  }
  function duration(seconds) {
    const n = Math.max(0, Number(seconds || 0));
    if (!n) return "Video";
    const h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), s = n % 60;
    return h ? h + ":" + String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0")
      : m + ":" + String(s).padStart(2, "0");
  }
  function readMaps() {
    try {
      const data = JSON.parse(localStorage.getItem(MAP_KEY) || "{}");
      return data && typeof data === "object" ? data : {};
    } catch (_) { return {}; }
  }
  function guessMapping(video) {
    const parseSource=(source)=>{
      source=String(source||"");
      let match=source.match(/\bS(?:eason)?[\s._-]*0?(\d{1,2})[\s._-]*E(?:p(?:isode)?)?[\s._-]*0?(\d{1,4})\b/i);
      let season=1,episode=0;
      if(match){season=Number(match[1]||1);episode=Number(match[2]||0);}
      else {
        match=source.match(/\b0?(\d{1,2})x0?(\d{1,4})\b/i);
        if(match){season=Number(match[1]||1);episode=Number(match[2]||0);}
        else {
          match=source.match(/\b(?:Episode|Ep\.?|EP|E)[\s._#-]*0?(\d{1,4})\b/i);
          if(match){episode=Number(match[1]||0);}
        }
      }
      if(!match||!episode)return {};
      const animeTitle=source.slice(0,match.index)
        .replace(/^\s*\[(?!\s*S\s*0?\d{1,2}[\s._-]*E(?:p\.?|pisode)?\s*0?\d{1,4}\b)([^\[\]]*)(?:\])?/i,"$1 ")
        .replace(/[\[\](){}]/g," ")
        .replace(/[._-]+/g," ")
        .replace(/\b(2160p|1080p|720p|480p|bluray|web.?dl|x264|x265|hevc|aac|mkv|mp4|multi audio|esub|hindi)\b/ig," ")
        .replace(/\s+/g," ").trim();
      return {animeTitle,season,episode};
    };
    const parsed=[String(video.fileName||""),String(video.caption||"")].filter(Boolean).map(parseSource);
    const withEpisode=parsed.find(item=>Number(item.episode)>0)||{};
    const withTitle=parsed.find(item=>String(item.animeTitle||"").trim())||{};
    let animeTitle=String(withTitle.animeTitle||withEpisode.animeTitle||"").trim();
    const season=Number(withEpisode.season||withTitle.season||1);
    if(animeTitle){
      const resolved=resolveCatalogAnime(animeTitle,season);
      if(resolved)animeTitle=resolved.title;
    }else{
      const candidates=new Map();
      videos.forEach((other)=>{
        if(Number(other&&other.fileId||0)===Number(video&&video.fileId||0))return;
        [String(other&&other.fileName||""),String(other&&other.caption||"")].filter(Boolean).forEach((source)=>{
          const parsedOther=parseSource(source);
          if(!parsedOther.animeTitle)return;
          const resolved=resolveCatalogAnime(parsedOther.animeTitle,parsedOther.season);
          if(resolved)candidates.set(String(resolved.id),resolved);
        });
      });
      if(candidates.size===1)animeTitle=Array.from(candidates.values())[0].title;
    }
    return {animeTitle,season,episode:Number(withEpisode.episode||withTitle.episode||0)};
  }
  function writeMessage(message, isError) {
    const node = $("tgMessage");
    if (!node) return;
    node.textContent = message || "";
    node.style.color = isError ? "#ff80ab" : "#b7adb3";
  }
  function showModal(show) {
    const modal = $("tgAuthModal");
    if (!modal) return;
    modal.classList.toggle("is-open", !!show);
    modal.setAttribute("aria-hidden", show ? "false" : "true");
    if (show) {
      const input = authPhase === "code" ? $("tgCodeInput")
        : authPhase === "password" ? $("tgPasswordInput")
        : authPhase === "phone" ? $("tgPhoneInput") : null;
      if (input) setTimeout(() => input.focus(), 60);
    } else {
      const qrImage = $("tgQrImage");
      if (qrImage) qrImage.removeAttribute("src");
    }
  }
  function showAuthPhase(phase, message) {
    const allowed = ["phone", "code", "password", "qr"];
    authPhase = allowed.includes(phase) ? phase : "phone";
    ["phone", "code", "password", "qr"].forEach((name) => {
      const step = $("tg" + name.charAt(0).toUpperCase() + name.slice(1) + "Step");
      if (step) step.classList.toggle("hidden", authPhase !== name);
    });
    const labels = { phone: "Continue", code: "Verify code", password: "Verify password", qr: "Waiting for scan" };
    $("tgAuthSubmit").textContent = labels[authPhase] || "Continue";
    $("tgAuthSubmit").classList.toggle("hidden", authPhase === "qr");
    $("tgAuthError").textContent = message || "";
    if (authPhase === "password") $("tgPasswordHint").textContent = "";
    if (authPhase === "qr") $("tgQrStatus").textContent = message || "Waiting for QR code…";
    showModal(true);
  }
  function applyStatus(status) {
    if (!status) return;
    const state = status.authState || "unknown";
    const qrImage = $("tgQrImage");
    if (state === "qr" && status.qrCodeDataUri) {
      if (qrImage) qrImage.setAttribute("src", status.qrCodeDataUri);
      $("tgQrStatus").textContent = status.message || "Scan this code with Telegram.";
    } else if (state !== "qr" && qrImage) {
      qrImage.removeAttribute("src");
    }
    const ready = !!status.connected || state === "ready";
    $("tgStatusText").textContent = status.message || (ready ? "Connected" : "Not connected");
    const emptyNode=$("tgEmpty");
    if(emptyNode&&!videos.length)emptyNode.textContent=ready
      ? "Connected. Loading videos and video files from Saved Messages…"
      : "Connect Telegram to view videos and video files saved in Saved Messages.";
    if(document.body)document.body.dataset.telegramConnected=ready?"true":"false";
    if(typeof window.__bitAnimeUpdateCloudHeader==="function")window.__bitAnimeUpdateCloudHeader();
    if(!ready)didAutoFetch=false;
    $("tgConnectBtn").textContent = ready ? "Telegram connected" : "Connect Telegram";
    $("tgLogoutBtn").classList.toggle("hidden", !ready);
    if (ready) {
      showModal(false);
    } else if (state === "qr") {
      const modalOpen = $("tgAuthModal").classList.contains("is-open");
      if (modalOpen) showAuthPhase("qr", status.message || "");
      else authPhase = "qr";
    } else if (["phone", "code", "password"].includes(state)) {
      const modalOpen = $("tgAuthModal").classList.contains("is-open");
      if (modalOpen) showAuthPhase(state, status.message || "");
      else authPhase = state;
      if (state === "password" && status.passwordHint) {
        $("tgPasswordHint").textContent = "Password hint: " + status.passwordHint;
      }
    } else if (state === "config_missing" || state === "unavailable" || state === "storage_error") {
      writeMessage(status.message || "Telegram is not available in this build.", true);
    }
  }
  function resolveCatalogAnime(title, season) {
    if (!title) return null;
    try {
      if (typeof window.__BitAnimeTelegramResolveAnime === "function") {
        return window.__BitAnimeTelegramResolveAnime(title, season) || null;
      }
    } catch (_) {}
    return null;
  }
  function videoMapping(video) {
    const maps=readMaps(),id=Number(video&&video.fileId||0),map=maps[String(id)]||{},detected=guessMapping(video||{});
    return {id,map,animeTitle:String(map.animeTitle||detected.animeTitle||"").trim(),
      season:Math.max(1,Number(map.season)||Number(detected.season)||1),
      episode:Math.max(0,Number(map.episode)||Number(detected.episode)||0),
      kind:String(map.kind||detected.kind||"season")};
  }

  function refreshAnimeSuggestions(query) {
    const list=$("tgAnimeSuggestions");
    if(!list||typeof window.__BitAnimeTelegramSuggestAnime!=="function")return;
    let results=[];
    try{results=window.__BitAnimeTelegramSuggestAnime(String(query||""))||[];}catch(_){}
    list.innerHTML=(Array.isArray(results)?results:[]).map(item=>'<option value="'+esc(item.title||"")+'"></option>').join("");
  }
  function renderVideos() {
    const list=$("tgVideoList"),empty=$("tgEmpty");
    if(!list||!empty)return;
    empty.classList.toggle("hidden",videos.length>0);
    if(!videos.length){list.innerHTML="";return;}
    const groups=new Map();
    videos.forEach((video)=>{
      const mapped=videoMapping(video);
      const resolved=mapped.animeTitle?resolveCatalogAnime(mapped.animeTitle,mapped.season):null;
      if(resolved)mapped.animeTitle=resolved.title;
      const key=mapped.animeTitle?mapped.animeTitle.toLocaleLowerCase().replace(/\s+/g," ").trim():"__unmapped_"+mapped.id;
      let group=groups.get(key);
      if(!group){group={title:mapped.animeTitle||"Needs episode mapping",episodes:[]};groups.set(key,group);}
      group.episodes.push({video,mapped});
    });
    let groupIndex=0;
    const orderedGroups=Array.from(groups.values()).sort((a,b)=>{
      const au=a.title==="Needs episode mapping"?0:1,bu=b.title==="Needs episode mapping"?0:1;
      return au-bu||a.title.localeCompare(b.title);
    });
    list.innerHTML=orderedGroups.map((group)=>{
      group.episodes.sort((a,b)=>{
        const seasonDelta=Number(a.mapped.season||1)-Number(b.mapped.season||1);
        if(seasonDelta)return seasonDelta;
        const aEp=Number(a.mapped.episode||0),bEp=Number(b.mapped.episode||0);
        if(aEp&&bEp&&aEp!==bEp)return aEp-bEp;
        if(aEp&&!bEp)return -1;
        if(!aEp&&bEp)return 1;
        return Number(a.video.messageDate||0)-Number(b.video.messageDate||0);
      });
      const first=group.episodes[0];
      const libraryAnime=resolveCatalogAnime(group.title==="Needs episode mapping"?"":group.title,first.mapped.season);
      const poster=libraryAnime&&(/^https?:\/\//i.test(String(libraryAnime.poster||""))||/^data:image\//i.test(String(libraryAnime.poster||"")))?String(libraryAnime.poster):
        (first.video.thumbnailDataBase64?"data:image/jpeg;base64,"+String(first.video.thumbnailDataBase64).replace(/[^A-Za-z0-9+/=]/g,""):"");
      const cover=poster?'<img class="tg-poster-cover-img" alt="'+esc(group.title)+'" src="'+esc(poster)+'">':'<div class="tg-poster-placeholder">▶</div>';
      const gi=groupIndex++;
      const rows=group.episodes.map(({video,mapped})=>{
        const id=mapped.id,name=String(video.fileName||("Telegram video "+id));
        const epLabel=mapped.kind==="movie"?"Movie":mapped.kind==="special"?"Special · S"+String(mapped.season).padStart(2,"0")+" · EP "+String(mapped.episode||0).padStart(2,"0"):mapped.episode?"S"+String(mapped.season).padStart(2,"0")+" · EP "+String(mapped.episode).padStart(2,"0"):"Episode not mapped";
        const offline=Boolean(video.offlinePath),mapLabel=mapped.animeTitle?"Mapped to "+mapped.animeTitle+" · "+epLabel:"Choose a BitAnime catalog title to show its original poster";
        return '<article class="tg-cloud-episode" data-tg-row="'+id+'"><div class="tg-cloud-episode-title">'+esc(name)+'</div>'+
          '<div class="tg-cloud-episode-meta">'+esc(epLabel)+' · '+duration(video.duration)+' · '+bytes(video.size)+'</div>'+
          '<div class="tg-row-actions"><button type="button" data-tg-play="'+id+'">Play in BitAnime</button>'+
          (offline?'<button type="button" data-tg-offline-delete="'+id+'">Delete local copy</button>':'<button type="button" data-tg-download="'+id+'">Download to phone</button>')+
          '<button type="button" data-tg-delete="'+id+'">Delete from Telegram</button></div>'+
          '<div class="tg-progress"><span id="tgProgressBar'+id+'"></span></div>'+
          '<div class="tg-progress-text" id="tgProgressText'+id+'">'+(offline?'Saved offline on this phone · '+bytes(video.size):'Cloud only · streams when played')+'</div>'+
          '<div class="tg-map"><input type="text" list="tgAnimeSuggestions" data-tg-title="'+id+'" aria-label="Anime title for mapping" placeholder="Choose BitAnime catalog title" autocomplete="off" value="'+esc(mapped.animeTitle)+'">'+
          '<select data-tg-kind="'+id+'" aria-label="Content type"><option value="season"'+(mapped.kind==="season"?" selected":"")+'>Season / Episode</option><option value="special"'+(mapped.kind==="special"?" selected":"")+'>Special episode</option><option value="movie"'+(mapped.kind==="movie"?" selected":"")+'>Movie</option></select>'+
          '<input type="number" min="1" max="99" data-tg-season="'+id+'" aria-label="Season number" placeholder="Season" value="'+esc(mapped.season)+'">'+
          '<input type="number" min="1" max="9999" data-tg-episode="'+id+'" aria-label="Episode number" placeholder="Episode" value="'+(mapped.episode||"")+'">'+
          '<button type="button" class="tg-map-save" data-tg-map="'+id+'">Save anime / season / episode mapping</button>'+
          '<span class="tg-map-state" id="tgMapState'+id+'">'+esc(mapLabel)+'</span></div></article>';
      }).join("");
      return '<article class="tg-poster-card"><button type="button" class="tg-poster-cover" data-tg-group-toggle="'+gi+'" aria-expanded="false">'+
        '<span class="tg-poster-image">'+cover+'</span><span class="tg-poster-title">'+esc(group.title)+'</span>'+
        '<span class="tg-poster-count">'+group.episodes.length+' saved episode'+(group.episodes.length===1?'':'s')+'</span>'+
        '</button><div class="tg-poster-episodes hidden" data-tg-group-panel="'+gi+'">'+rows+'</div></article>';
    }).join("");
  }
  function fetchVideos() {
    const b = bridge();
    if (!b || typeof b.telegramFetchSavedMessagesVideos !== "function") {
      writeMessage("Telegram integration is not available in this APK. Install a build with TDLib enabled.", true);
      return;
    }
    writeMessage("Loading Saved Messages videos…", false);
    b.telegramFetchSavedMessagesVideos();
  }

  let didAutoFetch=false;
  window.__onBitAnimeTelegramStatus=function(status){
    applyStatus(status);
    if(status&&(status.connected||status.authState==="ready")&&!didAutoFetch){didAutoFetch=true;fetchVideos();}
  };
  window.__onBitAnimeTelegramVideos=function(result){
    videos=Array.isArray(result&&result.videos)?result.videos:[];
    if(typeof window.__BitAnimeTelegramSyncCloud==="function"){try{window.__BitAnimeTelegramSyncCloud(videos);}catch(_){}}
    renderVideos();
    const empty=$("tgEmpty");
    if(empty&&!videos.length)empty.textContent="No video or document videos found in Saved Messages. Send a video or use Send as file, then tap Refresh.";
    writeMessage(videos.length?videos.length+" video/file video(s) found in Saved Messages.":"No video files found in Saved Messages.",false);
  };
  window.__onBitAnimeTelegramProgress = function (progress) {
    const id = Number(progress && progress.fileId);
    if (!id) return;
    const pct = Math.max(0, Math.min(100, Number(progress.percent || 0)));
    const bar = $("tgProgressBar" + id);
    const label = $("tgProgressText" + id);
    if (bar) bar.style.width = pct + "%";
    if (label) label.textContent = (progress.complete ? "Download complete · " : "Downloading to phone · ") +
      pct + "% (" + bytes(progress.downloadedBytes) + " / " + bytes(progress.totalBytes) + ")";
  };
  window.__onBitAnimeTelegramDownloadComplete=function(result){
    const id=Number(result&&result.fileId);if(!id)return;
    const video=videos.find(item=>Number(item.fileId)===id);
    if(video){video.offlinePath=String(result.path||"");video.downloaded=Boolean(video.offlinePath);}
    if(typeof window.__BitAnimeTelegramSyncCloud==="function"){try{window.__BitAnimeTelegramSyncCloud(videos);}catch(_){}}
    renderVideos();
    writeMessage("Saved offline: "+(result.title||"Telegram video")+" · "+bytes(result.size),false);
  };
  window.__onBitAnimeTelegramError = function (message) {
    const text = String(message || "Telegram request failed.");
    writeMessage(text, true);
    $("tgAuthError").textContent = text;
    if (authPhase === "qr") $("tgQrStatus").textContent = text;
  };

  $("tgConnectBtn").addEventListener("click", function () {
    const b = bridge();
    let status = {};
    try { status = JSON.parse(b && b.telegramGetStatusJson ? b.telegramGetStatusJson() : "{}"); } catch (_) {}
    applyStatus(status);
    if (status.connected || status.authState === "ready") fetchVideos();
    else showAuthPhase(["phone", "code", "password", "qr"].includes(status.authState) ? status.authState : "phone", status.message || "");
  });
  $("tgQrCodeBtn").addEventListener("click", function () {
    const b = bridge();
    if (!b || typeof b.telegramRequestQrCodeAuthentication !== "function") {
      writeMessage("QR login is not available in this APK.", true);
      return;
    }
    let status = {};
    try { status = JSON.parse(b.telegramGetStatusJson ? b.telegramGetStatusJson() : "{}"); } catch (_) {}
    if (status.connected || status.authState === "ready") {
      writeMessage("Telegram is already connected on this device.", false);
      return;
    }
    if (status.authState === "qr" && status.qrCodeDataUri) {
      applyStatus(status);
      showAuthPhase("qr", status.message || "Scan this code with Telegram.");
      return;
    }
    if (status.authState !== "phone") {
      writeMessage("QR login is ready when Telegram reaches the new sign-in screen. Wait for the Telegram status to finish loading, then tap QR Code again.", true);
      return;
    }
    const qrImage = $("tgQrImage");
    if (qrImage) qrImage.removeAttribute("src");
    showAuthPhase("qr", "Creating a one-time Telegram login QR code…");
    $("tgQrStatus").textContent = "Preparing your QR code on this device…";
    b.telegramRequestQrCodeAuthentication();
  });
  $("tgRefreshBtn").addEventListener("click", fetchVideos);
  $("tgModalClose").addEventListener("click", () => showModal(false));
  $("tgAuthModal").addEventListener("click", (event) => {
    if (event.target && event.target.dataset && event.target.dataset.tgClose) showModal(false);
  });
  $("tgAuthSubmit").addEventListener("click", function () {
    const b = bridge();
    if (!b) return;
    $("tgAuthError").textContent = "";
    if (authPhase === "phone") {
      const phone = $("tgPhoneInput").value.trim();
      if (!phone) { $("tgAuthError").textContent = "Enter your phone number."; return; }
      b.telegramSetAuthenticationPhoneNumber(phone);
    } else if (authPhase === "code") {
      const code = $("tgCodeInput").value.trim();
      if (!code) { $("tgAuthError").textContent = "Enter the Telegram verification code."; return; }
      b.telegramCheckAuthenticationCode(code);
    } else if (authPhase === "password") {
      const password = $("tgPasswordInput").value;
      if (!password) { $("tgAuthError").textContent = "Enter your two-step verification password."; return; }
      b.telegramCheckAuthenticationPassword(password);
      $("tgPasswordInput").value = "";
    }
  });
  $("tgLogoutBtn").addEventListener("click", function () {
    const b = bridge();
    if (b && b.telegramLogout) b.telegramLogout();
    videos = [];
    renderVideos();
    showModal(false);
  });
  $("tgVideoList").addEventListener("input",function(event){
    const input=event.target.closest("[data-tg-title]");
    if(input)refreshAnimeSuggestions(input.value);
  });
  $("tgVideoList").addEventListener("click",function(event){
    const groupToggle=event.target.closest("[data-tg-group-toggle]");
    if(groupToggle){
      const panel=$("tgVideoList").querySelector('[data-tg-group-panel="'+groupToggle.dataset.tgGroupToggle+'"]');
      if(panel){const open=panel.classList.toggle("hidden")===false;groupToggle.setAttribute("aria-expanded",open?"true":"false");}
      return;
    }
    const play=event.target.closest("[data-tg-play]"),download=event.target.closest("[data-tg-download]");
    const deleteSaved=event.target.closest("[data-tg-delete]"),deleteOffline=event.target.closest("[data-tg-offline-delete]");
    const mapButton=event.target.closest("[data-tg-map]"),b=bridge();
    if(play){
      const id=Number(play.dataset.tgPlay),video=videos.find(item=>Number(item.fileId)===id);
      if(video){
        const mapped=videoMapping(video);let opened=false;
        if(mapped.animeTitle&&mapped.episode>0&&typeof window.__BitAnimeTelegramOpenEpisode==="function"){
          try{opened=window.__BitAnimeTelegramOpenEpisode(id,mapped.animeTitle,mapped.season,mapped.episode)===true;}catch(_){}
        }
        if(!opened)writeMessage("This episode is not linked to a BitAnime anime/season/episode yet. Save its mapping, then play it from the anime detail page.",true);
      }
    }else if(download){
      const id=Number(download.dataset.tgDownload),video=videos.find(item=>Number(item.fileId)===id);
      if(b&&video){
        if(!confirm("Download this full episode to this phone for offline viewing? This uses app storage. Cancel keeps it cloud-only."))return;
        writeMessage("Downloading an offline copy to this device…",false);
        b.telegramDownloadVideo(id,video.fileName||"Telegram video");
      }
    }else if(deleteSaved){
      const id=Number(deleteSaved.dataset.tgDelete),video=videos.find(item=>Number(item.fileId)===id);
      if(!video||!b||typeof b.telegramDeleteSavedMessage!=="function")return;
      if(!confirm("Delete this message from Telegram Saved Messages? It will be removed from the cloud for this account."))return;
      if(b.telegramDeleteSavedMessage(Number(video.messageId||0),id)!==false)writeMessage("Deleting the episode from Telegram Saved Messages…",false);
    }else if(deleteOffline){
      const id=Number(deleteOffline.dataset.tgOfflineDelete),video=videos.find(item=>Number(item.fileId)===id);
      if(!video||!b||typeof b.telegramDeleteOfflineCopy!=="function")return;
      if(!confirm("Delete only the offline copy on this phone? The Saved Message in Telegram will stay in the cloud."))return;
      if(b.telegramDeleteOfflineCopy(id)){
        video.offlinePath="";video.downloaded=false;renderVideos();
        if(typeof window.__BitAnimeTelegramSyncCloud==="function")window.__BitAnimeTelegramSyncCloud(videos);
        writeMessage("Local offline copy deleted. The Telegram cloud message is unchanged.",false);
      }
    }else if(mapButton){
      const id=Number(mapButton.dataset.tgMap),title=$("tgVideoList").querySelector('[data-tg-title="'+id+'"]').value.trim();
      const season=Number($("tgVideoList").querySelector('[data-tg-season="'+id+'"]').value||1);
      const episode=Number($("tgVideoList").querySelector('[data-tg-episode="'+id+'"]').value||0);
      const kind=$("tgVideoList").querySelector('[data-tg-kind="'+id+'"]').value||"season";
      if(!title||season<1||(kind!=="movie"&&episode<1)){ $("tgMapState"+id).textContent="Enter an anime title, season, and episode number (movies can use Episode 1).";return;}
      const mappings=readMaps(),catalogMatch=resolveCatalogAnime(title,season);
      if(!catalogMatch){
        $("tgMapState"+id).textContent="Choose an exact BitAnime catalog title from the suggestions.";
        refreshAnimeSuggestions(title);
        return;
      }
      mappings[String(id)]={animeTitle:catalogMatch.title,season,episode:episode||1,kind,fileId:id,animeId:catalogMatch.id,updatedAt:Date.now()};
      try{localStorage.setItem(MAP_KEY,JSON.stringify(mappings));}catch(_){}
      if(typeof window.__BitAnimeTelegramSyncCloud==="function"){try{window.__BitAnimeTelegramSyncCloud(videos);}catch(_){}}
      renderVideos();
      writeMessage(catalogMatch?"Episode mapped to the BitAnime library.":"Episode mapping saved on this device.",false);
    }
  });
  $("tgClearLocalBtn").addEventListener("click",function(){
    const b=bridge();if(!b||typeof b.telegramClearOfflineCopies!=="function")return;
    if(!confirm("Remove all Telegram offline copies and temporary TDLib video cache from this phone? Telegram Saved Messages in the cloud will remain untouched."))return;
    const removed=Number(b.telegramClearOfflineCopies()||0);
    videos.forEach(video=>{video.offlinePath="";video.downloaded=false;});
    renderVideos();
    if(typeof window.__BitAnimeTelegramSyncCloud==="function"){try{window.__BitAnimeTelegramSyncCloud(videos);}catch(_){}}
    writeMessage("Removed "+removed+" offline file(s) from this phone. Saved Messages remain in Telegram cloud.",false);
  });

  function setCloudProvider(provider) {
    const chosen=provider==="telegram"||provider==="drive"?provider:"chooser";
    const chooser=$("cloudProviderChooser");
    const telegramPanel=$("cloudTelegramProviderPanel");
    const drivePanel=$("cloudDriveProviderPanel");
    const driveUploaded=$("cloudDriveUploadedSection");
    if(chooser)chooser.classList.toggle("is-hidden",chosen!=="chooser");
    if(telegramPanel)telegramPanel.classList.toggle("is-hidden",chosen!=="telegram");
    if(drivePanel)drivePanel.classList.toggle("is-hidden",chosen!=="drive");
    if(driveUploaded)driveUploaded.classList.toggle("is-hidden",chosen!=="drive");
    if(document.body)document.body.dataset.cloudProvider=chosen;
    const meta=$("cloudStatusMeta");
    if(meta){
      const connected=[];
      if(document.body&&document.body.dataset.telegramConnected==="true")connected.push("Telegram connected");
      if(typeof window.__bitAnimeDriveConnected==="function"&&window.__bitAnimeDriveConnected())connected.push("Google Drive connected");
      meta.textContent=chosen==="telegram"?"Telegram Saved Messages":chosen==="drive"?"Google Drive":"Choose a cloud provider";
      if(chosen==="chooser"&&connected.length)meta.textContent=connected.join(" · ");
    }
    if(chosen==="telegram"&&document.body&&document.body.dataset.telegramConnected==="true"&&!didAutoFetch){
      didAutoFetch=true;fetchVideos();
    }
  }
  document.querySelectorAll("[data-cloud-provider]").forEach(button=>{
    button.addEventListener("click",()=>setCloudProvider(button.getAttribute("data-cloud-provider")));
  });
  document.querySelectorAll("[data-cloud-back]").forEach(button=>{
    button.addEventListener("click",()=>setCloudProvider("chooser"));
  });
  setCloudProvider("chooser");

  refreshAnimeSuggestions("");
  try {
    const b = bridge();
    if (b && b.telegramGetStatusJson) applyStatus(JSON.parse(b.telegramGetStatusJson()));
  } catch (_) {}
})();
