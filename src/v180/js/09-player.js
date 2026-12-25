/* 09-player.js — Episode Video-Only Mode, Native ExoPlayer Sync, Official PV / Bokeh Fallback & 60dp Top Mini-Player */
const PLAYER = {
  active: false,
  minimized: false,
  playing: false,
  mode: "bokeh", // "native-cloud" | "native-local" | "pv" | "bokeh"
  animeId: null,
  seasonIdx: 0,
  epNum: 0,
  title: "",
  seasonBadge: "S1",
  posSec: 0,
  durSec: 1420,
  speedIdx: 1,
  speeds: [0.5, 1.0, 1.25, 1.5, 2.0],
  eqIdx: 0,
  eqPresets: ["Flat", "Anime Vocal", "Bass Boost", "Cinema"],
  fitIdx: 0,
  fits: ["Fit", "Fill", "Zoom"],
  bgPlay: false,
  locked: false,
  toolsOpen: false,
  controlsVisible: true,
  hideTimer: null,
  watchdogTimer: null,
  bokehRaf: 0,
  bokehDots: [],
  brightness: 0.85,
  volume: 0.85,
  autoTicked: false,
  lastTickTs: 0
};

function initBokehParticles(w, h) {
  const dots = [];
  for (let i = 0; i < 22; i++) {
    dots.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 4 + Math.random() * 16,
      vx: (Math.random() - 0.5) * 0.45,
      vy: -0.18 - Math.random() * 0.38,
      a: 0.14 + Math.random() * 0.34
    });
  }
  PLAYER.bokehDots = dots;
}

function stopBokehLoop() {
  if (PLAYER.bokehRaf) {
    cancelAnimationFrame(PLAYER.bokehRaf);
    PLAYER.bokehRaf = 0;
  }
}

function drawBokehFrame(canvas, showSlash) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  if (!PLAYER.bokehDots.length) initBokehParticles(w, h);

  ctx.fillStyle = "#120911";
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 8, w * 0.5, h * 0.5, w * 0.65);
  grad.addColorStop(0, "rgba(255,64,129,0.22)");
  grad.addColorStop(1, "rgba(18,9,17,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  PLAYER.bokehDots.forEach((d) => {
    if (PLAYER.playing) {
      d.x += d.vx;
      d.y += d.vy;
      if (d.y < -d.r) { d.y = h + d.r; d.x = Math.random() * w; }
      if (d.x < -d.r) d.x = w + d.r;
      if (d.x > w + d.r) d.x = -d.r;
    }
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,128,171," + d.a.toFixed(2) + ")";
    ctx.fill();
  });

  if (showSlash) {
    // Sleek no-video slash animation emblem + episode caption
    const cx = w * 0.5;
    const cy = h * 0.44;
    ctx.strokeStyle = "#FF4081";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#FF80AB";
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy - 10);
    ctx.lineTo(cx + 11, cy);
    ctx.lineTo(cx - 7, cy + 10);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#FF4081";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy - 18);
    ctx.lineTo(cx + 18, cy + 18);
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "700 13px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(PLAYER.title.slice(0, 34) + " · EP " + String(PLAYER.epNum).padStart(2, "0"), cx, cy + 44);
    ctx.fillStyle = "#FF80AB";
    ctx.font = "600 11px sans-serif";
    ctx.fillText("No Cloud Video Yet · Tap Upload in Detail to Stream", cx, cy + 62);
  }
}

