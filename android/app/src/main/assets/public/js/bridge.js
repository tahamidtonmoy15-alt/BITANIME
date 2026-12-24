/* BitAnime Pro v176.0 (Build 256) — Native Android Bridge & Safe Callbacks */
(function () {
  "use strict";

  let syncWatchdog = null;
  let lastPlayingCtx = null;

  function b() {
    return window.Store.getNativeBridge();
  }

  function clearSyncWatchdog() {
    if (syncWatchdog) {
      clearTimeout(syncWatchdog);
      syncWatchdog = null;
    }
    window.Store.state.driveStatus.syncing = false;
  }

  function parseObj(v) {
    if (!v) return null;
    if (typeof v === "object") return v;
    try { return JSON.parse(String(v)); } catch (_) { return null; }
  }

  function toast(msg, ms = 2600) {
    if (typeof window.showToast === "function") window.showToast(msg, ms);
  }

  // Register ALL native -> JS callbacks
  window.__onBitAnimeDriveStatus = function (raw) {
    const obj = parseObj(raw);
    if (!obj) return;
    const ds = window.Store.state.driveStatus;
    ds.connected = !!obj.connected;
    if (obj.accountEmail != null) ds.accountEmail = String(obj.accountEmail || "");
    if (obj.displayName) ds.displayName = String(obj.displayName);
    if (obj.photoUrl) ds.photoUrl = String(obj.photoUrl);
    if (obj.rootFolder) ds.rootFolder = String(obj.rootFolder);
    window.Store.emit("drive-status");
  };

  window.__onBitAnimeDriveStorageQuota = function (raw) {
    const obj = parseObj(raw);
    if (!obj) return;
    const dq = window.Store.state.driveQuota;
    dq.limit = Number(obj.limit) || dq.limit;
    dq.usage = Number(obj.usage) || dq.usage;
    dq.usageInDrive = Number(obj.usageInDrive) || dq.usageInDrive;
    dq.usageInDriveTrash = Number(obj.usageInDriveTrash) || dq.usageInDriveTrash;
    const ds = window.Store.state.driveStatus;
    if (obj.email) ds.accountEmail = String(obj.email);
    if (obj.displayName) ds.displayName = String(obj.displayName);
    if (obj.photoUrl) ds.photoUrl = String(obj.photoUrl);
    window.Store.emit("drive-quota");
  };

  window.__onBitAnimeDriveSynced = function (raw) {
    clearSyncWatchdog();
    const obj = parseObj(raw);
    if (!obj) {
      window.Store.emit("cloud");
      return;
    }
    const ds = window.Store.state.driveStatus;
    ds.connected = !!obj.connected;
    if (obj.accountEmail) ds.accountEmail = String(obj.accountEmail);
    if (obj.displayName) ds.displayName = String(obj.displayName);
    if (obj.photoUrl) ds.photoUrl = String(obj.photoUrl);
    if (obj.rootFolder) ds.rootFolder = String(obj.rootFolder);

    const eps = Array.isArray(obj.episodes) ? obj.episodes : [];
    window.Store.state.cloudEpisodes = eps.map((e) => ({
      fileId: e.fileId || e.driveFileId || e.id || "",
      fileName: e.fileName || e.name || "",
      animeTitle: e.animeTitle || e.title || "",
      seasonNum: Number(e.seasonNum) || 1,
      epNum: Number(e.epNum) || 1,
      partNum: Number(e.partNum) || 0,
      isMovie: !!e.isMovie,
      seasonHint: e.seasonHint || "",
      size: Number(e.size || e.fileSize) || 0,
      seasonTag: e.seasonTag || "",
      epTag: e.epTag || "",
    })).filter((e) => e.fileId);

    window.Store.reconcileCloudEpisodes();
    window.Store.persist();
    window.Store.emit("cloud");
    toast(`Synced ${window.Store.state.cloudEpisodes.length} cloud episode(s)`);
  };

  window.__onBitAnimeDriveUploadProgress = function (raw) {
    const obj = parseObj(raw);
    if (!obj) return;
    const uq = window.Store.state.uploadQueue;
    uq.state = obj.state || "uploading";
    uq.percent = Number(obj.percent) || 0;
    uq.message = obj.message || obj.fileName || "";
    if (Array.isArray(obj.items)) uq.items = obj.items;
    window.Store.emit("upload-progress");
  };

  window.__onBitAnimeDriveDownloadProgress = function (raw) {
    const obj = parseObj(raw);
    if (!obj || !obj.driveFileId) return;
    window.Store.state.downloadProgress[obj.driveFileId] = {
      driveFileId: obj.driveFileId,
      animeTitle: obj.animeTitle || "",
      epNum: Number(obj.epNum) || 1,
      percent: Number(obj.percent) || 0,
      downloadedBytes: Number(obj.downloadedBytes) || 0,
      totalBytes: Number(obj.totalBytes) || 0,
      message: obj.message || "Downloading...",
    };
    window.Store.emit("downloads");
  };

  window.__onBitAnimeDriveOfflineReady = function (raw) {
    const obj = parseObj(raw);
    if (!obj) return;
    const fid = obj.driveFileId || obj.fileId || "";
    if (fid) delete window.Store.state.downloadProgress[fid];
    const rec = {
      fileId: fid,
      animeId: obj.animeId || "",
      animeTitle: obj.animeTitle || "",
      seasonIdx: Number(obj.seasonIdx) || 0,
      seasonName: obj.seasonName || "",
      seasonNum: Number(obj.seasonNum) || 1,
      epNum: Number(obj.epNum) || 1,
      fileName: obj.fileName || "",
      localPath: obj.localPath || "",
      size: Number(obj.size) || 0,
      downloadedAt: Date.now(),
    };
    const idx = window.Store.state.downloads.findIndex((d) => d.fileId && d.fileId === fid);
    if (idx >= 0) window.Store.state.downloads[idx] = rec;
    else window.Store.state.downloads.unshift(rec);
    window.Store.persist();
    window.Store.emit("downloads");
    toast(`Saved offline: ${rec.animeTitle} EP ${rec.epNum}`);
  };

  window.__onBitAnimeDriveFileDeleted = function (raw) {
    const obj = parseObj(raw);
    if (!obj || !obj.driveFileId) return;
    window.Store.state.cloudEpisodes = window.Store.state.cloudEpisodes.filter((e) => e.fileId !== obj.driveFileId);
    window.Store.reconcileCloudEpisodes();
    window.Store.persist();
    window.Store.emit("cloud");
    toast(obj.ok ? "Removed from Google Drive" : "Could not delete file");
  };

  window.__onBitAnimeDriveUserSyncRestored = function (raw) {
    const obj = parseObj(raw);
    if (obj) {
      window.Store.mergeUserSyncPayload(obj);
      toast("Cloud library backup restored");
    }
  };

  window.__onBitAnimeDriveError = function (msg) {
    clearSyncWatchdog();
    window.Store.emit("cloud");
    if (msg) toast(String(msg), 3400);
  };

  window.__bitAnimeNativeProgress = function (posMs, durMs, isPlaying) {
    if (!lastPlayingCtx || !lastPlayingCtx.animeId) return;
    const p = Number(posMs) || 0;
    const d = Number(durMs) || 0;
    const rk = `${lastPlayingCtx.animeId}__s${lastPlayingCtx.seasonIdx}__e${lastPlayingCtx.epNum}`;
    window.Store.state.resumeMap[rk] = { posMs: p, durMs: d, updatedAt: Date.now() };
    // Auto-mark episode watched at >= 85% progress (P33!)
    if (d > 0 && p / d >= 0.85) {
      if (!window.Store.isEpisodeWatched(lastPlayingCtx.animeId, lastPlayingCtx.seasonIdx, lastPlayingCtx.epNum)) {
        window.Store.setEpisodeWatched(lastPlayingCtx.animeId, lastPlayingCtx.seasonIdx, lastPlayingCtx.epNum, true);
        toast(`Marked watched: EP ${lastPlayingCtx.epNum}`);
      }
    }
  };

  window.__bitAnimeHandleBack = function () {
    const order = [
      ["lightboxModal", () => document.getElementById("lightboxModal").classList.add("hidden")],
      ["reassignModal", () => window.Cloud && window.Cloud.closeReassign()],
      ["addTitleModal", () => document.getElementById("addTitleModal").classList.add("hidden")],
      ["settingsModal", () => document.getElementById("settingsModal").classList.add("hidden")],
      ["newsModal", () => document.getElementById("newsModal").classList.add("hidden")],
      ["searchModal", () => window.Search && window.Search.close()],
      ["trailerModal", () => window.Trailers && window.Trailers.close()],
      ["detailView", () => window.Detail && window.Detail.close()],
    ];
    for (const [id, closeFn] of order) {
      const el = document.getElementById(id);
      if (el && !el.classList.contains("hidden")) {
        closeFn();
        return true;
      }
    }
    if (window.Store.state.activeTab !== "home") {
      if (window.App) window.App.switchTab("home");
      return true;
    }
    return false;
  };

  window.Bridge = {
    isNative() {
      return !!b();
    },
    setPlayingContext(ctx) {
      lastPlayingCtx = ctx || null;
    },
    syncInitialDriveState() {
      const bridge = b();
      if (!bridge) return;
      try {
        if (typeof bridge.driveGetStatusJson === "function") {
          const st = parseObj(bridge.driveGetStatusJson());
          if (st) {
            window.__onBitAnimeDriveStatus(st);
            if (st.connected) {
              if (typeof bridge.driveGetStorageQuota === "function") bridge.driveGetStorageQuota();
              this.syncLibrary(true);
            }
          }
        }
      } catch (_) {}
    },
    connectDrive() {
      const bridge = b();
      if (!bridge) {
        toast("Google Drive requires the Android APK.");
        return false;
      }
      if (typeof bridge.driveConnect === "function") return bridge.driveConnect();
      if (typeof bridge.driveSignIn === "function") return bridge.driveSignIn();
      return false;
    },
    disconnectDrive() {
      const bridge = b();
      if (!bridge) return false;
      clearSyncWatchdog();
      window.Store.state.driveStatus.connected = false;
      window.Store.emit("drive-status");
      if (typeof bridge.driveDisconnect === "function") return bridge.driveDisconnect();
      if (typeof bridge.driveSignOut === "function") return bridge.driveSignOut();
      return false;
    },
    syncLibrary(silent = false) {
      const bridge = b();
      if (!bridge || typeof bridge.driveSyncLibrary !== "function") {
        clearSyncWatchdog();
        window.Store.reconcileCloudEpisodes();
        window.Store.emit("cloud");
        if (!silent) toast("Offline scanner refreshed local cloud library");
        return;
      }
      if (window.Store.state.driveStatus.syncing) return;
      window.Store.state.driveStatus.syncing = true;
      window.Store.emit("drive-status");
      clearTimeout(syncWatchdog);
      // Hard 12-second watchdog so syncing NEVER hangs forever (Priority Fix #2)
      syncWatchdog = setTimeout(() => {
        if (window.Store.state.driveStatus.syncing) {
          window.Store.state.driveStatus.syncing = false;
          window.Store.emit("drive-status");
          if (!silent) toast("Sync timed out. Tap Sync Library to retry.");
        }
      }, 12000);
      try {
        bridge.driveSyncLibrary(window.Store.state.driveStatus.rootFolder || "BITANIME CLOUD");
        if (typeof bridge.driveGetStorageQuota === "function") bridge.driveGetStorageQuota();
      } catch (e) {
        clearSyncWatchdog();
        window.Store.emit("drive-status");
        if (!silent) toast("Sync failed to start");
      }
    },
    pickAndUpload() {
      const bridge = b();
      if (!bridge || typeof bridge.drivePickAndUploadVideos !== "function") {
        toast("Upload Videos requires the Android APK.");
        return;
      }
      bridge.drivePickAndUploadVideos(window.Store.state.driveStatus.rootFolder || "BITANIME CLOUD");
    },
    retryUploads() {
      const bridge = b();
      if (bridge && typeof bridge.driveRetryOrResumeUploads === "function") bridge.driveRetryOrResumeUploads("");
    },
    cancelUploads() {
      const bridge = b();
      if (bridge && typeof bridge.driveCancelUpload === "function") bridge.driveCancelUpload();
    },
    clearFinishedUploads() {
      const bridge = b();
      if (bridge && typeof bridge.driveClearFinishedUploads === "function") bridge.driveClearFinishedUploads(true);
      window.Store.state.uploadQueue = { state: "idle", percent: 0, message: "", items: [] };
      window.Store.emit("upload-progress");
    },
    playDriveEpisode(fileId, title, ctx) {
      this.setPlayingContext(ctx);
      const rk = ctx ? `${ctx.animeId}__s${ctx.seasonIdx}__e${ctx.epNum}` : "";
      const resumeMs = (rk && window.Store.state.resumeMap[rk]) ? Number(window.Store.state.resumeMap[rk].posMs) || 0 : 0;
      const bridge = b();
      if (bridge && typeof bridge.drivePlayEpisode === "function") {
        bridge.drivePlayEpisode(fileId, title, resumeMs);
        return true;
      }
      toast("Native player launches on Android APK");
      return false;
    },
    playLocalPath(path, title, ctx) {
      this.setPlayingContext(ctx);
      const bridge = b();
      if (bridge && typeof bridge.playUriInNativePlayer === "function") {
        bridge.playUriInNativePlayer(path, title, 0);
        return true;
      }
      toast("Native player launches on Android APK");
      return false;
    },
    downloadOffline(ep, anime, seasonIdx) {
      const bridge = b();
      const sObj = (anime.seasons && anime.seasons[seasonIdx]) || {};
      if (bridge && typeof bridge.driveDownloadOfflineCopyEx === "function") {
        bridge.driveDownloadOfflineCopyEx(
          ep.fileId, anime.id, Number(seasonIdx) || 0, sObj.name || `Season ${(Number(seasonIdx) || 0) + 1}`,
          anime.title, Number(ep.seasonNum) || 1, Number(ep.epNum) || 1, ep.fileName || `${anime.title}_E${ep.epNum}.mp4`
        );
        toast(`Downloading ${anime.title} EP ${ep.epNum}...`);
        return true;
      }
      toast("Offline downloads require the Android APK.");
      return false;
    },
    deleteLocalVaultFile(localPath, fileId) {
      const bridge = b();
      if (bridge && typeof bridge.deleteLocalVaultFile === "function") {
        try { bridge.deleteLocalVaultFile(localPath); } catch (_) {}
      }
      window.Store.state.downloads = window.Store.state.downloads.filter((d) => d.localPath !== localPath && d.fileId !== fileId);
      window.Store.persist();
      window.Store.emit("downloads");
      toast("Offline download deleted");
    },
    deleteDriveFile(fileId, label) {
      const bridge = b();
      if (bridge && typeof bridge.driveDeleteFile === "function") {
        bridge.driveDeleteFile(fileId, label || "");
      } else {
        window.__onBitAnimeDriveFileDeleted({ ok: true, driveFileId: fileId });
      }
    },
    backupUserSync() {
      const bridge = b();
      if (bridge && typeof bridge.driveBackupUserSync === "function") {
        bridge.driveBackupUserSync(JSON.stringify(window.Store.buildUserSyncPayload()), window.Store.state.driveStatus.rootFolder || "BITANIME CLOUD");
        toast("Backing up library to Google Drive...");
      } else {
        toast("Connect Google Drive on APK to back up.");
      }
    },
    restoreUserSync() {
      const bridge = b();
      if (bridge && typeof bridge.driveRestoreUserSync === "function") {
        bridge.driveRestoreUserSync(window.Store.state.driveStatus.rootFolder || "BITANIME CLOUD");
        toast("Checking Google Drive backup...");
      } else {
        toast("Connect Google Drive on APK to restore.");
      }
    },
    openExternal(url) {
      const bridge = b();
      if (bridge && typeof bridge.openExternalUrl === "function") {
        bridge.openExternalUrl(url);
      } else {
        window.open(url, "_blank", "noopener");
      }
    },
    checkOta() {
      const bridge = b();
      if (bridge && typeof bridge.otaCheckForUpdates === "function") {
        bridge.otaCheckForUpdates(true);
        toast("Checking GitHub Releases for updates...");
      } else {
        toast(`Up to date: BitAnime Pro v${window.Store.APP_VERSION} (Build ${window.Store.APP_BUILD})`);
      }
    },
    haptic() {
      const bridge = b();
      if (bridge && typeof bridge.performHaptic === "function") {
        try { bridge.performHaptic("light"); } catch (_) {}
      }
    },
  };
})();
