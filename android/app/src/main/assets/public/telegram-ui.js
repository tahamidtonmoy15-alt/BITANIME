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
    const parseSource = (source) => {
      const raw = String(source || "").replace(/[\u200B-\u200D\uFEFF]/g, " ");
      const kind = /\b(?:movie|film|gekijouban)\b/i.test(raw) ? "movie" :
        (/\b(?:special|ova|oad|recap)\b/i.test(raw) ? "special" : "season");
      let match = raw.match(/\bseason[\s._-]*0?(\d{1,2})[\s._-]*(?:episode|ep(?:isode)?|e)[\s._-]*0?(\d{1,4})\b/i);
      let season = 1, episode = 0;
      if (match) { season = Number(match[1] || 1); episode = Number(match[2] || 0); }
      else {
        match = raw.match(/\bS(?:eason)?[\s._-]*0?(\d{1,2})[\s._-]*E(?:p(?:isode)?)?[\s._-]*0?(\d{1,4})\b/i);
        if (match) { season = Number(match[1] || 1); episode = Number(match[2] || 0); }
        else {
          match = raw.match(/\b0?(\d{1,2})x0?(\d{1,4})\b/i);
          if (match) { season = Number(match[1] || 1); episode = Number(match[2] || 0); }
          else {
            match = raw.match(/\b(?:Episode|Ep\.?|EP|E)[\s._#-]*0?(\d{1,4})\b/i);
            if (match) episode = Number(match[1] || 0);
          }
        }
      }
      if (kind === "movie") { season = 1; episode = 1; }
      if (!match && kind === "special") {
        const titleOnly = raw.replace(/\b(?:special|ova|oad|recap)\b.*$/i, "");
        return { animeTitle: cleanTitle(titleOnly), season, episode: 1, kind };
      }
      if (!match || !episode) return { animeTitle: cleanTitle(raw.replace(/\b(?:2160p|1440p|1080p|720p|480p|360p|4k|uhd|hd|fhd|bluray|web.?dl|webrip|x264|x265|hevc|aac|mkv|mp4|multi audio|multi|audio|esub|hindi|english|japanese|dub|sub|dual audio)\b.*$/i, "")), season, episode: 0, kind };
      return { animeTitle: cleanTitle(raw.slice(0, match.index)), season, episode, kind };
    };
    const cleanTitle = (value) => String(value || "")
      .replace(/^\s*\[(?!\s*S\s*0?\d{1,2}[\s._-]*E(?:p\.?|pisode)?\s*0?\d{1,4}\b)([^\[\]]*)\]?/i, "$1 ")
      .replace(/[\[\](){}]/g, " ")
      .replace(/[._-]+/g, " ")
      .replace(/\b(2160p|1440p|1080p|720p|480p|360p|4k|uhd|hd|fhd|bluray|web.?dl|webrip|x264|x265|hevc|aac|mkv|mp4|multi audio|multi|audio|esub|hindi|english|japanese|dub|sub|dual audio)\b/ig, " ")
      .replace(/@\S+/g, " ")
      .replace(/\s+/g, " ").trim();
    const parsed = [String(video.fileName || ""), String(video.caption || "")]
      .filter(Boolean).map(parseSource);
    const withEpisode = parsed.find((item) => Number(item.episode) > 0) || {};
    const withTitle = parsed.find((item) => String(item.animeTitle || "").trim()) || {};
    let animeTitle = String(withTitle.animeTitle || withEpisode.animeTitle || "").trim();
    const season = Math.max(1, Number(withEpisode.season || withTitle.season) || 1);
    const kind = String((parsed.find(item => item.kind === "movie") || parsed.find(item => item.kind === "special") || {}).kind || withEpisode.kind || withTitle.kind || "season");
    let episode = Number(withEpisode.episode || withTitle.episode || 0);
    if (kind === "movie") episode = 1;
    if (!animeTitle) {
      const candidates = new Map();
      videos.forEach((other) => {
        if (Number(other && other.fileId || 0) === Number(video && video.fileId || 0)) return;
        [String(other && other.fileName || ""), String(other && other.caption || "")]
          .filter(Boolean).forEach((source) => {
            const item = parseSource(source);
            if (!item.animeTitle) return;
            const resolved = resolveCatalogAnime(item.animeTitle, item.season);
            if (resolved) candidates.set(String(resolved.id), resolved);
          });
      });
      if (candidates.size === 1) animeTitle = Array.from(candidates.values())[0].title;
    }
    const resolved = animeTitle ? resolveCatalogAnime(animeTitle, season) : null;
    if (resolved) animeTitle = resolved.title;
    return { animeTitle, season, episode, kind };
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
    const maps = readMaps();
    const id = Number(video && video.fileId || 0);
    const map = maps[String(id)] || {};
    const detected = guessMapping(video || {});
    const kind = String(map.kind || detected.kind || "season");
    return {
      id, map, kind,
      animeTitle: String(map.animeTitle || detected.animeTitle || "").trim(),
      season: kind === "movie" ? 1 : Math.max(1, Number(map.season) || Number(detected.season) || 1),
      episode: kind === "movie" ? 1 : Math.max(0, Number(map.episode) || Number(detected.episode) || 0)
    };
  }

  function refreshAnimeSuggestions(query) {
    const list=$("tgAnimeSuggestions");
    if(!list||typeof window.__BitAnimeTelegramSuggestAnime!=="function")return;
    let results=[];
    try{results=window.__BitAnimeTelegramSuggestAnime(String(query||""))||[];}catch(_){}
    list.innerHTML=(Array.isArray(results)?results:[]).map(item=>'<option value="'+esc(item.title||"")+'"></option>').join("");
  }
  function renderVideos() {
    const list = $("tgVideoList"), empty = $("tgEmpty");
    if (!list || !empty) return;
    empty.classList.toggle("hidden", videos.length > 0);
    if (!videos.length) { list.innerHTML = ""; return; }

    const pending = [];
    const groups = new Map();
    videos.forEach((video) => {
      const mapped = videoMapping(video);
      const anime = mapped.animeTitle ? resolveCatalogAnime(mapped.animeTitle, mapped.season) : null;
      const explicitlyAdded = Boolean(mapped.map && mapped.map.animeTitle && (mapped.map.animeId || anime));
      if (!explicitlyAdded || !anime) {
        pending.push({ video, mapped });
        return;
      }
      mapped.animeTitle = anime.title;
      const key = String(anime.id || anime.title).toLocaleLowerCase().replace(/\s+/g, " ").trim();
      let group = groups.get(key);
      if (!group) { group = { anime, title: anime.title, episodes: [] }; groups.set(key, group); }
      group.episodes.push({ video, mapped });
    });

    const mappingForm = (video, mapped, hidden) => {
      const id = mapped.id, kind = mapped.kind || "season";
      const selected = (value) => kind === value ? " selected" : "";
      return '<div class="tg-map'+(hidden?' hidden':'')+'" data-tg-map-form="'+id+'">'+
        '<label for="tgTitle'+id+'">Anime title</label>'+
        '<input id="tgTitle'+id+'" type="text" list="tgAnimeSuggestions" data-tg-title="'+id+'" aria-label="Anime title" placeholder="Type or select a BitAnime catalogue title" autocomplete="off" value="'+esc(mapped.map.animeTitle||mapped.animeTitle||'')+'">'+
        '<label for="tgKind'+id+'">Content type</label>'+
        '<select id="tgKind'+id+'" data-tg-kind="'+id+'" aria-label="Content type">'+
        '<option value="season"'+selected("season")+'>TV Season / Episode</option>'+
        '<option value="special"'+selected("special")+'>Special / OVA</option>'+
        '<option value="movie"'+selected("movie")+'>Movie</option></select>'+
        '<div class="tg-map-number-row"><label for="tgSeason'+id+'">Season</label><input id="tgSeason'+id+'" type="number" min="1" max="99" data-tg-season="'+id+'" aria-label="Season" placeholder="1" value="'+esc(kind==="movie"?1:mapped.season||1)+'">'+
        '<label for="tgEpisode'+id+'">Episode</label><input id="tgEpisode'+id+'" type="number" min="1" max="9999" data-tg-episode="'+id+'" aria-label="Episode" placeholder="1" value="'+esc(kind==="movie"?1:mapped.episode||'')+'"></div>'+
        '<button type="button" class="tg-map-save" data-tg-map="'+id+'">Add to Uploaded Anime</button>'+
        '<span class="tg-map-state" id="tgMapState'+id+'"></span></div>';
    };

    const pendingMarkup = pending.length ? pending.map(({video,mapped}) => {
      const id=mapped.id,name=String(video.fileName||("Telegram file "+id));
      const date=Number(video.messageDate||0)>0?new Date(Number(video.messageDate)*1000).toLocaleDateString():"";
      const meta=[bytes(video.size),duration(video.duration),date].filter(Boolean).join(" · ");
      return '<article class="tg-import-card" data-tg-row="'+id+'">'+
        '<div class="tg-import-main"><div class="tg-import-kicker">NOT ADDED YET</div><div class="tg-import-name" title="'+esc(name)+'">'+esc(name)+'</div>'+
        '<div class="tg-import-meta">'+esc(meta)+'</div>'+
        '<div class="tg-import-cloud-note">Saved in Telegram · cloud only · not stored on this phone</div></div>'+
        '<div class="tg-import-actions"><button type="button" data-tg-download="'+id+'">Download to phone</button><button type="button" data-tg-delete="'+id+'">Delete from Telegram</button></div>'+
        mappingForm(video,mapped,false)+'</article>';
    }).join("") : '<div class="tg-section-empty">No files waiting to be organized.</div>';

    let groupIndex=0;
    const libraryMarkup=Array.from(groups.values()).map((group) => {
      group.episodes.sort((a,b)=>{
        const kindRank=(value)=>value==="movie"?0:value==="special"?1:2;
        const kr=kindRank(a.mapped.kind)-kindRank(b.mapped.kind);
        return kr || Number(a.mapped.season||1)-Number(b.mapped.season||1) || Number(a.mapped.episode||1)-Number(b.mapped.episode||1);
      });
      const poster=group.anime&&(/^https?:\/\//i.test(String(group.anime.poster||""))||/^data:image\//i.test(String(group.anime.poster||"")))?String(group.anime.poster):"";
      const cover=poster?'<img class="tg-poster-cover-img" alt="'+esc(group.title)+'" src="'+esc(poster)+'">':'<div class="tg-poster-placeholder">'+esc(String(group.title||"A").slice(0,1).toUpperCase())+'</div>';
      const gi=groupIndex++;
      const buckets=new Map();
      group.episodes.forEach((entry)=>{
        const key=entry.mapped.kind==="movie"?"movie":entry.mapped.kind==="special"?"special":"season-"+entry.mapped.season;
        const label=key==="movie"?"Movie":key==="special"?"Specials":"Season "+entry.mapped.season;
        if(!buckets.has(key))buckets.set(key,{key,label,items:[]});
        buckets.get(key).items.push(entry);
      });
      const seasons=Array.from(buckets.values());
      const tabs=seasons.map((s,i)=>'<button type="button" class="tg-season-tab'+(i===0?' is-active':'')+'" data-tg-season-tab="'+gi+'" data-tg-season-key="'+esc(s.key)+'">'+esc(s.label)+'</button>').join("");
      const panels=seasons.map((s,i)=>{
        const rows=s.items.map(({video,mapped})=>{
          const id=mapped.id,name=String(video.fileName||("Telegram file "+id));
          const label=mapped.kind==="movie"?"Movie":mapped.kind==="special"?"Special · EP "+String(mapped.episode||1).padStart(2,"0"):"EP "+String(mapped.episode||1).padStart(2,"0");
          const offline=Boolean(video.offlinePath);
          return '<article class="tg-cloud-episode" data-tg-row="'+id+'"><div class="tg-cloud-episode-head"><div class="tg-cloud-episode-title">'+esc(label)+'</div><div class="tg-cloud-episode-size">'+esc(bytes(video.size))+'</div></div>'+
            '<div class="tg-cloud-episode-file" title="'+esc(name)+'">'+esc(name)+'</div>'+
            '<div class="tg-row-actions"><button type="button" data-tg-play="'+id+'">Play in BitAnime</button>'+
            (offline?'<button type="button" data-tg-offline-delete="'+id+'">Delete offline copy</button>':'<button type="button" data-tg-download="'+id+'">Download to phone</button>')+
            '<button type="button" data-tg-edit="'+id+'">Edit mapping</button><button type="button" data-tg-delete="'+id+'">Delete from Telegram</button></div>'+
            '<div class="tg-progress"><span id="tgProgressBar'+id+'"></span></div>'+
            '<div class="tg-progress-text" id="tgProgressText'+id+'">'+(offline?'Saved offline on this phone · '+bytes(video.size):'Cloud only · streams when played')+'</div>'+
            mappingForm(video,mapped,true)+'</article>';
        }).join("");
        return '<div class="tg-season-panel'+(i===0?'':' hidden')+'" data-tg-season-panel="'+gi+'" data-tg-season-key="'+esc(s.key)+'">'+rows+'</div>';
      }).join("");
      return '<article class="tg-poster-card"><button type="button" class="tg-poster-cover" data-tg-group-toggle="'+gi+'" aria-expanded="false"><span class="tg-poster-image">'+cover+'</span>'+
        '<span class="tg-poster-title">'+esc(group.title)+'</span><span class="tg-poster-count">'+group.episodes.length+' mapped item'+(group.episodes.length===1?'':'s')+'</span></button>'+
        '<div class="tg-poster-episodes hidden" data-tg-group-panel="'+gi+'"><div class="tg-season-tabs">'+tabs+'</div>'+panels+'</div></article>';
    }).join("");

    list.innerHTML=
      '<section class="tg-library-section"><div class="tg-section-head"><div><div class="tg-section-title">Files to organize</div><div class="tg-section-sub">New Saved Messages videos and send-as-file documents</div></div><span class="tg-section-count">'+pending.length+'</span></div>'+
      '<div class="tg-import-queue">'+pendingMarkup+'</div></section>'+
      '<section class="tg-library-section"><div class="tg-section-head"><div><div class="tg-section-title">Uploaded Anime</div><div class="tg-section-sub">Catalogue posters · seasons · movies · specials</div></div><span class="tg-section-count">'+groups.size+'</span></div>'+
      (libraryMarkup?'<div class="tg-library-grid">'+libraryMarkup+'</div>':'<div class="tg-section-empty">No anime has been added yet. Select a file above, set its title and episode type, then add it here.</div>')+
      '</section>';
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
    const seasonTab=event.target.closest("[data-tg-season-tab]");
    if(seasonTab){
      const card=seasonTab.closest(".tg-poster-episodes"),key=seasonTab.dataset.tgSeasonKey;
      if(card){
        card.querySelectorAll("[data-tg-season-tab]").forEach(el=>el.classList.toggle("is-active",el===seasonTab));
        card.querySelectorAll("[data-tg-season-panel]").forEach(el=>el.classList.toggle("hidden",el.dataset.tgSeasonKey!==key));
      }
      return;
    }
    const edit=event.target.closest("[data-tg-edit]");
    if(edit){
      const row=edit.closest("[data-tg-row]"),form=row&&row.querySelector("[data-tg-map-form]");
      if(form)form.classList.toggle("hidden");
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
        if(!opened)writeMessage("This file is not linked to a BitAnime anime and episode yet. Add or edit its mapping first.",true);
      }
    }else if(download){
      const id=Number(download.dataset.tgDownload),video=videos.find(item=>Number(item.fileId)===id);
      if(b&&video){
        if(!confirm("Download this full file to this phone for offline viewing? This uses app storage. Cancel keeps it cloud-only."))return;
        writeMessage("Downloading an offline copy to this device…",false);
        b.telegramDownloadVideo(id,video.fileName||"Telegram video");
      }
    }else if(deleteSaved){
      const id=Number(deleteSaved.dataset.tgDelete),video=videos.find(item=>Number(item.fileId)===id);
      if(!video||!b||typeof b.telegramDeleteSavedMessage!=="function")return;
      if(!confirm("Delete this message from Telegram Saved Messages? The cloud message will be removed for this account."))return;
      if(b.telegramDeleteSavedMessage(Number(video.messageId||0),id)!==false)writeMessage("Deleting the file from Telegram Saved Messages…",false);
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
      const id=Number(mapButton.dataset.tgMap),row=mapButton.closest("[data-tg-row]");
      const title=String(row&&row.querySelector('[data-tg-title="'+id+'"]').value||"").trim();
      const kind=String(row&&row.querySelector('[data-tg-kind="'+id+'"]').value||"season");
      const season=kind==="movie"?1:Math.max(1,Number(row&&row.querySelector('[data-tg-season="'+id+'"]').value)||1);
      const episode=kind==="movie"?1:Math.max(1,Number(row&&row.querySelector('[data-tg-episode="'+id+'"]').value)||0);
      const state=$("tgMapState"+id);
      if(!title){if(state)state.textContent="Enter an anime title.";return;}
      if(kind!=="movie"&&episode<1){if(state)state.textContent="Enter an episode number.";return;}
      const catalogMatch=resolveCatalogAnime(title,season);
      if(!catalogMatch){if(state)state.textContent="Choose an exact BitAnime catalogue title from the suggestions.";refreshAnimeSuggestions(title);return;}
      const mappings=readMaps();
      mappings[String(id)]={animeTitle:catalogMatch.title,season,episode,fileId:id,kind,animeId:catalogMatch.id,updatedAt:Date.now()};
      try{localStorage.setItem(MAP_KEY,JSON.stringify(mappings));}
      catch(_){if(state)state.textContent="Could not save this mapping on the device.";return;}
      if(typeof window.__BitAnimeTelegramSyncCloud==="function"){try{window.__BitAnimeTelegramSyncCloud(videos);}catch(_){}}
      renderVideos();
      writeMessage("Added to Uploaded Anime: "+catalogMatch.title,false);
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