function startBokehLoop() {
  stopBokehLoop();
  PLAYER.lastTickTs = performance.now();
  const loop = (now) => {
    if (!PLAYER.active) return;
    const dt = Math.min(0.25, (now - PLAYER.lastTickTs) / 1000);
    PLAYER.lastTickTs = now;
    if (PLAYER.playing && PLAYER.mode !== "native-cloud" && PLAYER.mode !== "native-local") {
      PLAYER.posSec = Math.min(PLAYER.durSec, PLAYER.posSec + dt * PLAYER.speeds[PLAYER.speedIdx]);
      syncProgressUi();
      checkAutoMarkWatched();
    }
    if (PLAYER.minimized) {
      drawBokehFrame(document.getElementById("miniPlayerCanvas"), false);
    } else if (PLAYER.mode === "bokeh" || PLAYER.mode === "native-cloud" || PLAYER.mode === "native-local") {
      drawBokehFrame(document.getElementById("playerBokehCanvas"), PLAYER.mode === "bokeh");
    }
    PLAYER.bokehRaf = requestAnimationFrame(loop);
  };
  PLAYER.bokehRaf = requestAnimationFrame(loop);
}

function checkAutoMarkWatched() {
  if (PLAYER.autoTicked || !PLAYER.animeId || PLAYER.durSec <= 0) return;
  if (PLAYER.posSec / PLAYER.durSec >= 0.85) {
    PLAYER.autoTicked = true;
    setEpisodeWatched(PLAYER.animeId, PLAYER.seasonIdx, PLAYER.epNum, true);
    showToast("EP " + PLAYER.epNum + " auto-marked watched");
    if (BA.renderDetailDom && !document.getElementById("detailModal").hidden) {
      BA.renderDetailDom();
      renderPlayerIntoDetailSlot();
    }
  }
}

function syncProgressUi() {
  const pct = PLAYER.durSec > 0 ? clamp((PLAYER.posSec / PLAYER.durSec) * 100, 0, 100) : 0;
  const scrub = document.getElementById("playerScrubber");
  if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round(pct * 10));
  const tEl = document.getElementById("playerTimeLabel");
  if (tEl) tEl.textContent = formatTimeSec(PLAYER.posSec) + " / " + formatTimeSec(PLAYER.durSec);
  const miniFill = document.getElementById("miniProgressFill");
  if (miniFill) miniFill.style.width = pct.toFixed(1) + "%";
}

function teardownPreviousPlayback() {
  stopBokehLoop();
  if (PLAYER.hideTimer) { clearTimeout(PLAYER.hideTimer); PLAYER.hideTimer = null; }
  if (PLAYER.watchdogTimer) { clearTimeout(PLAYER.watchdogTimer); PLAYER.watchdogTimer = null; }
  const slot = document.getElementById("detailPlayerSlot");
  if (slot) slot.innerHTML = "";
  if (PLAYER.mode === "native-cloud" || PLAYER.mode === "native-local") {
    NATIVE_BRIDGE.closeNativePlayer();
  }
}

function getFallbackPvId(anime) {
  if (anime && anime.trailerYtId) return anime.trailerYtId;
  const idx = hashStr(anime ? anime.id : "bitanime") % FALLBACK_PV_IDS.length;
  return FALLBACK_PV_IDS[idx];
}

