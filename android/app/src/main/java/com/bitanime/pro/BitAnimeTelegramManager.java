package com.bitanime.pro;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.content.SharedPreferences;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import org.drinkless.tdlib.Client;
import org.drinkless.tdlib.TdApi;
import org.json.JSONArray;
import org.json.JSONObject;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.WriterException;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.BufferedOutputStream;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.io.RandomAccessFile;
import java.io.IOException;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Hashtable;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * TDLib-backed Telegram Saved Messages integration.
 *
 * Telegram API credentials are app identifiers, not a server-side trust boundary.
 * Never place user phone numbers, OTPs, 2FA passwords, or session tokens in logs.
 */
public final class BitAnimeTelegramManager {
    public interface Callbacks {
        void onStatus(JSONObject status);
        void onVideos(JSONObject result);
        void onProgress(JSONObject progress);
        void onDownloadComplete(JSONObject result);
        void onError(String message);
    }

    private static final String PREFS = "bitanime_telegram_secure";
    private static final String PREF_IV = "db_key_iv";
    private static final String PREF_CIPHER = "db_key_cipher";
    private static final String KEY_ALIAS = "BitAnimeTelegramTdlibDbKeyV1";
    private static final int HISTORY_PAGE_SIZE = 100;
    private static final int HISTORY_MAX_MESSAGES = 500;
    private static final int STREAM_BUFFER_SIZE = 64 * 1024;
    private static final long STREAM_CHUNK_BYTES = 1024L * 1024L;

    private final Context appContext;
    private final Callbacks callbacks;
    private final Object fileUpdateLock = new Object();
    private final Map<Integer, TdApi.File> fileCache = new ConcurrentHashMap<>();
    private final Map<Integer, String> activeDownloads = new ConcurrentHashMap<>();
    private final Map<Integer, Long> pendingStreamOffsets = new ConcurrentHashMap<>();
    private final Set<Integer> streamingFiles = ConcurrentHashMap.newKeySet();
    private final Set<Integer> pruningLocalFiles = ConcurrentHashMap.newKeySet();
    private final ExecutorService ioPool = Executors.newCachedThreadPool(r -> {
        Thread t = new Thread(r, "BitAnime-Telegram-IO");
        t.setDaemon(true);
        return t;
    });
    private final AtomicBoolean started = new AtomicBoolean(false);
    private final AtomicBoolean closed = new AtomicBoolean(false);

    private volatile Client client;
    private volatile String authState = "initializing";
    private volatile String statusMessage = "Starting Telegram…";
    private volatile String passwordHint = "";
    // QR login links are short-lived secrets; never persist or log them.
    private volatile String qrCodeDataUri = "";
    private volatile boolean parametersSent = false;
    private volatile long currentUserId = 0L;
    private volatile long savedMessagesChatId = 0L;
    private volatile ServerSocket streamServer;
    private volatile int streamPort = -1;

    public BitAnimeTelegramManager(Context context, Callbacks callbacks) {
        this.appContext = context.getApplicationContext();
        this.callbacks = callbacks;
    }

    public void start() {
        if (!started.compareAndSet(false, true)) return;

        if (BuildConfig.TELEGRAM_API_ID <= 0 || BuildConfig.TELEGRAM_API_HASH == null
                || BuildConfig.TELEGRAM_API_HASH.trim().isEmpty()) {
            setStatus("config_missing", false,
                    "Telegram API credentials are not configured in this build.");
            return;
        }

        try {
            client = Client.create(
                    this::onTdlibObject,
                    throwable -> reportError("TDLib callback error: " + safeMessage(throwable)),
                    throwable -> reportError("TDLib error: " + safeMessage(throwable))
            );
            setStatus("initializing", false, "Connecting to Telegram…");
        } catch (Throwable error) {
            setStatus("unavailable", false, "TDLib could not be loaded: " + safeMessage(error));
        }
    }

    public String getStatusJson() {
        JSONObject out = new JSONObject();
        try {
            boolean ready = "ready".equals(authState);
            out.put("connected", ready);
            out.put("authorized", ready);
            out.put("authState", authState);
            out.put("message", statusMessage);
            out.put("passwordHint", passwordHint);
            out.put("qrCodeDataUri", qrCodeDataUri);
        } catch (Exception ignored) {}
        return out.toString();
    }

    public void setAuthenticationPhoneNumber(String phoneNumber) {
        String value = phoneNumber == null ? "" : phoneNumber.trim();
        if (!value.matches("^\\+[1-9][0-9]{5,14}$")) {
            reportError("Enter a phone number in international format, for example +8801XXXXXXXXX.");
            return;
        }
        send(new TdApi.SetAuthenticationPhoneNumber(value, null), "Phone number submitted.");
    }

    public void requestQrCodeAuthentication() {
        Client c = client;
        if (c == null) {
            reportError("Telegram is not initialized. Wait until Telegram finishes connecting, then retry QR Code.");
            return;
        }
        if (!"phone".equals(authState)) {
            reportError("QR login can only start from a fresh Telegram sign-in screen. Finish or sign out of the current login flow, then retry.");
            return;
        }
        qrCodeDataUri = "";
        setStatus("qr_pending", false, "Preparing a secure Telegram QR code…");
        c.send(new TdApi.RequestQrCodeAuthentication(new long[0]), result -> {
            if (result instanceof TdApi.Error) {
                qrCodeDataUri = "";
                setStatus("phone", false, "QR login could not be started. You can use phone-number login instead.");
                handleTdError((TdApi.Error) result);
            }
        });
    }

