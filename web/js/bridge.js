// BitAnime Pro v178.0 (Build 260) — Native Android WebView Bridge & Event Dispatch
(function initBridge() {
  const BA = (window.__BA178 = window.__BA178 || {});

  function getNative() {
    return window.BitAnimeDrive || window.BitAnimeAndroid || null;
  }

  function isNative() {
    return Boolean(getNative());
  }

  function emitNativeEvent(eventName, detail) {
    try {
      window.dispatchEvent(new CustomEvent(eventName, { detail }));
    } catch (_) {}
  }

  function getDriveStatus() {
    const native = getNative();
    if (!native || typeof native.driveGetStatusJson !== "function") {
      return { connected: false, accountEmail: "", displayName: "", photoUrl: "", rootFolder: "BITANIME CLOUD" };
    }
    try {
      const raw = native.driveGetStatusJson();
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      return parsed && typeof parsed === "object" ? parsed : { connected: false };
    } catch (_) {
      return { connected: false };
    }
  }

  function loadPermanentCloudOverrides() {
    const native = getNative();
    if (!native || typeof native.loadPermanentCloudOverrides !== "function") return null;
    try {
      const raw = native.loadPermanentCloudOverrides();
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function savePermanentCloudOverrides(obj) {
    const native = getNative();
    if (!native || typeof native.savePermanentCloudOverrides !== "function") return false;
    try {
      return Boolean(native.savePermanentCloudOverrides(JSON.stringify(obj || {})));
    } catch (_) {
      return false;
    }
  }

  function installGlobalCallbacks() {
    window.__onBitAnimeDriveStatus = (status) => emitNativeEvent("bitanime:drive-status", status);
    window.__onBitAnimeDriveSynced = (payload) => emitNativeEvent("bitanime:drive-synced", payload);
    window.__onBitAnimeDriveUploadProgress = (progress) => emitNativeEvent("bitanime:drive-upload-progress", progress);
    window.__onBitAnimeDriveError = (message) => emitNativeEvent("bitanime:drive-error", { message });
    window.__onBitAnimeDriveDownloadProgress = (progress) => emitNativeEvent("bitanime:drive-download-progress", progress);
    window.__onBitAnimeDriveOfflineReady = (record) => emitNativeEvent("bitanime:drive-offline-ready", record);
    window.__onBitAnimeDriveFileDeleted = (result) => emitNativeEvent("bitanime:drive-file-deleted", result);
    window.__onBitAnimeDriveStorageQuota = (quota) => emitNativeEvent("bitanime:drive-storage-quota", quota);
    window.__onBitAnimeDriveUserSyncRestored = (syncPayload) => emitNativeEvent("bitanime:drive-user-sync-restored", syncPayload);

    window.__bitAnimeNativeStateChanged = (stateName) => emitNativeEvent("bitanime:player-state", { state: stateName });
    window.__bitAnimeNativeProgress = (posMs, durMs) => emitNativeEvent("bitanime:player-progress", { posMs, durMs });
    window.__bitAnimeNativePlayerNav = (direction) => emitNativeEvent("bitanime:player-nav", { direction });
    window.__bitAnimeRequestNativeEpPicker = () => emitNativeEvent("bitanime:player-ep-picker", {});
    window.__bitAnimeNativeVlcReturned = (posMs, durMs) => emitNativeEvent("bitanime:player-vlc-returned", { posMs, durMs });
    window.__bitAnimeOtaEvent = (payload) => emitNativeEvent("bitanime:ota", payload);
    window.__bitAnimeOnNetworkChange = (online, netType) => emitNativeEvent("bitanime:network", { online: Boolean(online), netType: String(netType || "") });
  }

  BA.bridge = {
    getNative,
    isNative,
    getDriveStatus,
    loadPermanentCloudOverrides,
    savePermanentCloudOverrides,
    installGlobalCallbacks
  };
})();
