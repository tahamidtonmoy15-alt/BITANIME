/* 12-cloud.js — BitAnime Cloud (Google Drive v3), Smart Video Scanner & 3-Layer Permanence */
const CLOUD_UI = {
  filterText: "",
  genre: "All"
};

function parseFilenameSmart(fileName) {
  const raw = String(fileName || "").replace(/\.[a-z0-9]{2,5}$/i, "");
  const isHindi = /\b(hindi|hin[\s._-]*dub|dual[\s._-]*audio)\b/i.test(raw);
  const seasonM = raw.match(/\b(?:S|Season[\s._-]*)(\d{1,2})\b/i);
  const epM = raw.match(/\b(?:E|EP|Episode[\s._-]*)(\d{1,3})\b/i) || raw.match(/[\s._-](\d{1,2})(?:[\s._-]|$)/);
  const seasonNum = seasonM ? Number(seasonM[1]) : 1;
  const epNum = epM ? Math.min(24, Math.max(1, Number(epM[1]))) : 1;

  // Hard Bleach 2026 Calamity guard (anilistId 185874 / MAL 60636, 10 eps, FINISHED)
  if (/bleach/i.test(raw) && /(2026|calamity|part[\s._-]*4|cour[\s._-]*4|final)/i.test(raw)) {
    const b2026 = getAnimeById("al_185874") || getAnimeById("seed_bleach");
    if (b2026) {
      const seasons = getWatchOrderForAnime(b2026);
      const idx = seasons.findIndex((s) => Number(s.anilistId) === BLEACH_2026_LOCK.anilistId);
      return {
        animeId: b2026.id,
        anilistId: BLEACH_2026_LOCK.anilistId,
        malId: BLEACH_2026_LOCK.malId,
        seasonIdx: idx >= 0 ? idx : 0,
        epNum: Math.min(BLEACH_2026_LOCK.episodes, epNum),
        isHindi: isHindi
      };
    }
  }

  const cleanBase = raw
    .replace(/\b(?:S\d{1,2}|Season[\s._-]*\d{1,2}|E\d{1,3}|EP\d{1,3}|Episode[\s._-]*\d{1,3}|1080p|720p|480p|x264|x265|hevc|hindi|dub|sub|dual|audio|webrip|bluray)\b/gi, " ")
    .replace(/[._\[\]()\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const exact = findAnimeExact(cleanBase);
  let matched = exact;
  if (!matched && cleanBase.length >= 3) {
    const low = cleanBase.toLowerCase();
    matched = getCatalog().find((a) => a.title.toLowerCase().includes(low) || low.includes(a.title.toLowerCase()));
  }
  const anime = matched || getCatalog()[0];
  const seasons = getWatchOrderForAnime(anime);
  const sIdx = clamp(seasonNum - 1, 0, Math.max(0, seasons.length - 1));
  const season = seasons[sIdx] || seasons[0];
  return {
    animeId: anime ? anime.id : "",
    anilistId: (season && season.anilistId) || (anime && anime.anilistId) || 0,
    malId: (season && season.malId) || (anime && anime.malId) || 0,
    seasonIdx: sIdx,
    epNum: epNum,
    isHindi: isHindi
  };
}

function applyCloudLocksAndBleachGuard() {
  const locks = APP_STATE.cloudLocks || {};
  (APP_STATE.cloudFiles || []).forEach((f) => {
    const key = f.driveFileId || f.id;
    const lock = locks[key];
    if (lock) {
      f.animeId = lock.animeId;
      f.anilistId = Number(lock.anilistId) || f.anilistId || 0;
      f.malId = Number(lock.malId) || f.malId || 0;
      f.seasonIdx = Number(lock.seasonIdx) || 0;
      f.epNum = Number(lock.epNum) || f.epNum || 1;
      if (typeof lock.isHindi === "boolean") f.isHindi = lock.isHindi;
    } else if (/bleach/i.test(f.fileName || "") && /(2026|calamity|part[\s._-]*4|cour[\s._-]*4|final)/i.test(f.fileName || "")) {
      const b2026 = getAnimeById("al_185874") || getAnimeById("seed_bleach");
      if (b2026) {
        const idx = getWatchOrderForAnime(b2026).findIndex((s) => Number(s.anilistId) === BLEACH_2026_LOCK.anilistId);
        f.animeId = b2026.id;
        f.anilistId = BLEACH_2026_LOCK.anilistId;
        f.malId = BLEACH_2026_LOCK.malId;
        f.seasonIdx = idx >= 0 ? idx : 0;
      }
    }
  });
}

function lockCloudFileToPoster(driveFileId, animeId, seasonIdx, epNum, isHindi) {
  const anime = getAnimeById(animeId);
  if (!anime || !driveFileId) return;
  const seasons = getWatchOrderForAnime(anime);
  const sIdx = clamp(Number(seasonIdx) || 0, 0, Math.max(0, seasons.length - 1));
  const season = seasons[sIdx] || seasons[0];

  APP_STATE.cloudLocks[driveFileId] = {
    animeId: anime.id,
    anilistId: (season && season.anilistId) || anime.anilistId || 0,
    malId: (season && season.malId) || anime.malId || 0,
    seasonIdx: sIdx,
    epNum: Number(epNum) || 1,
    isHindi: !!isHindi,
    lockedAt: Date.now()
  };

  applyCloudLocksAndBleachGuard();
  saveState();
  NATIVE_BRIDGE.persistCloudLocks3Layer();
}

function openSmartScannerSheet(filesMeta, forcedAnimeId, forcedSeasonIdx) {
  const parsed = filesMeta.map((fm, i) => {
    const auto = parseFilenameSmart(fm.name);
    if (forcedAnimeId) {
      const a = getAnimeById(forcedAnimeId);
      const sIdx = typeof forcedSeasonIdx === "number" ? forcedSeasonIdx : 0;
      const s = a ? (getWatchOrderForAnime(a)[sIdx] || getWatchOrderForAnime(a)[0]) : null;
      auto.animeId = forcedAnimeId;
      auto.seasonIdx = sIdx;
      auto.anilistId = (s && s.anilistId) || (a && a.anilistId) || 0;
      auto.malId = (s && s.malId) || (a && a.malId) || 0;
    }
    return Object.assign({ tempId: "up_" + Date.now() + "_" + i, fileName: fm.name, sizeBytes: fm.size || 0 }, auto);
  });

  const animeOpts = getCatalog().slice(0, 80).map((a) => '<option value="' + escHtml(a.id) + '">' + escHtml(a.title) + '</option>').join("");
  const html =
    '<p class="settings-v">Smart Video Scanner parsed Title, Season, Episode &amp; Audio. Edit before saving permanently:</p>' +
    '<div id="scannerRows" style="display:flex;flex-direction:column;gap:10px;margin:10px 0">' +
      parsed.map((p, idx) =>
        '<div class="settings-col" style="padding:10px;border-radius:10px;background:#16171C" data-scan-idx="' + idx + '">' +
          '<div class="settings-k" style="word-break:break-all">' + escHtml(p.fileName) + '</div>' +
          '<select class="sheet-input" data-sc-anime="' + idx + '">' + animeOpts + '</select>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr auto;gap:6px">' +
            '<input class="sheet-input" type="number" min="1" max="20" value="' + (p.seasonIdx + 1) + '" data-sc-season="' + idx + '" aria-label="Season">' +
            '<input class="sheet-input" type="number" min="1" max="24" value="' + p.epNum + '" data-sc-ep="' + idx + '" aria-label="Episode">' +
            '<label class="pill-btn" style="height:38px"><input type="checkbox" data-sc-hindi="' + idx + '"' + (p.isHindi ? " checked" : "") + '> Hindi</label>' +
          '</div>' +
        '</div>'
      ).join("") +
    '</div>' +
    '<button type="button" id="btnConfirmScanner" class="btn-rose-solid" style="width:100%">Save &amp; Lock to Poster (3-Layer)</button>';

  openSheet("Smart Video Scanner", html);
  parsed.forEach((p, idx) => {
    const sel = document.querySelector('[data-sc-anime="' + idx + '"]');
    if (sel && p.animeId) sel.value = p.animeId;
  });

  const confirmBtn = document.getElementById("btnConfirmScanner");
  if (confirmBtn) {
    confirmBtn.addEventListener("click", () => {
      parsed.forEach((p, idx) => {
        const aid = (document.querySelector('[data-sc-anime="' + idx + '"]') || {}).value || p.animeId;
        const sNum = Number((document.querySelector('[data-sc-season="' + idx + '"]') || {}).value) || 1;
        const ep = Number((document.querySelector('[data-sc-ep="' + idx + '"]') || {}).value) || 1;
        const hin = !!(document.querySelector('[data-sc-hindi="' + idx + '"]') || {}).checked;
        const fileId = "cloud_" + hashStr(p.fileName + "_" + idx + "_" + Date.now());
        APP_STATE.cloudFiles.push({
          id: fileId,
          driveFileId: fileId,
          fileName: p.fileName,
          sizeBytes: p.sizeBytes || (240 * 1024 * 1024),
          animeId: aid,
          seasonIdx: Math.max(0, sNum - 1),
          epNum: clamp(ep, 1, 24),
          isHindi: hin,
          uploadedAt: Date.now()
        });
        lockCloudFileToPoster(fileId, aid, Math.max(0, sNum - 1), clamp(ep, 1, 24), hin);
      });
      closeSheet();
      renderCloud();
      if (!document.getElementById("detailModal").hidden && BA.renderDetailDom) BA.renderDetailDom();
      showToast("Saved & permanently locked to poster");
    });
  }
}

function openDirectUploadForAnime(animeId, seasonIdx) {
  if (NATIVE_BRIDGE.drive && typeof NATIVE_BRIDGE.drive.drivePickAndUploadVideos === "function" && APP_STATE.driveProfile.connected) {
    BA.pendingDirectUploadTarget = { animeId, seasonIdx };
    NATIVE_BRIDGE.drive.drivePickAndUploadVideos(APP_STATE.driveProfile.folderName || "BITANIME CLOUD");
    showToast("Opening Drive uploader for this poster...");
    return;
  }
  const picker = document.createElement("input");
  picker.type = "file";
  picker.accept = "video/*,.mkv,.mp4";
  picker.multiple = true;
  picker.addEventListener("change", () => {
    const files = Array.from(picker.files || []);
    if (files.length) openSmartScannerSheet(files, animeId, seasonIdx);
  });
  picker.click();
}

function openMoveCloudHereSheet(targetAnimeId, targetSeasonIdx) {
  const targetAnime = getAnimeById(targetAnimeId);
  const files = APP_STATE.cloudFiles || [];
  if (!targetAnime) return;
  const season = getWatchOrderForAnime(targetAnime)[targetSeasonIdx] || getWatchOrderForAnime(targetAnime)[0];
  const html = files.length
    ? '<p class="settings-v">Select any Cloud file to permanently move onto <strong>' + escHtml(targetAnime.title + " · " + (season ? season.label : "S1")) + '</strong>:</p>' +
      '<div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">' +
        files.map((f) =>
          '<button type="button" class="settings-row" style="text-align:left;width:100%" data-move-file="' + escHtml(f.driveFileId || f.id) + '">' +
            '<div style="min-width:0;flex:1"><div class="settings-k" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + escHtml(f.fileName || "Episode " + f.epNum) + '</div><div class="settings-v">EP ' + f.epNum + '</div></div>' +
            '<span class="pill-rose">Move Here</span>' +
          '</button>'
        ).join("") +
      '</div>'
    : '<div class="empty-state-box"><div class="empty-state-title">No Cloud files synced yet</div><div class="empty-state-sub">Connect Google Drive or upload episodes first, then move any wrong-poster file here permanently.</div></div>';

  openSheet("Move Cloud Episodes Here", html);
  document.querySelectorAll("#sheetCard [data-move-file]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const fid = btn.getAttribute("data-move-file");
      const file = (APP_STATE.cloudFiles || []).find((x) => (x.driveFileId || x.id) === fid);
      if (file) {
        lockCloudFileToPoster(fid, targetAnime.id, targetSeasonIdx, file.epNum || 1, !!file.isHindi);
        closeSheet();
        if (BA.renderDetailDom) BA.renderDetailDom();
        renderCloud();
        showToast("Moved permanently to " + targetAnime.title);
      }
    });
  });
}

