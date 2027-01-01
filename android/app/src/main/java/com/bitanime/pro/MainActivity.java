package com.bitanime.pro;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends AppCompatActivity {
    private void emitTelegramJson(String functionName, JSONObject payload) {
        String json = payload != null ? payload.toString() : "{}";
        String script = "window." + functionName + " && window." + functionName + "(" + json + ");";
        runOnUiThread(() -> {
            if (webView != null) webView.evaluateJavascript(script, null);
        });
    }

    private WebView webView;
    private BitAnimeHybridPlayer hybridPlayer;
    private BitAnimeDriveManager driveManager;
    private BitAnimeTelegramManager telegramManager;
    private OtaUpdater otaUpdater;

    private String pendingUploadTitle = "Anime";
    private int pendingUploadSeason = 1;
    private int pendingUploadEp = 1;

    // Back-press handshake (item 2): onBackPressed asks JS to close a modal
    // first. JS answers via backPressConsumed() (it closed something) or
    // backPressNotConsumed() (nothing open -> exit). If JS never answers
    // (handler missing / page not loaded), the 300ms guard below exits.
    private volatile boolean backPressAwaitingJs = false;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Runnable backPressGuardTask = () -> {
        if (backPressAwaitingJs) {
            backPressAwaitingJs = false;
            superBackPressed();
        }
    };

    private final ActivityResultLauncher<String> notificationPermissionLauncher =
            registerForActivityResult(new ActivityResultContracts.RequestPermission(), granted -> {
                // No-op: upload notifications simply stay silent if denied.
            });

    private final ActivityResultLauncher<Intent> signInLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), res -> {
                if (driveManager != null && res.getData() != null) {
                    driveManager.handleSignInResult(res.getData(), "BITANIME CLOUD");
                }
            });

    private final ActivityResultLauncher<String[]> videoPickerLauncher =
            registerForActivityResult(new ActivityResultContracts.OpenDocument(), uri -> {
                if (uri != null && driveManager != null) {
                    driveManager.uploadLocalUriAsync(uri, pendingUploadTitle, pendingUploadSeason, pendingUploadEp);
                }
            });

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        applyBlackSystemBars();

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        root.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.BLACK);
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        // Android 15 edge-to-edge & IME inset handling without black keyboard bar
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, windowInsets) -> {
            Insets sys = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.ime());
            v.setPadding(sys.left, sys.top, sys.right, sys.bottom);
            int handled = WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime();
            return new WindowInsetsCompat.Builder(windowInsets).setInsets(handled, Insets.NONE).build();
        });

        hybridPlayer = new BitAnimeHybridPlayer(this, root, new BitAnimeHybridPlayer.ProgressListener() {
            @Override
            public void onProgress(long posMs, long durMs, boolean isPlaying) {
                evalJs("window.__bitAnimeNativeProgress && window.__bitAnimeNativeProgress(" + posMs + "," + durMs + "," + isPlaying + ");");
            }
            @Override
            public void onClosed() {
                evalJs("window.__bitAnimePlayerClosed && window.__bitAnimePlayerClosed();");
            }
        });

        driveManager = new BitAnimeDriveManager(this, new BitAnimeDriveManager.Callbacks() {
            @Override public void onDriveStatus(JSONObject s) { emitJson("__onBitAnimeDriveStatus", s); }
            @Override public void onDriveQuota(JSONObject q) { emitJson("__onBitAnimeDriveQuota", q); }
            @Override public void onDriveLibrarySynced(JSONObject p) { emitJson("__onBitAnimeDriveLibrarySynced", p); }
            @Override public void onDriveUploadProgress(JSONObject s) { emitJson("__onBitAnimeDriveUploadProgress", s); }
            @Override public void onDriveDownloadProgress(JSONObject p) { emitJson("__onBitAnimeDriveDownloadProgress", p); }
            @Override public void onDriveOfflineCopySaved(JSONObject r) { emitJson("__onBitAnimeDriveOfflineSaved", r); }
            @Override public void onDriveFileDeleted(JSONObject r) { emitJson("__onBitAnimeDriveFileDeleted", r); }
            @Override public void onDriveUserSyncRestored(JSONObject d) { emitJson("__onBitAnimeDriveUserSyncRestored", d); }
            @Override public void onDriveUserSyncBackedUp(JSONObject d) { emitJson("__onBitAnimeDriveUserSyncBackedUp", d); }
            @Override public void onDriveError(String msg) {
                evalJs("window.__onBitAnimeDriveError && window.__onBitAnimeDriveError(" + JSONObject.quote(msg != null ? msg : "Error") + ");");
            }
            @Override public void onDriveStreamReady(String url, Map<String, String> headers, String title, long resumeMs) {
                runOnUiThread(() -> hybridPlayer.playMediaWithHeaders(url, headers, title, resumeMs));
            }
        });

        telegramManager = new BitAnimeTelegramManager(this, new BitAnimeTelegramManager.Callbacks() {
            @Override public void onStatus(JSONObject status) { emitTelegramJson("__onBitAnimeTelegramStatus", status); }
            @Override public void onVideos(JSONObject result) { emitTelegramJson("__onBitAnimeTelegramVideos", result); }
            @Override public void onProgress(JSONObject progress) { emitTelegramJson("__onBitAnimeTelegramProgress", progress); }
            @Override public void onDownloadComplete(JSONObject result) { emitTelegramJson("__onBitAnimeTelegramDownloadComplete", result); }
            @Override public void onError(String message) {
                evalJs("window.__onBitAnimeTelegramError && window.__onBitAnimeTelegramError(" + JSONObject.quote(message == null ? "Telegram error" : message) + ");");
            }
        });
        telegramManager.start();

        otaUpdater = new OtaUpdater();

        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setAllowFileAccess(true);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);

        BitAnimeBridge bridge = new BitAnimeBridge();
        webView.addJavascriptInterface(bridge, "BitAnimeAndroid");
        webView.addJavascriptInterface(bridge, "BitAnimeDrive");
        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient());
        webView.loadUrl("file:///android_asset/public/index.html");
        requestNotificationPermissionIfNeeded();
    }

    // Item 3: POST_NOTIFICATIONS is runtime-only on Android 13+ (SDK >= 33).
    // The manifest already declares it; ask once, only if not already granted.
    private void requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT < 33) return;
        try {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS);
            }
        } catch (Exception ignored) {}
    }

    private void applyBlackSystemBars() {
        try {
            Window w = getWindow();
            if (w != null) {
                w.setStatusBarColor(Color.BLACK);
                w.setNavigationBarColor(Color.BLACK);
                if (Build.VERSION.SDK_INT >= 28) w.setNavigationBarDividerColor(Color.BLACK);
                if (Build.VERSION.SDK_INT >= 29) w.setNavigationBarContrastEnforced(false);
                WindowInsetsControllerCompat ctrl = WindowCompat.getInsetsController(w, w.getDecorView());
                if (ctrl != null) {
                    ctrl.setAppearanceLightStatusBars(false);
                    ctrl.setAppearanceLightNavigationBars(false);
                }
            }
        } catch (Exception ignored) {}
    }

    @Override
    protected void onResume() {
        super.onResume();
        applyBlackSystemBars();
        if (otaUpdater != null) otaUpdater.onHostActivityResumed(this);
        if (driveManager != null) driveManager.onHostActivityResumed();
    }

    @Override
    public void onConfigurationChanged(@NonNull Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        if (hybridPlayer != null) hybridPlayer.onConfigurationChanged(newConfig);
    }

    @Override
    public void onBackPressed() {
        // Order: player first (native, Java-owned), then JS modals via the
        // handshake, then exit. The player is closed synchronously here so a
        // back press while watching never falls through to a modal or exit.
        if (hybridPlayer != null && hybridPlayer.isShowing()) {
            hybridPlayer.closePlayer();
            return;
        }
        if (backPressAwaitingJs) return; // a previous press is still awaiting JS
        backPressAwaitingJs = true;
        // JS implements window.__bitAnimeHandleBack() (part-01): it closes the
        // detail modal, else the search modal, calling backPressConsumed();
        // with nothing open it calls backPressNotConsumed(). If the handler
        // does not exist yet, call backPressNotConsumed() directly so the
        // press still exits instead of being swallowed.
        evalJs("if (window.__bitAnimeHandleBack) { window.__bitAnimeHandleBack(); } "
                + "else if (window.BitAnimeAndroid) { window.BitAnimeAndroid.backPressNotConsumed(); }");
        mainHandler.postDelayed(backPressGuardTask, 300L);
    }

    // Called by the JS back-press handshake (bridge, binder thread -> UI).
    // Kept separate from onBackPressed() so super.onBackPressed() is only
    // ever reached through this one path.
    public void superBackPressed() {
        super.onBackPressed();
    }

    // Item 1: shared native-playback entry point. Validates the URI, then
    // prepares the player on the UI thread. With headers (Drive stream) it
    // uses playMediaWithHeaders; for plain URIs (local vault / file / http)
    // it uses playMedia. Returns false on an invalid/empty URI.
    private boolean launchHybridPlayback(String url, Map<String, String> headers, String title, long resumeMs) {
        if (hybridPlayer == null || !isPlayableUri(url)) return false;
        final String safeUrl = url.trim();
        final String safeTitle = title != null ? title : "BitAnime";
        final long safeResume = Math.max(0L, resumeMs);
        final Map<String, String> safeHeaders = (headers != null && !headers.isEmpty())
                ? new HashMap<>(headers) : null;
        runOnUiThread(() -> {
            if (safeHeaders != null) {
                hybridPlayer.playMediaWithHeaders(safeUrl, safeHeaders, safeTitle, safeResume);
            } else {
                hybridPlayer.playMedia(safeUrl, safeTitle, safeResume);
            }
        });
        return true;
    }

    // Only http/https/content/file URIs may reach the player. Anything else
    // (javascript:, intent:, data:, empty) is rejected.
    private static boolean isPlayableUri(String uri) {
        if (uri == null) return false;
        String u = uri.trim().toLowerCase(java.util.Locale.US);
        return u.startsWith("http://") || u.startsWith("https://")
                || u.startsWith("content://") || u.startsWith("file://");
    }

    @Override
    protected void onDestroy() {
        if (hybridPlayer != null) hybridPlayer.closePlayer();
        if (driveManager != null) driveManager.shutdown();
        if (telegramManager != null) telegramManager.shutdown();
        super.onDestroy();
    }

    private void emitJson(String fnName, JSONObject obj) {
        evalJs("window." + fnName + " && window." + fnName + "(" + (obj != null ? obj.toString() : "{}") + ");");
    }

    private void evalJs(String script) {
        runOnUiThread(() -> {
            if (webView != null) webView.evaluateJavascript(script, null);
        });
    }

    public class BitAnimeBridge {
        @JavascriptInterface
        public String driveGetStatusJson() {
            return driveManager != null ? driveManager.buildStatusJson().toString() : "{\"connected\":false}";
        }

        @JavascriptInterface
        public String telegramGetStatusJson() {
            if (telegramManager != null) return telegramManager.getStatusJson();
            JSONObject unavailable = new JSONObject();
            try {
                unavailable.put("connected", false);
                unavailable.put("authState", "unavailable");
            } catch (Exception ignored) {}
            return unavailable.toString();
        }

        @JavascriptInterface
        public void telegramSetAuthenticationPhoneNumber(String phone) {
            if (telegramManager != null) telegramManager.setAuthenticationPhoneNumber(phone);
        }

        @JavascriptInterface
        public void telegramCheckAuthenticationCode(String code) {
            if (telegramManager != null) telegramManager.checkAuthenticationCode(code);
        }

        @JavascriptInterface
        public void telegramCheckAuthenticationPassword(String password) {
            if (telegramManager != null) telegramManager.checkAuthenticationPassword(password);
        }

        @JavascriptInterface
        public void telegramLogout() {
            if (telegramManager != null) telegramManager.logout();
        }

        @JavascriptInterface
        public void telegramFetchSavedMessagesVideos() {
            if (telegramManager != null) telegramManager.fetchSavedMessagesVideos();
        }

        @JavascriptInterface
        public boolean telegramPlayVideo(int fileId, String title, long resumeMs) {
            if (telegramManager == null || hybridPlayer == null) return false;
            final String streamUrl = telegramManager.getStreamUrl(fileId);
            if (streamUrl == null) return false;
            final String playTitle = title == null ? "Telegram Saved Message" : title;
            runOnUiThread(() -> {
                if (hybridPlayer == null) return;
                try {
                    java.lang.reflect.Method playerMethod;
                    try {
                        playerMethod = hybridPlayer.getClass().getMethod("playMedia",
                                String.class, String.class, long.class, String.class, boolean.class);
                        playerMethod.invoke(hybridPlayer, streamUrl, playTitle, resumeMs, null, false);
                    } catch (NoSuchMethodException legacyPlayer) {
                        playerMethod = hybridPlayer.getClass().getMethod("playMedia",
                                String.class, String.class, long.class);
                        playerMethod.invoke(hybridPlayer, streamUrl, playTitle, resumeMs);
                    }
                } catch (Exception ignored) {
                    runOnUiThread(() -> {
                        if (webView != null) webView.evaluateJavascript(
                                "window.__onBitAnimeTelegramError && window.__onBitAnimeTelegramError('The native player could not start this Telegram video.');",
                                null);
                    });
                }
            });
            return true;
        }

        @JavascriptInterface
        public void telegramDownloadVideo(int fileId, String title) {
            if (telegramManager != null) telegramManager.downloadVideo(fileId, title);
        }


        @JavascriptInterface
        public void driveSignIn() {
            runOnUiThread(() -> {
                if (driveManager != null) signInLauncher.launch(driveManager.getSignInIntent());
            });
        }

        @JavascriptInterface
        public void driveSignOut() {
            if (driveManager != null) driveManager.signOut();
        }

        @JavascriptInterface
        public void driveSyncLibrary(String rootFolder) {
            if (driveManager != null) driveManager.syncLibraryAsync(rootFolder != null ? rootFolder : "BITANIME CLOUD");
        }

        @JavascriptInterface
        public void driveGetStorageQuota() {
            if (driveManager != null) driveManager.getStorageQuotaAsync();
        }

        @JavascriptInterface
        public void drivePickAndUpload(String animeTitle, int seasonNum, int epNum) {
            pendingUploadTitle = animeTitle != null ? animeTitle : "Anime";
            pendingUploadSeason = Math.max(1, seasonNum);
            pendingUploadEp = Math.max(1, epNum);
            runOnUiThread(() -> videoPickerLauncher.launch(new String[]{"video/*"}));
        }

        @JavascriptInterface
        public void driveCancelUploads() {
            if (driveManager != null) driveManager.cancelUploads();
        }

        @JavascriptInterface
        public boolean drivePlayEpisode(String driveFileId, String title, long resumeMs) {
            if (driveManager == null || driveFileId == null || driveFileId.trim().isEmpty()) return false;
            final String safeTitle = title != null ? title : "BitAnime Cloud";
            runOnUiThread(() -> {
                if (hybridPlayer != null) hybridPlayer.prepareForNewEpisode(safeTitle);
            });
            driveManager.playEpisodeAsync(driveFileId, safeTitle, resumeMs);
            return true;
        }

        // Item 1: cloud-playback fallback / external URI in the native player.
        @JavascriptInterface
        public boolean playUriInNativePlayer(String uri, String title, long resumeMs) {
            return launchHybridPlayback(uri, null, title, resumeMs);
        }

        // Item 1: inline native video (same player, portrait entry point).
        @JavascriptInterface
        public boolean playInlineNativeVideo(String uri, String title, long resumeMs) {
            return launchHybridPlayback(uri, null, title, resumeMs);
        }

        // Item 2: back-press handshake answers from JS (binder thread).
        @JavascriptInterface
        public void backPressConsumed() {
            backPressAwaitingJs = false;
            mainHandler.removeCallbacks(backPressGuardTask);
            // JS closed a modal; nothing further to do.
        }

        @JavascriptInterface
        public void backPressNotConsumed() {
            backPressAwaitingJs = false;
            mainHandler.removeCallbacks(backPressGuardTask);
            runOnUiThread(() -> superBackPressed());
        }

        // Item 4: user-sync backup / restore (Drive bitanime_user_sync.json).
        @JavascriptInterface
        public void driveBackupUserSync(String json) {
            if (driveManager != null) driveManager.backupUserSyncAsync(json != null ? json : "{}", "BITANIME CLOUD");
        }

        @JavascriptInterface
        public void driveRestoreUserSync() {
            if (driveManager != null) driveManager.restoreUserSyncAsync("BITANIME CLOUD");
        }

        @JavascriptInterface
        public String driveGetUploadQueueState() {
            return driveManager != null ? driveManager.getUploadQueueState().toString() : "{\"isRunning\":false}";
        }

        @JavascriptInterface
        public void driveRetryOrResumeUploads() {
            if (driveManager != null) driveManager.retryOrResumeUploads();
        }

        @JavascriptInterface
        public void driveClearFinishedUploads() {
            if (driveManager != null) driveManager.clearFinishedUploads();
        }

        // Item 8: list the local vault for the Downloads tab.
        // Naming scheme: <title>_s<season>_e<ep>_<id>.<ext> (see
        // BitAnimeDriveManager.downloadOfflineCopyAsync). Parsed defensively:
        // anything that does not match still lists, with 0 / "" fields.
        @JavascriptInterface
        public String driveListOfflineDownloads() {
            JSONArray arr = new JSONArray();
            try {
                File vaultDir = new File(getFilesDir(), "bitanime_vault");
                File[] files = vaultDir.listFiles();
                if (files != null) {
                    java.util.regex.Pattern p = java.util.regex.Pattern.compile(
                            "^(.*)_s(\\d+)_e(\\d+)_([A-Za-z0-9_-]+)\\.[A-Za-z0-9]+$");
                    for (File f : files) {
                        if (!f.isFile()) continue;
                        String name = f.getName();
                        if (name.endsWith(".part")) continue;
                        JSONObject o = new JSONObject();
                        o.put("fileName", name);
                        o.put("localPath", f.getAbsolutePath());
                        o.put("size", f.length());
                        String title = "";
                        int seasonNum = 0;
                        int epNum = 0;
                        java.util.regex.Matcher m = p.matcher(name);
                        if (m.matches()) {
                            title = m.group(1).replace('_', ' ').trim();
                            try { seasonNum = Integer.parseInt(m.group(2)); } catch (Exception ignored) {}
                            try { epNum = Integer.parseInt(m.group(3)); } catch (Exception ignored) {}
                        }
                        o.put("animeTitle", title);
                        o.put("seasonNum", seasonNum);
                        o.put("epNum", epNum);
                        arr.put(o);
                    }
                }
            } catch (Exception ignored) {}
            return arr.toString();
        }

        @JavascriptInterface
        public boolean driveDownloadOffline(String driveFileId, String animeId, int seasonIdx, String animeTitle, int seasonNum, int epNum, String fileName) {
            if (driveManager == null || driveFileId == null || driveFileId.trim().isEmpty()) return false;
            File vaultDir = new File(getFilesDir(), "bitanime_vault");
            driveManager.downloadOfflineCopyAsync(driveFileId, animeId, seasonIdx, animeTitle, seasonNum, epNum, fileName, vaultDir);
            return true;
        }

        @JavascriptInterface
        public void driveCancelDownload(String driveFileId) {
            if (driveManager != null) driveManager.cancelDownload(driveFileId);
        }

        @JavascriptInterface
        public boolean driveDeleteFile(String driveFileId, String label) {
            if (driveManager == null || driveFileId == null || driveFileId.trim().isEmpty()) return false;
            driveManager.deleteDriveFileAsync(driveFileId, label != null ? label : "Cloud Episode");
            return true;
        }

        @JavascriptInterface
        public boolean savePermanentCloudOverrides(String json) {
            try {
                return getSharedPreferences("bitanime_permanent_prefs", MODE_PRIVATE)
                        .edit()
                        .putString("cloud_season_overrides_v2", json != null ? json : "{}")
                        .commit();
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public String loadPermanentCloudOverrides() {
            try {
                String val = getSharedPreferences("bitanime_permanent_prefs", MODE_PRIVATE)
                        .getString("cloud_season_overrides_v2", "");
                return val != null ? val : "";
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public boolean deleteLocalVaultFile(String localPath) {
            if (localPath == null || localPath.trim().isEmpty()) return false;
            try {
                File target = new File(localPath.trim());
                String canonicalTarget = target.getCanonicalPath();
                String filesRoot = getFilesDir().getCanonicalPath();
                String cacheRoot = getCacheDir().getCanonicalPath();
                if (!canonicalTarget.startsWith(filesRoot) && !canonicalTarget.startsWith(cacheRoot)) return false;
                boolean deleted = !target.exists() || target.delete();
                File partF = new File(canonicalTarget + ".part");
                if (partF.exists()) partF.delete();
                return deleted;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void checkForOtaUpdate(boolean manual) {
            if (otaUpdater != null) otaUpdater.checkForUpdate(MainActivity.this, manual);
        }

        @JavascriptInterface
        public void openExternalUrl(String url) {
            // v2.0: window.open() is dead inside a WebView (no onCreateWindow
            // handler), so trailers / external links MUST come through here.
            if (url == null) return;
            String u = url.trim();
            if (!u.startsWith("http://") && !u.startsWith("https://")) return;
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(u));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
            } catch (Exception ignored) {}
        }
    }
}