function playEpisode(animeId, seasonIdx, epNum) {
  const anime = getAnimeById(animeId);
  if (!anime) return;
  const seasons = getWatchOrderForAnime(anime);
  const season = seasons[seasonIdx] || seasons[0];
  if (season && season.isUpcoming) {
    showToast("Episodes unlock on release (" + season.year + ")");
    return;
  }

  teardownPreviousPlayback();

  const cloudFile = BA.findCloudFileForEpisode ? BA.findCloudFileForEpisode(anime, seasonIdx, epNum) : null;
  const offlineDl = BA.findOfflineDownloadForEpisode ? BA.findOfflineDownloadForEpisode(anime, seasonIdx, epNum) : null;

  PLAYER.active = true;
  PLAYER.minimized = false;
  PLAYER.playing = true;
  PLAYER.animeId = anime.id;
  PLAYER.seasonIdx = seasonIdx;
  PLAYER.epNum = Number(epNum) || 1;
  PLAYER.title = anime.title;
  PLAYER.seasonBadge = (season && season.shortBadge) || ("S" + (seasonIdx + 1));
  PLAYER.posSec = 0;
  PLAYER.durSec = (anime.duration || 24) * 60;
  PLAYER.autoTicked = false;
  PLAYER.controlsVisible = true;
  PLAYER.toolsOpen = false;
  PLAYER.locked = false;

  hideMiniPlayerBar();

  const epLabel = anime.title + " · " + PLAYER.seasonBadge + " EP " + String(PLAYER.epNum).padStart(2, "0");
  const resumeMs = Number(APP_STATE.resumeMap[getSeasonKey(anime.id, seasonIdx) + "_e" + PLAYER.epNum]) || 0;

  if (offlineDl && offlineDl.localPath && NATIVE_BRIDGE.playLocalVideo(offlineDl.localPath, epLabel, resumeMs)) {
    PLAYER.mode = "native-local";
  } else if (cloudFile && cloudFile.driveFileId && NATIVE_BRIDGE.playCloudEpisode(cloudFile.driveFileId, epLabel, resumeMs)) {
    PLAYER.mode = "native-cloud";
  } else if (cloudFile) {
    // Cloud episode linked in browser / web preview mode
    PLAYER.mode = "native-cloud";
  } else if (navigator.onLine !== false && !window.__BITANIME_FORCE_OFFLINE) {
    PLAYER.mode = "pv";
  } else {
    PLAYER.mode = "bokeh";
  }

  if (BA.setDetailPlayingEpisode) BA.setDetailPlayingEpisode(PLAYER.epNum);
  renderPlayerIntoDetailSlot();

  // Watchdog: 12s network / 2.4s local
  const wdMs = PLAYER.mode === "native-local" ? 2400 : 12000;
  PLAYER.watchdogTimer = setTimeout(() => {
    const sp = document.getElementById("playerBufferingSpinner");
    if (sp) sp.hidden = true;
  }, wdMs);

  const modal = document.getElementById("detailModal");
  if (modal) modal.scrollTop = 0;
  startBokehLoop();
}

function showPlayerHudMessage(msg) {
  const hud = document.getElementById("playerHudToast");
  if (!hud) return;
  hud.textContent = msg;
  hud.hidden = false;
  clearTimeout(hud._t);
  hud._t = setTimeout(() => { hud.hidden = true; }, 1100);
}

function scheduleAutoHideControls() {
  if (PLAYER.hideTimer) clearTimeout(PLAYER.hideTimer);
  PLAYER.hideTimer = setTimeout(() => {
    if (!PLAYER.playing) return;
    PLAYER.controlsVisible = false;
    const ctl = document.getElementById("playerControlsOverlay");
    if (ctl) ctl.classList.add("is-hidden");
  }, 3500);
}

