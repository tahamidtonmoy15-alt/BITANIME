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
    const sources = [String(video.fileName || ""), String(video.caption || "")];
    for (const source of sources) {
      let match = source.match(/\bS(?:eason)?[\s._-]*0?(\d{1,2})[\s._-]*E(?:p(?:isode)?)?[\s._-]*0?(\d{1,3})\b/i);
      if (!match) match = source.match(/\b0?(\d{1,2})x0?(\d{1,3})\b/i);
      if (!match) continue;
      const season = Number(match[1] || match[2]);
      const episode = Number(match[2] || match[3]);
      const animeTitle = source.slice(0, match.index)
        .replace(/[\[\](){}]/g, " ")
        .replace(/[._-]+/g, " ")
        .replace(/\b(2160p|1080p|720p|480p|bluray|web.?dl|x264|x265|hevc|aac|mkv|mp4)\b/ig, " ")
        .replace(/\s+/g, " ").trim();
      return { animeTitle, season, episode };
    }
    return {};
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
    $("tgStatusText").textContent = status.message || (status.connected ? "Connected" : "Not connected");
    const ready = !!status.connected || state === "ready";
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
  function renderVideos() {
    const list = $("tgVideoList");
    const empty = $("tgEmpty");
    if (!list || !empty) return;
    const mappings = readMaps();
    empty.classList.toggle("hidden", videos.length > 0);
    if (!videos.length) {
      list.innerHTML = "";
      return;
    }
    list.innerHTML = videos.map((video) => {
      const id = Number(video.fileId || 0);
      const map = mappings[String(id)] || {};
      const detected = guessMapping(video);
      const animeTitle = map.animeTitle || detected.animeTitle || "";
      const season = map.season || detected.season || "";
      const episode = map.episode || detected.episode || "";
      const title = video.fileName || ("Telegram video " + id);
      const libraryAnime = resolveCatalogAnime(animeTitle, season);
      const libraryPoster = libraryAnime && /^https?:\/\//i.test(String(libraryAnime.poster || ""))
        ? String(libraryAnime.poster) : (libraryAnime && /^data:image\//i.test(String(libraryAnime.poster || "")) ? String(libraryAnime.poster) : "");
      const thumbnail = libraryPoster || (video.thumbnailDataBase64
        ? "data:image/jpeg;base64," + String(video.thumbnailDataBase64).replace(/[^A-Za-z0-9+/=]/g, "")
        : "");
      const thumb = thumbnail
        ? '<img class="tg-thumb" alt="Video thumbnail" src="' + thumbnail + '">'
        : '<div class="tg-thumb" aria-label="Video thumbnail placeholder">▶</div>';
      return '<article class="tg-video-row" data-tg-row="' + id + '">' +
        thumb +
        '<div class="tg-video-main">' +
          '<div class="tg-video-name">' + esc(title) + '</div>' +
          '<div class="tg-video-meta">' + duration(video.duration) + ' · ' + bytes(video.size) + '</div>' +
          (video.caption ? '<div class="tg-video-caption">' + esc(video.caption) + '</div>' : '') +
          '<div class="tg-row-actions">' +
            '<button type="button" data-tg-play="' + id + '">Play</button>' +
            '<button type="button" data-tg-download="' + id + '">Download offline</button>' +
          '</div>' +
          '<div class="tg-progress"><span id="tgProgressBar' + id + '"></span></div>' +
          '<div class="tg-progress-text" id="tgProgressText' + id + '">' +
            (video.downloaded ? 'Available locally in Telegram cache' : 'Not downloaded') + '</div>' +
          '<div class="tg-map">' +
            '<input type="text" data-tg-title="' + id + '" aria-label="Anime title for mapping" placeholder="Anime title" value="' + esc(animeTitle) + '">' +
            '<input type="number" min="1" max="99" data-tg-season="' + id + '" aria-label="Season number" placeholder="Season" value="' + esc(season) + '">' +
            '<input type="number" min="1" max="9999" data-tg-episode="' + id + '" aria-label="Episode number" placeholder="Episode" value="' + esc(episode) + '">' +
            '<button type="button" class="tg-map-save" data-tg-map="' + id + '">Save anime / season / episode mapping</button>' +
            '<span class="tg-map-state" id="tgMapState' + id + '">' +
              (map.animeTitle ? 'Mapped: ' + esc(map.animeTitle) + ' · S' + esc(map.season || 1) + ' E' + esc(map.episode || 1)
              : (libraryAnime ? 'Matched to BitAnime library · ' + esc(libraryAnime.title)
                : (detected.season && detected.episode ? 'Auto-detected · S' + detected.season + ' E' + detected.episode + (detected.animeTitle ? ' · ' + esc(detected.animeTitle) : '') : 'Not mapped yet'))) +
            '</span>' +
          '</div>' +
        '</div></article>';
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

  window.__onBitAnimeTelegramStatus = applyStatus;
  window.__onBitAnimeTelegramVideos = function (result) {
    videos = Array.isArray(result && result.videos) ? result.videos : [];
    renderVideos();
    writeMessage(videos.length ? videos.length + " video(s) found in Saved Messages." : "No video files found in Saved Messages.", false);
  };
  window.__onBitAnimeTelegramProgress = function (progress) {
    const id = Number(progress && progress.fileId);
    if (!id) return;
    const pct = Math.max(0, Math.min(100, Number(progress.percent || 0)));
    const bar = $("tgProgressBar" + id);
    const label = $("tgProgressText" + id);
    if (bar) bar.style.width = pct + "%";
    if (label) label.textContent = (progress.complete ? "Download complete · " : "Downloading · ") +
      pct + "% (" + bytes(progress.downloadedBytes) + " / " + bytes(progress.totalBytes) + ")";
  };
  window.__onBitAnimeTelegramDownloadComplete = function (result) {
    const id = Number(result && result.fileId);
    if (!id) return;
    const bar = $("tgProgressBar" + id);
    const label = $("tgProgressText" + id);
    if (bar) bar.style.width = "100%";
    if (label) label.textContent = "Saved offline · " + bytes(result.size);
    writeMessage("Saved offline: " + (result.title || "Telegram video"), false);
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
  $("tgVideoList").addEventListener("click", function (event) {
    const play = event.target.closest("[data-tg-play]");
    const download = event.target.closest("[data-tg-download]");
    const mapButton = event.target.closest("[data-tg-map]");
    const b = bridge();
    if (play) {
      const id = Number(play.dataset.tgPlay);
      const video = videos.find((item) => Number(item.fileId) === id);
      if (b && video) b.telegramPlayVideo(id, video.fileName || "Telegram video", 0);
    } else if (download) {
      const id = Number(download.dataset.tgDownload);
      const video = videos.find((item) => Number(item.fileId) === id);
      if (b && video) {
        writeMessage("Starting offline download…", false);
        b.telegramDownloadVideo(id, video.fileName || "Telegram video");
      }
    } else if (mapButton) {
      const id = Number(mapButton.dataset.tgMap);
      const title = $("tgVideoList").querySelector('[data-tg-title="' + id + '"]').value.trim();
      const season = Number($("tgVideoList").querySelector('[data-tg-season="' + id + '"]').value || 1);
      const episode = Number($("tgVideoList").querySelector('[data-tg-episode="' + id + '"]').value || 1);
      if (!title || season < 1 || episode < 1) {
        $("tgMapState" + id).textContent = "Enter an anime title, season, and episode.";
        return;
      }
      const mappings = readMaps();
      const catalogMatch = resolveCatalogAnime(title, season);
      mappings[String(id)] = {
        animeTitle: title, season, episode, fileId: id,
        animeId: catalogMatch ? catalogMatch.id : "",
        updatedAt: Date.now()
      };
      try { localStorage.setItem(MAP_KEY, JSON.stringify(mappings)); } catch (_) {}
      renderVideos();
      writeMessage(catalogMatch ? "Episode mapped to the BitAnime library." : "Episode mapping saved on this device.", false);
    }
  });

  try {
    const b = bridge();
    if (b && b.telegramGetStatusJson) applyStatus(JSON.parse(b.telegramGetStatusJson()));
  } catch (_) {}
})();