function openCloudSetupSheet() {
  const p = APP_STATE.driveProfile;
  const html =
    '<div class="settings-list">' +
      '<div class="settings-row"><div><div class="settings-k">Folder</div><div class="settings-v">' + escHtml(p.folderName || "BITANIME CLOUD") + '</div></div><span class="pill-rose">drive.file</span></div>' +
      '<button type="button" id="btnCloudBackupSync" class="btn-rose-solid">Backup bitanime_user_sync.json</button>' +
      '<button type="button" id="btnCloudRestoreSync" class="btn-outline-rose">Restore from Drive Sync</button>' +
      (p.connected ? '<button type="button" id="btnCloudDisconnect" class="btn-outline-rose">Disconnect Google Drive</button>' : "") +
    '</div>';
  openSheet("Cloud Setup", html);
  const bBtn = document.getElementById("btnCloudBackupSync");
  if (bBtn) bBtn.addEventListener("click", () => { NATIVE_BRIDGE.persistCloudLocks3Layer(); showToast("3-layer sync saved"); closeSheet(); });
  const rBtn = document.getElementById("btnCloudRestoreSync");
  if (rBtn) rBtn.addEventListener("click", () => {
    if (NATIVE_BRIDGE.drive && typeof NATIVE_BRIDGE.drive.driveRestoreUserSync === "function") {
      NATIVE_BRIDGE.drive.driveRestoreUserSync(p.folderName || "BITANIME CLOUD");
    }
    showToast("Sync restore requested");
    closeSheet();
  });
  const dBtn = document.getElementById("btnCloudDisconnect");
  if (dBtn) dBtn.addEventListener("click", () => {
    if (NATIVE_BRIDGE.drive && typeof NATIVE_BRIDGE.drive.driveDisconnect === "function") {
      NATIVE_BRIDGE.drive.driveDisconnect();
    }
    APP_STATE.driveProfile.connected = false;
    saveState();
    closeSheet();
    renderCloud();
    showToast("Disconnected Google Drive");
  });
}