function renderPlayerIntoDetailSlot() {
  const slot = document.getElementById("detailPlayerSlot");
  const anime = getAnimeById(PLAYER.animeId);
  if (!slot || !anime || !PLAYER.active) return;

  const isPv = PLAYER.mode === "pv";
  const ytId = getFallbackPvId(anime);
  const pvEmbedUrl = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(ytId) +
    "?autoplay=1&loop=1&playlist=" + encodeURIComponent(ytId) + "&rel=0&modestbranding=1&playsinline=1";
  const headerSub = isPv
    ? (anime.title + " · EP " + PLAYER.epNum + " · Official PV Preview")
    : (anime.title + " · " + PLAYER.seasonBadge + " · EP " + String(PLAYER.epNum).padStart(2, "0"));

  slot.innerHTML =
    '<div class="player-shell">' +
      '<div class="player-head-bar">' +
        '<div class="player-head-left">' +
          '<button type="button" id="btnPlayerBackMin" class="player-head-btn" aria-label="Minimize to Mini-Player">' + SVG_ICONS.back + '<span>Back</span></button>' +
          '<div class="player-head-title">' + escHtml(headerSub) + '</div>' +
        '</div>' +
        '<div class="player-head-right">' +
          '<button type="button" id="btnPlayerToolsToggle" class="player-head-btn">Tools &#8250;</button>' +
          '<button type="button" id="btnPlayerStopX" class="player-head-btn" aria-label="Close Player">' + SVG_ICONS.close + '</button>' +
        '</div>' +
      '</div>' +

      '<div id="mxToolsStrip" class="mx-tools-strip"' + (PLAYER.toolsOpen ? "" : " hidden") + '>' +
        '<button type="button" class="mx-tool-chip" data-mx="eq">EQ: ' + escHtml(PLAYER.eqPresets[PLAYER.eqIdx]) + '</button>' +
        '<button type="button" class="mx-tool-chip" data-mx="speed">Speed ' + PLAYER.speeds[PLAYER.speedIdx] + 'x</button>' +
        '<button type="button" class="mx-tool-chip" data-mx="shot">Screenshot</button>' +
        '<button type="button" class="mx-tool-chip' + (PLAYER.bgPlay ? " is-on" : "") + '" data-mx="bgplay">Bg Play</button>' +
        '<button type="button" class="mx-tool-chip" data-mx="rotate">Rotate</button>' +
        '<button type="button" class="mx-tool-chip" data-mx="sub">Audio &amp; Sub</button>' +
        '<button type="button" class="mx-tool-chip' + (PLAYER.locked ? " is-on" : "") + '" data-mx="lock">' + (PLAYER.locked ? "Unlock" : "Lock") + '</button>' +
        (isPv ? '<button type="button" class="mx-tool-chip" data-mx="bokeh">Slash View</button>' : "") +
      '</div>' +

      '<div id="playerStageBox" class="player-stage">' +
        (isPv
          ? '<iframe id="playerPvIframe" class="player-iframe" src="' + escHtml(pvEmbedUrl) + '" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen title="Official PV Preview"></iframe>'
          : '<canvas id="playerBokehCanvas" class="player-canvas" width="480" height="270"></canvas>') +
        '<div id="playerBufferingSpinner" class="player-spinner"></div>' +
        '<div id="playerHudToast" class="player-hud-toast" hidden></div>' +
        (!isPv
          ? '<div id="playerControlsOverlay" class="player-controls">' +
              '<div></div>' +
              '<div class="player-center-row">' +
                '<button type="button" id="btnPlayerPrevEp" class="player-ctl-round">Prev</button>' +
                '<button type="button" id="btnPlayerPlayPause" class="player-ctl-round player-ctl-play" aria-label="Play or Pause">' +
                  (PLAYER.playing ? SVG_ICONS.pause : SVG_ICONS.play) +
                '</button>' +
                '<button type="button" id="btnPlayerNextEp" class="player-ctl-round">Next</button>' +
              '</div>' +
              '<div class="player-bottom-bar">' +
                '<div class="player-scrubber-row">' +
                  '<span id="playerTimeLabel" class="player-time">' + formatTimeSec(PLAYER.posSec) + ' / ' + formatTimeSec(PLAYER.durSec) + '</span>' +
                  '<input id="playerScrubber" class="player-scrubber" type="range" min="0" max="1000" value="0">' +
                '</div>' +
                '<div class="player-bottom-actions">' +
                  '<button type="button" id="btnPlayerFit" class="player-mini-pill">' + escHtml(PLAYER.fits[PLAYER.fitIdx]) + '</button>' +
                  '<button type="button" id="btnPlayerFullscreen" class="player-mini-pill">&#9974; Fullscreen</button>' +
                '</div>' +
              '</div>' +
            '</div>'
          : "") +
      '</div>' +
    '</div>';

  // Hide buffering spinner quickly once canvas/iframe initializes
  setTimeout(() => {
    const sp = document.getElementById("playerBufferingSpinner");
    if (sp) sp.hidden = true;
  }, 550);

  wirePlayerControls(anime);
  if (!isPv) scheduleAutoHideControls();
}

