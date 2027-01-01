package com.bitanime.pro;

import android.app.Activity;
import android.content.Context;
import android.graphics.BitmapFactory;
import android.os.Build;
import android.os.Process;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.lang.reflect.Field;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.drinkless.tdlib.Client;
import org.drinkless.tdlib.TdApi;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Telegram Saved Messages Phase 1 Native Engine for BitAnime Pro (v177.1 / Build 259).
 *
 * Responsibilities (Phase 1 only):
 * - Single process-wide TDLib client, single session, single api_id from BuildConfig placeholders.
 * - QR-only authentication (requestQrCodeAuthentication) with defensive 2FA password + recovery support.
 * - Hardware-backed Android Keystore AES-256-GCM wrapping for the random 256-bit TDLib database key,
 *   with TDLib database/files directories isolated inside getNoBackupFilesDir().
 * - Flood-safe (~1 page/sec) Saved Messages history backfill with persisted message-id checkpoint,
 *   automatic FLOOD_WAIT_X + 1-5 s jitter pause/resume, restricted-content (canBeSaved=false) counting,
 *   exact mediaAlbumId poster+episode pairing, real unscaled thumbnail caching, and live updates.
 * - Independent local JSON list-record store keyed by TdApi.File.remote.uniqueId.
 */
public class BitAnimeTelegramManager {

    public interface Callbacks {
        void onTelegramStatusChanged(@NonNull JSONObject status);
        void onTelegramQrLink(@NonNull String link);
        void onTelegramSynced(@NonNull JSONObject payload);
    }

    private static final String KEYSTORE_PROVIDER = "AndroidKeyStore";
    private static final String KEYSTORE_ALIAS = "bitanime_tdlib_db_key_v1";
    private static final String KEY_BLOB_FILENAME = "bitanime_tdlib_db_key_blob_v1.bin";
    private static final String TDLIB_ROOT_DIRNAME = "bitanime_tdlib";
    private static final String STORE_FILENAME = "bitanime_telegram_saved_v1.json";
    private static final String POSTER_CACHE_DIRNAME = "bitanime_tg_posters";
    private static final String WEB_POSTER_PREFIX = "https://bitanime.pro/_tg_posters/";

    private static final String RECOVERY_REQUEST_TOKEN = "__RECOVERY_REQUEST__";
    private static final String RECOVERY_CODE_PREFIX = "__RECOVERY_CODE__:";

    private static final int HISTORY_PAGE_LIMIT = 100;
    private static final long HISTORY_PAGE_PACE_MS = 1050L;
    private static final int PHOTO_MAX_LONGEST_SIDE = 1280;
    private static final int GCM_TAG_BITS = 128;
    private static final int DB_KEY_BYTES = 32; // 256-bit TDLib local DB encryption key

    private static final Pattern PAT_FLOOD_WAIT = Pattern.compile(
        "(?:FLOOD_WAIT_|retry\\s+after\\s+)(\\d+)",
        Pattern.CASE_INSENSITIVE
    );

    private static volatile boolean nativeLibLoaded = false;
    private static volatile String nativeLibLoadError = "";

    static {
        ensureNativeLibraryLoaded();
    }

    public static synchronized boolean ensureNativeLibraryLoaded() {
        if (nativeLibLoaded) return true;
        try {
            System.loadLibrary("tdjni");
            nativeLibLoaded = true;
            nativeLibLoadError = "";
            try {
                TdApi.SetLogVerbosityLevel logReq = new TdApi.SetLogVerbosityLevel();
                logReq.newVerbosityLevel = 1;
                Client.execute(logReq);
            } catch (Throwable ignored) {}
            return true;
        } catch (Throwable t) {
            nativeLibLoaded = false;
            nativeLibLoadError = t.getMessage() != null ? t.getMessage() : t.getClass().getSimpleName();
            return false;
        }
    }

    @NonNull
    public static File getPosterCacheDir(@NonNull Context context) {
        File dir = new File(context.getApplicationContext().getFilesDir(), POSTER_CACHE_DIRNAME);
        if (!dir.exists()) {
            dir.mkdirs();
        }
        return dir;
    }

    /**
     * Process-wide singleton engine so Activity recreation never spawns a second TDLib client
     * against the same database directory ("One TDLib client, one session, one api_id").
     */
    private static final Object ENGINE_LOCK = new Object();
    private static volatile Engine sharedEngine = null;

    private final Engine engine;

    public BitAnimeTelegramManager(@NonNull Activity activity, @NonNull Callbacks callbacks) {
        Context appCtx = activity.getApplicationContext();
        synchronized (ENGINE_LOCK) {
            if (sharedEngine == null) {
                sharedEngine = new Engine(appCtx);
            }
            this.engine = sharedEngine;
        }
        this.engine.attachCallbacks(callbacks);
    }

    public void detachHostCallbacks() {
        engine.detachCallbacks();
    }

    public void onHostActivityResumed() {
        engine.onHostResumed();
    }

    public void onNetworkRestored() {
        engine.onNetworkRestored();
    }

    @NonNull
    public String getStatusJson() {
        return engine.buildStatusJson().toString();
    }

    public boolean startQrLogin() {
        return engine.startQrLogin();
    }

    public boolean submit2faPassword(@Nullable String password) {
        return engine.submit2faPassword(password);
    }

    public boolean request2faPasswordRecovery() {
        return engine.requestPasswordRecovery();
    }

    public boolean submit2faRecoveryCode(@Nullable String recoveryCode) {
        return engine.submitPasswordRecoveryCode(recoveryCode);
    }

    public boolean logout() {
        return engine.logout();
    }

    public boolean syncSavedMessages() {
        return engine.triggerSyncSavedMessages();
    }

    @NonNull
    public String getSavedItemsJson() {
        return engine.buildSavedItemsArrayJson().toString();
    }

    @NonNull
    public String getSyncStateJson() {
        return engine.buildSyncStateJson().toString();
    }

    // =========================================================================
    // Persisted Data Models (Phase 1 List Record + Album Metadata)
    // =========================================================================

    private static final class SavedItemRecord {
        long tgChatId;
        long tgMessageId;
        String fileUniqueId = "";
        long fileSize;
        int duration;
        int width;
        int height;
        String displayName = "";
        String caption = "";
        String posterLocalPath = "";
        int posterWidth;
        int posterHeight;
        String status = "synced";
        long lastSyncedAt;
        long syncCheckpoint;

        // Non-matching factual transport metadata
        long mediaAlbumId;
        String mediaType = "video";
        String mimeType = "";
        String fileName = "";
        boolean isForwarded;
        long messageDate;
        long forwardedDate;

        @NonNull
        JSONObject toJson() {
            JSONObject o = new JSONObject();
            try {
                o.put("tgChatId", tgChatId);
                o.put("tgMessageId", tgMessageId);
                o.put("fileUniqueId", fileUniqueId != null ? fileUniqueId : "");
                o.put("fileSize", Math.max(0L, fileSize));
                o.put("duration", Math.max(0, duration));
                o.put("width", Math.max(0, width));
                o.put("height", Math.max(0, height));
                o.put("displayName", displayName != null ? displayName : "");
                o.put("caption", caption != null ? caption : "");
                String localPath = posterLocalPath != null ? posterLocalPath : "";
                String webUrl = "";
                if (!localPath.isEmpty()) {
                    File pf = new File(localPath);
                    if (pf.isFile() && pf.length() > 0) {
                        webUrl = WEB_POSTER_PREFIX + pf.getName();
                    } else {
                        localPath = "";
                    }
                }
                o.put("posterLocalPath", localPath);
                o.put("posterUrl", webUrl);
                o.put("posterWidth", Math.max(0, posterWidth));
                o.put("posterHeight", Math.max(0, posterHeight));
                o.put("status", (status != null && !status.isEmpty()) ? status : "synced");
                o.put("lastSyncedAt", Math.max(0L, lastSyncedAt));
                o.put("syncCheckpoint", Math.max(0L, syncCheckpoint));
                o.put("mediaAlbumId", mediaAlbumId);
                o.put("mediaType", mediaType != null ? mediaType : "video");
                o.put("mimeType", mimeType != null ? mimeType : "");
                o.put("fileName", fileName != null ? fileName : "");
                o.put("isForwarded", isForwarded);
                o.put("messageDate", Math.max(0L, messageDate));
                o.put("forwardedDate", Math.max(0L, forwardedDate));
            } catch (Exception ignored) {}
            return o;
        }

        @Nullable
        static SavedItemRecord fromJson(@Nullable JSONObject o) {
            if (o == null) return null;
            String uid = o.optString("fileUniqueId", "").trim();
            if (uid.isEmpty()) return null;
            SavedItemRecord r = new SavedItemRecord();
            r.tgChatId = o.optLong("tgChatId", 0L);
            r.tgMessageId = o.optLong("tgMessageId", 0L);
            r.fileUniqueId = uid;
            r.fileSize = o.optLong("fileSize", 0L);
            r.duration = o.optInt("duration", 0);
            r.width = o.optInt("width", 0);
            r.height = o.optInt("height", 0);
            r.displayName = o.optString("displayName", "");
            r.caption = o.optString("caption", "");
            r.posterLocalPath = o.optString("posterLocalPath", "");
            r.posterWidth = o.optInt("posterWidth", 0);
            r.posterHeight = o.optInt("posterHeight", 0);
            r.status = o.optString("status", "synced");
            r.lastSyncedAt = o.optLong("lastSyncedAt", 0L);
            r.syncCheckpoint = o.optLong("syncCheckpoint", 0L);
            r.mediaAlbumId = o.optLong("mediaAlbumId", 0L);
            r.mediaType = o.optString("mediaType", "video");
            r.mimeType = o.optString("mimeType", "");
            r.fileName = o.optString("fileName", "");
            r.isForwarded = o.optBoolean("isForwarded", false);
            r.messageDate = o.optLong("messageDate", 0L);
            r.forwardedDate = o.optLong("forwardedDate", 0L);
            return r;
        }
    }

    private static final class AlbumMeta {
        final long albumId;
        volatile String caption = "";
        volatile String posterLocalPath = "";
        volatile int posterWidth = 0;
        volatile int posterHeight = 0;

        AlbumMeta(long albumId) {
            this.albumId = albumId;
        }
    }

    private static final class ResolvedCredentials {
        final int apiId;
        final String apiHash;

        ResolvedCredentials(int apiId, @NonNull String apiHash) {
            this.apiId = apiId;
            this.apiHash = apiHash;
        }
    }

    // =========================================================================
    // Core Single-Client Engine
    // =========================================================================