    public void checkAuthenticationCode(String code) {
        String value = code == null ? "" : code.trim().replaceAll("\\s+", "");
        if (value.isEmpty() || value.length() > 12) {
            reportError("Enter the Telegram verification code.");
            return;
        }
        send(new TdApi.CheckAuthenticationCode(value), "Verification code submitted.");
    }

    public void checkAuthenticationPassword(String password) {
        String value = password == null ? "" : password;
        if (value.trim().isEmpty()) {
            reportError("Enter your Telegram two-step verification password.");
            return;
        }
        send(new TdApi.CheckAuthenticationPassword(value), "Two-step verification submitted.");
    }

    public void logout() {
        Client c = client;
        if (c == null) {
            setStatus("phone", false, "Not connected.");
            return;
        }
        c.send(new TdApi.LogOut(), result -> {
            if (result instanceof TdApi.Error) {
                handleTdError((TdApi.Error) result);
            } else {
                currentUserId = 0L;
                savedMessagesChatId = 0L;
                setStatus("logging_out", false, "Signing out of Telegram…");
            }
        });
    }

    public void fetchSavedMessagesVideos() {
        if (!"ready".equals(authState)) {
            reportError("Connect Telegram before loading Saved Messages.");
            return;
        }
        ensureSavedMessagesChat(chatId -> {
            if (chatId <= 0L) {
                reportError("Could not open Telegram Saved Messages.");
                return;
            }
            LinkedHashMap<Long, JSONObject> videos = new LinkedHashMap<>();
            loadHistoryPage(chatId, 0L, 0, videos);
        });
    }

    public String getStreamUrl(int fileId) {
        if (fileId <= 0 || !fileCache.containsKey(fileId) || !"ready".equals(authState)) return null;
        try {
            ensureStreamServer();
            // Playback no longer makes an unbounded DownloadFile request. The Range server fetches chunks only.
            streamingFiles.add(fileId);
            return "http://127.0.0.1:" + streamPort + "/video/" + fileId;
        } catch (Exception error) {
            reportError("Could not start Telegram streaming: " + safeMessage(error));
            return null;
        }
    }

    public void releaseStream(int fileId) {
        if (fileId <= 0 || !streamingFiles.remove(fileId)) return;
        pendingStreamOffsets.remove(fileId);
        Client c = client;
        if (c == null || activeDownloads.containsKey(fileId)) return;
        c.send(new TdApi.CancelDownloadFile(fileId, false), cancelResult -> {
            c.send(new TdApi.DeleteFile(fileId), deleteResult -> {
                if (deleteResult instanceof TdApi.Error) return;
                c.send(new TdApi.GetFile(fileId), refreshResult -> {
                    if (refreshResult instanceof TdApi.File) fileCache.put(fileId, (TdApi.File) refreshResult);
                    synchronized (fileUpdateLock) { fileUpdateLock.notifyAll(); }
                });
            });
        });
    }

    public void deleteSavedMessage(long messageId, int fileId) {
        Client c = client;
        if (c == null || !"ready".equals(authState) || messageId <= 0L) {
            reportError("Telegram Saved Messages is not ready. Refresh and try again.");
            return;
        }
        ensureSavedMessagesChat(chatId -> {
            if (chatId <= 0L) {
                reportError("Could not open Telegram Saved Messages.");
                return;
            }
            c.send(new TdApi.DeleteMessages(chatId, new long[]{messageId}, true), result -> {
                if (result instanceof TdApi.Error) {
                    handleTdError((TdApi.Error) result);
                    return;
                }
                if (fileId > 0) {
                    activeDownloads.remove(fileId);
                    streamingFiles.remove(fileId);
                    pendingStreamOffsets.remove(fileId);
                    boolean removedOfflineCopy = deleteOfflineCopy(fileId);
                    if (!removedOfflineCopy) c.send(new TdApi.DeleteFile(fileId), ignored -> {});
                    fileCache.remove(fileId);
                }
                fetchSavedMessagesVideos();
            });
        });
    }

    public boolean deleteOfflineCopy(int fileId) {
        if (fileId <= 0) return false;
        java.io.File file = findOfflineCopy(fileId);
        if (file == null || !file.exists()) return false;
        boolean deleted = file.delete();
        if (deleted) {
            Client c = client;
            if (c != null && !streamingFiles.contains(fileId) && !activeDownloads.containsKey(fileId)) {
                c.send(new TdApi.DeleteFile(fileId), ignored -> {});
            }
        }
        return deleted;
    }

    public int clearOfflineCopies() {
        java.io.File folder = getOfflineFolder();
        java.io.File[] localFiles = folder.listFiles();
        int removed = 0;
        if (localFiles != null) {
            for (java.io.File file : localFiles) {
                if (file.isFile() && file.delete()) removed++;
            }
        }
        Client c = client;
        if (c != null) {
            for (Integer fileId : new ArrayList<>(fileCache.keySet())) {
                if (fileId != null && !activeDownloads.containsKey(fileId) && !streamingFiles.contains(fileId)) {
                    c.send(new TdApi.DeleteFile(fileId), ignored -> {});
                }
            }
        }
        return removed;
    }

    private java.io.File getOfflineFolder() {
        return new java.io.File(appContext.getFilesDir(), "telegram-downloads");
    }