function renderCloud() {
  const root = document.getElementById("cloudRoot");
  if (!root) return;
  applyCloudLocksAndBleachGuard();

  const p = APP_STATE.driveProfile;
  const q = APP_STATE.driveQuota;
  const files = APP_STATE.cloudFiles || [];

  const groupedMap = new Map();
  files.forEach((f) => {
    const a = getAnimeById(f.animeId);
    if (!a) return;
    if (!groupedMap.has(a.id)) groupedMap.set(a.id, { anime: a, files: [] });
    groupedMap.get(a.id).files.push(f);
  });
  const groupsAll = Array.from(groupedMap.values());
  const bitanimeUsed = q.bitanimeBytes || files.reduce((acc, f) => acc + (Number(f.sizeBytes) || 0), 0);
  const otherUsed = Number(q.otherDriveBytes) || 0;
  const limitBytes = Number(q.limitBytes) || (15 * 1073741824);
  const totalUsed = bitanimeUsed + otherUsed;
  const freeBytes = Math.max(0, limitBytes - totalUsed);
  const baPct = limitBytes > 0 ? clamp((bitanimeUsed / limitBytes) * 100, 0, 100) : 0;
  const otherPct = limitBytes > 0 ? clamp((otherUsed / limitBytes) * 100, 0, 100 - baPct) : 0;

  // Dynamic genre counts
  const genreCounts = { All: groupsAll.length };
  groupsAll.forEach((g) => {
    (g.anime.genres || []).forEach((gn) => { genreCounts[gn] = (genreCounts[gn] || 0) + 1; });
  });
  const genreKeys = Object.keys(genreCounts).slice(0, 6);

  let visibleGroups = groupsAll.slice();
  if (CLOUD_UI.genre !== "All") {
    visibleGroups = visibleGroups.filter((g) => (g.anime.genres || []).indexOf(CLOUD_UI.genre) >= 0);
  }
  if (CLOUD_UI.filterText.trim()) {
    const fq = CLOUD_UI.filterText.trim().toLowerCase();
    visibleGroups = visibleGroups.filter((g) => g.anime.title.toLowerCase().includes(fq));
  }

  const initialChar = (p.name || p.email || "B").trim().charAt(0).toUpperCase();

  root.innerHTML =
    '<div class="cloud-card">' +
      (p.connected
        ? '<div class="cloud-profile-row">' +
            '<div class="cloud-avatar-wrap">' +
              (p.photoUrl
                ? '<img class="cloud-avatar-img" src="' + escHtml(p.photoUrl) + '" alt="' + escHtml(p.name || "User") + '">'
                : '<div class="cloud-avatar-init">' + escHtml(initialChar) + '</div>') +
              '<span class="cloud-check-badge" aria-label="Connected">&#10003;</span>' +
            '</div>' +
            '<div style="min-width:0;flex:1">' +
              '<div class="settings-k" style="font-size:15px">' + escHtml(p.name || "BitAnime Cloud") + '</div>' +
              '<div class="settings-v" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + escHtml(p.email || "Connected") + ' · Folder: ' + escHtml(p.folderName || "BITANIME CLOUD") + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="cloud-status-bar">' +
            '<span class="cloud-conn-pill">Drive Connected &#10003;</span>' +
            '<button type="button" id="btnCloudSetup" class="pill-btn" style="height:34px">Setup</button>' +
          '</div>'
        : '<div class="cloud-profile-row">' +
            '<div class="cloud-avatar-wrap"><div class="cloud-avatar-init">' + SVG_ICONS.cloud + '</div></div>' +
            '<div style="min-width:0;flex:1">' +
              '<div class="settings-k" style="font-size:15.5px">BitAnime Cloud</div>' +
              '<div class="settings-v">Connect Google Drive (BITANIME CLOUD) for streaming, resumable 2 MiB uploads &amp; 3-layer permanence.</div>' +
            '</div>' +
          '</div>' +
          '<div class="cloud-status-bar">' +
            '<button type="button" id="btnCloudConnect" class="btn-rose-solid" style="flex:1;height:38px">Connect Google Drive</button>' +
            '<button type="button" id="btnCloudSetup" class="pill-btn" style="height:38px">Setup</button>' +
          '</div>') +
    '</div>' +

    '<div class="cloud-actions-grid">' +
      '<button type="button" id="btnCloudUpload" class="btn-rose-solid">' + SVG_ICONS.upload + '<span>Upload Videos</span></button>' +
      '<button type="button" id="btnCloudSync" class="btn-outline-rose" style="height:40px">' + SVG_ICONS.refresh + '<span>Sync Library</span></button>' +
    '</div>' +

    '<div class="cloud-stats-grid">' +
      '<div class="cloud-stat-box"><div class="cloud-stat-val">' + files.length + '</div><div class="cloud-stat-lbl">Cloud Episodes</div></div>' +
      '<div class="cloud-stat-box"><div class="cloud-stat-val">' + groupsAll.length + '</div><div class="cloud-stat-lbl">Anime Posters</div></div>' +
      '<div class="cloud-stat-box"><div class="cloud-stat-val">' + formatBytes(bitanimeUsed) + '</div><div class="cloud-stat-lbl">BitAnime Used</div></div>' +
    '</div>' +

    '<div class="cloud-card">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
        '<span class="settings-k">Google Drive Storage</span>' +
        '<span class="settings-v">' + formatBytes(totalUsed) + ' / ' + formatBytes(limitBytes) + ' (' + formatExactPct(totalUsed, limitBytes) + ')</span>' +
      '</div>' +
      '<div class="storage-bar-track">' +
        '<div class="storage-seg-ba" style="width:' + baPct.toFixed(2) + '%"></div>' +
        '<div class="storage-seg-other" style="width:' + otherPct.toFixed(2) + '%"></div>' +
      '</div>' +
      '<div class="storage-legend">' +
        '<span><span class="legend-dot" style="background:#FF4081"></span>BitAnime: ' + formatBytes(bitanimeUsed) + '</span>' +
        '<span><span class="legend-dot" style="background:#FF80AB"></span>Other Drive: ' + formatBytes(otherUsed) + '</span>' +
        '<span><span class="legend-dot" style="background:#23252B"></span>Free: ' + formatBytes(freeBytes) + '</span>' +
      '</div>' +
    '</div>' +

    '<input id="cloudFilterInput" class="sheet-input" type="text" placeholder="Filter cloud library..." value="' + escHtml(CLOUD_UI.filterText) + '">' +
    '<div class="pill-strip" style="padding:10px 0 4px">' +
      genreKeys.map((g) =>
        '<button type="button" class="pill-btn' + (CLOUD_UI.genre === g ? " is-active" : "") + '" data-cl-genre="' + escHtml(g) + '">' + escHtml(g) + ' (' + genreCounts[g] + ')</button>'
      ).join("") +
    '</div>' +

    (visibleGroups.length
      ? '<div class="cloud-poster-grid">' +
          visibleGroups.map((g) =>
            '<article class="mylist-card" data-cl-anime="' + escHtml(g.anime.id) + '" role="button" tabindex="0">' +
              '<div class="mylist-poster-wrap">' +
                '<img loading="lazy" src="' + escHtml(getDisplayPosterForAnime(g.anime)) + '" alt="' + escHtml(g.anime.title) + '">' +
                '<span class="cloud-ep-pill">&#9729; ' + g.files.length + ' EPs</span>' +
              '</div>' +
              '<div class="poster-title">' + escHtml(g.anime.title) + '</div>' +
            '</article>'
          ).join("") +
        '</div>'
      : '<div class="empty-state-box" style="margin-top:8px"><div class="empty-state-title">No Cloud episodes uploaded yet</div><div class="empty-state-sub">Tap Upload Videos or use ⬆ Upload Episodes on any anime Detail page to stream episodes directly from BitAnime Cloud.</div></div>');

  updateNavBadges();
}