    private static final class Engine {
        private final Context appContext;
        private final SecureRandom secureRandom = new SecureRandom();
        private final Object storeDiskLock = new Object();
        private final Object clientLock = new Object();

        private final ExecutorService controlExecutor = Executors.newSingleThreadExecutor(r -> {
            Thread t = new Thread(() -> {
                try { Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND); } catch (Exception ignored) {}
                r.run();
            }, "BitAnime-TG-Control");
            t.setDaemon(true);
            return t;
        });

        private final ScheduledExecutorService syncExecutor = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(() -> {
                try { Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND); } catch (Exception ignored) {}
                r.run();
            }, "BitAnime-TG-Sync");
            t.setDaemon(true);
            return t;
        });

        private final Map<String, SavedItemRecord> recordsByUniqueId = new ConcurrentHashMap<>();
        private final Map<Long, AlbumMeta> albumMetaMap = new ConcurrentHashMap<>();
        private final Set<Long> restrictedMessageIds = Collections.synchronizedSet(new HashSet<>());

        private volatile Callbacks activeCallbacks = null;
        private volatile Client tdClient = null;

        // Auth & Profile state
        private volatile boolean sessionEstablished = false;
        private volatile boolean connected = false;
        private volatile boolean qrLoginRequested = false;
        private volatile boolean logoutInProgress = false;
        private volatile boolean pendingQrAfterLogout = false;
        private volatile String authState = "idle";
        private volatile String currentQrLink = "";
        private volatile String passwordHint = "";
        private volatile boolean hasRecoveryEmail = false;
        private volatile String recoveryEmailPattern = "";
        private volatile boolean awaitingRecoveryCode = false;

        private volatile long myUserId = 0L;
        private volatile long savedMessagesChatId = 0L;
        private volatile String username = "";
        private volatile String displayName = "";
        private volatile String photoUrl = "";

        // Sync state
        private final AtomicBoolean syncWorkerActive = new AtomicBoolean(false);
        private volatile boolean pendingSyncWhenReady = false;
        private volatile boolean liveUpdatesEnabled = false;
        private volatile boolean backfillComplete = false;
        private volatile long syncCheckpoint = 0L;
        private volatile long newestSeenMessageId = 0L;
        private volatile long resumeCursorMessageId = -1L;
        private volatile long lastSyncedAt = 0L;
        private volatile int totalSeen = 0;
        private volatile int newCount = 0;
        private volatile long floodWaitUntil = 0L;
        private volatile String syncState = "idle";
        private volatile String statusMessage = "";
        private volatile ScheduledFuture<?> floodResumeFuture = null;

        Engine(@NonNull Context appContext) {
            this.appContext = appContext;
            getPosterCacheDir(appContext);
            loadStoreFromDisk();
            if (sessionEstablished && hasExistingTdlibDatabase()) {
                controlExecutor.execute(this::ensureClientStartedInternal);
            } else if (!sessionEstablished && hasExistingTdlibDatabase()) {
                // Previous QR attempt was abandoned before confirmation; purge unconfirmed temp files.
                deleteRecursive(getTdlibNoBackupRoot());
                deleteKeystoreKeyAndBlob();
            }
        }

        void attachCallbacks(@NonNull Callbacks cb) {
            this.activeCallbacks = cb;
            controlExecutor.execute(() -> {
                emitStatusChanged();
                if ("wait_qr".equals(authState) && !currentQrLink.isEmpty()) {
                    emitQrLink(currentQrLink);
                }
                if (!recordsByUniqueId.isEmpty()) {
                    emitSynced();
                }
            });
        }

        void detachCallbacks() {
            this.activeCallbacks = null;
        }

        void onHostResumed() {
            controlExecutor.execute(() -> {
                if (connected && tdClient != null) {
                    try {
                        TdApi.SetNetworkType netReq = new TdApi.SetNetworkType();
                        netReq.type = new TdApi.NetworkTypeOther();
                        tdClient.send(netReq, o -> {});
                    } catch (Exception ignored) {}
                }
            });
        }

        void onNetworkRestored() {
            controlExecutor.execute(() -> {
                Client c = tdClient;
                if (c != null) {
                    try {
                        TdApi.SetNetworkType netReq = new TdApi.SetNetworkType();
                        netReq.type = new TdApi.NetworkTypeOther();
                        c.send(netReq, o -> {});
                    } catch (Exception ignored) {}
                }
                if (connected && "error".equals(syncState) && System.currentTimeMillis() >= floodWaitUntil) {
                    triggerSyncSavedMessages();
                }
            });
        }

        // ---------------------------------------------------------------------
        // BuildConfig Credential Validation (No Hardcoded Values Ever)
        // ---------------------------------------------------------------------

        @NonNull
        private ResolvedCredentials requireBuildConfigCredentials() throws IllegalStateException {
            String rawId = String.valueOf(BuildConfig.TELEGRAM_API_ID).trim();
            String rawHash = String.valueOf(BuildConfig.TELEGRAM_API_HASH).trim();

            if (rawHash.startsWith("\"") && rawHash.endsWith("\"") && rawHash.length() >= 2) {
                rawHash = rawHash.substring(1, rawHash.length() - 1).trim();
            }

            int parsedId;
            try {
                parsedId = Integer.parseInt(rawId);
            } catch (NumberFormatException e) {
                throw new IllegalStateException(
                    "BuildConfig.TELEGRAM_API_ID is invalid or missing. Configure TELEGRAM_API_ID in local.properties / CI secrets."
                );
            }
            if (parsedId <= 0) {
                throw new IllegalStateException(
                    "BuildConfig.TELEGRAM_API_ID is not configured (<= 0). Configure TELEGRAM_API_ID in local.properties / CI secrets."
                );
            }
            if (rawHash.isEmpty() || "null".equalsIgnoreCase(rawHash) || "MISSING".equalsIgnoreCase(rawHash)) {
                throw new IllegalStateException(
                    "BuildConfig.TELEGRAM_API_HASH is missing. Configure TELEGRAM_API_HASH in local.properties / CI secrets."
                );
            }
            return new ResolvedCredentials(parsedId, rawHash);
        }

        // ---------------------------------------------------------------------
        // Bridge Action Entry Points
        // ---------------------------------------------------------------------

        boolean startQrLogin() {
            if (!ensureNativeLibraryLoaded()) {
                authState = "error";
                statusMessage = "TDLib native library (libtdjni.so) unavailable: " + nativeLibLoadError;
                emitStatusChanged();
                return false;
            }
            try {
                requireBuildConfigCredentials();
            } catch (IllegalStateException credErr) {
                authState = "error";
                statusMessage = credErr.getMessage() != null ? credErr.getMessage() : "Telegram API credentials missing.";
                emitStatusChanged();
                return false;
            }

            controlExecutor.execute(() -> {
                if (logoutInProgress) {
                    pendingQrAfterLogout = true;
                    return;
                }
                qrLoginRequested = true;
                statusMessage = "";
                Client c = ensureClientStartedInternal();
                if (c == null) return;

                if (connected) {
                    emitStatusChanged();
                    return;
                }
                if ("wait_qr".equals(authState) && !currentQrLink.isEmpty()) {
                    emitQrLink(currentQrLink);
                    emitStatusChanged();
                    return;
                }
                if ("wait_password".equals(authState) || "wait_password_recovery".equals(authState)) {
                    emitStatusChanged();
                    return;
                }
                if ("wait_phone_ready_for_qr".equals(authState)) {
                    sendQrAuthenticationRequest(c);
                }
            });
            return true;
        }

        boolean submit2faPassword(@Nullable String pw) {
            if (pw == null) return false;
            if (RECOVERY_REQUEST_TOKEN.equals(pw)) {
                return requestPasswordRecovery();
            }
            if (pw.startsWith(RECOVERY_CODE_PREFIX)) {
                return submitPasswordRecoveryCode(pw.substring(RECOVERY_CODE_PREFIX.length()));
            }
            if (pw.isEmpty()) return false;

            // Pass password directly through to TDLib in memory; never persist, log, or cache it.
            controlExecutor.execute(() -> {
                Client c = tdClient;
                if (c == null) {
                    statusMessage = "Telegram session is not awaiting a 2FA password.";
                    emitStatusChanged();
                    return;
                }
                statusMessage = "Verifying 2FA password…";
                emitStatusChanged();

                TdApi.CheckAuthenticationPassword req = new TdApi.CheckAuthenticationPassword();
                req.password = pw;
                c.send(req, result -> {
                    if (result instanceof TdApi.Error) {
                        TdApi.Error err = (TdApi.Error) result;
                        int flood = parseFloodWaitSeconds(err);
                        if (flood > 0) {
                            int waitSec = flood + (1 + secureRandom.nextInt(5));
                            statusMessage = "Telegram asked us to wait " + waitSec + " seconds before trying again.";
                        } else {
                            statusMessage = (err.message != null && !err.message.isEmpty())
                                ? err.message : "Incorrect 2FA password.";
                        }
                        emitStatusChanged();
                    }
                });
            });
            return true;
        }

        boolean requestPasswordRecovery() {
            controlExecutor.execute(() -> {
                Client c = tdClient;
                if (c == null) return;
                if (!hasRecoveryEmail) {
                    statusMessage = "No 2FA recovery email is configured on this Telegram account.";
                    emitStatusChanged();
                    return;
                }
                TdApi.RequestAuthenticationPasswordRecovery req = new TdApi.RequestAuthenticationPasswordRecovery();
                c.send(req, result -> {
                    if (result instanceof TdApi.Ok) {
                        awaitingRecoveryCode = true;
                        authState = "wait_password_recovery";
                        statusMessage = recoveryEmailPattern.isEmpty()
                            ? "Recovery code sent to your Telegram recovery email."
                            : ("Recovery code sent to " + recoveryEmailPattern);
                    } else if (result instanceof TdApi.Error) {
                        TdApi.Error err = (TdApi.Error) result;
                        statusMessage = (err.message != null && !err.message.isEmpty())
                            ? err.message : "Could not request 2FA password recovery.";
                    }
                    emitStatusChanged();
                });
            });
            return true;
        }

        boolean submitPasswordRecoveryCode(@Nullable String rawCode) {
            final String code = rawCode != null ? rawCode.trim() : "";
            if (code.isEmpty()) return false;
            controlExecutor.execute(() -> {
                Client c = tdClient;
                if (c == null) return;
                TdApi.CheckAuthenticationPasswordRecoveryCode req = new TdApi.CheckAuthenticationPasswordRecoveryCode();
                req.recoveryCode = code;
                c.send(req, result -> {
                    if (result instanceof TdApi.Ok) {
                        awaitingRecoveryCode = false;
                        TdApi.RecoverAuthenticationPassword recoverReq = new TdApi.RecoverAuthenticationPassword();
                        recoverReq.recoveryCode = code;
                        recoverReq.newPassword = "";
                        recoverReq.newHint = "";
                        c.send(recoverReq, recRes -> {
                            if (recRes instanceof TdApi.Error) {
                                TdApi.Error err = (TdApi.Error) recRes;
                                statusMessage = err.message != null ? err.message : "Recovery failed.";
                                emitStatusChanged();
                            }
                        });
                    } else if (result instanceof TdApi.Error) {
                        TdApi.Error err = (TdApi.Error) result;
                        statusMessage = err.message != null ? err.message : "Invalid recovery code.";
                        emitStatusChanged();
                    }
                });
            });
            return true;
        }

        boolean logout() {
            controlExecutor.execute(() -> {
                cancelScheduledFloodResume();
                qrLoginRequested = false;
                pendingSyncWhenReady = false;
                liveUpdatesEnabled = false;
                logoutInProgress = true;
                authState = "logging_out";
                statusMessage = "Disconnecting Telegram session…";
                emitStatusChanged();

                Client c;
                synchronized (clientLock) {
                    c = tdClient;
                }
                if (c != null) {
                    c.send(new TdApi.LogOut(), result -> {
                        if (result instanceof TdApi.Error) {
                            // Even if TDLib rejected LogOut because auth had not completed yet,
                            // close cleanly and wipe local data once closed.
                            c.send(new TdApi.Close(), r2 -> {});
                        }
                    });
                } else {
                    finalizeLogoutCleanup();
                }
            });
            return true;
        }

        boolean triggerSyncSavedMessages() {
            if (System.currentTimeMillis() < floodWaitUntil) {
                long remainSec = Math.max(1L, (floodWaitUntil - System.currentTimeMillis() + 999L) / 1000L);
                syncState = "flood_wait";
                statusMessage = "Telegram asked us to wait " + remainSec + " seconds — resuming automatically";
                emitStatusChanged();
                return true;
            }
            if (!connected || tdClient == null) {
                pendingSyncWhenReady = true;
                if (sessionEstablished || hasExistingTdlibDatabase()) {
                    controlExecutor.execute(this::ensureClientStartedInternal);
                }
                return false;
            }
            scheduleSyncPass(false);
            return true;
        }

        // ---------------------------------------------------------------------
        // TDLib Client Creation & Update Handling
        // ---------------------------------------------------------------------

        @Nullable
        private Client ensureClientStartedInternal() {
            if (!ensureNativeLibraryLoaded()) {
                authState = "error";
                statusMessage = "TDLib native library (libtdjni.so) could not be loaded: " + nativeLibLoadError;
                emitStatusChanged();
                return null;
            }
            try {
                requireBuildConfigCredentials();
            } catch (IllegalStateException e) {
                authState = "error";
                statusMessage = e.getMessage() != null ? e.getMessage() : "Missing Telegram API BuildConfig placeholders.";
                emitStatusChanged();
                return null;
            }

            synchronized (clientLock) {
                if (tdClient != null) {
                    return tdClient;
                }
                if ("idle".equals(authState) || "closed".equals(authState) || "error".equals(authState)) {
                    authState = "initializing";
                }
                tdClient = Client.create(
                    this::onTdlibUpdate,
                    err -> {
                        statusMessage = "TDLib update error: " + (err != null && err.getMessage() != null ? err.getMessage() : "unknown");
                        emitStatusChanged();
                    },
                    err -> {
                        statusMessage = "TDLib error: " + (err != null && err.getMessage() != null ? err.getMessage() : "unknown");
                        emitStatusChanged();
                    }
                );
                return tdClient;
            }
        }

        private void onTdlibUpdate(@Nullable TdApi.Object object) {
            if (object == null) return;
            switch (object.getConstructor()) {
                case TdApi.UpdateAuthorizationState.CONSTRUCTOR: {
                    TdApi.AuthorizationState state = ((TdApi.UpdateAuthorizationState) object).authorizationState;
                    controlExecutor.execute(() -> handleAuthorizationState(state));
                    break;
                }
                case TdApi.UpdateUser.CONSTRUCTOR: {
                    TdApi.User u = ((TdApi.UpdateUser) object).user;
                    if (u != null && myUserId != 0L && u.id == myUserId) {
                        controlExecutor.execute(() -> applySelfUserProfile(u));
                    }
                    break;
                }
                case TdApi.UpdateNewMessage.CONSTRUCTOR: {
                    if (!liveUpdatesEnabled || !connected) break;
                    TdApi.Message msg = ((TdApi.UpdateNewMessage) object).message;
                    if (msg != null && savedMessagesChatId != 0L && msg.chatId == savedMessagesChatId) {
                        syncExecutor.execute(() -> handleLiveNewMessage(msg));
                    }
                    break;
                }
                case TdApi.UpdateMessageContent.CONSTRUCTOR: {
                    if (!liveUpdatesEnabled || !connected) break;
                    TdApi.UpdateMessageContent upd = (TdApi.UpdateMessageContent) object;
                    if (savedMessagesChatId != 0L && upd.chatId == savedMessagesChatId) {
                        syncExecutor.execute(() -> handleLiveMessageContentChanged(upd.chatId, upd.messageId));
                    }
                    break;
                }
                case TdApi.UpdateDeleteMessages.CONSTRUCTOR: {
                    if (!liveUpdatesEnabled || !connected) break;
                    TdApi.UpdateDeleteMessages del = (TdApi.UpdateDeleteMessages) object;
                    // Ignore TDLib RAM cache evictions (fromCache=true); react only to real permanent server deletions.
                    if (savedMessagesChatId != 0L
                            && del.chatId == savedMessagesChatId
                            && del.isPermanent
                            && !del.fromCache
                            && del.messageIds != null
                            && del.messageIds.length > 0) {
                        final long[] deletedIds = Arrays.copyOf(del.messageIds, del.messageIds.length);
                        syncExecutor.execute(() -> handleLivePermanentDeletion(deletedIds));
                    }
                    break;
                }
                default:
                    break;
            }
        }

        private void handleAuthorizationState(@Nullable TdApi.AuthorizationState state) {
            if (state == null) return;
            Client c = tdClient;

            switch (state.getConstructor()) {
                case TdApi.AuthorizationStateWaitTdlibParameters.CONSTRUCTOR: {
                    if (c == null) return;
                    try {
                        ResolvedCredentials creds = requireBuildConfigCredentials();
                        File tdRoot = getTdlibNoBackupRoot();
                        File dbDir = new File(tdRoot, "db");
                        File filesDir = new File(tdRoot, "files");
                        if (!dbDir.exists()) dbDir.mkdirs();
                        if (!filesDir.exists()) filesDir.mkdirs();

                        byte[] dbEncryptionKey = getOrCreateDatabaseEncryptionKey();

                        TdApi.SetTdlibParameters params = new TdApi.SetTdlibParameters();
                        params.useTestDc = false;
                        params.databaseDirectory = dbDir.getAbsolutePath();
                        params.filesDirectory = filesDir.getAbsolutePath();
                        params.databaseEncryptionKey = dbEncryptionKey;
                        params.useFileDatabase = true;
                        params.useChatInfoDatabase = true;
                        params.useMessageDatabase = true;
                        params.useSecretChats = false;
                        params.apiId = creds.apiId;
                        params.apiHash = creds.apiHash;
                        String lang = Locale.getDefault().getLanguage();
                        params.systemLanguageCode = (lang != null && !lang.isEmpty()) ? lang : "en";
                        String model = ((Build.MANUFACTURER != null ? Build.MANUFACTURER : "") + " "
                            + (Build.MODEL != null ? Build.MODEL : "Android")).trim();
                        params.deviceModel = model.isEmpty() ? "Android Phone" : model;
                        params.systemVersion = "Android " + (Build.VERSION.RELEASE != null ? Build.VERSION.RELEASE : Build.VERSION.SDK_INT);
                        params.applicationVersion = "177.1";

                        c.send(params, res -> {
                            Arrays.fill(dbEncryptionKey, (byte) 0);
                            if (res instanceof TdApi.Error) {
                                TdApi.Error err = (TdApi.Error) res;
                                authState = "error";
                                statusMessage = "TDLib init failed: " + (err.message != null ? err.message : "error " + err.code);
                                emitStatusChanged();
                            }
                        });
                    } catch (Exception e) {
                        authState = "error";
                        statusMessage = e.getMessage() != null ? e.getMessage() : "Failed to initialize TDLib parameters.";
                        emitStatusChanged();
                    }
                    break;
                }

                case TdApi.AuthorizationStateWaitPhoneNumber.CONSTRUCTOR: {
                    // STRICT QR-ONLY FLOW: Never ask for or send a phone number.
                    connected = false;
                    sessionEstablished = false;
                    if (qrLoginRequested && c != null) {
                        sendQrAuthenticationRequest(c);
                    } else {
                        authState = "wait_phone_ready_for_qr";
                        // If a saved session was revoked server-side by Telegram, clean up local session data.
                        if (c != null) {
                            logoutInProgress = true;
                            c.send(new TdApi.Close(), r -> {});
                        }
                    }
                    break;
                }

                case TdApi.AuthorizationStateWaitOtherDeviceConfirmation.CONSTRUCTOR: {
                    TdApi.AuthorizationStateWaitOtherDeviceConfirmation qrState =
                        (TdApi.AuthorizationStateWaitOtherDeviceConfirmation) state;
                    connected = false;
                    authState = "wait_qr";
                    String link = qrState.link != null ? qrState.link.trim() : "";
                    currentQrLink = link;
                    statusMessage = "Scan this QR code in Telegram → Settings → Devices → Link Desktop Device";
                    // Push on EVERY state update because TDLib refreshes the tg:// login token periodically.
                    if (!link.isEmpty()) {
                        emitQrLink(link);
                    }
                    emitStatusChanged();
                    break;
                }

                case TdApi.AuthorizationStateWaitPassword.CONSTRUCTOR: {
                    TdApi.AuthorizationStateWaitPassword pwState = (TdApi.AuthorizationStateWaitPassword) state;
                    connected = false;
                    currentQrLink = "";
                    awaitingRecoveryCode = false;
                    authState = "wait_password";
                    passwordHint = pwState.passwordHint != null ? pwState.passwordHint : "";
                    hasRecoveryEmail = pwState.hasRecoveryEmailAddress;
                    recoveryEmailPattern = pwState.recoveryEmailAddressPattern != null ? pwState.recoveryEmailAddressPattern : "";
                    statusMessage = "Two-Step Verification is enabled. Enter your Telegram Cloud Password.";
                    emitStatusChanged();
                    break;
                }

                case TdApi.AuthorizationStateReady.CONSTRUCTOR: {
                    connected = true;
                    sessionEstablished = true;
                    qrLoginRequested = false;
                    logoutInProgress = false;
                    currentQrLink = "";
                    passwordHint = "";
                    hasRecoveryEmail = false;
                    recoveryEmailPattern = "";
                    awaitingRecoveryCode = false;
                    authState = "ready";
                    statusMessage = "";
                    persistStoreToDisk();
                    emitStatusChanged();
                    resolveSelfAndSavedMessagesChat();
                    break;
                }

                case TdApi.AuthorizationStateLoggingOut.CONSTRUCTOR: {
                    connected = false;
                    authState = "logging_out";
                    emitStatusChanged();
                    break;
                }

                case TdApi.AuthorizationStateClosing.CONSTRUCTOR: {
                    connected = false;
                    break;
                }

                case TdApi.AuthorizationStateClosed.CONSTRUCTOR: {
                    synchronized (clientLock) {
                        tdClient = null;
                    }
                    connected = false;
                    if (logoutInProgress || !sessionEstablished) {
                        finalizeLogoutCleanup();
                    } else {
                        authState = "closed";
                        emitStatusChanged();
                    }
                    break;
                }

                default:
                    break;
            }
        }

        private void sendQrAuthenticationRequest(@NonNull Client c) {
            authState = "wait_qr";
            TdApi.RequestQrCodeAuthentication qrReq = new TdApi.RequestQrCodeAuthentication();
            qrReq.otherUserIds = new long[0];
            c.send(qrReq, res -> {
                if (res instanceof TdApi.Error) {
                    TdApi.Error err = (TdApi.Error) res;
                    int flood = parseFloodWaitSeconds(err);
                    if (flood > 0) {
                        int waitSec = flood + (1 + secureRandom.nextInt(5));
                        statusMessage = "Telegram asked us to wait " + waitSec + " seconds before requesting a new QR code.";
                    } else {
                        statusMessage = err.message != null ? err.message : "Failed to start QR login.";
                    }
                    emitStatusChanged();
                }
            });
        }

        private void resolveSelfAndSavedMessagesChat() {
            final Client c = tdClient;
            if (c == null) return;
            c.send(new TdApi.GetMe(), res -> {
                if (!(res instanceof TdApi.User)) return;
                final TdApi.User me = (TdApi.User) res;
                controlExecutor.execute(() -> {
                    myUserId = me.id;
                    savedMessagesChatId = me.id;
                    applySelfUserProfile(me);

                    // Ensure Saved Messages private chat object is initialized in TDLib's local database
                    // so getChatHistory never returns "Chat not found" on a fresh QR login.
                    TdApi.CreatePrivateChat createChat = new TdApi.CreatePrivateChat();
                    createChat.userId = me.id;
                    createChat.force = false;
                    c.send(createChat, chatRes -> {
                        if (chatRes instanceof TdApi.Chat) {
                            savedMessagesChatId = ((TdApi.Chat) chatRes).id;
                        }
                        if (backfillComplete) {
                            liveUpdatesEnabled = true;
                        }
                        if (pendingSyncWhenReady || !backfillComplete) {
                            pendingSyncWhenReady = false;
                            scheduleSyncPass(false);
                        }
                    });
                });
            });
        }

        private void applySelfUserProfile(@NonNull TdApi.User me) {
            String fn = me.firstName != null ? me.firstName.trim() : "";
            String ln = me.lastName != null ? me.lastName.trim() : "";
            String full = (fn + " " + ln).trim();
            String uname = extractUsernameCompat(me);
            if (full.isEmpty()) full = uname;

            this.username = uname;
            this.displayName = full;

            if (me.profilePhoto != null && me.profilePhoto.small != null) {
                final TdApi.File smallAvatar = me.profilePhoto.small;
                final long avatarId = me.profilePhoto.id;
                syncExecutor.execute(() -> {
                    File avatarOut = new File(getPosterCacheDir(appContext), "avatar_" + me.id + "_" + avatarId + ".jpg");
                    if (downloadTdFileToTarget(smallAvatar, avatarOut, 15_000L)) {
                        photoUrl = WEB_POSTER_PREFIX + avatarOut.getName();
                        persistStoreToDisk();
                        emitStatusChanged();
                    }
                });
            }
            persistStoreToDisk();
            emitStatusChanged();
        }

        private void finalizeLogoutCleanup() {
            cancelScheduledFloodResume();
            boolean restartQr = pendingQrAfterLogout;
            pendingQrAfterLogout = false;
            logoutInProgress = false;
            connected = false;
            sessionEstablished = false;
            qrLoginRequested = false;
            pendingSyncWhenReady = false;
            liveUpdatesEnabled = false;
            authState = "idle";
            currentQrLink = "";
            passwordHint = "";
            hasRecoveryEmail = false;
            recoveryEmailPattern = "";
            awaitingRecoveryCode = false;

            myUserId = 0L;
            savedMessagesChatId = 0L;
            username = "";
            displayName = "";
            photoUrl = "";

            backfillComplete = false;
            syncCheckpoint = 0L;
            newestSeenMessageId = 0L;
            resumeCursorMessageId = -1L;
            lastSyncedAt = 0L;
            totalSeen = 0;
            newCount = 0;
            floodWaitUntil = 0L;
            syncState = "idle";
            statusMessage = "";

            recordsByUniqueId.clear();
            albumMetaMap.clear();
            restrictedMessageIds.clear();

            deleteRecursive(getTdlibNoBackupRoot());
            deleteKeystoreKeyAndBlob();
            synchronized (storeDiskLock) {
                File storeFile = getStoreFile();
                if (storeFile.exists()) storeFile.delete();
                File tmpFile = new File(storeFile.getParentFile(), storeFile.getName() + ".tmp");
                if (tmpFile.exists()) tmpFile.delete();
            }
            clearDirectoryContents(getPosterCacheDir(appContext));

            emitStatusChanged();
            emitSynced();

            if (restartQr) {
                startQrLogin();
            }
        }

        // ---------------------------------------------------------------------
        // Flood-Safe Saved Messages History Backfill + Live Updates
        // ---------------------------------------------------------------------

        private void scheduleSyncPass(final boolean isFloodResume) {
            syncExecutor.execute(() -> runSavedMessagesSyncLoop(isFloodResume));
        }

        private void runSavedMessagesSyncLoop(boolean isFloodResume) {
            if (!connected) return;
            long now = System.currentTimeMillis();
            if (now < floodWaitUntil) {
                armFloodWaitTimer(floodWaitUntil - now);
                return;
            }
            if (!syncWorkerActive.compareAndSet(false, true)) {
                return;
            }

            try {
                Client c = tdClient;
                if (c == null) return;

                // Ensure Saved Messages chat ID is resolved before reading history
                if (savedMessagesChatId == 0L) {
                    TdApi.Object meObj = sendBlocking(c, new TdApi.GetMe(), 20_000L);
                    if (meObj instanceof TdApi.User) {
                        TdApi.User me = (TdApi.User) meObj;
                        myUserId = me.id;
                        savedMessagesChatId = me.id;
                        applySelfUserProfile(me);
                    } else {
                        syncState = "error";
                        statusMessage = "Unable to resolve Saved Messages account.";
                        emitStatusChanged();
                        return;
                    }
                }

                TdApi.CreatePrivateChat openSaved = new TdApi.CreatePrivateChat();
                openSaved.userId = myUserId != 0L ? myUserId : savedMessagesChatId;
                openSaved.force = false;
                TdApi.Object chatObj = sendBlocking(c, openSaved, 15_000L);
                if (chatObj instanceof TdApi.Chat) {
                    savedMessagesChatId = ((TdApi.Chat) chatObj).id;
                }

                floodWaitUntil = 0L;
                syncState = "syncing";
                statusMessage = "Syncing Saved Messages…";
                emitStatusChanged();

                final boolean resumingInterruptedBackfill = !backfillComplete && syncCheckpoint > 0L;
                if (!isFloodResume && !resumingInterruptedBackfill) {
                    totalSeen = 0;
                    newCount = 0;
                    resumeCursorMessageId = 0L;
                }

                // Step 1: If an initial backfill was interrupted mid-way, first catch up any brand-new
                // head messages (newer than newestSeenMessageId), then jump straight to syncCheckpoint.
                if (resumingInterruptedBackfill && !isFloodResume && newestSeenMessageId > 0L) {
                    long headCursor = 0L;
                    final long stopAtId = newestSeenMessageId;
                    while (connected && tdClient != null) {
                        PageOutcome headOut = fetchAndProcessSingleHistoryPage(c, headCursor, stopAtId, false);
                        if (headOut.floodTriggered || headOut.errorTriggered) {
                            return;
                        }
                        if (headOut.reachedEnd || headOut.hitStopId) {
                            break;
                        }
                        headCursor = headOut.nextFromMessageId;
                        sleepFloodSafePace();
                    }
                    resumeCursorMessageId = syncCheckpoint;
                } else if (resumeCursorMessageId < 0L) {
                    resumeCursorMessageId = (!backfillComplete && syncCheckpoint > 0L) ? syncCheckpoint : 0L;
                }

                // Step 2: Walk backwards from cursor (newest -> oldest, down to Dec 16 & very first save)
                // until TDLib returns 0 messages. Never stop on messages.length < 100 because TDLib
                // frequently returns smaller slices (e.g. 1 local message) before fetching server history.
                long cursor = resumeCursorMessageId;
                while (connected && tdClient != null) {
                    PageOutcome out = fetchAndProcessSingleHistoryPage(c, cursor, 0L, true);
                    if (out.floodTriggered || out.errorTriggered) {
                        return;
                    }
                    if (out.reachedEnd) {
                        backfillComplete = true;
                        liveUpdatesEnabled = true;
                        resumeCursorMessageId = -1L;
                        lastSyncedAt = System.currentTimeMillis();
                        syncState = "synced";
                        int restricted = restrictedMessageIds.size();
                        statusMessage = restricted > 0
                            ? ("Synced " + recordsByUniqueId.size() + " saved items (" + restricted + " could not save — channel restricts saving)")
                            : ("Synced " + recordsByUniqueId.size() + " saved items");
                        persistStoreToDisk();
                        emitSynced();
                        emitStatusChanged();
                        break;
                    }
                    cursor = out.nextFromMessageId;
                    resumeCursorMessageId = cursor;
                    sleepFloodSafePace();
                }
            } finally {
                syncWorkerActive.set(false);
            }
        }

        private static final class PageOutcome {
            boolean reachedEnd;
            boolean hitStopId;
            boolean floodTriggered;
            boolean errorTriggered;
            long nextFromMessageId;
        }

        @NonNull
        private PageOutcome fetchAndProcessSingleHistoryPage(
                @NonNull Client c,
                long fromMessageId,
                long stopAtOrBelowId,
                boolean updateCheckpoint
        ) {
            PageOutcome outcome = new PageOutcome();

            TdApi.GetChatHistory req = new TdApi.GetChatHistory();
            req.chatId = savedMessagesChatId;
            req.fromMessageId = fromMessageId;
            req.offset = 0;
            req.limit = HISTORY_PAGE_LIMIT;
            req.onlyLocal = false;

            TdApi.Object resp = sendBlocking(c, req, 35_000L);
            if (resp == null) {
                outcome.errorTriggered = true;
                syncState = "error";
                statusMessage = "Saved Messages sync timed out — will resume from checkpoint.";
                persistStoreToDisk();
                emitStatusChanged();
                return outcome;
            }

            if (resp instanceof TdApi.Error) {
                TdApi.Error err = (TdApi.Error) resp;
                int floodSec = parseFloodWaitSeconds(err);
                if (floodSec > 0) {
                    int jitterSec = 1 + secureRandom.nextInt(5); // Exact X seconds + 1–5 s jitter
                    int totalWaitSec = floodSec + jitterSec;
                    floodWaitUntil = System.currentTimeMillis() + (totalWaitSec * 1000L);
                    resumeCursorMessageId = fromMessageId;
                    syncState = "flood_wait";
                    statusMessage = "Telegram asked us to wait " + totalWaitSec + " seconds — resuming automatically";
                    persistStoreToDisk();
                    emitStatusChanged();
                    armFloodWaitTimer(totalWaitSec * 1000L);
                    outcome.floodTriggered = true;
                    return outcome;
                }
                outcome.errorTriggered = true;
                syncState = "error";
                statusMessage = "Telegram sync error: " + (err.message != null ? err.message : ("code " + err.code));
                persistStoreToDisk();
                emitStatusChanged();
                return outcome;
            }

            if (!(resp instanceof TdApi.Messages)) {
                outcome.reachedEnd = true;
                return outcome;
            }

            TdApi.Message[] messages = ((TdApi.Messages) resp).messages;
            if (messages == null || messages.length == 0) {
                outcome.reachedEnd = true;
                return outcome;
            }

            long oldestId = Long.MAX_VALUE;
            List<TdApi.Message> batchToProcess = new ArrayList<>(messages.length);
            for (TdApi.Message m : messages) {
                if (m == null) continue;
                if (fromMessageId != 0L && m.id >= fromMessageId) {
                    continue;
                }
                if (m.id > newestSeenMessageId) {
                    newestSeenMessageId = m.id;
                }
                if (m.id < oldestId) {
                    oldestId = m.id;
                }
                if (stopAtOrBelowId > 0L && m.id <= stopAtOrBelowId) {
                    outcome.hitStopId = true;
                    continue;
                }
                batchToProcess.add(m);
            }

            if (oldestId == Long.MAX_VALUE || (fromMessageId != 0L && oldestId >= fromMessageId)) {
                outcome.reachedEnd = true;
                return outcome;
            }

            totalSeen += batchToProcess.size();
            boolean changed = processMessagesBatch(c, batchToProcess, oldestId);

            if (updateCheckpoint) {
                syncCheckpoint = oldestId;
                resumeCursorMessageId = oldestId;
            }
            lastSyncedAt = System.currentTimeMillis();
            persistStoreToDisk();

            if (changed) {
                emitSynced();
            }
            emitStatusChanged();

            outcome.nextFromMessageId = oldestId;
            return outcome;
        }

        private void armFloodWaitTimer(long delayMs) {
            cancelScheduledFloodResume();
            long safeDelayMs = Math.max(1000L, delayMs);
            floodResumeFuture = syncExecutor.schedule(() -> {
                if (connected && System.currentTimeMillis() >= floodWaitUntil) {
                    runSavedMessagesSyncLoop(true);
                }
            }, safeDelayMs, TimeUnit.MILLISECONDS);
        }

        private void cancelScheduledFloodResume() {
            ScheduledFuture<?> f = floodResumeFuture;
            floodResumeFuture = null;
            if (f != null) {
                try { f.cancel(false); } catch (Exception ignored) {}
            }
        }

        private void sleepFloodSafePace() {
            try {
                Thread.sleep(HISTORY_PAGE_PACE_MS);
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
            }
        }

        // ---------------------------------------------------------------------
        // Message Batch Parsing, Album Pairing (mediaAlbumId), Thumbnail Cache
        // ---------------------------------------------------------------------

        private boolean processMessagesBatch(
                @NonNull Client c,
                @NonNull List<TdApi.Message> messages,
                long pageCheckpointId
        ) {
            if (messages.isEmpty()) return false;
            boolean anyRecordChanged = false;

            // Pass 1: Collect mediaAlbumId photos & shared album captions (never pair by proximity).
            for (TdApi.Message msg : messages) {
                if (msg == null || msg.content == null || msg.mediaAlbumId == 0L) continue;
                AlbumMeta meta = getOrCreateAlbumMeta(msg.mediaAlbumId);

                String rawCap = extractMessageCaptionText(msg.content);
                if (!rawCap.isEmpty() && meta.caption.isEmpty()) {
                    meta.caption = rawCap;
                }

                if (msg.content instanceof TdApi.MessagePhoto) {
                    if (!checkMessageCanBeSaved(c, msg.chatId, msg.id)) {
                        restrictedMessageIds.add(msg.id);
                        continue;
                    }
                    TdApi.MessagePhoto mp = (TdApi.MessagePhoto) msg.content;
                    TdApi.PhotoSize best = chooseBestAlbumPhotoSize(mp.photo);
                    if (best != null && best.photo != null) {
                        File out = new File(getPosterCacheDir(appContext), "album_" + msg.mediaAlbumId + ".jpg");
                        if (downloadTdFileToTarget(best.photo, out, 20_000L)) {
                            int[] dims = measureRealImageDimensions(out, best.width, best.height);
                            meta.posterLocalPath = out.getAbsolutePath();
                            meta.posterWidth = dims[0];
                            meta.posterHeight = dims[1];
                        }
                    }
                }

                // Upgrade any already-synced video record belonging to this exact mediaAlbumId
                if (upgradeExistingAlbumRecords(meta)) {
                    anyRecordChanged = true;
                }
            }

            // Pass 2: Extract video & video-document items and upsert by TdApi.File.remote.uniqueId.
            long now = System.currentTimeMillis();
            for (TdApi.Message msg : messages) {
                if (msg == null || msg.content == null) continue;

                final boolean isVideoMsg = msg.content instanceof TdApi.MessageVideo;
                final boolean isVideoDocMsg = !isVideoMsg
                    && (msg.content instanceof TdApi.MessageDocument)
                    && isVideoDocument(((TdApi.MessageDocument) msg.content).document);

                if (!isVideoMsg && !isVideoDocMsg) {
                    continue;
                }

                if (!checkMessageCanBeSaved(c, msg.chatId, msg.id)) {
                    restrictedMessageIds.add(msg.id);
                    continue;
                }
                restrictedMessageIds.remove(msg.id);

                TdApi.File mediaFile;
                TdApi.Thumbnail thumb;
                TdApi.Minithumbnail miniThumb;
                int durationSec = 0;
                int videoW = 0;
                int videoH = 0;
                String rawFileName;
                String rawMime;
                String rawCaption;
                String mediaKind;

                if (isVideoMsg) {
                    TdApi.MessageVideo mv = (TdApi.MessageVideo) msg.content;
                    TdApi.Video v = mv.video;
                    if (v == null || v.video == null) continue;
                    mediaFile = v.video;
                    thumb = v.thumbnail;
                    miniThumb = v.minithumbnail;
                    durationSec = Math.max(0, v.duration);
                    videoW = Math.max(0, v.width);
                    videoH = Math.max(0, v.height);
                    rawFileName = v.fileName != null ? v.fileName : "";
                    rawMime = v.mimeType != null ? v.mimeType : "video/mp4";
                    rawCaption = (mv.caption != null && mv.caption.text != null) ? mv.caption.text : "";
                    mediaKind = "video";
                } else {
                    TdApi.MessageDocument md = (TdApi.MessageDocument) msg.content;
                    TdApi.Document d = md.document;
                    if (d == null || d.document == null) continue;
                    mediaFile = d.document;
                    thumb = d.thumbnail;
                    miniThumb = d.minithumbnail;
                    rawFileName = d.fileName != null ? d.fileName : "";
                    rawMime = d.mimeType != null ? d.mimeType : "video/x-matroska";
                    rawCaption = (md.caption != null && md.caption.text != null) ? md.caption.text : "";
                    mediaKind = "document";
                }

                String uniqueId = extractPersistentUniqueId(mediaFile, msg.chatId, msg.id);
                long bytes = mediaFile.size > 0L ? mediaFile.size : Math.max(0L, mediaFile.expectedSize);

                AlbumMeta albumMeta = msg.mediaAlbumId != 0L ? albumMetaMap.get(msg.mediaAlbumId) : null;
                if (rawCaption.isEmpty() && albumMeta != null && !albumMeta.caption.isEmpty()) {
                    rawCaption = albumMeta.caption;
                }

                // Display name is strictly the caption's first line verbatim (never auto-renamed).
                String verbatimFirstLine = extractFirstLineVerbatim(rawCaption, rawFileName);

                SavedItemRecord existing = recordsByUniqueId.get(uniqueId);
                String posterPath = "";
                int posterW = 0;
                int posterH = 0;

                if (albumMeta != null && !albumMeta.posterLocalPath.isEmpty() && isNonEmptyFile(albumMeta.posterLocalPath)) {
                    posterPath = albumMeta.posterLocalPath;
                    posterW = albumMeta.posterWidth;
                    posterH = albumMeta.posterHeight;
                } else if (existing != null && !existing.posterLocalPath.isEmpty() && isNonEmptyFile(existing.posterLocalPath)) {
                    posterPath = existing.posterLocalPath;
                    posterW = existing.posterWidth;
                    posterH = existing.posterHeight;
                    if (posterW <= 0 || posterH <= 0) {
                        int[] dims = measureRealImageDimensions(new File(posterPath), 0, 0);
                        posterW = dims[0];
                        posterH = dims[1];
                    }
                } else if (thumb != null && thumb.file != null && isStaticImageThumbnailFormat(thumb.format)) {
                    String ext = extensionForThumbnailFormat(thumb.format);
                    File thumbTarget = new File(getPosterCacheDir(appContext), "thumb_" + sanitizeFileKey(uniqueId) + ext);
                    if (downloadTdFileToTarget(thumb.file, thumbTarget, 15_000L)) {
                        int[] dims = measureRealImageDimensions(thumbTarget, thumb.width, thumb.height);
                        posterPath = thumbTarget.getAbsolutePath();
                        posterW = dims[0];
                        posterH = dims[1];
                    }
                }

                if (posterPath.isEmpty() && miniThumb != null && miniThumb.data != null && miniThumb.data.length > 0) {
                    File miniTarget = new File(getPosterCacheDir(appContext), "mini_" + sanitizeFileKey(uniqueId) + ".jpg");
                    if (writeBytesAtomically(miniTarget, miniThumb.data)) {
                        int[] dims = measureRealImageDimensions(miniTarget, miniThumb.width, miniThumb.height);
                        posterPath = miniTarget.getAbsolutePath();
                        posterW = dims[0];
                        posterH = dims[1];
                    }
                }

                SavedItemRecord rec = existing != null ? existing : new SavedItemRecord();
                rec.tgChatId = msg.chatId;
                rec.tgMessageId = msg.id;
                rec.fileUniqueId = uniqueId;
                rec.fileSize = bytes;
                rec.duration = durationSec;
                rec.width = videoW;
                rec.height = videoH;
                rec.displayName = verbatimFirstLine;
                rec.caption = rawCaption;
                rec.posterLocalPath = posterPath;
                rec.posterWidth = posterW;
                rec.posterHeight = posterH;
                rec.status = (existing != null && existing.status != null && !existing.status.isEmpty())
                    ? existing.status : "synced";
                rec.lastSyncedAt = now;
                rec.syncCheckpoint = pageCheckpointId > 0L ? pageCheckpointId : syncCheckpoint;
                rec.mediaAlbumId = msg.mediaAlbumId;
                rec.mediaType = mediaKind;
                rec.mimeType = rawMime;
                rec.fileName = rawFileName;
                rec.isForwarded = (msg.forwardInfo != null);
                rec.messageDate = msg.date;
                rec.forwardedDate = (msg.forwardInfo != null) ? msg.forwardInfo.date : 0L;

                recordsByUniqueId.put(uniqueId, rec);
                if (existing == null) {
                    newCount++;
                }
                anyRecordChanged = true;
            }

            return anyRecordChanged;
        }

        private void handleLiveNewMessage(@NonNull TdApi.Message msg) {
            Client c = tdClient;
            if (c == null) return;
            if (msg.id > newestSeenMessageId) {
                newestSeenMessageId = msg.id;
            }
            totalSeen++;
            boolean changed = processMessagesBatch(c, Collections.singletonList(msg), syncCheckpoint);
            if (changed) {
                lastSyncedAt = System.currentTimeMillis();
                persistStoreToDisk();
                emitSynced();
                emitStatusChanged();
            }
        }

        private void handleLiveMessageContentChanged(long chatId, long messageId) {
            Client c = tdClient;
            if (c == null) return;
            TdApi.GetMessage getReq = new TdApi.GetMessage();
            getReq.chatId = chatId;
            getReq.messageId = messageId;
            TdApi.Object obj = sendBlocking(c, getReq, 12_000L);
            if (obj instanceof TdApi.Message) {
                boolean changed = processMessagesBatch(c, Collections.singletonList((TdApi.Message) obj), syncCheckpoint);
                if (changed) {
                    lastSyncedAt = System.currentTimeMillis();
                    persistStoreToDisk();
                    emitSynced();
                    emitStatusChanged();
                }
            }
        }

        private void handleLivePermanentDeletion(@NonNull long[] deletedIds) {
            Set<Long> idSet = new HashSet<>();
            for (long id : deletedIds) {
                idSet.add(id);
                restrictedMessageIds.remove(id);
            }
            boolean removed = false;
            for (Map.Entry<String, SavedItemRecord> entry : new ArrayList<>(recordsByUniqueId.entrySet())) {
                SavedItemRecord rec = entry.getValue();
                if (rec != null && idSet.contains(rec.tgMessageId)) {
                    recordsByUniqueId.remove(entry.getKey());
                    removed = true;
                }
            }
            if (removed) {
                lastSyncedAt = System.currentTimeMillis();
                persistStoreToDisk();
                emitSynced();
                emitStatusChanged();
            }
        }

        private boolean upgradeExistingAlbumRecords(@NonNull AlbumMeta meta) {
            if (meta.albumId == 0L) return false;
            boolean updated = false;
            for (SavedItemRecord rec : recordsByUniqueId.values()) {
                if (rec.mediaAlbumId != meta.albumId) continue;
                if (!meta.posterLocalPath.isEmpty()
                        && isNonEmptyFile(meta.posterLocalPath)
                        && !meta.posterLocalPath.equals(rec.posterLocalPath)) {
                    rec.posterLocalPath = meta.posterLocalPath;
                    rec.posterWidth = meta.posterWidth;
                    rec.posterHeight = meta.posterHeight;
                    updated = true;
                }
                if (rec.caption.isEmpty() && !meta.caption.isEmpty()) {
                    rec.caption = meta.caption;
                    rec.displayName = extractFirstLineVerbatim(meta.caption, rec.fileName);
                    updated = true;
                }
            }
            return updated;
        }

        @NonNull
        private AlbumMeta getOrCreateAlbumMeta(long albumId) {
            AlbumMeta existing = albumMetaMap.get(albumId);
            if (existing != null) return existing;
            AlbumMeta created = new AlbumMeta(albumId);
            AlbumMeta prev = albumMetaMap.putIfAbsent(albumId, created);
            return prev != null ? prev : created;
        }

        private boolean checkMessageCanBeSaved(@NonNull Client c, long chatId, long messageId) {
            try {
                TdApi.GetMessageProperties propReq = new TdApi.GetMessageProperties();
                propReq.chatId = chatId;
                propReq.messageId = messageId;
                TdApi.Object res = sendBlocking(c, propReq, 8_000L);
                if (res instanceof TdApi.MessageProperties) {
                    return ((TdApi.MessageProperties) res).canBeSaved;
                }
            } catch (Throwable ignored) {}
            return true;
        }

        // ---------------------------------------------------------------------
        // TDLib Blocking Query & File Download Helpers (Off TDLib Thread Only)
        // ---------------------------------------------------------------------

        @Nullable
        @SuppressWarnings({"rawtypes", "unchecked"})
        private TdApi.Object sendBlocking(@NonNull Client c, @NonNull TdApi.Function query, long timeoutMs) {
            final CountDownLatch latch = new CountDownLatch(1);
            final AtomicReference<TdApi.Object> resultRef = new AtomicReference<>(null);
            try {
                c.send(query, object -> {
                    resultRef.set(object);
                    latch.countDown();
                });
                latch.await(Math.max(500L, timeoutMs), TimeUnit.MILLISECONDS);
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
            } catch (Exception ignored) {}
            return resultRef.get();
        }

        private boolean downloadTdFileToTarget(@Nullable TdApi.File tdFile, @NonNull File targetFile, long timeoutMs) {
            if (tdFile == null) return false;
            if (targetFile.isFile() && targetFile.length() > 0) {
                return true;
            }
            if (tdFile.local != null
                    && tdFile.local.isDownloadingCompleted
                    && tdFile.local.path != null
                    && !tdFile.local.path.isEmpty()) {
                File src = new File(tdFile.local.path);
                if (src.isFile() && src.length() > 0) {
                    return copyFileAtomically(src, targetFile);
                }
            }

            Client c = tdClient;
            if (c == null || tdFile.id <= 0) return false;

            TdApi.DownloadFile dl = new TdApi.DownloadFile();
            dl.fileId = tdFile.id;
            dl.priority = 16;
            dl.offset = 0;
            dl.limit = 0;
            dl.synchronous = true;

            TdApi.Object res = sendBlocking(c, dl, timeoutMs);
            if (res instanceof TdApi.File) {
                TdApi.File completed = (TdApi.File) res;
                if (completed.local != null
                        && completed.local.isDownloadingCompleted
                        && completed.local.path != null
                        && !completed.local.path.isEmpty()) {
                    File src = new File(completed.local.path);
                    if (src.isFile() && src.length() > 0) {
                        return copyFileAtomically(src, targetFile);
                    }
                }
            }
            return false;
        }

        // ---------------------------------------------------------------------
        // JSON Builders & Native -> JS Event Emitters
        // ---------------------------------------------------------------------

        @NonNull
        JSONObject buildStatusJson() {
            JSONObject obj = new JSONObject();
            try {
                obj.put("connected", connected);
                obj.put("username", username != null ? username : "");
                obj.put("displayName", displayName != null ? displayName : "");
                obj.put("photoUrl", photoUrl != null ? photoUrl : "");
                obj.put("savedCount", recordsByUniqueId.size());
                obj.put("lastSyncedAt", Math.max(0L, lastSyncedAt));
                obj.put("syncState", resolveEffectiveSyncState());

                // Auth / QR / 2FA state details
                obj.put("authState", authState != null ? authState : "idle");
                obj.put("qrLink", "wait_qr".equals(authState) ? currentQrLink : "");
                obj.put("requires2fa", "wait_password".equals(authState) || "wait_password_recovery".equals(authState));
                obj.put("passwordHint", passwordHint != null ? passwordHint : "");
                obj.put("hasRecoveryEmail", hasRecoveryEmail);
                obj.put("recoveryEmailPattern", recoveryEmailPattern != null ? recoveryEmailPattern : "");
                obj.put("awaitingRecoveryCode", awaitingRecoveryCode);
                obj.put("couldNotSaveCount", restrictedMessageIds.size());
                obj.put("floodWaitUntil", activeFloodWaitUntil());
                obj.put("statusMessage", statusMessage != null ? statusMessage : "");
            } catch (Exception ignored) {}
            return obj;
        }

        @NonNull
        JSONObject buildSyncStateJson() {
            JSONObject obj = new JSONObject();
            try {
                long activeFlood = activeFloodWaitUntil();
                obj.put("checkpoint", Math.max(0L, syncCheckpoint));
                obj.put("totalSeen", Math.max(0, totalSeen));
                obj.put("newCount", Math.max(0, newCount));
                obj.put("unsortedCount", countUnattachedRecords());
                obj.put("floodWaitUntil", activeFlood);

                // Additional factual sync status fields
                obj.put("couldNotSaveCount", restrictedMessageIds.size());
                obj.put("savedCount", recordsByUniqueId.size());
                obj.put("backfillComplete", backfillComplete);
                obj.put("lastSyncedAt", Math.max(0L, lastSyncedAt));
                obj.put("syncState", resolveEffectiveSyncState());
                obj.put("statusMessage", statusMessage != null ? statusMessage : "");
            } catch (Exception ignored) {}
            return obj;
        }

        @NonNull
        JSONArray buildSavedItemsArrayJson() {
            List<SavedItemRecord> sorted = new ArrayList<>(recordsByUniqueId.values());
            sorted.sort((a, b) -> {
                int byDate = Long.compare(b.messageDate, a.messageDate);
                if (byDate != 0) return byDate;
                return Long.compare(b.tgMessageId, a.tgMessageId);
            });
            JSONArray arr = new JSONArray();
            for (SavedItemRecord rec : sorted) {
                arr.put(rec.toJson());
            }
            return arr;
        }

        @NonNull
        JSONObject buildSyncedPayloadJson() {
            JSONObject payload = new JSONObject();
            try {
                JSONArray items = buildSavedItemsArrayJson();
                payload.put("connected", connected);
                payload.put("items", items);
                payload.put("savedCount", items.length());
                payload.put("lastSyncedAt", Math.max(0L, lastSyncedAt));
                payload.put("syncState", resolveEffectiveSyncState());
                payload.put("checkpoint", Math.max(0L, syncCheckpoint));
                payload.put("totalSeen", Math.max(0, totalSeen));
                payload.put("newCount", Math.max(0, newCount));
                payload.put("unsortedCount", countUnattachedRecords());
                payload.put("couldNotSaveCount", restrictedMessageIds.size());
                payload.put("floodWaitUntil", activeFloodWaitUntil());
            } catch (Exception ignored) {}
            return payload;
        }

        private int countUnattachedRecords() {
            int count = 0;
            for (SavedItemRecord rec : recordsByUniqueId.values()) {
                if (rec != null && !"attached".equalsIgnoreCase(rec.status)) {
                    count++;
                }
            }
            return count;
        }

        private long activeFloodWaitUntil() {
            long until = floodWaitUntil;
            return (until > System.currentTimeMillis()) ? until : 0L;
        }

        @NonNull
        private String resolveEffectiveSyncState() {
            if (activeFloodWaitUntil() > 0L) return "flood_wait";
            if (syncWorkerActive.get()) return "syncing";
            if ("error".equals(syncState)) return "error";
            if (lastSyncedAt > 0L) return "synced";
            return "idle";
        }

        private void emitStatusChanged() {
            Callbacks cb = activeCallbacks;
            if (cb != null) {
                cb.onTelegramStatusChanged(buildStatusJson());
            }
        }

        private void emitQrLink(@NonNull String link) {
            Callbacks cb = activeCallbacks;
            if (cb != null) {
                cb.onTelegramQrLink(link);
            }
        }

        private void emitSynced() {
            Callbacks cb = activeCallbacks;
            if (cb != null) {
                cb.onTelegramSynced(buildSyncedPayloadJson());
            }
        }

        // ---------------------------------------------------------------------
        // Independent Local Store Persistence (Survives TDLib Re-Init)
        // ---------------------------------------------------------------------

        @NonNull
        private File getTdlibNoBackupRoot() {
            return new File(appContext.getNoBackupFilesDir(), TDLIB_ROOT_DIRNAME);
        }

        private boolean hasExistingTdlibDatabase() {
            File dbDir = new File(getTdlibNoBackupRoot(), "db");
            File[] list = dbDir.listFiles();
            return list != null && list.length > 0;
        }

        @NonNull
        private File getStoreFile() {
            return new File(appContext.getNoBackupFilesDir(), STORE_FILENAME);
        }

        private void loadStoreFromDisk() {
            synchronized (storeDiskLock) {
                File f = getStoreFile();
                if (!f.isFile() || f.length() == 0) return;
                try {
                    String raw = readTextFile(f);
                    if (raw.isEmpty()) return;
                    JSONObject root = new JSONObject(raw);
                    sessionEstablished = root.optBoolean("sessionEstablished", false);
                    myUserId = root.optLong("myUserId", 0L);
                    savedMessagesChatId = root.optLong("savedMessagesChatId", myUserId);
                    username = root.optString("username", "");
                    displayName = root.optString("displayName", "");
                    photoUrl = root.optString("photoUrl", "");
                    backfillComplete = root.optBoolean("backfillComplete", false);
                    syncCheckpoint = root.optLong("syncCheckpoint", 0L);
                    newestSeenMessageId = root.optLong("newestSeenMessageId", 0L);
                    lastSyncedAt = root.optLong("lastSyncedAt", 0L);
                    totalSeen = root.optInt("totalSeen", 0);

                    JSONArray restrictedArr = root.optJSONArray("restrictedMessageIds");
                    restrictedMessageIds.clear();
                    if (restrictedArr != null) {
                        for (int i = 0; i < restrictedArr.length(); i++) {
                            long mid = restrictedArr.optLong(i, 0L);
                            if (mid != 0L) restrictedMessageIds.add(mid);
                        }
                    }

                    JSONArray itemsArr = root.optJSONArray("items");
                    recordsByUniqueId.clear();
                    if (itemsArr != null) {
                        for (int i = 0; i < itemsArr.length(); i++) {
                            SavedItemRecord rec = SavedItemRecord.fromJson(itemsArr.optJSONObject(i));
                            if (rec != null) {
                                recordsByUniqueId.put(rec.fileUniqueId, rec);
                            }
                        }
                    }
                    if (lastSyncedAt > 0L) {
                        syncState = "synced";
                    }
                } catch (Exception ignored) {}
            }
        }

        private void persistStoreToDisk() {
            synchronized (storeDiskLock) {
                try {
                    JSONObject root = new JSONObject();
                    root.put("version", 1);
                    root.put("sessionEstablished", sessionEstablished);
                    root.put("myUserId", myUserId);
                    root.put("savedMessagesChatId", savedMessagesChatId);
                    root.put("username", username != null ? username : "");
                    root.put("displayName", displayName != null ? displayName : "");
                    root.put("photoUrl", photoUrl != null ? photoUrl : "");
                    root.put("backfillComplete", backfillComplete);
                    root.put("syncCheckpoint", syncCheckpoint);
                    root.put("newestSeenMessageId", newestSeenMessageId);
                    root.put("lastSyncedAt", lastSyncedAt);
                    root.put("totalSeen", totalSeen);

                    JSONArray restrictedArr = new JSONArray();
                    synchronized (restrictedMessageIds) {
                        for (Long mid : restrictedMessageIds) {
                            if (mid != null && mid != 0L) restrictedArr.put(mid.longValue());
                        }
                    }
                    root.put("restrictedMessageIds", restrictedArr);

                    JSONArray itemsArr = new JSONArray();
                    for (SavedItemRecord rec : recordsByUniqueId.values()) {
                        itemsArr.put(rec.toJson());
                    }
                    root.put("items", itemsArr);

                    writeBytesAtomically(getStoreFile(), root.toString().getBytes(StandardCharsets.UTF_8));
                } catch (Exception ignored) {}
            }
        }

        // ---------------------------------------------------------------------
        // Android Keystore 256-Bit TDLib Database Encryption Key Management
        // ---------------------------------------------------------------------

        @NonNull
        private synchronized byte[] getOrCreateDatabaseEncryptionKey() throws Exception {
            File blobFile = new File(appContext.getNoBackupFilesDir(), KEY_BLOB_FILENAME);
            SecretKey masterKey = getOrCreateKeystoreMasterKey();

            if (blobFile.isFile() && blobFile.length() > 0) {
                try {
                    String encoded = readTextFile(blobFile).trim();
                    String[] parts = encoded.split(":", 2);
                    if (parts.length == 2) {
                        byte[] iv = Base64.decode(parts[0], Base64.NO_WRAP);
                        byte[] cipherBytes = Base64.decode(parts[1], Base64.NO_WRAP);
                        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                        cipher.init(Cipher.DECRYPT_MODE, masterKey, new GCMParameterSpec(GCM_TAG_BITS, iv));
                        byte[] unwrapped = cipher.doFinal(cipherBytes);
                        if (unwrapped != null && unwrapped.length == DB_KEY_BYTES) {
                            return unwrapped;
                        }
                    }
                } catch (Exception e) {
                    // Keystore master key invalidated; clean stale unopenable TDLib DB so fresh init succeeds
                    deleteRecursive(getTdlibNoBackupRoot());
                    blobFile.delete();
                }
            }

            byte[] freshKey = new byte[DB_KEY_BYTES];
            secureRandom.nextBytes(freshKey);

            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, masterKey);
            byte[] iv = cipher.getIV();
            byte[] encrypted = cipher.doFinal(freshKey);

            String payload = Base64.encodeToString(iv, Base64.NO_WRAP)
                + ":"
                + Base64.encodeToString(encrypted, Base64.NO_WRAP);
            if (!writeBytesAtomically(blobFile, payload.getBytes(StandardCharsets.UTF_8))) {
                Arrays.fill(freshKey, (byte) 0);
                throw new IllegalStateException("Failed to persist wrapped TDLib encryption key.");
            }
            return freshKey;
        }

        @NonNull
        private SecretKey getOrCreateKeystoreMasterKey() throws Exception {
            KeyStore ks = KeyStore.getInstance(KEYSTORE_PROVIDER);
            ks.load(null);
            if (ks.containsAlias(KEYSTORE_ALIAS)) {
                KeyStore.Entry entry = ks.getEntry(KEYSTORE_ALIAS, null);
                if (entry instanceof KeyStore.SecretKeyEntry) {
                    return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
                }
            }
            KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER);
            KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
                    KEYSTORE_ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
                )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build();
            kg.init(spec);
            return kg.generateKey();
        }

        private synchronized void deleteKeystoreKeyAndBlob() {
            try {
                File blobFile = new File(appContext.getNoBackupFilesDir(), KEY_BLOB_FILENAME);
                if (blobFile.exists()) blobFile.delete();
            } catch (Exception ignored) {}
            try {
                KeyStore ks = KeyStore.getInstance(KEYSTORE_PROVIDER);
                ks.load(null);
                if (ks.containsAlias(KEYSTORE_ALIAS)) {
                    ks.deleteEntry(KEYSTORE_ALIAS);
                }
            } catch (Exception ignored) {}
        }
    }

    // =========================================================================
    // Pure Utility Helpers (No Auto-Renaming, No Upscaling, Cross-TDLib Safe)
    // =========================================================================

    private static int parseFloodWaitSeconds(@Nullable TdApi.Error err) {
        if (err == null) return 0;
        String msg = err.message != null ? err.message : "";
        Matcher m = PAT_FLOOD_WAIT.matcher(msg);
        if (m.find()) {
            try {
                return Math.max(1, Integer.parseInt(m.group(1)));
            } catch (NumberFormatException ignored) {}
        }
        if (err.code == 429) {
            return 30;
        }
        return 0;
    }

    @NonNull
    private static String extractPersistentUniqueId(@NonNull TdApi.File tdFile, long chatId, long msgId) {
        if (tdFile.remote != null && tdFile.remote.uniqueId != null && !tdFile.remote.uniqueId.trim().isEmpty()) {
            return tdFile.remote.uniqueId.trim();
        }
        return "msg_" + chatId + "_" + msgId;
    }

    /**
     * Extracts the caption's first line verbatim (preserving exact spacing, brackets, quality tags,
     * and punctuation). Never strips or normalizes anything.
     */
    @NonNull
    private static String extractFirstLineVerbatim(@Nullable String caption, @Nullable String fallbackFileName) {
        if (caption != null && !caption.isEmpty()) {
            int start = 0;
            int len = caption.length();
            String firstRawLine = null;
            while (start < len) {
                int nl = caption.indexOf('\n', start);
                int end = (nl >= 0) ? nl : len;
                int cleanEnd = (end > start && caption.charAt(end - 1) == '\r') ? (end - 1) : end;
                String line = caption.substring(start, cleanEnd);
                if (firstRawLine == null) {
                    firstRawLine = line;
                }
                if (!line.trim().isEmpty()) {
                    return line;
                }
                start = end + 1;
            }
            if (firstRawLine != null && !firstRawLine.isEmpty()) {
                return firstRawLine;
            }
        }
        return fallbackFileName != null ? fallbackFileName : "";
    }

    @NonNull
    private static String extractMessageCaptionText(@NonNull TdApi.MessageContent content) {
        if (content instanceof TdApi.MessageVideo) {
            TdApi.FormattedText ft = ((TdApi.MessageVideo) content).caption;
            return (ft != null && ft.text != null) ? ft.text : "";
        }
        if (content instanceof TdApi.MessageDocument) {
            TdApi.FormattedText ft = ((TdApi.MessageDocument) content).caption;
            return (ft != null && ft.text != null) ? ft.text : "";
        }
        if (content instanceof TdApi.MessagePhoto) {
            TdApi.FormattedText ft = ((TdApi.MessagePhoto) content).caption;
            return (ft != null && ft.text != null) ? ft.text : "";
        }
        if (content instanceof TdApi.MessageText) {
            TdApi.FormattedText ft = ((TdApi.MessageText) content).text;
            return (ft != null && ft.text != null) ? ft.text : "";
        }
        return "";
    }

    private static boolean isVideoDocument(@Nullable TdApi.Document doc) {
        if (doc == null) return false;
        String mime = doc.mimeType != null ? doc.mimeType.trim().toLowerCase(Locale.US) : "";
        if (mime.startsWith("video/") || "application/x-matroska".equals(mime)) {
            return true;
        }
        String fn = doc.fileName != null ? doc.fileName.trim().toLowerCase(Locale.US) : "";
        return fn.endsWith(".mkv")
            || fn.endsWith(".mp4")
            || fn.endsWith(".webm")
            || fn.endsWith(".avi")
            || fn.endsWith(".mov")
            || fn.endsWith(".m4v")
            || fn.endsWith(".ts")
            || fn.endsWith(".m2ts")
            || fn.endsWith(".flv")
            || fn.endsWith(".wmv")
            || fn.endsWith(".3gp")
            || fn.endsWith(".ogm")
            || fn.endsWith(".mpg")
            || fn.endsWith(".mpeg");
    }

    @Nullable
    private static TdApi.PhotoSize chooseBestAlbumPhotoSize(@Nullable TdApi.Photo photo) {
        if (photo == null || photo.sizes == null || photo.sizes.length == 0) return null;
        TdApi.PhotoSize bestBounded = null;
        int bestBoundedLongSide = -1;
        TdApi.PhotoSize smallestAboveBound = null;
        int smallestAboveLongSide = Integer.MAX_VALUE;

        for (TdApi.PhotoSize ps : photo.sizes) {
            if (ps == null || ps.photo == null) continue;
            int longSide = Math.max(ps.width, ps.height);
            if (longSide <= PHOTO_MAX_LONGEST_SIDE) {
                if (longSide >= bestBoundedLongSide) {
                    bestBoundedLongSide = longSide;
                    bestBounded = ps;
                }
            } else if (longSide < smallestAboveLongSide) {
                smallestAboveLongSide = longSide;
                smallestAboveBound = ps;
            }
        }
        return bestBounded != null ? bestBounded : smallestAboveBound;
    }

    private static boolean isStaticImageThumbnailFormat(@Nullable TdApi.ThumbnailFormat fmt) {
        if (fmt == null) return false;
        int c = fmt.getConstructor();
        return c == TdApi.ThumbnailFormatJpeg.CONSTRUCTOR
            || c == TdApi.ThumbnailFormatPng.CONSTRUCTOR
            || c == TdApi.ThumbnailFormatWebp.CONSTRUCTOR
            || c == TdApi.ThumbnailFormatGif.CONSTRUCTOR;
    }

    @NonNull
    private static String extensionForThumbnailFormat(@Nullable TdApi.ThumbnailFormat fmt) {
        if (fmt == null) return ".jpg";
        int c = fmt.getConstructor();
        if (c == TdApi.ThumbnailFormatPng.CONSTRUCTOR) return ".png";
        if (c == TdApi.ThumbnailFormatWebp.CONSTRUCTOR) return ".webp";
        if (c == TdApi.ThumbnailFormatGif.CONSTRUCTOR) return ".gif";
        return ".jpg";
    }

    /**
     * Measures the real pixel dimensions of a downloaded thumbnail/photo on disk without decoding
     * pixels into memory and without ever upscaling or re-encoding the image.
     */
    @NonNull
    private static int[] measureRealImageDimensions(@NonNull File file, int fallbackW, int fallbackH) {
        try {
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(file.getAbsolutePath(), opts);
            if (opts.outWidth > 0 && opts.outHeight > 0) {
                return new int[]{opts.outWidth, opts.outHeight};
            }
        } catch (Exception ignored) {}
        return new int[]{Math.max(0, fallbackW), Math.max(0, fallbackH)};
    }

    /**
     * Reads primary username cleanly across both TDLib >= 1.8.7 (TdApi.Usernames) and older schemas.
     */
    @NonNull
    private static String extractUsernameCompat(@NonNull TdApi.User user) {
        try {
            Field usernamesField = user.getClass().getField("usernames");
            Object usernamesObj = usernamesField.get(user);
            if (usernamesObj != null) {
                try {
                    Field editable = usernamesObj.getClass().getField("editableUsername");
                    Object edVal = editable.get(usernamesObj);
                    if (edVal instanceof String && !((String) edVal).trim().isEmpty()) {
                        return ((String) edVal).trim();
                    }
                } catch (NoSuchFieldException ignored) {}
                try {
                    Field active = usernamesObj.getClass().getField("activeUsernames");
                    Object arrVal = active.get(usernamesObj);
                    if (arrVal instanceof String[]) {
                        String[] arr = (String[]) arrVal;
                        if (arr.length > 0 && arr[0] != null && !arr[0].trim().isEmpty()) {
                            return arr[0].trim();
                        }
                    }
                } catch (NoSuchFieldException ignored) {}
            }
        } catch (NoSuchFieldException e) {
            try {
                Field legacyField = user.getClass().getField("username");
                Object val = legacyField.get(user);
                if (val instanceof String) return ((String) val).trim();
            } catch (Exception ignored) {}
        } catch (Exception ignored) {}
        return "";
    }

    @NonNull
    private static String sanitizeFileKey(@NonNull String raw) {
        String s = raw.replaceAll("[^a-zA-Z0-9._-]", "_");
        return s.length() > 72 ? s.substring(0, 72) : s;
    }

    private static boolean isNonEmptyFile(@Nullable String path) {
        if (path == null || path.isEmpty()) return false;
        File f = new File(path);
        return f.isFile() && f.length() > 0;
    }

    private static boolean copyFileAtomically(@NonNull File src, @NonNull File dst) {
        File parent = dst.getParentFile();
        if (parent != null && !parent.exists()) parent.mkdirs();
        File tmp = new File(parent, dst.getName() + ".tmp");
        try (InputStreamHolder in = new InputStreamHolder(src);
             BufferedOutputStream out = new BufferedOutputStream(new FileOutputStream(tmp, false), 32768)) {
            byte[] buf = new byte[32768];
            int r;
            while ((r = in.stream.read(buf)) != -1) {
                out.write(buf, 0, r);
            }
            out.flush();
        } catch (Exception e) {
            if (tmp.exists()) tmp.delete();
            return false;
        }
        if (tmp.length() == 0) {
            tmp.delete();
            return false;
        }
        if (dst.exists()) dst.delete();
        return tmp.renameTo(dst);
    }

    private static final class InputStreamHolder implements AutoCloseable {
        final BufferedInputStream stream;
        InputStreamHolder(@NonNull File f) throws Exception {
            this.stream = new BufferedInputStream(new FileInputStream(f), 32768);
        }
        @Override
        public void close() throws Exception {
            stream.close();
        }
    }

    private static boolean writeBytesAtomically(@NonNull File dst, @NonNull byte[] data) {
        File parent = dst.getParentFile();
        if (parent != null && !parent.exists()) parent.mkdirs();
        File tmp = new File(parent, dst.getName() + ".tmp");
        try (FileOutputStream fos = new FileOutputStream(tmp, false)) {
            fos.write(data);
            fos.flush();
            fos.getFD().sync();
        } catch (Exception e) {
            if (tmp.exists()) tmp.delete();
            return false;
        }
        if (dst.exists()) dst.delete();
        return tmp.renameTo(dst);
    }

    @NonNull
    private static String readTextFile(@NonNull File f) {
        try (FileInputStream fis = new FileInputStream(f);
             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int r;
            while ((r = fis.read(buf)) != -1) {
                bos.write(buf, 0, r);
            }
            return bos.toString(StandardCharsets.UTF_8.name());
        } catch (Exception e) {
            return "";
        }
    }

    private static void clearDirectoryContents(@Nullable File dir) {
        if (dir == null || !dir.isDirectory()) return;
        File[] children = dir.listFiles();
        if (children == null) return;
        for (File child : children) {
            deleteRecursive(child);
        }
    }

    private static void deleteRecursive(@Nullable File target) {
        if (target == null || !target.exists()) return;
        if (target.isDirectory()) {
            File[] children = target.listFiles();
            if (children != null) {
                for (File child : children) {
                    deleteRecursive(child);
                }
            }
        }
        try { target.delete(); } catch (Exception ignored) {}
    }
}