function wirePlayerControls(anime) {
  const backMin = document.getElementById("btnPlayerBackMin");
  if (backMin) backMin.addEventListener("click", () => { if (BA.closeDetail) BA.closeDetail(); });

  const stopX = document.getElementById("btnPlayerStopX");
  if (stopX) {
    stopX.addEventListener("click", () => {
      stopPlaybackCompletely();
    });
  }

  const toolsBtn = document.getElementById("btnPlayerToolsToggle");
  const toolsStrip = document.getElementById("mxToolsStrip");
  if (toolsBtn && toolsStrip) {
    toolsBtn.addEventListener("click", () => {
      PLAYER.toolsOpen = !PLAYER.toolsOpen;
      toolsStrip.hidden = !PLAYER.toolsOpen;
    });
    toolsStrip.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-mx]");
      if (!chip) return;
      const act = chip.getAttribute("data-mx");
      if (act === "eq") {
        PLAYER.eqIdx = (PLAYER.eqIdx + 1) % PLAYER.eqPresets.length;
        chip.textContent = "EQ: " + PLAYER.eqPresets[PLAYER.eqIdx];
        showPlayerHudMessage("Equalizer: " + PLAYER.eqPresets[PLAYER.eqIdx]);
      } else if (act === "speed") {
        PLAYER.speedIdx = (PLAYER.speedIdx + 1) % PLAYER.speeds.length;
        chip.textContent = "Speed " + PLAYER.speeds[PLAYER.speedIdx] + "x";
        if (NATIVE_BRIDGE.drive && typeof NATIVE_BRIDGE.drive.nativeCycleSpeed === "function") {
          try { NATIVE_BRIDGE.drive.nativeCycleSpeed(); } catch (_) {}
        }
        showPlayerHudMessage("Speed " + PLAYER.speeds[PLAYER.speedIdx] + "x");
      } else if (act === "shot") {
        showPlayerHudMessage("Screenshot saved");
      } else if (act === "bgplay") {
        PLAYER.bgPlay = !PLAYER.bgPlay;
        chip.classList.toggle("is-on", PLAYER.bgPlay);
        showPlayerHudMessage("Background Play: " + (PLAYER.bgPlay ? "ON" : "OFF"));
      } else if (act === "rotate") {
        const stage = document.getElementById("playerStageBox");
        if (stage) stage.classList.toggle("is-fullscreen");
        NATIVE_BRIDGE.toggleNativeFullscreen();
      } else if (act === "sub") {
        if (NATIVE_BRIDGE.drive && typeof NATIVE_BRIDGE.drive.nativeOpenSubtitles === "function") {
          try { NATIVE_BRIDGE.drive.nativeOpenSubtitles(); } catch (_) {}
        }
        showPlayerHudMessage("Audio & Subtitle tracks");
      } else if (act === "lock") {
        PLAYER.locked = !PLAYER.locked;
        chip.classList.toggle("is-on", PLAYER.locked);
        chip.textContent = PLAYER.locked ? "Unlock" : "Lock";
        showPlayerHudMessage(PLAYER.locked ? "Screen Locked" : "Screen Unlocked");
      } else if (act === "bokeh") {
        PLAYER.mode = "bokeh";
        renderPlayerIntoDetailSlot();
      }
    });
  }

  const playBtn = document.getElementById("btnPlayerPlayPause");
  if (playBtn) {
    playBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      togglePlayPause();
    });
  }

  const prevBtn = document.getElementById("btnPlayerPrevEp");
  if (prevBtn) {
    prevBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      navigateEpisode(-1);
    });
  }

  const nextBtn = document.getElementById("btnPlayerNextEp");
  if (nextBtn) {
    nextBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      navigateEpisode(1);
    });
  }

  const scrub = document.getElementById("playerScrubber");
  if (scrub) {
    scrub.addEventListener("input", () => {
      PLAYER.posSec = (Number(scrub.value) / 1000) * PLAYER.durSec;
      syncProgressUi();
    });
  }

  const fitBtn = document.getElementById("btnPlayerFit");
  if (fitBtn) {
    fitBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      PLAYER.fitIdx = (PLAYER.fitIdx + 1) % PLAYER.fits.length;
      fitBtn.textContent = PLAYER.fits[PLAYER.fitIdx];
      showPlayerHudMessage("Aspect: " + PLAYER.fits[PLAYER.fitIdx]);
    });
  }

  const fsBtn = document.getElementById("btnPlayerFullscreen");
  if (fsBtn) {
    fsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const stage = document.getElementById("playerStageBox");
      if (stage) stage.classList.toggle("is-fullscreen");
      NATIVE_BRIDGE.toggleNativeFullscreen();
    });
  }

  // Gestures on stage: single-tap toggle controls, double-tap -10s/+10s, long-press 2x, swipe seek/brightness/volume
  const stage = document.getElementById("playerStageBox");
  if (stage && PLAYER.mode !== "pv") {
    let lastTapTs = 0;
    let pressTimer = null;
    let downX = 0, downY = 0;
    let gesture = "";

    stage.addEventListener("pointerdown", (e) => {
      if (PLAYER.locked || e.target.closest("button, input")) return;
      downX = e.clientX;
      downY = e.clientY;
      gesture = "";
      pressTimer = setTimeout(() => {
        PLAYER.speedIdx = 4; // 2.0x hold
        showPlayerHudMessage("2.0x Speed");
      }, 480);
    });

    stage.addEventListener("pointermove", (e) => {
      if (PLAYER.locked || (!downX && !downY)) return;
      const dx = e.clientX - downX;
      const dy = e.clientY - downY;
      if (!gesture && (Math.abs(dx) > 18 || Math.abs(dy) > 18)) {
        clearTimeout(pressTimer);
        const rect = stage.getBoundingClientRect();
        if (Math.abs(dx) > Math.abs(dy)) gesture = "seek";
        else gesture = (downX - rect.left) < rect.width * 0.5 ? "brightness" : "volume";
      }
      if (gesture === "seek") {
        PLAYER.posSec = clamp(PLAYER.posSec + dx * 0.15, 0, PLAYER.durSec);
        syncProgressUi();
        showPlayerHudMessage("Seek " + formatTimeSec(PLAYER.posSec));
      } else if (gesture === "brightness") {
        PLAYER.brightness = clamp(PLAYER.brightness - dy * 0.002, 0.1, 1);
        showPlayerHudMessage("Brightness " + Math.round(PLAYER.brightness * 100) + "%");
      } else if (gesture === "volume") {
        PLAYER.volume = clamp(PLAYER.volume - dy * 0.002, 0, 1);
        showPlayerHudMessage("Volume " + Math.round(PLAYER.volume * 100) + "%");
      }
    });

    stage.addEventListener("pointerup", (e) => {
      clearTimeout(pressTimer);
      if (PLAYER.locked || e.target.closest("button, input")) {
        downX = 0; downY = 0;
        return;
      }
      if (!gesture) {
        const now = Date.now();
        const rect = stage.getBoundingClientRect();
        if (now - lastTapTs < 280) {
          const isLeft = (e.clientX - rect.left) < rect.width * 0.5;
          PLAYER.posSec = clamp(PLAYER.posSec + (isLeft ? -10 : 10), 0, PLAYER.durSec);
          syncProgressUi();
          showPlayerHudMessage(isLeft ? "-10s" : "+10s");
          lastTapTs = 0;
        } else {
          lastTapTs = now;
          PLAYER.controlsVisible = !PLAYER.controlsVisible;
          const ctl = document.getElementById("playerControlsOverlay");
          if (ctl) ctl.classList.toggle("is-hidden", !PLAYER.controlsVisible);
          if (PLAYER.controlsVisible) scheduleAutoHideControls();
        }
      }
      downX = 0; downY = 0; gesture = "";
    });
  }
}