function initCloud() {
  applyCloudLocksAndBleachGuard();
  const root = document.getElementById("cloudRoot");
  if (!root) return;

  root.addEventListener("click", (e) => {
    if (e.target.closest("#btnCloudConnect")) {
      if (NATIVE_BRIDGE.drive && typeof NATIVE_BRIDGE.drive.driveConnect === "function") {
        NATIVE_BRIDGE.drive.driveConnect();
        showToast("Connecting to Google Drive...");
      } else {
        showToast("Google Drive OAuth runs natively inside the Android APK");
      }
      return;
    }
    if (e.target.closest("#btnCloudSetup")) { openCloudSetupSheet(); return; }
    if (e.target.closest("#btnCloudUpload")) { openDirectUploadForAnime(null, 0); return; }
    if (e.target.closest("#btnCloudSync")) {
      if (NATIVE_BRIDGE.drive && typeof NATIVE_BRIDGE.drive.driveSyncLibrary === "function") {
        NATIVE_BRIDGE.drive.driveSyncLibrary(APP_STATE.driveProfile.folderName || "BITANIME CLOUD");
        showToast("Syncing BitAnime Cloud...");
      } else {
        applyCloudLocksAndBleachGuard();
        renderCloud();
        showToast("Cloud locks verified");
      }
      return;
    }
    const gBtn = e.target.closest("[data-cl-genre]");
    if (gBtn) { CLOUD_UI.genre = gBtn.getAttribute("data-cl-genre"); renderCloud(); return; }
    const card = e.target.closest("[data-cl-anime]");
    if (card && BA.openDetail) BA.openDetail(card.getAttribute("data-cl-anime"));
  });

  root.addEventListener("input", (e) => {
    if (e.target && e.target.id === "cloudFilterInput") {
      CLOUD_UI.filterText = e.target.value;
      renderCloud();
      const inp = document.getElementById("cloudFilterInput");
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    }
  });

  // Sync initial status if running inside native Android WebView
  if (NATIVE_BRIDGE.drive && typeof NATIVE_BRIDGE.drive.driveGetStatusJson === "function") {
    try {
      const st = JSON.parse(NATIVE_BRIDGE.drive.driveGetStatusJson());
      if (st) BA.onDriveStatus(st);
    } catch (_) {}
  }
}