    private java.io.File findOfflineCopy(int fileId) {
        java.io.File folder = getOfflineFolder();
        java.io.File[] matches = folder.listFiles((dir, name) -> name.startsWith(fileId + "-"));
        if (matches == null || matches.length == 0) return null;
        java.util.Arrays.sort(matches, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));
        return matches[0];
    }

    /** Returns only an explicit app-owned offline save, never a TDLib streaming cache file. */
    public java.io.File getOfflineCopyFile(int fileId) {
        if (fileId <= 0) return null;
        java.io.File file = findOfflineCopy(fileId);
        return file != null && file.isFile() && file.length() > 0L ? file : null;
    }

    public void downloadVideo(int fileId, String title) {
        if (fileId <= 0 || !fileCache.containsKey(fileId)) {
            reportError("This Telegram video is no longer available. Refresh the list.");
            return;
        }
        requestDownload(fileId, title == null ? "Telegram video" : title);
    }

    public void shutdown() {
        if (!closed.compareAndSet(false, true)) return;
        ServerSocket server = streamServer;
        for (Integer fileId : new ArrayList<>(streamingFiles)) {
            if (fileId != null) releaseStream(fileId);
        }
        if (server != null) {
            try { server.close(); } catch (Exception ignored) {}
        }
        Client c = client;
        if (c != null) {
            try { c.send(new TdApi.Close(), null); } catch (Exception ignored) {}
        }
        ioPool.shutdownNow();
    }

    private void onTdlibObject(TdApi.Object object) {
        if (object instanceof TdApi.UpdateAuthorizationState) {
            handleAuthorizationState(((TdApi.UpdateAuthorizationState) object).authorizationState);
        } else if (object instanceof TdApi.UpdateFile) {
            handleFileUpdate(((TdApi.UpdateFile) object).file);
        }
    }

    private void handleAuthorizationState(TdApi.AuthorizationState state) {
        if (state == null) return;

        if (state instanceof TdApi.AuthorizationStateWaitTdlibParameters) {
            if (parametersSent) return;
            parametersSent = true;
            try {
                java.io.File base = new java.io.File(appContext.getNoBackupFilesDir(), "telegram-tdlib");
                java.io.File database = new java.io.File(base, "database");
                java.io.File files = new java.io.File(base, "files");
                if (!database.exists() && !database.mkdirs()) throw new IOException("Cannot create TDLib database directory");
                if (!files.exists() && !files.mkdirs()) throw new IOException("Cannot create TDLib files directory");

                byte[] databaseKey = loadOrCreateDatabaseKey();
                TdApi.SetTdlibParameters params = new TdApi.SetTdlibParameters(
                        false,
                        database.getAbsolutePath(),
                        files.getAbsolutePath(),
                        databaseKey,
                        true,
                        true,
                        true,
                        false,
                        BuildConfig.TELEGRAM_API_ID,
                        BuildConfig.TELEGRAM_API_HASH,
                        Locale.getDefault().toLanguageTag(),
                        Build.MODEL == null ? "Android" : Build.MODEL,
                        Build.VERSION.RELEASE == null ? "" : Build.VERSION.RELEASE,
                        BuildConfig.VERSION_NAME
                );
                send(params, "Telegram initialized.");
            } catch (Exception error) {
                setStatus("storage_error", false, "Could not initialize secure Telegram storage: " + safeMessage(error));
            }
        } else if (state instanceof TdApi.AuthorizationStateWaitPhoneNumber) {
            setStatus("phone", false, "Enter your Telegram phone number.");
        } else if (state instanceof TdApi.AuthorizationStateWaitCode) {
            setStatus("code", false, "Enter the verification code sent by Telegram.");
        } else if (state instanceof TdApi.AuthorizationStateWaitOtherDeviceConfirmation) {
            String loginLink = ((TdApi.AuthorizationStateWaitOtherDeviceConfirmation) state).link;
            try {
                qrCodeDataUri = buildQrCodeDataUri(loginLink);
                setStatus("qr", false,
                        "Open Telegram on a device already signed in, then scan this QR code from Settings → Devices → Link Desktop Device.");
            } catch (Exception error) {
                qrCodeDataUri = "";
                setStatus("phone", false,
                        "Telegram provided a QR login code, but this device could not render it. Use phone-number login instead.");
                reportError("Could not render the Telegram QR code: " + safeMessage(error));
            }
        } else if (state instanceof TdApi.AuthorizationStateWaitPassword) {
            passwordHint = ((TdApi.AuthorizationStateWaitPassword) state).passwordHint;
            setStatus("password", false, "Enter your Telegram two-step verification password.");
        } else if (state instanceof TdApi.AuthorizationStateReady) {
            setStatus("ready", true, "Telegram connected. Saved Messages are ready.");
            loadCurrentUserAndChat();
        } else if (state instanceof TdApi.AuthorizationStateLoggingOut) {
            setStatus("logging_out", false, "Signing out of Telegram…");
        } else if (state instanceof TdApi.AuthorizationStateClosing) {
            setStatus("closing", false, "Closing Telegram session…");
        } else if (state instanceof TdApi.AuthorizationStateClosed) {
            client = null;
            parametersSent = false;
            if (!closed.get()) {
                started.set(false);
                setStatus("phone", false, "Telegram is signed out.");
            }
        } else {
            String name = state.getClass().getSimpleName();
            if ("AuthorizationStateWaitEmailAddress".equals(name)
                    || "AuthorizationStateWaitEmailCode".equals(name)) {
                setStatus("unsupported_auth", false,
                        "Telegram requested email verification. This Phase 1 login screen supports phone, code, and 2-step password.");
            } else if ("AuthorizationStateWaitRegistration".equals(name)) {
                setStatus("registration_required", false, "This Telegram account needs registration before it can be used.");
            } else {
                setStatus("waiting", false, "Telegram authorization state: " + name);
            }
        }
    }

    private void loadCurrentUserAndChat() {
        Client c = client;
        if (c == null) return;
        c.send(new TdApi.GetMe(), result -> {
            if (result instanceof TdApi.Error) {
                handleTdError((TdApi.Error) result);
                return;
            }
            if (!(result instanceof TdApi.User)) return;
            currentUserId = ((TdApi.User) result).id;
            ensureSavedMessagesChat(chatId -> {
                if (chatId > 0L) {
                    setStatus("ready", true, "Telegram connected. Saved Messages are ready.");
                }
            });
        });
    }

    private interface ChatIdCallback {
        void onChatId(long chatId);
    }

    private void ensureSavedMessagesChat(ChatIdCallback callback) {
        long existing = savedMessagesChatId;
        if (existing > 0L) {
            callback.onChatId(existing);
            return;
        }
        if (currentUserId <= 0L || client == null) {
            callback.onChatId(0L);
            return;
        }
        client.send(new TdApi.CreatePrivateChat(currentUserId, true), result -> {
            if (result instanceof TdApi.Chat) {
                savedMessagesChatId = ((TdApi.Chat) result).id;
                callback.onChatId(savedMessagesChatId);
            } else {
                if (result instanceof TdApi.Error) handleTdError((TdApi.Error) result);
                callback.onChatId(0L);
            }
        });
    }

    private void loadHistoryPage(long chatId, long fromMessageId, int alreadyRead,
                                 LinkedHashMap<Long, JSONObject> videos) {
        Client c = client;
        if (c == null || closed.get()) return;

        c.send(new TdApi.GetChatHistory(chatId, fromMessageId, 0, HISTORY_PAGE_SIZE, false), result -> {
            if (result instanceof TdApi.Error) {
                handleTdError((TdApi.Error) result);
                deliverVideos(videos);
                return;
            }
            if (!(result instanceof TdApi.Messages)) {
                deliverVideos(videos);
                return;
            }

            TdApi.Message[] messages = ((TdApi.Messages) result).messages;
            if (messages == null || messages.length == 0) {
                deliverVideos(videos);
                return;
            }

            long oldestId = 0L;
            for (TdApi.Message message : messages) {
                if (message == null) continue;
                oldestId = message.id;
                JSONObject video = toVideoJson(message);
                if (video != null) videos.put(message.id, video);
            }

            int nextCount = alreadyRead + messages.length;
            boolean canContinue = messages.length >= HISTORY_PAGE_SIZE
                    && nextCount < HISTORY_MAX_MESSAGES
                    && oldestId > 0L
                    && oldestId != fromMessageId;
            if (canContinue) {
                loadHistoryPage(chatId, oldestId, nextCount, videos);
            } else {
                deliverVideos(videos);
            }
        });
    }

    /**
     * Remove stale TDLib playback chunks left by older builds or interrupted streams.
     * The Telegram message remains in Saved Messages and can be streamed again later.
     * Never prune an active stream, deliberate offline download, or saved offline copy.
     */
    private void pruneUnusedPlaybackCache(TdApi.File file) {
        if (file == null || file.id <= 0 || client == null
                || streamingFiles.contains(file.id)
                || activeDownloads.containsKey(file.id)
                || findOfflineCopy(file.id) != null) return;
        TdApi.LocalFile local = file.local;
        if (local == null || local.isDownloadingActive
                || (local.downloadedSize <= 0L && local.downloadedPrefixSize <= 0L && !local.isDownloadingCompleted)) return;
        if (!pruningLocalFiles.add(file.id)) return;
        Client c = client;
        if (c == null) {
            pruningLocalFiles.remove(file.id);
            return;
        }
        final int fileId = file.id;
        c.send(new TdApi.DeleteFile(fileId), deleteResult -> {
            if (deleteResult instanceof TdApi.Error) {
                pruningLocalFiles.remove(fileId);
                return;
            }
            c.send(new TdApi.GetFile(fileId), refreshResult -> {
                if (refreshResult instanceof TdApi.File) fileCache.put(fileId, (TdApi.File) refreshResult);
                pruningLocalFiles.remove(fileId);
                synchronized (fileUpdateLock) { fileUpdateLock.notifyAll(); }
            });
        });
    }

    private JSONObject toVideoJson(TdApi.Message message) {
        TdApi.File mediaFile = null;
        String fileName = "";
        String mimeType = "video/mp4";
        int duration = 0;
        boolean supportsStreaming = false;
        String caption = "";
        String minithumbnail = "";
        TdApi.Thumbnail thumbnail = null;

        if (message.content instanceof TdApi.MessageVideo) {
            TdApi.Video video = ((TdApi.MessageVideo) message.content).video;
            if (video == null || video.video == null) return null;
            mediaFile = video.video;
            fileName = video.fileName;
            mimeType = video.mimeType;
            duration = video.duration;
            supportsStreaming = video.supportsStreaming;
            thumbnail = video.thumbnail;
            if (video.minithumbnail != null && video.minithumbnail.data != null) {
                minithumbnail = Base64.encodeToString(video.minithumbnail.data, Base64.NO_WRAP);
            }
            if (((TdApi.MessageVideo) message.content).caption != null) {
                caption = ((TdApi.MessageVideo) message.content).caption.text;
            }
        } else if (message.content instanceof TdApi.MessageDocument) {
            TdApi.Document document = ((TdApi.MessageDocument) message.content).document;
            if (document == null || document.document == null) return null;
            String name = document.fileName == null ? "" : document.fileName;
            String mime = document.mimeType == null ? "" : document.mimeType.toLowerCase(Locale.US);
            TdApi.FormattedText documentCaption = ((TdApi.MessageDocument) message.content).caption;
            String captionText = documentCaption == null ? "" : documentCaption.text;
            String lowerName = name.toLowerCase(Locale.US);
            String extensionProbe = lowerName.replaceAll("\\s*[\\[(](?:2160p|1080p|720p|480p|360p|4k|uhd|hd|fhd)[^\\])]*[\\])]", "").trim();
            long documentBytes = Math.max(document.document.size, document.document.expectedSize);
            boolean knownVideoExtension = extensionProbe.matches("(?s).*\\.(mp4|m4v|mkv|webm|mov|avi|3gp|ts)$");
            boolean knownNonVideoExtension = extensionProbe.matches("(?s).*\\.(pdf|jpe?g|png|gif|webp|bmp|svg|mp3|m4a|aac|flac|wav|ogg|opus|srt|ass|ssa|vtt|sub|txt|json|xml|zip|rar|7z|tar|gz|apk|exe|docx?|xlsx?|pptx?)$");
            boolean knownNonVideoMime = mime.startsWith("image/") || mime.startsWith("audio/")
                    || mime.startsWith("text/") || mime.equals("application/pdf")
                    || mime.equals("application/zip") || mime.equals("application/x-zip-compressed")
                    || mime.equals("application/x-rar-compressed")
                    || mime.equals("application/vnd.android.package-archive")
                    || mime.equals("application/msword")
                    || mime.equals("application/vnd.openxmlformats-officedocument.wordprocessingml.document")
                    || mime.equals("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
                    || mime.equals("application/vnd.openxmlformats-officedocument.presentationml.presentation");
            // Telegram "Send as file" may label a real video with a vendor-specific
            // application/* MIME. The episode marker + large-file test below is the
            // fallback, while known non-video MIME/extensions remain excluded.
            boolean genericBinaryMime = mime.isEmpty() || mime.equals("application/octet-stream")
                    || mime.equals("binary/octet-stream") || mime.equals("application/x-download")
                    || (mime.startsWith("application/") && !knownNonVideoMime);
            boolean extensionlessOrBin = !extensionProbe.matches("(?s).*\\.[a-z0-9]{2,5}$") || extensionProbe.endsWith(".bin");
            boolean explicitEpisodeTag =
                    lowerName.matches("(?is).*\\bs\\s*0?\\d{1,2}[\\s._-]*e(?:p\\.?|pisode)?\\s*0?\\d{1,4}\\b.*")
                    || lowerName.matches("(?is).*\\bseason[\\s._-]*0?\\d{1,2}[\\s._-]*(?:episode|ep\\.?|e)\\s*0?\\d{1,4}\\b.*")
                    || captionText.toLowerCase(Locale.US).matches("(?is).*\\bs\\s*0?\\d{1,2}[\\s._-]*e(?:p\\.?|pisode)?\\s*0?\\d{1,4}\\b.*")
                    || captionText.toLowerCase(Locale.US).matches("(?is).*\\bseason[\\s._-]*0?\\d{1,2}[\\s._-]*(?:episode|ep\\.?|e)\\s*0?\\d{1,4}\\b.*");
            // Telegram's "Send as file" path may use a generic binary MIME and no extension.
            // Never treat known non-video extensions as video, even when their title contains an episode code.
            boolean taggedLargeVideo = genericBinaryMime && extensionlessOrBin && !knownNonVideoExtension
                    && explicitEpisodeTag && documentBytes >= 8L * 1024L * 1024L;
            boolean knownVideoMime = mime.startsWith("video/") || mime.equals("application/x-matroska");
            if (knownNonVideoMime || knownNonVideoExtension) {
                return null;
            }
            if (!knownVideoMime && !knownVideoExtension && !taggedLargeVideo) {
                return null;
            }
            mediaFile = document.document;
            fileName = name;
            mimeType = knownVideoMime ? mime : "video/mp4";
            caption = captionText;
            thumbnail = document.thumbnail;
            if (document.minithumbnail != null && document.minithumbnail.data != null) {
                minithumbnail = Base64.encodeToString(document.minithumbnail.data, Base64.NO_WRAP);
            }
        } else {
            return null;
        }

        if (mediaFile == null) return null;
        fileCache.put(mediaFile.id, mediaFile);

        JSONObject out = new JSONObject();
        try {
            out.put("fileId", mediaFile.id);
            out.put("messageId", message.id);
            out.put("chatId", message.chatId);
            out.put("fileName", fileName == null || fileName.trim().isEmpty()
                    ? "Telegram video " + mediaFile.id : fileName);
            out.put("mimeType", mimeType == null ? "video/mp4" : mimeType);
            out.put("duration", duration);
            out.put("size", Math.max(mediaFile.size, mediaFile.expectedSize));
            out.put("supportsStreaming", supportsStreaming);
            out.put("caption", caption == null ? "" : caption);
            out.put("thumbnailFileId", thumbnail != null && thumbnail.file != null ? thumbnail.file.id : 0);
            out.put("thumbnailDataBase64", minithumbnail);
            out.put("messageDate", Math.max(0, message.date));
            java.io.File offlineCopy = findOfflineCopy(mediaFile.id);
            if (offlineCopy == null) pruneUnusedPlaybackCache(mediaFile);
            out.put("offlinePath", offlineCopy != null && offlineCopy.isFile() ? offlineCopy.getAbsolutePath() : "");
            out.put("downloaded", offlineCopy != null && offlineCopy.isFile());
        } catch (Exception ignored) {}
        return out;
    }

    private void deliverVideos(LinkedHashMap<Long, JSONObject> videos) {
        JSONArray array = new JSONArray();
        for (JSONObject item : videos.values()) array.put(item);
        JSONObject result = new JSONObject();
        try {
            result.put("count", array.length());
            result.put("videos", array);
        } catch (Exception ignored) {}
        if (callbacks != null) callbacks.onVideos(result);
    }

    private void send(TdApi.Function<?> function, String successMessage) {
        Client c = client;
        if (c == null) {
            reportError("Telegram is not initialized in this build.");
            return;
        }
        c.send(function, result -> {
            if (result instanceof TdApi.Error) {
                handleTdError((TdApi.Error) result);
            } else {
                if (successMessage != null && !successMessage.isEmpty() && !"ready".equals(authState)) {
                    setStatus(authState, false, successMessage);
                }
            }
        });
    }

    private void handleTdError(TdApi.Error error) {
        if (error == null) return;
        String message = error.message == null ? "Telegram request failed." : error.message;
        if (error.code == 400 && message.toLowerCase(Locale.US).contains("phone")) {
            reportError("Telegram rejected the phone number. Check the international format.");
        } else if (error.code == 401) {
            reportError("Telegram authentication failed. Check the code or two-step password.");
        } else {
            reportError("Telegram (" + error.code + "): " + message);
        }
    }

    private void requestDownload(int fileId, String title) {
        Client c = client;
        if (c == null) {
            reportError("Telegram is not connected.");
            return;
        }
        activeDownloads.put(fileId, title == null ? "Telegram video" : title);
        c.send(new TdApi.DownloadFile(fileId, 32, 0L, 0L, false), result -> {
            if (result instanceof TdApi.Error) {
                activeDownloads.remove(fileId);
                handleTdError((TdApi.Error) result);
            } else if (result instanceof TdApi.File) {
                handleFileUpdate((TdApi.File) result);
            }
        });
    }

    private void handleFileUpdate(TdApi.File file) {
        if (file == null) return;
        fileCache.put(file.id, file);
        if (file.local == null || !file.local.isDownloadingActive) pendingStreamOffsets.remove(file.id);
        synchronized (fileUpdateLock) {
            fileUpdateLock.notifyAll();
        }

        String title = activeDownloads.get(file.id);
        if (title == null) return;

        long total = Math.max(file.size, file.expectedSize);
        long downloaded = file.local == null ? 0L : file.local.downloadedSize;
        boolean complete = file.local != null && file.local.isDownloadingCompleted;
        int percent = total > 0L ? (int) Math.max(0L, Math.min(100L, (downloaded * 100L) / total)) : 0;

        JSONObject progress = new JSONObject();
        try {
            progress.put("fileId", file.id);
            progress.put("title", title);
            progress.put("downloadedBytes", downloaded);
            progress.put("totalBytes", total);
            progress.put("percent", complete ? 100 : percent);
            progress.put("complete", complete);
        } catch (Exception ignored) {}
        if (callbacks != null) callbacks.onProgress(progress);

        if (complete && activeDownloads.remove(file.id) != null) {
            String sourcePath = file.local.path;
            ioPool.execute(() -> copyToOfflineStorage(file.id, title, sourcePath, total));
        }
    }

    private void copyToOfflineStorage(int fileId, String title, String sourcePath, long total) {
        if (sourcePath == null || sourcePath.isEmpty()) {
            reportError("Telegram finished the download but did not return a local file path.");
            return;
        }
        java.io.File source = new java.io.File(sourcePath);
        if (!source.isFile()) {
            reportError("Telegram's downloaded video file is not accessible.");
            return;
        }
        java.io.File folder = new java.io.File(appContext.getFilesDir(), "telegram-downloads");
        if (!folder.exists() && !folder.mkdirs()) {
            reportError("Could not create the offline Telegram downloads folder.");
            return;
        }
        String safe = title == null ? "telegram-video" : title.replaceAll("[^A-Za-z0-9._-]", "_");
        if (safe.length() > 64) safe = safe.substring(0, 64);
        java.io.File target = new java.io.File(folder, fileId + "-" + safe);
        try (FileInputStream in = new FileInputStream(source);
             FileOutputStream out = new FileOutputStream(target)) {
            byte[] buffer = new byte[STREAM_BUFFER_SIZE];
            int count;
            while ((count = in.read(buffer)) != -1) out.write(buffer, 0, count);
            out.getFD().sync();
            JSONObject result = new JSONObject();
            result.put("fileId", fileId);
            result.put("title", title == null ? "Telegram video" : title);
            result.put("path", target.getAbsolutePath());
            result.put("size", target.length());
            result.put("percent", 100);
            if (callbacks != null) callbacks.onDownloadComplete(result);
            // Keep the deliberate offline copy, not a second duplicate TDLib cache file.
            Client c = client;
            if (c != null) {
                c.send(new TdApi.DeleteFile(fileId), ignored -> {
                    c.send(new TdApi.GetFile(fileId), refreshed -> {
                        if (refreshed instanceof TdApi.File) fileCache.put(fileId, (TdApi.File) refreshed);
                    });
                });
            }
        } catch (Exception error) {
            if (target.exists()) target.delete();
            reportError("Could not save the Telegram video offline: " + safeMessage(error));
        }
    }

    private byte[] loadOrCreateDatabaseKey() throws Exception {
        SharedPreferences prefs = appContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String encodedIv = prefs.getString(PREF_IV, null);
        String encodedCipher = prefs.getString(PREF_CIPHER, null);
        SecretKey key = getOrCreateKeystoreKey();

        if (encodedIv != null && encodedCipher != null) {
            try {
                byte[] iv = Base64.decode(encodedIv, Base64.NO_WRAP);
                byte[] ciphertext = Base64.decode(encodedCipher, Base64.NO_WRAP);
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, iv));
                return cipher.doFinal(ciphertext);
            } catch (Exception error) {
                throw new IOException("The saved TDLib database key could not be unlocked. App data may have been restored without its Android Keystore key.", error);
            }
        }

        byte[] databaseKey = new byte[32];
        new SecureRandom().nextBytes(databaseKey);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key);
        byte[] ciphertext = cipher.doFinal(databaseKey);
        boolean saved = prefs.edit()
                .putString(PREF_IV, Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP))
                .putString(PREF_CIPHER, Base64.encodeToString(ciphertext, Base64.NO_WRAP))
                .commit();
        if (!saved) throw new IOException("Could not persist the encrypted TDLib database key.");
        return databaseKey;
    }

    private SecretKey getOrCreateKeystoreKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        java.security.Key existing = keyStore.getKey(KEY_ALIAS, null);
        if (existing instanceof SecretKey) return (SecretKey) existing;

        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        ).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build());
        return generator.generateKey();
    }

    private String buildQrCodeDataUri(String loginLink) throws WriterException {
        if (loginLink == null || !loginLink.startsWith("tg://login")) {
            throw new IllegalArgumentException("Telegram returned an invalid QR login link.");
        }
        Hashtable<EncodeHintType, Object> hints = new Hashtable<>();
        hints.put(EncodeHintType.ERROR_CORRECTION, ErrorCorrectionLevel.M);
        hints.put(EncodeHintType.MARGIN, 4);
        hints.put(EncodeHintType.CHARACTER_SET, "UTF-8");
        BitMatrix matrix = new QRCodeWriter().encode(
                loginLink, BarcodeFormat.QR_CODE, 480, 480, hints);
        int width = matrix.getWidth();
        int height = matrix.getHeight();
        int[] pixels = new int[width * height];
        for (int y = 0; y < height; y++) {
            int offset = y * width;
            for (int x = 0; x < width; x++) {
                pixels[offset + x] = matrix.get(x, y) ? Color.BLACK : Color.WHITE;
            }
        }
        Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        try {
            bitmap.setPixels(pixels, 0, width, 0, 0, width, height);
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            if (!bitmap.compress(Bitmap.CompressFormat.PNG, 100, output)) {
                throw new IllegalStateException("Could not encode the Telegram QR image.");
            }
            return "data:image/png;base64," + Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP);
        } finally {
            bitmap.recycle();
        }
    }

    private void setStatus(String state, boolean connected, String message) {
        authState = state == null ? "unknown" : state;
        statusMessage = message == null ? "" : message;
        if (!"qr".equals(authState)) qrCodeDataUri = "";
        JSONObject status = new JSONObject();
        try {
            status.put("connected", connected);
            status.put("authorized", connected);
            status.put("authState", authState);
            status.put("message", statusMessage);
            status.put("passwordHint", passwordHint);
            status.put("qrCodeDataUri", qrCodeDataUri);
        } catch (Exception ignored) {}
        if (callbacks != null) callbacks.onStatus(status);
    }

    private void reportError(String message) {
        if (callbacks != null) callbacks.onError(message == null ? "Telegram error." : message);
    }

    private static String safeMessage(Throwable error) {
        if (error == null || error.getMessage() == null) return "Unknown error";
        String value = error.getMessage().replace('\n', ' ').replace('\r', ' ');
        return value.length() > 240 ? value.substring(0, 240) : value;
    }

    private void ensureStreamServer() throws IOException {
        if (streamServer != null && !streamServer.isClosed()) return;
        synchronized (this) {
            if (streamServer != null && !streamServer.isClosed()) return;
            ServerSocket socket = new ServerSocket(0, 24, InetAddress.getByName("127.0.0.1"));
            streamServer = socket;
            streamPort = socket.getLocalPort();
            ioPool.execute(() -> {
                while (!closed.get() && !socket.isClosed()) {
                    try {
                        Socket clientSocket = socket.accept();
                        ioPool.execute(() -> handleStreamRequest(clientSocket));
                    } catch (SocketTimeoutException ignored) {
                    } catch (IOException error) {
                        if (!socket.isClosed()) reportError("Telegram local streaming server stopped: " + safeMessage(error));
                        break;
                    }
                }
            });
        }
    }

    private void requestStreamChunk(int fileId, long requestedOffset, long fileSize) {
        Client c = client;
        if (c == null || closed.get() || !streamingFiles.contains(fileId)) return;
        TdApi.File current = fileCache.get(fileId);
        TdApi.LocalFile local = current == null ? null : current.local;
        if (local != null && (local.isDownloadingCompleted || local.isDownloadingActive)) return;

        long offset = Math.max(0L, (requestedOffset / STREAM_CHUNK_BYTES) * STREAM_CHUNK_BYTES);
        if (fileSize > 0L) offset = Math.min(offset, Math.max(0L, fileSize - 1L));
        long limit = fileSize > 0L ? Math.max(1L, Math.min(STREAM_CHUNK_BYTES, fileSize - offset)) : STREAM_CHUNK_BYTES;
        if (pendingStreamOffsets.putIfAbsent(fileId, offset) != null) return;

        c.send(new TdApi.DownloadFile(fileId, 32, offset, limit, false), result -> {
            if (result instanceof TdApi.Error) {
                pendingStreamOffsets.remove(fileId);
                handleTdError((TdApi.Error) result);
            } else if (result instanceof TdApi.File) {
                TdApi.File downloaded = (TdApi.File) result;
                fileCache.put(fileId, downloaded);
                if (downloaded.local == null || !downloaded.local.isDownloadingActive) pendingStreamOffsets.remove(fileId);
                handleFileUpdate(downloaded);
            }
            synchronized (fileUpdateLock) { fileUpdateLock.notifyAll(); }
        });
    }

    private void handleStreamRequest(Socket socket) {
        try (Socket s = socket) {
            s.setSoTimeout(30000);
            BufferedReader reader = new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.US_ASCII));
            String requestLine = reader.readLine();
            if (requestLine == null) return;
            String[] parts = requestLine.split(" ");
            if (parts.length < 2) return;
            String method = parts[0];
            String target = parts[1];
            Map<String, String> headers = new LinkedHashMap<>();
            String line;
            int headerBytes = 0;
            while ((line = reader.readLine()) != null && !line.isEmpty()) {
                headerBytes += line.length();
                if (headerBytes > 12000) return;
                int colon = line.indexOf(':');
                if (colon > 0) headers.put(line.substring(0, colon).trim().toLowerCase(Locale.US),
                        line.substring(colon + 1).trim());
            }
            String[] pathParts = target.split("/");
            int fileId;
            try { fileId = Integer.parseInt(pathParts[pathParts.length - 1]); }
            catch (Exception ignored) { writeHttpError(s, 404, "Not Found"); return; }
            TdApi.File initial = fileCache.get(fileId);
            if (initial == null) { writeHttpError(s, 404, "Not Found"); return; }
            long size = Math.max(initial.size, initial.expectedSize);
            if (size <= 0L) { writeHttpError(s, 503, "File size is not available"); return; }

            long start = 0L, end = size - 1L;
            boolean partial = false;
            String range = headers.get("range");
            if (range != null && range.startsWith("bytes=")) {
                try {
                    String spec = range.substring(6).split(",", 2)[0].trim();
                    String[] bounds = spec.split("-", 2);
                    if (bounds.length == 2 && bounds[0].trim().isEmpty()) {
                        long suffix = Long.parseLong(bounds[1].trim());
                        start = Math.max(0L, size - Math.max(1L, suffix));
                    } else {
                        start = Long.parseLong(bounds[0].trim());
                        if (bounds.length > 1 && !bounds[1].trim().isEmpty()) end = Math.min(size - 1L, Long.parseLong(bounds[1].trim()));
                    }
                    if (start < 0L || start >= size || end < start) { writeHttpError(s, 416, "Range Not Satisfiable"); return; }
                    partial = true;
                } catch (Exception error) { writeHttpError(s, 416, "Range Not Satisfiable"); return; }
            }

            long contentLength = end - start + 1L;
            BufferedOutputStream output = new BufferedOutputStream(s.getOutputStream(), STREAM_BUFFER_SIZE);
            StringBuilder response = new StringBuilder();
            response.append(partial ? "HTTP/1.1 206 Partial Content\r\n" : "HTTP/1.1 200 OK\r\n");
            response.append("Content-Type: video/mp4\r\nAccept-Ranges: bytes\r\n");
            response.append("Content-Length: ").append(contentLength).append("\r\n");
            if (partial) response.append("Content-Range: bytes ").append(start).append("-").append(end).append("/").append(size).append("\r\n");
            response.append("Cache-Control: no-store\r\nConnection: close\r\n\r\n");
            output.write(response.toString().getBytes(StandardCharsets.US_ASCII));
            output.flush();
            if ("HEAD".equalsIgnoreCase(method) || !"GET".equalsIgnoreCase(method)) return;

            long position = start;
            byte[] buffer = new byte[STREAM_BUFFER_SIZE];
            long waitUntil = System.currentTimeMillis() + 180000L;
            while (position <= end && !closed.get() && streamingFiles.contains(fileId)) {
                TdApi.File latest = fileCache.get(fileId);
                TdApi.LocalFile local = latest == null ? null : latest.local;
                long availableStart = 0L, availableEnd = 0L;
                boolean complete = local != null && local.isDownloadingCompleted;
                boolean active = local != null && local.isDownloadingActive;
                if (local != null && local.path != null && !local.path.isEmpty()) {
                    availableStart = complete ? 0L : Math.max(0L, local.downloadOffset);
                    availableEnd = complete ? size : Math.max(availableStart, availableStart + Math.max(0L, local.downloadedPrefixSize));
                    if (position >= availableStart && position < availableEnd) {
                        int wanted = (int) Math.min(buffer.length, Math.min(end - position + 1L, availableEnd - position));
                        int read;
                        try (RandomAccessFile random = new RandomAccessFile(local.path, "r")) {
                            random.seek(position);
                            read = random.read(buffer, 0, wanted);
                        }
                        if (read > 0) {
                            output.write(buffer, 0, read); output.flush();
                            position += read; waitUntil = System.currentTimeMillis() + 180000L;
                            continue;
                        }
                    }
                }
                if (!active && !complete) requestStreamChunk(fileId, position, size);
                if (System.currentTimeMillis() > waitUntil) break;
                synchronized (fileUpdateLock) {
                    try { fileUpdateLock.wait(300L); }
                    catch (InterruptedException interrupted) { Thread.currentThread().interrupt(); break; }
                }
            }
        } catch (Exception ignored) {
            // Range seeks and player disconnects are normal.
        }
    }

    private static void writeHttpError(Socket socket, int code, String message) {
        try {
            String body = message == null ? "Error" : message;
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            BufferedOutputStream output = new BufferedOutputStream(socket.getOutputStream());
            String header = "HTTP/1.1 " + code + " " + body + "\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: "
                    + bytes.length + "\r\nConnection: close\r\n\r\n";
            output.write(header.getBytes(StandardCharsets.US_ASCII));
            output.write(bytes);
            output.flush();
        } catch (Exception ignored) {}
    }
}