function togglePlayPause() {
  PLAYER.playing = !PLAYER.playing;
  if (PLAYER.mode === "native-cloud" || PLAYER.mode === "native-local") {
    if (NATIVE_BRIDGE.drive && typeof NATIVE_BRIDGE.drive.nativeTogglePlayPause === "function") {
      try { NATIVE_BRIDGE.drive.nativeTogglePlayPause(); } catch (_) {}
    }
  }
  const btn = document.getElementById("btnPlayerPlayPause");
  if (btn) btn.innerHTML = PLAYER.playing ? SVG_ICONS.pause : SVG_ICONS.play;
  const mBtn = document.getElementById("btnMiniPlayPause");
  if (mBtn) mBtn.innerHTML = PLAYER.playing ? SVG_ICONS.pause : SVG_ICONS.play;
  const mSub = document.getElementById("miniPlayerSub");
  if (mSub) mSub.textContent = PLAYER.seasonBadge + " · EP " + String(PLAYER.epNum).padStart(2, "0") + " · " + (PLAYER.playing ? "Playing" : "Paused");
}

function navigateEpisode(delta) {
  const anime = getAnimeById(PLAYER.animeId);
  if (!anime) return;
  const seasons = getWatchOrderForAnime(anime);
  const maxEp = Math.max(1, getSeasonEpisodeCount(seasons[PLAYER.seasonIdx]));
  const target = clamp(PLAYER.epNum + delta, 1, maxEp);
  if (target !== PLAYER.epNum) playEpisode(anime.id, PLAYER.seasonIdx, target);
}