BA.initCloud = initCloud;
BA.renderCloud = renderCloud;
BA.openDirectUploadForAnime = openDirectUploadForAnime;
BA.openMoveCloudHereSheet = openMoveCloudHereSheet;
BA.lockCloudFileToPoster = lockCloudFileToPoster;
BA.parseFilenameSmart = parseFilenameSmart;

BA.onDriveStatus = function (st) {
  if (!st) return;
  APP_STATE.driveProfile.connected = !!st.connected;
  if (st.email) APP_STATE.driveProfile.email = st.email;
  if (st.displayName || st.name) APP_STATE.driveProfile.name = st.displayName || st.name;
  if (st.photoUrl) APP_STATE.driveProfile.photoUrl = st.photoUrl;
  saveState();
  if (APP_STATE.activeTab === "cloud") renderCloud();
  if (st.connected && NATIVE_BRIDGE.drive && typeof NATIVE_BRIDGE.drive.driveGetStorageQuota === "function") {
    try { NATIVE_BRIDGE.drive.driveGetStorageQuota(); } catch (_) {}
  }
};

BA.onDriveQuota = function (quota) {
  if (!quota) return;
  APP_STATE.driveQuota.limitBytes = Number(quota.limit) || APP_STATE.driveQuota.limitBytes;
  APP_STATE.driveQuota.usageBytes = Number(quota.usageInDrive || quota.usage) || 0;
  APP_STATE.driveQuota.bitanimeBytes = Number(quota.bitanimeBytes) || APP_STATE.driveQuota.bitanimeBytes;
  APP_STATE.driveQuota.otherDriveBytes = Math.max(0, APP_STATE.driveQuota.usageBytes - APP_STATE.driveQuota.bitanimeBytes);
  saveState();
  if (APP_STATE.activeTab === "cloud") renderCloud();
};

