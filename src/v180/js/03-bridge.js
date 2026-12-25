/* 03-bridge.js — Native Android HybridPlayer & Google Drive v3 Bridge */
const NATIVE_BRIDGE = {
  get drive() {
    return window.BitAnimeDrive || window.BitAnimeAndroid || null;
  },
  isNative() {
    return !!(window.BitAnimeDrive || window.BitAnimeAndroid);
  },
  haptic(style) {
    try {
      const b = this.drive;
      if (b && typeof b.performHaptic === "function") b.performHaptic(style || "light");
    } catch (_) {}
  },
  loadPermanentCloudLocks() {
    try {
      const b = this.drive;
      if (b && typeof b.loadPermanentCloudOverrides === "function") {
        const raw = b.loadPermanentCloudOverrides();
        if (raw && raw.trim()) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object") {
            APP_STATE.cloudLocks = Object.assign({}, APP_STATE.cloudLocks, parsed);
            saveState();
          }
        }
      }
    } catch (_) {}
  },
  persistCloudLocks3Layer() {
    const locksJson = JSON.stringify(APP_STATE.cloudLocks || {});
    try {
      localStorage.setItem(STORAGE_KEYS.CLOUD_LOCKS, locksJson);
    } catch (_) {}
    try {
      const b = this.drive;
      if (b && typeof b.savePermanentCloudOverrides === "function") {
        b.savePermanentCloudOverrides(locksJson);
      }
      if (b && typeof b.driveBackupUserSync === "function" && APP_STATE.driveProfile.connected) {
        const syncPayload = JSON.stringify({
          version: STATE_VERSION,
          updatedAt: Date.now(),
          selectedSeasonByAnimeId: APP_STATE.selectedSeasonByAnimeId,
          myList: APP_STATE.myList,
          weeklySelected: APP_STATE.weeklySelected,
          watchedEpisodes: APP_STATE.watchedEpisodes,
          cloudLocks: APP_STATE.cloudLocks
        });
        b.driveBackupUserSync(syncPayload, APP_STATE.driveProfile.folderName || "BITANIME CLOUD");
      }
    } catch (_) {}
  },
  playCloudEpisode(driveFileId, title, resumeMs) {
    try {
      const b = this.drive;
      if (b && typeof b.drivePlayEpisode === "function" && driveFileId) {
        return !!b.drivePlayEpisode(String(driveFileId), String(title || "BitAnime Episode"), Number(resumeMs) || 0);
      }
    } catch (_) {}
    return false;
  },
  playLocalVideo(pathOrUri, title, resumeMs) {
    try {
      const b = this.drive;
      if (b && typeof b.playInlineNativeVideo === "function" && pathOrUri) {
        return !!b.playInlineNativeVideo(String(pathOrUri), String(title || "BitAnime Episode"), Number(resumeMs) || 0, "auto");
      }
    } catch (_) {}
    return false;
  },
  minimizeNativePlayer() {
    try {
      const b = this.drive;
      if (b && typeof b.nativeMinimizePlayer === "function") b.nativeMinimizePlayer();
    } catch (_) {}
  },
  expandNativePlayer() {
    try {
      const b = this.drive;
      if (b && typeof b.nativeExpandPlayer === "function") b.nativeExpandPlayer();
    } catch (_) {}
  },
  closeNativePlayer() {
    try {
      const b = this.drive;
      if (b && typeof b.nativeClosePlayer === "function") b.nativeClosePlayer();
    } catch (_) {}
  },
  toggleNativeFullscreen() {
    try {
      const b = this.drive;
      if (b && typeof b.nativeToggleFullscreen === "function") b.nativeToggleFullscreen();
    } catch (_) {}
  }
};

BA.bridge = NATIVE_BRIDGE;

window.__bitAnimeHandleBack = function () {
  const lightbox = document.getElementById("lightboxModal");
  if (lightbox && !lightbox.hidden) {
    lightbox.hidden = true;
    return "handled";
  }
  const sheet = document.getElementById("sheetModal");
  if (sheet && !sheet.hidden) {
    if (BA.closeSheet) BA.closeSheet();
    return "handled";
  }
  const trailer = document.getElementById("trailerModal");
  if (trailer && !trailer.hidden) {
    if (BA.closeTrailerModal) BA.closeTrailerModal();
    return "handled";
  }
  const search = document.getElementById("searchOverlay");
  if (search && !search.hidden) {
    if (BA.closeSearch) BA.closeSearch();
    return "handled";
  }
  const detail = document.getElementById("detailModal");
  if (detail && !detail.hidden) {
    if (BA.closeDetail) BA.closeDetail();
    return "handled";
  }
  if (APP_STATE.activeTab !== "home") {
    if (BA.switchTab) BA.switchTab("home");
    return "handled";
  }
  return "exit";
};

window.__bitAnimeNativeStateChanged = function (stateName) {
  if (BA.onNativePlayerState) BA.onNativePlayerState(stateName);
};

window.__bitAnimeNativeProgress = function (posMs, durMs, isPlaying) {
  if (BA.onNativePlayerProgress) BA.onNativePlayerProgress(posMs, durMs, isPlaying);
};

window.__bitAnimeNativePlayerNav = function (dir) {
  if (BA.onNativePlayerNav) BA.onNativePlayerNav(dir);
};

window.__bitAnimeRequestNativeEpPicker = function () {
  if (BA.onNativeEpPicker) BA.onNativeEpPicker();
};

window.__bitAnimeNativeVlcReturned = function (posMs, durMs) {
  if (BA.onNativePlayerClosed) BA.onNativePlayerClosed(posMs, durMs);
};

window.__onBitAnimeDriveStatus = function (status) {
  if (BA.onDriveStatus) BA.onDriveStatus(status);
};

window.__onBitAnimeDriveSynced = function (payload) {
  if (BA.onDriveSynced) BA.onDriveSynced(payload);
};

window.__onBitAnimeDriveUploadProgress = function (progress) {
  if (BA.onDriveUploadProgress) BA.onDriveUploadProgress(progress);
};

window.__onBitAnimeDriveError = function (msg) {
  if (msg) showToast(String(msg));
};

window.__onBitAnimeDriveDownloadProgress = function (progress) {
  if (BA.onDriveDownloadProgress) BA.onDriveDownloadProgress(progress);
};

window.__onBitAnimeDriveOfflineReady = function (rec) {
  if (BA.onDriveOfflineReady) BA.onDriveOfflineReady(rec);
};

window.__onBitAnimeDriveFileDeleted = function (res) {
  if (BA.onDriveFileDeleted) BA.onDriveFileDeleted(res);
};

window.__onBitAnimeDriveStorageQuota = function (quota) {
  if (BA.onDriveQuota) BA.onDriveQuota(quota);
};

window.__onBitAnimeDriveUserSyncRestored = function (payload) {
  if (BA.onDriveUserSyncRestored) BA.onDriveUserSyncRestored(payload);
};

window.__bitAnimeOnNetworkChange = function (online) {
  BA.isOnline = !!online;
};