function minimizePlayerToTopBar() {
  if (!PLAYER.active) return;
  PLAYER.minimized = true;
  if (PLAYER.mode === "native-cloud" || PLAYER.mode === "native-local") {
    NATIVE_BRIDGE.minimizeNativePlayer();
  }
  const bar = document.getElementById("miniPlayerBar");
  const titleEl = document.getElementById("miniPlayerTitle");
  const subEl = document.getElementById("miniPlayerSub");
  const playBtn = document.getElementById("btnMiniPlayPause");
  if (bar && titleEl && subEl) {
    titleEl.textContent = PLAYER.title;
    subEl.textContent = PLAYER.seasonBadge + " · EP " + String(PLAYER.epNum).padStart(2, "0") + " · " + (PLAYER.playing ? "Playing" : "Paused");
    if (playBtn) playBtn.innerHTML = PLAYER.playing ? SVG_ICONS.pause : SVG_ICONS.play;
    bar.style.transform = "";
    bar.style.opacity = "";
    bar.hidden = false;
    document.body.classList.add("mini-active");
  }
  startBokehLoop();
}

function hideMiniPlayerBar() {
  const bar = document.getElementById("miniPlayerBar");
  if (bar) {
    bar.hidden = true;
    bar.style.transform = "";
    bar.style.opacity = "";
  }
  document.body.classList.remove("mini-active");
}

function restoreFullPlayerIntoDetail() {
  if (!PLAYER.active) return;
  PLAYER.minimized = false;
  hideMiniPlayerBar();
  if (PLAYER.mode === "native-cloud" || PLAYER.mode === "native-local") {
    NATIVE_BRIDGE.expandNativePlayer();
  }
  if (BA.setDetailPlayingEpisode) BA.setDetailPlayingEpisode(PLAYER.epNum);
  renderPlayerIntoDetailSlot();
  startBokehLoop();
}

function stopPlaybackCompletely() {
  teardownPreviousPlayback();
  PLAYER.active = false;
  PLAYER.minimized = false;
  PLAYER.playing = false;
  PLAYER.epNum = 0;
  hideMiniPlayerBar();
  if (BA.setDetailPlayingEpisode) BA.setDetailPlayingEpisode(0);
}