BA.onDriveSynced = function (payload) {
  if (!payload || !Array.isArray(payload.files)) return;
  APP_STATE.cloudFiles = payload.files.map((f) => {
    const fid = f.id || f.driveFileId;
    const parsed = parseFilenameSmart(f.name || f.fileName);
    return Object.assign({
      id: fid,
      driveFileId: fid,
      fileName: f.name || f.fileName || "Episode.mp4",
      sizeBytes: Number(f.size) || 0
    }, parsed);
  });
  applyCloudLocksAndBleachGuard();
  saveState();
  if (APP_STATE.activeTab === "cloud") renderCloud();
  if (!document.getElementById("detailModal").hidden && BA.renderDetailDom) BA.renderDetailDom();
};

BA.onDriveUserSyncRestored = function (syncData) {
  if (!syncData || typeof syncData !== "object") return;
  if (syncData.cloudLocks) APP_STATE.cloudLocks = Object.assign({}, APP_STATE.cloudLocks, syncData.cloudLocks);
  if (syncData.selectedSeasonByAnimeId) APP_STATE.selectedSeasonByAnimeId = Object.assign({}, APP_STATE.selectedSeasonByAnimeId, syncData.selectedSeasonByAnimeId);
  if (syncData.myList) APP_STATE.myList = Object.assign({}, APP_STATE.myList, syncData.myList);
  if (syncData.weeklySelected) APP_STATE.weeklySelected = Object.assign({}, APP_STATE.weeklySelected, syncData.weeklySelected);
  if (syncData.watchedEpisodes) APP_STATE.watchedEpisodes = Object.assign({}, APP_STATE.watchedEpisodes, syncData.watchedEpisodes);
  applyCloudLocksAndBleachGuard();
  saveState();
  if (APP_STATE.activeTab === "cloud") renderCloud();
};