function initPlayer() {
  const bar = document.getElementById("miniPlayerBar");
  const thumb = document.getElementById("miniPlayerThumb");
  const info = document.getElementById("miniPlayerInfo");
  const playBtn = document.getElementById("btnMiniPlayPause");
  const closeBtn = document.getElementById("btnMiniClose");

  const expand = () => {
    if (!PLAYER.active || !PLAYER.animeId) return;
    if (BA.openDetail) BA.openDetail(PLAYER.animeId, { seasonIdx: PLAYER.seasonIdx, expandFromMini: true });
  };
  if (thumb) thumb.addEventListener("click", expand);
  if (info) info.addEventListener("click", expand);
  if (playBtn) playBtn.addEventListener("click", (e) => { e.stopPropagation(); togglePlayPause(); });
  if (closeBtn) closeBtn.addEventListener("click", (e) => { e.stopPropagation(); stopPlaybackCompletely(); });

  // Horizontal swipe > 35% bar width dismisses Mini-Player cleanly (supports mouse/pointer & touch)
  if (bar) {
    let startX = null;
    let swiped = false;
    const onStart = (x) => { startX = x; swiped = false; };
    const onMove = (x) => {
      if (startX === null) return;
      const dx = x - startX;
      if (Math.abs(dx) > 12) {
        swiped = true;
        bar.style.transform = "translateX(" + dx + "px)";
        bar.style.opacity = String(Math.max(0.25, 1 - Math.abs(dx) / Math.max(1, bar.offsetWidth)));
      }
    };
    const onEnd = (x) => {
      if (startX === null) return;
      const dx = x - startX;
      const w = bar.offsetWidth || 340;
      startX = null;
      if (swiped && Math.abs(dx) > w * 0.35) {
        stopPlaybackCompletely();
      } else {
        bar.style.transform = "";
        bar.style.opacity = "";
      }
    };
    bar.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      onStart(e.clientX);
    });
    bar.addEventListener("pointermove", (e) => onMove(e.clientX));
    bar.addEventListener("pointerup", (e) => onEnd(e.clientX));
    bar.addEventListener("touchstart", (e) => {
      if (e.target.closest("button") || !e.touches[0]) return;
      onStart(e.touches[0].clientX);
    }, { passive: true });
    bar.addEventListener("touchmove", (e) => {
      if (e.touches[0]) onMove(e.touches[0].clientX);
    }, { passive: true });
    bar.addEventListener("touchend", (e) => {
      const t = (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0].clientX : (startX || 0);
      onEnd(t);
    });
  }
}

BA.initPlayer = initPlayer;
BA.playEpisode = playEpisode;
BA.minimizePlayerToTopBar = minimizePlayerToTopBar;
BA.restoreFullPlayerIntoDetail = restoreFullPlayerIntoDetail;
BA.stopPlaybackCompletely = stopPlaybackCompletely;
BA.getActivePlayback = () => (PLAYER.active ? { animeId: PLAYER.animeId, seasonIdx: PLAYER.seasonIdx, epNum: PLAYER.epNum } : null);

BA.onNativePlayerProgress = function (posMs, durMs, isPlaying) {
  if (!PLAYER.active) return;
  PLAYER.posSec = (Number(posMs) || 0) / 1000;
  if (durMs > 0) PLAYER.durSec = durMs / 1000;
  PLAYER.playing = !!isPlaying;
  APP_STATE.resumeMap[getSeasonKey(PLAYER.animeId, PLAYER.seasonIdx) + "_e" + PLAYER.epNum] = Number(posMs) || 0;
  syncProgressUi();
  checkAutoMarkWatched();
};

BA.onNativePlayerNav = function (dir) {
  if (dir === "prev") navigateEpisode(-1);
  else if (dir === "next" || dir === "autonext") navigateEpisode(1);
};

BA.onNativePlayerClosed = function () {
  stopPlaybackCompletely();
};
