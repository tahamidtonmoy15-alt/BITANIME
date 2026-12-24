package com.bitanime.pro;

import android.accounts.Account;
import android.app.Activity;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Build;
import android.os.Process;
import android.os.StatFs;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import com.google.android.gms.auth.GoogleAuthUtil;
import com.google.android.gms.auth.UserRecoverableAuthException;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import com.google.android.gms.tasks.Task;
import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.util.concurrent.atomic.AtomicReference;
import java.util.concurrent.CountDownLatch;
import java.io.RandomAccessFile;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URL;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Private Google Drive Cloud Manager for BitAnime Pro (v151.1).
 * - Restricted scope: https://www.googleapis.com/auth/drive.file (never makes files public)
 * - Auto-organizes uploads into: <rootFolder> / <Anime Title> / Season NN
 * - Bulk upload up to 100 local videos using 8 MiB resumable chunks (original quality preserved)
 * - Duplicate detection within app-managed cloud library
 * - Private 127.0.0.1 loopback authenticated streaming proxy so BOTH Media3 ExoPlayer (HW)
 *   AND LibVLC (SW / HW+ for 10-bit HEVC, MKV, AC3, ASS subs) stream private Drive files
 *   with automatic HTTP 206 Range seeking and 401 OAuth token refresh.
 * - Separate optional offline download copy (cloud original remains untouched)
 */
public class BitAnimeDriveManager {

    public static final int REQ_DRIVE_SIGN_IN = 41074;
    public static final int REQ_DRIVE_PICK_UPLOAD = 41075;
    public static final int REQ_DRIVE_AUTH_RECOVER = 41076;

    private static final String SCOPE_DRIVE_FILE = "https://www.googleapis.com/auth/drive.file";
    private static final String OAUTH_SCOPE_STR = "oauth2:" + SCOPE_DRIVE_FILE;
    private static final String DRIVE_API_FILES = "https://www.googleapis.com/drive/v3/files";
    private static final String DRIVE_UPLOAD_FILES = "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,mimeType,parents,appProperties,createdTime";
    private static final int CHUNK_SIZE_BYTES = 2 * 1024 * 1024; // 8 MiB resumable chunks
    private static final int MAX_BATCH_FILES = 100;

    public interface Callbacks {
        void onDriveStatusChanged(@NonNull JSONObject status);
        void onDriveSynced(@NonNull JSONObject payload);
        void onDriveUploadProgress(@NonNull JSONObject progress);
        void onDriveError(@NonNull String message);
        void onDriveStreamReady(@NonNull String streamUrl, @NonNull String title, long resumeMs, @NonNull Map<String, String> headers);
        void onDriveDownloadProgress(@NonNull JSONObject progress);
        void onDriveOfflineCopySaved(@NonNull JSONObject offlineRecord);
        void onDriveFileDeleted(@NonNull JSONObject result);
        void onDriveStorageQuota(@NonNull JSONObject quota);
        void onDriveUserSyncRestored(@NonNull JSONObject syncPayload);
    }

    private static final String PREFS_UPLOAD_QUEUE = "bitanime_upload_queue_v1518";
    private static final String KEY_QUEUE_JSON = "queue_tasks_json";
    private static final Object QUEUE_LOCK = new Object();
    private static final ExecutorService BG_UPLOAD_POOL = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(() -> { try { Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND); } catch (Exception ignored) {} r.run(); }, "BitAnime-BG-Upload");
        return t;
    });
    private static final AtomicBoolean BG_WORKER_ACTIVE = new AtomicBoolean(false);
    private static final AtomicBoolean BG_CANCEL_ALL = new AtomicBoolean(false);
    private static volatile BitAnimeDriveManager activeUiInstance = null;

    private final Activity activity;
    private final Context appContext;
    private final Callbacks callbacks;
    private final ExecutorService ioPool = Executors.newSingleThreadExecutor();
    private final ExecutorService proxyPool = Executors.newCachedThreadPool();
    private final ExecutorService streamPrepPool = Executors.newCachedThreadPool();
    private final ExecutorService downloadPool = Executors.newFixedThreadPool(3);
    private final ExecutorService chunkDlPool = Executors.newFixedThreadPool(12);
    private final AtomicLong playRequestSeq = new AtomicLong(0L);
    private final AtomicBoolean cancelUploadFlag = new AtomicBoolean(false);
    private final Set<String> cancelledDownloadIds = Collections.newSetFromMap(new ConcurrentHashMap<>());
    private final AtomicBoolean proxyRunning = new AtomicBoolean(false);
    private final String proxySecret = UUID.randomUUID().toString().replace("-", "");
    private final Map<String, String> fileMimeCache = new ConcurrentHashMap<>();
    private final Map<String, String> fileNameCache = new ConcurrentHashMap<>();
    private final Map<String, Long> fileSizeCache = new ConcurrentHashMap<>();

    private volatile ServerSocket proxyServer = null;
    private volatile int proxyPort = -1;
    private volatile GoogleSignInClient signInClient;
    private volatile String currentRootFolder = "BITANIME CLOUD";
    private volatile String cachedAccessToken = "";
    private volatile String cachedPhotoUrl = "";
    private volatile String cachedDisplayName = "";
    private volatile long cachedTokenAtMs = 0L;

    private static final Pattern PAT_SXPXEX = Pattern.compile("^(.*?)\\bS(\\d{1,2})[\\s._-]*(?:Part|Cour|P)[\\s._-]*(\\d{1,2})[\\s._-]*E(?:p\\.?|pisode)?[\\s._-]*(\\d{1,4})\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern PAT_SXEX = Pattern.compile("^(.*?)\\bS(\\d{1,2})[\\s._-]*E(?:p\\.?|pisode)?[\\s._-]*(\\d{1,4})\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern PAT_SEASON_PART_EP = Pattern.compile("^(.*?)\\bSeason[\\s._-]*(\\d{1,2})[\\s._\\-\\u2013\\u2014|]*(?:Part|Cour)[\\s._-]*(\\d{1,2})[\\s._\\-\\u2013\\u2014|]*(?:Episode|Ep\\.?|E)[\\s._-]*(\\d{1,4})\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern PAT_SEASON_EP = Pattern.compile("^(.*?)\\bSeason[\\s._-]*(\\d{1,2})[\\s._\\-\\u2013\\u2014|]*(?:Episode|Ep\\.?|E)[\\s._-]*(\\d{1,4})\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern PAT_ORD_SEASON_EP = Pattern.compile("^(.*?)\\b(\\d{1,2})(?:st|nd|rd|th)[\\s._-]+Season[\\s._\\-\\u2013\\u2014|]*(?:Episode|Ep\\.?|E)?[\\s._-]*(\\d{1,4})\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern PAT_EP_ONLY = Pattern.compile("^(.*?)\\b(?:Episode|Ep\\.?|E)[\\s._-]*(\\d{1,4})\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern PAT_DASH_NUM = Pattern.compile("^(.*?)\\s*[-\\u2013\\u2014]\\s*(\\d{1,4})(?:\\b|$)");
    private static final Pattern PAT_TRAILING_PART = Pattern.compile("^(.*?)\\b(?:Part|Cour)[\\s._-]*(\\d{1,2})\\s*$", Pattern.CASE_INSENSITIVE);
    private static final Pattern PAT_TRAILING_SEASON = Pattern.compile("^(.*?)\\b(?:Season[\\s._-]*(\\d{1,2})|(\\d{1,2})(?:st|nd|rd|th)[\\s._-]+Season|S(\\d{1,2}))\\s*$", Pattern.CASE_INSENSITIVE);
    private static final Pattern PAT_MOVIE_TAG = Pattern.compile("\\b(?:Movie|Film|Theatrical|Mugen\\s+Train|Infinity\\s+Castle|Reze\\s+Arc|Code\\s+White|Episode\\s+Nagi|Dumpster\\s+Battle|Ordinal\\s+Scale|Sacred\\s+Kingdom|Legend\\s+of\\s+Crimson|Dawn\\s+of\\s+the\\s+Deep\\s+Soul|Sword\\s+of\\s+the\\s+Wizard\\s+King|The\\s+Last)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern PAT_SPECIAL_TAG = Pattern.compile("\\b(?:OVA|OAD|Special|Final\\s+Chapters)\\b", Pattern.CASE_INSENSITIVE);

    public static class ParsedEpisode {
        public final String animeTitle;
        public final int seasonNum;
        public final int partNum;
        public final int epNum;
        public final boolean isMovie;
        public final boolean isSpecial;
        public final String seasonHint;
        public final String seasonTag;
        public final String epTag;
        public final String dedupKey;
        public final String fileName;

        ParsedEpisode(String animeTitle, int seasonNum, int partNum, int epNum, boolean isMovie, boolean isSpecial, String seasonHint, String fileName) {
            this.animeTitle = animeTitle;
            this.seasonNum = Math.max(1, seasonNum);
            this.partNum = Math.max(0, partNum);
            this.epNum = Math.max(1, epNum);
            this.isMovie = isMovie;
            this.isSpecial = isSpecial;
            this.seasonHint = seasonHint != null ? seasonHint.trim() : "";
            if (this.isMovie) {
                this.seasonTag = "Movie";
                this.epTag = this.epNum > 1 ? String.format(Locale.US, "Movie E%02d", this.epNum) : "Movie";
                this.dedupKey = normalizeKey(animeTitle) + "__movie_" + normalizeKey(this.seasonHint) + "_e" + this.epNum;
            } else if (this.partNum > 0) {
                this.seasonTag = String.format(Locale.US, "Season %02d Part %d", this.seasonNum, this.partNum);
                this.epTag = String.format(Locale.US, "S%02dP%dE%02d", this.seasonNum, this.partNum, this.epNum);
                this.dedupKey = normalizeKey(animeTitle) + "__s" + this.seasonNum + "_p" + this.partNum + "_e" + this.epNum;
            } else {
                this.seasonTag = String.format(Locale.US, "Season %02d", this.seasonNum);
                this.epTag = String.format(Locale.US, "S%02dE%02d", this.seasonNum, this.epNum);
                this.dedupKey = normalizeKey(animeTitle) + "__s" + this.seasonNum + "_e" + this.epNum;
            }
            this.fileName = fileName;
        }
    }

    public BitAnimeDriveManager(@NonNull Activity activity, @NonNull Callbacks callbacks) {
        this.activity = activity;
        this.appContext = activity.getApplicationContext();
        this.callbacks = callbacks;
        activeUiInstance = this;
        initSignInClient();
        normalizeInterruptedTasksOnBoot(this.appContext);
        refreshSignInSilentlyIfAvailable();
    }

    private void initSignInClient() {
        try {
            GoogleSignInOptions gso = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestEmail()
                .requestScopes(new Scope(SCOPE_DRIVE_FILE))
                .build();
            signInClient = GoogleSignIn.getClient(activity, gso);
        } catch (Exception ignored) {}
    }

    @Nullable
    private GoogleSignInAccount getSignedInAccount() {
        try {
            GoogleSignInAccount acc = GoogleSignIn.getLastSignedInAccount(appContext);
            if (acc != null && GoogleSignIn.hasPermissions(acc, new Scope(SCOPE_DRIVE_FILE))) {
                return acc;
            }
            return acc;
        } catch (Exception e) {
            return null;
        }
    }

    public String getStatusJson() {
        JSONObject obj = new JSONObject();
        try {
            GoogleSignInAccount acc = getSignedInAccount();
            boolean hasScope = acc != null && GoogleSignIn.hasPermissions(acc, new Scope(SCOPE_DRIVE_FILE));
            obj.put("connected", acc != null && hasScope);
            obj.put("accountEmail", acc != null && acc.getEmail() != null ? acc.getEmail() : "");
            String dn = (acc != null && acc.getDisplayName() != null) ? acc.getDisplayName().trim() : "";
            if (dn.isEmpty() && cachedDisplayName != null && !cachedDisplayName.isEmpty()) dn = cachedDisplayName;
            String pu = (acc != null && acc.getPhotoUrl() != null) ? acc.getPhotoUrl().toString() : "";
            if (pu.isEmpty() && cachedPhotoUrl != null && !cachedPhotoUrl.isEmpty()) pu = cachedPhotoUrl;
            obj.put("displayName", dn);
            obj.put("photoUrl", pu);
            obj.put("rootFolder", currentRootFolder);
            obj.put("scope", "drive.file");
        } catch (Exception ignored) {}
        return obj.toString();
    }

    private volatile long lastResumeRefreshMs = 0L;
    public void onHostActivityResumed() {
        long now = System.currentTimeMillis();
        if (now - lastResumeRefreshMs < 60000L) return;
        lastResumeRefreshMs = now;
        refreshSignInSilentlyIfAvailable();
    }

    private void refreshSignInSilentlyIfAvailable() {
        try {
            GoogleSignInAccount existing = GoogleSignIn.getLastSignedInAccount(appContext);
            if (existing != null && GoogleSignIn.hasPermissions(existing, new Scope(SCOPE_DRIVE_FILE))) {
                notifyCurrentStatus();
                return;
            }
            if (signInClient == null) initSignInClient();
            if (signInClient == null) return;
            signInClient.silentSignIn().addOnCompleteListener(task -> {
                try {
                    if (task != null && task.isSuccessful() && task.getResult() != null) {
                        notifyCurrentStatus();
                    }
                } catch (Exception ignored) {}
            });
        } catch (Exception ignored) {}
    }

    public void notifyCurrentStatus() {
        try {
            callbacks.onDriveStatusChanged(new JSONObject(getStatusJson()));
        } catch (Exception ignored) {}
    }

    public void connectDrive() {
        activity.runOnUiThread(() -> {
            try {
                GoogleSignInAccount acc = getSignedInAccount();
                if (acc != null && GoogleSignIn.hasPermissions(acc, new Scope(SCOPE_DRIVE_FILE))) {
                    notifyCurrentStatus();
                    getStorageQuotaAsync();
                    syncLibraryAsync(currentRootFolder);
                    return;
                }
                if (signInClient == null) initSignInClient();
                if (signInClient != null) {
                    Intent signInIntent = signInClient.getSignInIntent();
                    activity.startActivityForResult(signInIntent, REQ_DRIVE_SIGN_IN);
                } else {
                    callbacks.onDriveError("Google Sign-In client unavailable on this device.");
                }
            } catch (Exception e) {
                callbacks.onDriveError("Drive sign-in failed: " + safeMsg(e));
            }
        });
    }

    public void disconnectDrive() {
        cachedAccessToken = "";
        cachedTokenAtMs = 0L;
        activity.runOnUiThread(() -> {
            try {
                if (signInClient != null) {
                    signInClient.signOut().addOnCompleteListener(t -> notifyCurrentStatus());
                } else {
                    notifyCurrentStatus();
                }
            } catch (Exception e) {
                notifyCurrentStatus();
            }
        });
    }

    public void pickVideosForUpload(@Nullable String rootFolderName) {
        if (rootFolderName != null && !rootFolderName.trim().isEmpty()) {
            currentRootFolder = rootFolderName.trim();
        }
        GoogleSignInAccount acc = getSignedInAccount();
        if (acc == null || !GoogleSignIn.hasPermissions(acc, new Scope(SCOPE_DRIVE_FILE))) {
            callbacks.onDriveError("Please tap Connect Drive first.");
            connectDrive();
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("video/*");
                intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                    "video/*", "video/mp4", "video/x-matroska", "video/webm", "application/x-matroska"
                });
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                activity.startActivityForResult(intent, REQ_DRIVE_PICK_UPLOAD);
            } catch (Exception e) {
                callbacks.onDriveError("Could not open video picker: " + safeMsg(e));
            }
        });
    }

    public void cancelUpload() {
        cancelAllBackgroundUploads();
    }

    public boolean handleActivityResult(int requestCode, int resultCode, @Nullable Intent data) {
        if (requestCode == REQ_DRIVE_SIGN_IN) {
            try {
                Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(data);
                GoogleSignInAccount acc = task.getResult(ApiException.class);
                if (acc != null) {
                    cachedAccessToken = "";
                    notifyCurrentStatus();
                    getStorageQuotaAsync();
                    syncLibraryAsync(currentRootFolder);
                } else {
                    callbacks.onDriveError("Google Drive sign-in returned no account.");
                }
            } catch (ApiException e) {
                callbacks.onDriveError("Google Sign-In failed (code " + e.getStatusCode() + "). Verify APK signing SHA-1 matches OAuth client.");
            } catch (Exception e) {
                callbacks.onDriveError("Google Sign-In cancelled or failed: " + safeMsg(e));
            }
            return true;
        }
        if (requestCode == REQ_DRIVE_AUTH_RECOVER) {
            if (resultCode == Activity.RESULT_OK) {
                cachedAccessToken = "";
                notifyCurrentStatus();
                syncLibraryAsync(currentRootFolder);
            } else {
                callbacks.onDriveError("Drive permission consent was cancelled.");
            }
            return true;
        }
        if (requestCode == REQ_DRIVE_PICK_UPLOAD) {
            if (resultCode == Activity.RESULT_OK && data != null) {
                List<Uri> uris = new ArrayList<>();
                ClipData clip = data.getClipData();
                if (clip != null) {
                    int count = Math.min(clip.getItemCount(), MAX_BATCH_FILES);
                    for (int i = 0; i < count; i++) {
                        Uri u = clip.getItemAt(i).getUri();
                        if (u != null) uris.add(u);
                    }
                } else if (data.getData() != null) {
                    uris.add(data.getData());
                }
                if (!uris.isEmpty()) {
                    uploadSelectedVideosAsync(uris, currentRootFolder);
                }
            }
            return true;
        }
        return false;
    }

    @NonNull
    private synchronized String getFreshAccessToken(boolean forceRefresh) throws Exception {
        long now = System.currentTimeMillis();
        if (!forceRefresh && !cachedAccessToken.isEmpty() && (now - cachedTokenAtMs) < 40L * 60L * 1000L) {
            return cachedAccessToken;
        }
        GoogleSignInAccount acc = getSignedInAccount();
        if (acc == null || acc.getAccount() == null) {
            throw new IllegalStateException("Google Drive is not connected. Tap Connect Drive.");
        }
        Account androidAcc = acc.getAccount();
        if (forceRefresh && !cachedAccessToken.isEmpty()) {
            try {
                GoogleAuthUtil.clearToken(activity.getApplicationContext(), cachedAccessToken);
            } catch (Exception ignored) {}
            cachedAccessToken = "";
        }
        try {
            String token = GoogleAuthUtil.getToken(activity.getApplicationContext(), androidAcc, OAUTH_SCOPE_STR);
            if (token == null || token.trim().isEmpty()) {
                throw new IllegalStateException("Empty OAuth token received.");
            }
            cachedAccessToken = token.trim();
            cachedTokenAtMs = System.currentTimeMillis();
            return cachedAccessToken;
        } catch (UserRecoverableAuthException recoverEx) {
            Intent recoverIntent = recoverEx.getIntent();
            if (recoverIntent != null) {
                activity.runOnUiThread(() -> {
                    try {
                        activity.startActivityForResult(recoverIntent, REQ_DRIVE_AUTH_RECOVER);
                    } catch (Exception ignored) {}
                });
            }
            throw new IllegalStateException("Additional Google Drive consent required. Please approve the prompt.");
        }
    }

    public void syncLibraryAsync(@Nullable String rootFolderName) {
        if (rootFolderName != null && !rootFolderName.trim().isEmpty()) {
            currentRootFolder = rootFolderName.trim();
        }
        ioPool.execute(() -> {
            try {
                GoogleSignInAccount acc = getSignedInAccount();
                if (acc == null || !GoogleSignIn.hasPermissions(acc, new Scope(SCOPE_DRIVE_FILE))) {
                    callbacks.onDriveError("Google Drive is not connected. Tap Connect Drive.");
                    return;
                }
                String token = getFreshAccessToken(false);
                if (token == null || token.trim().isEmpty()) {
                    callbacks.onDriveError("Drive authorization token expired. Please reconnect.");
                    return;
                }
                JSONArray episodes = fetchManagedEpisodes(token, false);
                JSONObject payload = new JSONObject();
                payload.put("connected", true);
                payload.put("accountEmail", acc.getEmail() != null ? acc.getEmail() : "");
                String dn = acc.getDisplayName() != null ? acc.getDisplayName().trim() : "";
                if (dn.isEmpty() && cachedDisplayName != null) dn = cachedDisplayName;
                String pu = acc.getPhotoUrl() != null ? acc.getPhotoUrl().toString() : "";
                if (pu.isEmpty() && cachedPhotoUrl != null) pu = cachedPhotoUrl;
                payload.put("displayName", dn);
                payload.put("photoUrl", pu);
                payload.put("rootFolder", currentRootFolder);
                payload.put("episodes", episodes);
                callbacks.onDriveSynced(payload);
            } catch (Throwable e) {
                callbacks.onDriveError("Drive sync failed: " + safeMsg(e));
            }
        });
    }

    private JSONArray fetchManagedEpisodes(@NonNull String token, boolean retried) throws Exception {
        String q = "trashed = false and mimeType != 'application/vnd.google-apps.folder' and (mimeType contains 'video/' or name contains '.mkv' or name contains '.mp4' or name contains '.webm' or name contains '.mov' or name contains '.avi' or name contains '.m4v' or appProperties has { key='bitanimeManaged' and value='1' })";
        String fields = "nextPageToken,files(id,name,size,mimeType,parents,appProperties,createdTime)";
        JSONArray all = new JSONArray();
        String pageToken = null;
        int pages = 0;

        do {
            StringBuilder urlSb = new StringBuilder(DRIVE_API_FILES)
                .append("?spaces=drive&pageSize=100&orderBy=createdTime%20desc")
                .append("&q=").append(URLEncoder.encode(q, "UTF-8"))
                .append("&fields=").append(URLEncoder.encode(fields, "UTF-8"));
            if (pageToken != null && !pageToken.isEmpty()) {
                urlSb.append("&pageToken=").append(URLEncoder.encode(pageToken, "UTF-8"));
            }

            HttpURLConnection conn = (HttpURLConnection) new URL(urlSb.toString()).openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(20000);
            conn.setRequestProperty("Authorization", "Bearer " + token);
            conn.setRequestProperty("Accept", "application/json");
            int code = conn.getResponseCode();
            if (code == 401 && !retried) {
                conn.disconnect();
                String refreshed = getFreshAccessToken(true);
                return fetchManagedEpisodes(refreshed, true);
            }
            String body = readStreamText(code >= 200 && code < 300 ? conn.getInputStream() : conn.getErrorStream());
            conn.disconnect();
            if (code < 200 || code >= 300) {
                throw new Exception("Drive API HTTP " + code + ": " + body);
            }
            JSONObject resp = new JSONObject(body);
            JSONArray files = resp.optJSONArray("files");
            if (files != null) {
                for (int i = 0; i < files.length(); i++) {
                    JSONObject f = files.optJSONObject(i);
                    if (f == null) continue;
                    String fid = f.optString("id", "");
                    String fname = f.optString("name", "");
                    String fmime = f.optString("mimeType", "video/mp4");
                    if (fid.isEmpty() || fname.isEmpty()) continue;
                    String fLow = fname.toLowerCase(Locale.US).trim();
                    String mLow = fmime.toLowerCase(Locale.US).trim();
                    boolean hasVideoExt = fLow.endsWith(".mp4") || fLow.endsWith(".mkv") || fLow.endsWith(".webm") || fLow.endsWith(".mov") || fLow.endsWith(".avi") || fLow.endsWith(".m4v") || fLow.endsWith(".ts") || fLow.endsWith(".flv") || fLow.endsWith(".3gp");
                    boolean hasVideoMime = mLow.startsWith("video/");
                    if (!hasVideoExt && !hasVideoMime) continue;
                    if (fLow.endsWith(".json") || fLow.endsWith(".txt") || fLow.endsWith(".srt") || fLow.endsWith(".vtt") || fLow.endsWith(".ass") || fLow.endsWith(".jpg") || fLow.endsWith(".jpeg") || fLow.endsWith(".png") || fLow.endsWith(".webp") || fLow.endsWith(".gif") || fLow.endsWith(".mp3") || fLow.endsWith(".m4a") || fLow.endsWith(".pdf") || fLow.endsWith(".zip") || fLow.endsWith(".apk") || fLow.contains("bitanime_user_sync")) continue;
                    if (fLow.matches("^(vid|img|pxl|dsc|screen.?recording|whatsapp|camera|capcut|inshot|youcut|lv_0|trim|clip)[-_ ]?\\d+.*") || fLow.matches("^\\d{8}[-_]\\d{6}.*")) continue;

                    long fsize = parseLongSafe(f.optString("size", "0"), 0L);
                    fileNameCache.put(fid, fname);
                    fileMimeCache.put(fid, resolveVideoMime(fname, fmime));
                    if (fsize > 0L) fileSizeCache.put(fid, fsize);

                    JSONObject props = f.optJSONObject("appProperties");
                    ParsedEpisode parsed = parseFilename(fname);
                    String propTitle = (props != null) ? props.optString("animeTitle", "").trim() : "";
                    int sNum = props != null ? parseIntSafe(props.optString("seasonNum", ""), parsed.seasonNum) : parsed.seasonNum;
                    int eNum = props != null ? parseIntSafe(props.optString("epNum", ""), parsed.epNum) : parsed.epNum;
                    String animeTitle = !propTitle.isEmpty() ? propTitle : parsed.animeTitle;
                    // Auto-repair legacy Drive uploads where "Season N" / "S0N" was stuck inside animeTitle
                    Matcher tsFix = PAT_TRAILING_SEASON.matcher(animeTitle);
                    if (tsFix.find()) {
                        String stripped = cleanParsedTitle(tsFix.group(1));
                        int extractedSeason = parseIntSafe(
                            tsFix.group(2) != null ? tsFix.group(2) : (tsFix.group(3) != null ? tsFix.group(3) : tsFix.group(4)),
                            0
                        );
                        if (!stripped.isEmpty()) {
                            animeTitle = stripped;
                            if (extractedSeason > 0 && sNum <= 1) {
                                sNum = extractedSeason;
                            }
                        }
                    } else if (parsed.seasonNum > 1 && sNum <= 1 && !parsed.animeTitle.isEmpty()) {
                        animeTitle = parsed.animeTitle;
                        sNum = parsed.seasonNum;
                        eNum = parsed.epNum;
                    }
                    int pNum = parsed.partNum;
                    boolean isMov = parsed.isMovie;
                    boolean isSpec = parsed.isSpecial;
                    String sHint = parsed.seasonHint;
                    if (isMov) {
                        animeTitle = parsed.animeTitle;
                    } else if (pNum > 0) {
                        animeTitle = parsed.animeTitle;
                        sNum = parsed.seasonNum;
                        eNum = parsed.epNum;
                    }
                    String sTag = isMov
                        ? "Movie"
                        : (pNum > 0
                            ? String.format(Locale.US, "Season %02d Part %d", Math.max(1, sNum), pNum)
                            : String.format(Locale.US, "Season %02d", Math.max(1, sNum)));
                    String eTag = isMov
                        ? (eNum > 1 ? String.format(Locale.US, "Movie E%02d", eNum) : "Movie")
                        : (pNum > 0
                            ? String.format(Locale.US, "S%02dP%dE%02d", Math.max(1, sNum), pNum, Math.max(1, eNum))
                            : String.format(Locale.US, "S%02dE%02d", Math.max(1, sNum), Math.max(1, eNum)));
                    String dKey = isMov
                        ? (normalizeKey(animeTitle) + "__movie_" + normalizeKey(sHint) + "_e" + Math.max(1, eNum))
                        : (pNum > 0
                            ? (normalizeKey(animeTitle) + "__s" + Math.max(1, sNum) + "_p" + pNum + "_e" + Math.max(1, eNum))
                            : (normalizeKey(animeTitle) + "__s" + Math.max(1, sNum) + "_e" + Math.max(1, eNum)));

                    JSONObject epObj = new JSONObject();
                    epObj.put("id", fid);
                    epObj.put("driveFileId", fid);
                    epObj.put("name", fname);
                    epObj.put("fileName", fname);
                    epObj.put("size", parseLongSafe(f.optString("size", "0"), 0L));
                    epObj.put("mimeType", fmime);
                    epObj.put("animeTitle", animeTitle);
                    epObj.put("seasonNum", Math.max(1, sNum));
                    epObj.put("partNum", pNum);
                    epObj.put("epNum", Math.max(1, eNum));
                    epObj.put("isMovie", isMov);
                    epObj.put("isSpecial", isSpec);
                    epObj.put("seasonHint", sHint);
                    epObj.put("sTag", sTag);
                    epObj.put("epTag", eTag);
                    epObj.put("dedupKey", dKey);
                    epObj.put("uploadedAt", System.currentTimeMillis());
                    all.put(epObj);
                }
            }
            pageToken = resp.optString("nextPageToken", "");
            pages++;
        } while (!pageToken.isEmpty() && pages < 10);

        return all;
    }

    public static void resumePersistedQueueFromService(@NonNull Context ctx) {
        startBackgroundQueueWorker(ctx.getApplicationContext());
    }

    public String getUploadQueueStateJson() {
        return readQueueSnapshotJson(appContext);
    }

    public boolean retryOrResumeUploads(@Nullable String taskId) {
        synchronized (QUEUE_LOCK) {
            JSONArray arr = loadQueueArrayLocked(appContext);
            boolean changed = false;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject t = arr.optJSONObject(i);
                if (t == null) continue;
                String id = t.optString("taskId", "");
                String st = t.optString("status", "");
                boolean targetAll = (taskId == null || taskId.trim().isEmpty());
                if ((targetAll && ("failed".equals(st) || "paused".equals(st) || "cancelled".equals(st))) || (!targetAll && taskId.trim().equals(id))) {
                    try { t.put("status", "queued"); t.put("errorMessage", ""); t.put("updatedAt", System.currentTimeMillis()); changed = true; } catch (Exception ignored) {}
                }
            }
            if (changed) saveQueueArrayLocked(appContext, arr);
        }
        BG_CANCEL_ALL.set(false);
        cancelUploadFlag.set(false);
        BitAnimeUploadService.startOrUpdate(appContext, "Resuming Cloud Upload", "Preparing resumable upload…", 0, true);
        startBackgroundQueueWorker(appContext);
        broadcastQueueSnapshot(appContext, "sync", "Resuming upload queue…");
        return true;
    }

    public boolean clearCompletedOrFailedUploads(boolean includeFailed) {
        synchronized (QUEUE_LOCK) {
            JSONArray arr = loadQueueArrayLocked(appContext);
            JSONArray next = new JSONArray();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject t = arr.optJSONObject(i);
                if (t == null) continue;
                String st = t.optString("status", "");
                if ("completed".equals(st) || "duplicate".equals(st) || (includeFailed && ("failed".equals(st) || "cancelled".equals(st)))) continue;
                next.put(t);
            }
            saveQueueArrayLocked(appContext, next);
        }
        broadcastQueueSnapshot(appContext, "sync", "Cleared finished upload items.");
        return true;
    }

    public void cancelAllBackgroundUploads() {
        BG_CANCEL_ALL.set(true);
        cancelUploadFlag.set(true);
        synchronized (QUEUE_LOCK) {
            JSONArray arr = loadQueueArrayLocked(appContext);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject t = arr.optJSONObject(i);
                if (t == null) continue;
                String st = t.optString("status", "");
                if ("queued".equals(st) || "uploading".equals(st)) {
                    try {
                        t.put("status", "paused");
                        t.put("errorMessage", "Paused by user — tap Resume to continue from saved offset.");
                        t.put("updatedAt", System.currentTimeMillis());
                    } catch (Exception ignored) {}
                }
            }
            saveQueueArrayLocked(appContext, arr);
        }
        BitAnimeUploadService.stopServiceSafe(appContext);
        broadcastQueueSnapshot(appContext, "cancelled", "Upload paused. Tap Resume anytime to continue.");
    }

    private static void normalizeInterruptedTasksOnBoot(@NonNull Context ctx) {
        if (BG_WORKER_ACTIVE.get()) return;
        boolean hasResumable = false;
        synchronized (QUEUE_LOCK) {
            JSONArray arr = loadQueueArrayLocked(ctx);
            boolean dirty = false;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject t = arr.optJSONObject(i);
                if (t == null) continue;
                String st = t.optString("status", "");
                if ("uploading".equals(st) || "queued".equals(st)) {
                    try {
                        t.put("status", "paused");
                        long up = t.optLong("uploadedBytes", 0L);
                        long tot = t.optLong("totalBytes", 0L);
                        t.put("errorMessage", up > 0 ? ("Interrupted at " + formatBytesStatic(up) + (tot > 0 ? " / " + formatBytesStatic(tot) : "") + " — tap Resume.") : "Interrupted — tap Resume to upload.");
                        t.put("updatedAt", System.currentTimeMillis());
                        dirty = true;
                        hasResumable = true;
                    } catch (Exception ignored) {}
                } else if ("failed".equals(st) || "paused".equals(st)) {
                    hasResumable = true;
                }
            }
            if (dirty) saveQueueArrayLocked(ctx, arr);
        }
        if (hasResumable) broadcastQueueSnapshot(ctx, "restored", "Restored previous upload queue state.");
    }

    private static String getFreshAccessTokenBg(@NonNull Context ctx, boolean forceRefresh, @Nullable String oldToken) throws Exception {
        GoogleSignInAccount acc = GoogleSignIn.getLastSignedInAccount(ctx.getApplicationContext());
        if (acc == null || acc.getAccount() == null) throw new IllegalStateException("Google Drive is not connected. Open BitAnime and tap Connect Drive.");
        if (forceRefresh && oldToken != null && !oldToken.isEmpty()) {
            try { GoogleAuthUtil.clearToken(ctx.getApplicationContext(), oldToken); } catch (Exception ignored) {}
        }
        String tok = GoogleAuthUtil.getToken(ctx.getApplicationContext(), acc.getAccount(), OAUTH_SCOPE_STR);
        if (tok == null || tok.trim().isEmpty()) throw new IllegalStateException("Empty OAuth token.");
        return tok.trim();
    }

    private void uploadSelectedVideosAsync(@NonNull List<Uri> uris, @NonNull String rootFolderName) {
        BG_CANCEL_ALL.set(false);
        cancelUploadFlag.set(false);
        if (isWifiOnlyMode() && !isConnectedOnWifi()) {
            callbacks.onDriveError("Wi-Fi Only mode is ON in Settings — connect to Wi-Fi to upload.");
            return;
        }
        final Context ctx = this.appContext;
        final String folderName = (rootFolderName != null && !rootFolderName.trim().isEmpty()) ? rootFolderName.trim() : "BITANIME CLOUD";

        BG_UPLOAD_POOL.execute(() -> {
            synchronized (QUEUE_LOCK) {
                JSONArray arr = loadQueueArrayLocked(ctx);
                JSONArray cleaned = new JSONArray();
                long cutoff = System.currentTimeMillis() - 10L * 60L * 1000L;
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject old = arr.optJSONObject(i);
                    if (old == null) continue;
                    String st = old.optString("status", "");
                    if (("completed".equals(st) || "duplicate".equals(st)) && old.optLong("updatedAt", 0L) < cutoff) continue;
                    cleaned.put(old);
                }
                for (int idx = 0; idx < uris.size(); idx++) {
                    Uri uri = uris.get(idx);
                    if (uri == null) continue;
                    try { ctx.getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (Exception ignored) {}
                    String fileName = queryDisplayNameBg(ctx, uri, "Episode_" + (idx + 1) + ".mp4");
                    long fileSize = queryFileSizeBg(ctx, uri);
                    String mimeType = resolveVideoMime(fileName, ctx.getContentResolver().getType(uri));
                    ParsedEpisode ep = parseFilename(fileName);
                    try {
                        JSONObject task = new JSONObject();
                        task.put("taskId", "up_" + System.currentTimeMillis() + "_" + idx + "_" + UUID.randomUUID().toString().substring(0, 6));
                        task.put("uriString", uri.toString());
                        task.put("fileName", fileName);
                        task.put("mimeType", mimeType);
                        task.put("animeTitle", ep.animeTitle);
                        task.put("seasonNum", ep.seasonNum);
                        task.put("partNum", ep.partNum);
                        task.put("epNum", ep.epNum);
                        task.put("sTag", ep.seasonTag);
                        task.put("epTag", ep.epTag);
                        task.put("dedupKey", ep.dedupKey);
                        task.put("rootFolderName", folderName);
                        task.put("totalBytes", Math.max(0L, fileSize));
                        task.put("uploadedBytes", 0L);
                        task.put("percent", 0);
                        task.put("speedBps", 0L);
                        task.put("etaSeconds", -1L);
                        task.put("resumableSessionUri", "");
                        task.put("status", "queued");
                        task.put("errorMessage", "");
                        task.put("retryCount", 0);
                        task.put("updatedAt", System.currentTimeMillis());
                        cleaned.put(task);
                    } catch (Exception ignored) {}
                }
                saveQueueArrayLocked(ctx, cleaned);
            }
            BitAnimeUploadService.startOrUpdate(ctx, "BitAnime Cloud Upload", "Starting background upload…", 0, true);
            broadcastQueueSnapshot(ctx, "queued", "Queued " + uris.size() + " video(s) for background upload…");
            startBackgroundQueueWorker(ctx);
        });
    }

    private static void startBackgroundQueueWorker(@NonNull Context ctx) {
        if (!BG_WORKER_ACTIVE.compareAndSet(false, true)) return;
        BG_UPLOAD_POOL.execute(() -> {
            String token = "";
            Map<String, String> folderCache = new HashMap<>();
            Set<String> existingDedupKeys = new HashSet<>();
            boolean initializedDrive = false;
            int completedInSession = 0;
            try {
                while (!BG_CANCEL_ALL.get()) {
                    JSONObject nextTask = null;
                    int activeBatchTotal = 0, activeBatchDone = 0;
                    synchronized (QUEUE_LOCK) {
                        JSONArray arr = loadQueueArrayLocked(ctx);
                        for (int i = 0; i < arr.length(); i++) {
                            JSONObject it = arr.optJSONObject(i);
                            if (it == null) continue;
                            String st = it.optString("status", "");
                            if (!"paused".equals(st) && !"failed".equals(st) && !"cancelled".equals(st)) {
                                activeBatchTotal++;
                                if ("completed".equals(st) || "duplicate".equals(st)) activeBatchDone++;
                            }
                            if (nextTask == null && "queued".equals(st)) nextTask = it;
                        }
                    }
                    if (nextTask == null) break;

                    String taskId = nextTask.optString("taskId", "");
                    String uriStr = nextTask.optString("uriString", "");
                    String fileName = nextTask.optString("fileName", "Episode.mp4");
                    String mimeType = nextTask.optString("mimeType", "video/mp4");
                    String animeTitle = nextTask.optString("animeTitle", "Anime");
                    int seasonNum = Math.max(1, nextTask.optInt("seasonNum", 1));
                    int partNum = Math.max(0, nextTask.optInt("partNum", 0));
                    int epNum = Math.max(1, nextTask.optInt("epNum", 1));
                    String sTag = nextTask.optString("sTag", "Season 01");
                    String epTag = nextTask.optString("epTag", "S01E01");
                    String dedupKey = nextTask.optString("dedupKey", "");
                    String rootFolderName = nextTask.optString("rootFolderName", "BITANIME CLOUD");
                    long knownSize = nextTask.optLong("totalBytes", 0L);

                    updateTaskFields(ctx, taskId, obj -> { obj.put("status", "uploading"); obj.put("errorMessage", ""); obj.put("updatedAt", System.currentTimeMillis()); });
                    broadcastQueueSnapshot(ctx, "uploading", "Preparing " + animeTitle + " " + epTag + "…");

                    try {
                        token = getFreshAccessTokenBg(ctx, false, token);
                        if (!initializedDrive) {
                            JSONArray existing = fetchManagedEpisodesBg(token);
                            for (int i = 0; i < existing.length(); i++) {
                                JSONObject it = existing.optJSONObject(i);
                                if (it != null) existingDedupKeys.add(it.optString("dedupKey", ""));
                            }
                            initializedDrive = true;
                        }
                        if (!dedupKey.isEmpty() && existingDedupKeys.contains(dedupKey)) {
                            updateTaskFields(ctx, taskId, obj -> { obj.put("status", "duplicate"); obj.put("percent", 100); obj.put("speedBps", 0L); obj.put("etaSeconds", 0L); obj.put("updatedAt", System.currentTimeMillis()); });
                            broadcastQueueSnapshot(ctx, "duplicate", "Duplicate skipped: " + animeTitle + " " + epTag);
                            continue;
                        }

                        String rootKey = "R:" + rootFolderName;
                        String rootFolderId = folderCache.get(rootKey);
                        if (rootFolderId == null) { rootFolderId = findOrCreateFolderBg(token, rootFolderName, null); folderCache.put(rootKey, rootFolderId); }
                        String animeKey = rootKey + "/A:" + animeTitle.toLowerCase(Locale.US);
                        String animeFolderId = folderCache.get(animeKey);
                        if (animeFolderId == null) { animeFolderId = findOrCreateFolderBg(token, animeTitle, rootFolderId); folderCache.put(animeKey, animeFolderId); }
                        String seasonKey = animeKey + "/" + sTag;
                        String seasonFolderId = folderCache.get(seasonKey);
                        if (seasonFolderId == null) { seasonFolderId = findOrCreateFolderBg(token, sTag, animeFolderId); folderCache.put(seasonKey, seasonFolderId); }

                        ParsedEpisode epObj = new ParsedEpisode(animeTitle, seasonNum, partNum, epNum, "Movie".equalsIgnoreCase(sTag), false, fileName, fileName);
                        boolean ok = false;
                        Exception lastEx = null;
                        for (int attempt = 0; attempt < 3 && !BG_CANCEL_ALL.get(); attempt++) {
                            try {
                                if (attempt > 0) { token = getFreshAccessTokenBg(ctx, attempt >= 2, token); Thread.sleep(1500L * attempt); }
                                ok = resumableUploadTaskBg(ctx, token, taskId, Uri.parse(uriStr), fileName, mimeType, knownSize, seasonFolderId, epObj, activeBatchDone + 1, Math.max(1, activeBatchTotal));
                                if (ok) break;
                            } catch (Exception tryEx) {
                                lastEx = tryEx;
                                String msg = safeMsg(tryEx);
                                if (msg.contains("not connected") || msg.contains("permission") || msg.contains("Cannot read")) break;
                            }
                        }

                        if (ok) {
                            if (!dedupKey.isEmpty()) existingDedupKeys.add(dedupKey);
                            completedInSession++;
                            updateTaskFields(ctx, taskId, obj -> {
                                obj.put("status", "completed"); obj.put("percent", 100);
                                obj.put("uploadedBytes", Math.max(obj.optLong("totalBytes", 0L), obj.optLong("uploadedBytes", 0L)));
                                obj.put("speedBps", 0L); obj.put("etaSeconds", 0L); obj.put("resumableSessionUri", ""); obj.put("errorMessage", "");
                                obj.put("updatedAt", System.currentTimeMillis());
                            });
                            broadcastQueueSnapshot(ctx, "item_done", "Uploaded: " + animeTitle + " " + epTag + " ✓");
                        } else if (BG_CANCEL_ALL.get()) {
                            break;
                        } else {
                            String errReason = lastEx != null ? safeMsg(lastEx) : "Network interruption during upload";
                            updateTaskFields(ctx, taskId, obj -> {
                                obj.put("status", "failed"); obj.put("speedBps", 0L); obj.put("etaSeconds", -1L);
                                obj.put("retryCount", obj.optInt("retryCount", 0) + 1);
                                obj.put("errorMessage", "Upload failed: " + errReason + " — tap Retry to resume.");
                                obj.put("updatedAt", System.currentTimeMillis());
                            });
                            broadcastQueueSnapshot(ctx, "item_error", "Failed: " + fileName + " (" + errReason + ")");
                        }
                    } catch (Exception fatalEx) {
                        String errReason = safeMsg(fatalEx);
                        updateTaskFields(ctx, taskId, obj -> {
                            obj.put("status", "failed"); obj.put("speedBps", 0L); obj.put("etaSeconds", -1L);
                            obj.put("errorMessage", "Upload error: " + errReason + " — tap Retry to resume.");
                            obj.put("updatedAt", System.currentTimeMillis());
                        });
                        broadcastQueueSnapshot(ctx, "item_error", "Error: " + fileName + " — " + errReason);
                    }
                }
            } finally {
                BG_WORKER_ACTIVE.set(false);
                BitAnimeUploadService.stopServiceSafe(ctx);
                broadcastQueueSnapshot(ctx, BG_CANCEL_ALL.get() ? "cancelled" : "complete", BG_CANCEL_ALL.get() ? "Upload paused." : "Background upload queue finished.");
                BitAnimeDriveManager inst = activeUiInstance;
                if (inst != null && completedInSession > 0) inst.syncLibraryAsync(inst.currentRootFolder);
            }
        });
    }

    private static boolean resumableUploadTaskBg(@NonNull Context ctx, @NonNull String token, @NonNull String taskId, @NonNull Uri uri, @NonNull String fileName, @NonNull String mimeType, long knownSize, @NonNull String parentFolderId, @NonNull ParsedEpisode ep, int itemIndex, int itemTotal) throws Exception {
        String uploadUri = "";
        long offset = 0L;
        synchronized (QUEUE_LOCK) {
            JSONArray arr = loadQueueArrayLocked(ctx);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject it = arr.optJSONObject(i);
                if (it != null && taskId.equals(it.optString("taskId", ""))) {
                    uploadUri = it.optString("resumableSessionUri", "");
                    offset = Math.max(0L, it.optLong("uploadedBytes", 0L));
                    break;
                }
            }
        }
        if (!uploadUri.isEmpty()) {
            long srvOff = queryResumableServerOffsetBg(uploadUri, knownSize);
            if (srvOff >= 0L) offset = srvOff;
            else { uploadUri = ""; offset = 0L; }
        }
        if (uploadUri.isEmpty()) {
            JSONObject meta = new JSONObject();
            meta.put("name", fileName);
            meta.put("parents", new JSONArray(Collections.singletonList(parentFolderId)));
            JSONObject props = new JSONObject();
            props.put("bitanimeManaged", "1"); props.put("animeTitle", ep.animeTitle);
            props.put("seasonNum", String.valueOf(ep.seasonNum)); props.put("partNum", String.valueOf(ep.partNum));
            props.put("epNum", String.valueOf(ep.epNum)); props.put("dedupKey", ep.dedupKey);
            meta.put("appProperties", props);

            HttpURLConnection init = (HttpURLConnection) new URL(DRIVE_UPLOAD_FILES).openConnection();
            init.setRequestMethod("POST"); init.setDoOutput(true); init.setConnectTimeout(15000); init.setReadTimeout(20000);
            init.setRequestProperty("Authorization", "Bearer " + token);
            init.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            init.setRequestProperty("X-Upload-Content-Type", mimeType);
            if (knownSize > 0) init.setRequestProperty("X-Upload-Content-Length", String.valueOf(knownSize));
            try (OutputStream os = init.getOutputStream()) { os.write(meta.toString().getBytes(StandardCharsets.UTF_8)); }
            int initCode = init.getResponseCode();
            uploadUri = init.getHeaderField("Location");
            String initBody = readStreamText(initCode >= 200 && initCode < 300 ? init.getInputStream() : init.getErrorStream());
            init.disconnect();
            if (initCode < 200 || initCode >= 300 || uploadUri == null || uploadUri.trim().isEmpty()) throw new Exception("Drive init HTTP " + initCode + ": " + initBody);
            final String savedUri = uploadUri.trim();
            updateTaskFields(ctx, taskId, obj -> obj.put("resumableSessionUri", savedUri));
        }

        byte[] chunkBuf = new byte[CHUNK_SIZE_BYTES];
        try (InputStream rawIn = ctx.getContentResolver().openInputStream(uri)) {
            if (rawIn == null) throw new Exception("Cannot read selected video file (please reselect).");
            BufferedInputStream bis = new BufferedInputStream(rawIn, 256 * 1024);
            long toSkip = offset;
            while (toSkip > 0L) {
                long sk = bis.skip(toSkip);
                if (sk <= 0L) { if (bis.read() == -1) break; sk = 1L; }
                toSkip -= sk;
            }
            double emaSpeedBps = 0.0;
            long lastUiEmitMs = 0L;
            while (!BG_CANCEL_ALL.get()) {
                int chunkRead = readFullChunk(bis, chunkBuf);
                if (chunkRead <= 0) return offset > 0L;
                boolean isLast = (knownSize > 0 && (offset + chunkRead) >= knownSize) || (chunkRead < CHUNK_SIZE_BYTES);
                long endByte = offset + chunkRead - 1;
                String totalStr = isLast ? String.valueOf(offset + chunkRead) : (knownSize > 0 ? String.valueOf(knownSize) : "*");

                HttpURLConnection put = (HttpURLConnection) new URL(uploadUri).openConnection();
                put.setRequestMethod("PUT"); put.setDoOutput(true); put.setFixedLengthStreamingMode(chunkRead);
                put.setConnectTimeout(20000); put.setReadTimeout(90000);
                put.setRequestProperty("Authorization", "Bearer " + token);
                put.setRequestProperty("Content-Type", mimeType);
                put.setRequestProperty("Content-Range", "bytes " + offset + "-" + endByte + "/" + totalStr);

                long chunkStartMs = System.currentTimeMillis();
                int subOffset = 0;
                try (OutputStream os = new BufferedOutputStream(put.getOutputStream(), 131072)) {
                    while (subOffset < chunkRead && !BG_CANCEL_ALL.get()) {
                        int step = Math.min(131072, chunkRead - subOffset);
                        os.write(chunkBuf, subOffset, step);
                        subOffset += step;
                    }
                    os.flush();
                }
                if (BG_CANCEL_ALL.get()) { put.disconnect(); return false; }
                int code = put.getResponseCode();
                String rangeHeader = put.getHeaderField("Range");
                long chunkEndMs = System.currentTimeMillis();
                long realChunkMs = Math.max(120L, chunkEndMs - chunkStartMs);
                // Real confirmed network throughput ONLY after Google Drive ACKs HTTP 200/201/308!
                double realInstBps = (chunkRead * 1000.0) / realChunkMs;
                emaSpeedBps = emaSpeedBps <= 0.0 ? realInstBps : (0.30 * realInstBps + 0.70 * emaSpeedBps);
                if (code == 200 || code == 201) {
                    put.disconnect();
                    return true;
                } else if (code == 308) {
                    put.disconnect();
                    offset = parseRangeEnd(rangeHeader, endByte) + 1;
                    final long fAck = offset;
                    final int fPct = knownSize > 0 ? (int) Math.min(99L, Math.max(1L, (fAck * 100L) / knownSize)) : 50;
                    final long fSpd = Math.max(1024L, Math.round(emaSpeedBps));
                    final long remBytes = knownSize > fAck ? (knownSize - fAck) : 0L;
                    final long fEta = remBytes > 0L ? Math.max(1L, Math.round((double) remBytes / fSpd)) : 0L;
                    updateTaskFields(ctx, taskId, obj -> {
                        obj.put("uploadedBytes", fAck);
                        obj.put("percent", fPct);
                        obj.put("speedBps", fSpd);
                        obj.put("etaSeconds", fEta);
                        obj.put("updatedAt", chunkEndMs);
                    });
                    if ((chunkEndMs - lastUiEmitMs) >= 950L) {
                        String nTxt = fPct + "% · " + formatBytesStatic(fAck) + (knownSize > 0 ? " / " + formatBytesStatic(knownSize) : "") + " · " + formatBytesStatic(fSpd) + "/s";
                        BitAnimeUploadService.startOrUpdate(ctx, "Uploading " + ep.animeTitle + " " + ep.epTag, nTxt, fPct, false);
                        broadcastQueueSnapshot(ctx, "uploading", "Uploading " + itemIndex + "/" + itemTotal + ": " + ep.animeTitle + " " + ep.epTag);
                        lastUiEmitMs = chunkEndMs;
                    }
                } else {
                    String errText = readStreamText(put.getErrorStream());
                    put.disconnect();
                    throw new Exception("Chunk HTTP " + code + ": " + errText);
                }
            }
        }
        return false;
    }

    private static long queryResumableServerOffsetBg(@NonNull String uploadUri, long knownSize) {
        HttpURLConnection probe = null;
        try {
            probe = (HttpURLConnection) new URL(uploadUri).openConnection();
            probe.setRequestMethod("PUT"); probe.setDoOutput(true); probe.setFixedLengthStreamingMode(0);
            probe.setConnectTimeout(12000); probe.setReadTimeout(15000);
            probe.setRequestProperty("Content-Range", "bytes */" + (knownSize > 0 ? String.valueOf(knownSize) : "*"));
            if (probe.getResponseCode() == 308) {
                String r = probe.getHeaderField("Range");
                return (r != null && r.contains("-")) ? (parseRangeEnd(r, -1L) + 1L) : 0L;
            }
        } catch (Exception ignored) {}
        finally { if (probe != null) try { probe.disconnect(); } catch (Exception ignored) {} }
        return -1L;
    }

    private interface TaskMutator { void mutate(JSONObject obj) throws Exception; }
    private static void updateTaskFields(@NonNull Context ctx, @NonNull String taskId, @NonNull TaskMutator mut) {
        synchronized (QUEUE_LOCK) {
            JSONArray arr = loadQueueArrayLocked(ctx);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject it = arr.optJSONObject(i);
                if (it != null && taskId.equals(it.optString("taskId", ""))) {
                    try { mut.mutate(it); } catch (Exception ignored) {}
                    break;
                }
            }
            saveQueueArrayLocked(ctx, arr);
        }
    }
    private static JSONArray loadQueueArrayLocked(@NonNull Context ctx) {
        try {
            SharedPreferences sp = ctx.getApplicationContext().getSharedPreferences(PREFS_UPLOAD_QUEUE, Context.MODE_PRIVATE);
            return new JSONArray(sp.getString(KEY_QUEUE_JSON, "[]"));
        } catch (Exception e) { return new JSONArray(); }
    }
    private static void saveQueueArrayLocked(@NonNull Context ctx, @NonNull JSONArray arr) {
        try { ctx.getApplicationContext().getSharedPreferences(PREFS_UPLOAD_QUEUE, Context.MODE_PRIVATE).edit().putString(KEY_QUEUE_JSON, arr.toString()).apply(); } catch (Exception ignored) {}
    }
    private static String readQueueSnapshotJson(@NonNull Context ctx) {
        synchronized (QUEUE_LOCK) {
            JSONArray arr = loadQueueArrayLocked(ctx);
            long totalBytesAll = 0L, uploadedBytesAll = 0L, activeSpeedBps = 0L;
            int totalCount = arr.length(), completedCount = 0, failedCount = 0, activeCount = 0;
            JSONObject activeTask = null;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject t = arr.optJSONObject(i);
                if (t == null) continue;
                String st = t.optString("status", "");
                long tb = Math.max(0L, t.optLong("totalBytes", 0L)), ub = Math.max(0L, t.optLong("uploadedBytes", 0L));
                totalBytesAll += tb;
                if ("completed".equals(st) || "duplicate".equals(st)) { completedCount++; uploadedBytesAll += Math.max(tb, ub); }
                else {
                    uploadedBytesAll += ub;
                    if ("failed".equals(st) || "paused".equals(st)) failedCount++;
                    else { activeCount++; if ("uploading".equals(st) || activeTask == null) { activeTask = t; if ("uploading".equals(st)) activeSpeedBps = Math.max(0L, t.optLong("speedBps", 0L)); } }
                }
            }
            int overallPct = totalBytesAll > 0L ? (int) Math.min(100L, Math.max(0L, (uploadedBytesAll * 100L) / totalBytesAll)) : (totalCount > 0 ? Math.round((completedCount * 100f) / totalCount) : 0);
            long remBytes = Math.max(0L, totalBytesAll - uploadedBytesAll);
            long overallEtaSec = (activeSpeedBps > 1024L && remBytes > 0L) ? Math.round((double) remBytes / activeSpeedBps) : -1L;
            JSONObject snap = new JSONObject();
            try {
                snap.put("tasks", arr); snap.put("totalCount", totalCount); snap.put("completedCount", completedCount);
                snap.put("failedCount", failedCount); snap.put("activeCount", activeCount);
                snap.put("isRunning", BG_WORKER_ACTIVE.get() || activeCount > 0);
                snap.put("overallPercent", overallPct); snap.put("uploadedBytes", uploadedBytesAll);
                snap.put("totalBytes", totalBytesAll); snap.put("speedBps", activeSpeedBps); snap.put("etaSeconds", overallEtaSec);
                if (activeTask != null) snap.put("activeTask", activeTask);
            } catch (Exception ignored) {}
            return snap.toString();
        }
    }
    private static void broadcastQueueSnapshot(@NonNull Context ctx, @NonNull String state, @NonNull String message) {
        BitAnimeDriveManager inst = activeUiInstance;
        if (inst == null) return;
        try {
            JSONObject snap = new JSONObject(readQueueSnapshotJson(ctx));
            snap.put("state", state); snap.put("message", message);
            snap.put("percent", snap.optInt("overallPercent", 0));
            snap.put("current", Math.min(snap.optInt("totalCount", 0), snap.optInt("completedCount", 0) + (snap.optInt("activeCount", 0) > 0 ? 1 : 0)));
            snap.put("total", snap.optInt("totalCount", 0));
            inst.callbacks.onDriveUploadProgress(snap);
        } catch (Exception ignored) {}
    }
    private static String formatBytesStatic(long bytes) {
        if (bytes <= 0L) return "0 MB";
        if (bytes >= 1073741824L) return String.format(Locale.US, "%.2f GB", bytes / 1073741824.0);
        if (bytes >= 1048576L) return String.format(Locale.US, "%.1f MB", bytes / 1048576.0);
        return Math.max(1L, bytes / 1024L) + " KB";
    }
    private static String queryDisplayNameBg(@NonNull Context ctx, @NonNull Uri uri, @NonNull String fallback) {
        try (Cursor c = ctx.getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) { String n = c.getString(0); if (n != null && !n.trim().isEmpty()) return n.trim(); }
        } catch (Exception ignored) {}
        String seg = uri.getLastPathSegment();
        return (seg != null && !seg.trim().isEmpty()) ? seg.trim() : fallback;
    }
    private static long queryFileSizeBg(@NonNull Context ctx, @NonNull Uri uri) {
        try (Cursor c = ctx.getContentResolver().query(uri, new String[]{OpenableColumns.SIZE}, null, null, null)) {
            if (c != null && c.moveToFirst() && !c.isNull(0)) return Math.max(0L, c.getLong(0));
        } catch (Exception ignored) {}
        return 0L;
    }
    private static JSONArray fetchManagedEpisodesBg(@NonNull String token) throws Exception {
        String q = "trashed = false and mimeType != 'application/vnd.google-apps.folder' and appProperties has { key='bitanimeManaged' and value='1' }";
        String url = DRIVE_API_FILES + "?spaces=drive&pageSize=500&fields=files(id,name,appProperties)&q=" + URLEncoder.encode(q, "UTF-8");
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setRequestMethod("GET"); conn.setConnectTimeout(15000); conn.setReadTimeout(20000);
        conn.setRequestProperty("Authorization", "Bearer " + token);
        int code = conn.getResponseCode();
        String body = readStreamText(code >= 200 && code < 300 ? conn.getInputStream() : conn.getErrorStream());
        conn.disconnect();
        if (code < 200 || code >= 300) return new JSONArray();
        JSONArray files = new JSONObject(body).optJSONArray("files");
        JSONArray out = new JSONArray();
        if (files != null) {
            for (int i = 0; i < files.length(); i++) {
                JSONObject f = files.optJSONObject(i);
                if (f == null) continue;
                JSONObject props = f.optJSONObject("appProperties");
                ParsedEpisode p = parseFilename(f.optString("name", ""));
                String dKey = (props != null && !props.optString("dedupKey", "").isEmpty()) ? props.optString("dedupKey") : p.dedupKey;
                JSONObject it = new JSONObject(); it.put("dedupKey", dKey); out.put(it);
            }
        }
        return out;
    }
    private static String findOrCreateFolderBg(@NonNull String token, @NonNull String name, @Nullable String parentId) throws Exception {
        String escapedName = name.replace("'", "\\'");
        StringBuilder q = new StringBuilder("trashed = false and mimeType = 'application/vnd.google-apps.folder' and name = '").append(escapedName).append("'");
        if (parentId != null && !parentId.isEmpty()) q.append(" and '").append(parentId).append("' in parents");
        else q.append(" and 'root' in parents");
        String searchUrl = DRIVE_API_FILES + "?spaces=drive&pageSize=1&fields=files(id,name)&q=" + URLEncoder.encode(q.toString(), "UTF-8");
        HttpURLConnection conn = (HttpURLConnection) new URL(searchUrl).openConnection();
        conn.setRequestMethod("GET"); conn.setConnectTimeout(15000); conn.setReadTimeout(20000);
        conn.setRequestProperty("Authorization", "Bearer " + token);
        int code = conn.getResponseCode();
        String body = readStreamText(code >= 200 && code < 300 ? conn.getInputStream() : conn.getErrorStream());
        conn.disconnect();
        if (code >= 200 && code < 300) {
            JSONArray files = new JSONObject(body).optJSONArray("files");
            if (files != null && files.length() > 0) { String eid = files.getJSONObject(0).optString("id", ""); if (!eid.isEmpty()) return eid; }
        }
        JSONObject meta = new JSONObject(); meta.put("name", name); meta.put("mimeType", "application/vnd.google-apps.folder");
        if (parentId != null && !parentId.isEmpty()) meta.put("parents", new JSONArray(Collections.singletonList(parentId)));
        HttpURLConnection create = (HttpURLConnection) new URL(DRIVE_API_FILES + "?fields=id").openConnection();
        create.setRequestMethod("POST"); create.setDoOutput(true); create.setConnectTimeout(15000); create.setReadTimeout(20000);
        create.setRequestProperty("Authorization", "Bearer " + token); create.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
        try (OutputStream os = create.getOutputStream()) { os.write(meta.toString().getBytes(StandardCharsets.UTF_8)); }
        int cCode = create.getResponseCode();
        String cBody = readStreamText(cCode >= 200 && cCode < 300 ? create.getInputStream() : create.getErrorStream());
        create.disconnect();
        if (cCode < 200 || cCode >= 300) throw new Exception("Folder create HTTP " + cCode + ": " + cBody);
        return new JSONObject(cBody).getString("id");
    }

    private String findOrCreateFolder(@NonNull String token, @NonNull String name, @Nullable String parentId) throws Exception {
        String escapedName = name.replace("'", "\\'");
        StringBuilder q = new StringBuilder("trashed = false and mimeType = 'application/vnd.google-apps.folder' and name = '")
            .append(escapedName).append("'");
        if (parentId != null && !parentId.isEmpty()) {
            q.append(" and '").append(parentId).append("' in parents");
        } else {
            q.append(" and 'root' in parents");
        }

        String searchUrl = DRIVE_API_FILES + "?spaces=drive&pageSize=1&fields=files(id,name)&q="
            + URLEncoder.encode(q.toString(), "UTF-8");
        HttpURLConnection conn = (HttpURLConnection) new URL(searchUrl).openConnection();
        conn.setRequestMethod("GET");
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(15000);
        conn.setRequestProperty("Authorization", "Bearer " + token);
        int code = conn.getResponseCode();
        String respText = readStreamText(code >= 200 && code < 300 ? conn.getInputStream() : conn.getErrorStream());
        conn.disconnect();
        if (code >= 200 && code < 300) {
            JSONArray files = new JSONObject(respText).optJSONArray("files");
            if (files != null && files.length() > 0) {
                String existingId = files.getJSONObject(0).optString("id", "");
                if (!existingId.isEmpty()) return existingId;
            }
        }

        JSONObject meta = new JSONObject();
        meta.put("name", name);
        meta.put("mimeType", "application/vnd.google-apps.folder");
        if (parentId != null && !parentId.isEmpty()) {
            meta.put("parents", new JSONArray(Collections.singletonList(parentId)));
        }
        byte[] payload = meta.toString().getBytes(StandardCharsets.UTF_8);

        HttpURLConnection create = (HttpURLConnection) new URL(DRIVE_API_FILES + "?fields=id").openConnection();
        create.setRequestMethod("POST");
        create.setDoOutput(true);
        create.setConnectTimeout(15000);
        create.setReadTimeout(15000);
        create.setRequestProperty("Authorization", "Bearer " + token);
        create.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
        try (OutputStream os = create.getOutputStream()) {
            os.write(payload);
        }
        int cCode = create.getResponseCode();
        String cResp = readStreamText(cCode >= 200 && cCode < 300 ? create.getInputStream() : create.getErrorStream());
        create.disconnect();
        if (cCode < 200 || cCode >= 300) {
            throw new Exception("Folder create HTTP " + cCode + ": " + cResp);
        }
        return new JSONObject(cResp).getString("id");
    }


    private synchronized int ensureLocalProxyStarted() throws Exception {
        if (proxyRunning.get() && proxyServer != null && !proxyServer.isClosed() && proxyPort > 0) {
            return proxyPort;
        }
        ServerSocket ss = new ServerSocket(0, 16, InetAddress.getByName("127.0.0.1"));
        proxyServer = ss;
        proxyPort = ss.getLocalPort();
        proxyRunning.set(true);

        proxyPool.execute(() -> {
            while (proxyRunning.get() && !ss.isClosed()) {
                try {
                    final Socket client = ss.accept();
                    proxyPool.execute(() -> handleProxyClient(client));
                } catch (Exception e) {
                    if (!proxyRunning.get()) break;
                }
            }
        });
        return proxyPort;
    }

    private void handleProxyClient(@NonNull Socket client) {
        HttpURLConnection upstream = null;
        try {
            client.setTcpNoDelay(true);
            client.setSoTimeout(45000);
            BufferedReader reader = new BufferedReader(new InputStreamReader(client.getInputStream(), StandardCharsets.US_ASCII));
            String reqLine = reader.readLine();
            if (reqLine == null || reqLine.trim().isEmpty()) return;

            String[] parts = reqLine.trim().split("\\s+");
            if (parts.length < 2) return;
            String method = parts[0].toUpperCase(Locale.US);
            String rawPath = parts[1];

            String rangeHeader = null;
            String line;
            while ((line = reader.readLine()) != null && !line.isEmpty()) {
                int colon = line.indexOf(':');
                if (colon > 0) {
                    String hName = line.substring(0, colon).trim().toLowerCase(Locale.US);
                    String hVal = line.substring(colon + 1).trim();
                    if ("range".equals(hName)) rangeHeader = hVal;
                }
            }

            // Expected path: /drive/<proxySecret>/<driveFileId>/<filename>
            String cleanPath = rawPath.contains("?") ? rawPath.substring(0, rawPath.indexOf('?')) : rawPath;
            String[] segs = cleanPath.split("/");
            if (segs.length < 4 || !"drive".equals(segs[1]) || !proxySecret.equals(segs[2])) {
                writeSimpleHttpError(client.getOutputStream(), 403, "Forbidden");
                return;
            }
            String driveFileId = URLDecoder.decode(segs[3], "UTF-8").trim();
            if (driveFileId.isEmpty()) {
                writeSimpleHttpError(client.getOutputStream(), 400, "Bad Request");
                return;
            }

            String driveUrl = DRIVE_API_FILES + "/" + URLEncoder.encode(driveFileId, "UTF-8") + "?alt=media&acknowledgeAbuse=true";
            String token = getFreshAccessToken(false);
            upstream = openDriveMediaConnection(driveUrl, "HEAD".equals(method) ? "HEAD" : "GET", token, rangeHeader);
            int code = upstream.getResponseCode();
            if (code == 401) {
                upstream.disconnect();
                token = getFreshAccessToken(true);
                upstream = openDriveMediaConnection(driveUrl, "HEAD".equals(method) ? "HEAD" : "GET", token, rangeHeader);
                code = upstream.getResponseCode();
            }

            OutputStream out = new BufferedOutputStream(client.getOutputStream(), 65536);
            if (code < 200 || code >= 300) {
                writeSimpleHttpError(out, code, "Drive HTTP " + code);
                return;
            }

            String contentType = upstream.getContentType();
            if (contentType == null || contentType.isEmpty() || contentType.startsWith("application/octet-stream")) {
                String cachedMime = fileMimeCache.get(driveFileId);
                contentType = cachedMime != null ? cachedMime : "video/mp4";
            }
            String contentRange = upstream.getHeaderField("Content-Range");
            long contentLength = upstream.getContentLengthLong();
            if (contentLength < 0 && code == 200) {
                Long knownSz = fileSizeCache.get(driveFileId);
                if (knownSz != null && knownSz > 0L) contentLength = knownSz;
            }

            StringBuilder respHdr = new StringBuilder();
            respHdr.append("HTTP/1.1 ").append(code).append(code == 206 ? " Partial Content" : " OK").append("\r\n");
            respHdr.append("Content-Type: ").append(contentType).append("\r\n");
            respHdr.append("Accept-Ranges: bytes\r\n");
            if (contentRange != null && !contentRange.isEmpty()) {
                respHdr.append("Content-Range: ").append(contentRange).append("\r\n");
            }
            if (contentLength >= 0) {
                respHdr.append("Content-Length: ").append(contentLength).append("\r\n");
            }
            respHdr.append("Connection: close\r\n\r\n");
            out.write(respHdr.toString().getBytes(StandardCharsets.US_ASCII));
            out.flush();

            if (!"HEAD".equals(method)) {
                try (InputStream upIn = new BufferedInputStream(upstream.getInputStream(), 65536)) {
                    byte[] buf = new byte[65536];
                    int r;
                    while ((r = upIn.read(buf)) != -1) {
                        out.write(buf, 0, r);
                    }
                    out.flush();
                }
            }
        } catch (Exception ignored) {
            // Normal when ExoPlayer/LibVLC aborts a range request during seek
        } finally {
            if (upstream != null) {
                try { upstream.disconnect(); } catch (Exception ignored) {}
            }
            try { client.close(); } catch (Exception ignored) {}
        }
    }

    private HttpURLConnection openDriveMediaConnection(
        @NonNull String url,
        @NonNull String method,
        @NonNull String token,
        @Nullable String rangeHeader
    ) throws Exception {
        String currentUrl = url;
        for (int hops = 0; hops < 6; hops++) {
            URL parsed = new URL(currentUrl);
            String host = parsed.getHost() != null ? parsed.getHost().toLowerCase(Locale.US) : "";
            HttpURLConnection conn = (HttpURLConnection) parsed.openConnection();
            conn.setRequestMethod(method);
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(20000);
            conn.setReadTimeout(45000);
            if (host.endsWith("googleapis.com")) {
                conn.setRequestProperty("Authorization", "Bearer " + token);
            }
            conn.setRequestProperty("Accept-Encoding", "identity");
            if (rangeHeader != null && !rangeHeader.isEmpty()) {
                conn.setRequestProperty("Range", rangeHeader);
            }
            int code = conn.getResponseCode();
            if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.trim().isEmpty()) {
                    throw new Exception("Drive redirect missing Location header");
                }
                currentUrl = new URL(parsed, loc.trim()).toString();
                continue;
            }
            return conn;
        }
        throw new Exception("Too many Drive redirects");
    }

    private static void writeSimpleHttpError(OutputStream out, int code, String msg) {
        try {
            byte[] body = msg.getBytes(StandardCharsets.UTF_8);
            String hdr = "HTTP/1.1 " + code + " Error\r\nContent-Type: text/plain\r\nContent-Length: "
                + body.length + "\r\nConnection: close\r\n\r\n";
            out.write(hdr.getBytes(StandardCharsets.US_ASCII));
            out.write(body);
            out.flush();
        } catch (Exception ignored) {}
    }

    public void playEpisodeAsync(@NonNull String driveFileId, @NonNull String title, long resumeMs) {
        final String cleanId = driveFileId.trim();
        if (cleanId.isEmpty()) {
            callbacks.onDriveError("Missing Google Drive file ID.");
            return;
        }
        final long myPlaySeq = playRequestSeq.incrementAndGet();
        streamPrepPool.execute(() -> {
            try {
                String token = getFreshAccessToken(false);
                if (!fileSizeCache.containsKey(cleanId) || !fileNameCache.containsKey(cleanId)) {
                    try {
                        String metaUrl = DRIVE_API_FILES + "/" + URLEncoder.encode(cleanId, "UTF-8") + "?fields=id,name,size,mimeType";
                        HttpURLConnection mc = openDriveMediaConnection(metaUrl, "GET", token, null);
                        int mCode = mc.getResponseCode();
                        if (mCode == 401) {
                            mc.disconnect();
                            token = getFreshAccessToken(true);
                            mc = openDriveMediaConnection(metaUrl, "GET", token, null);
                            mCode = mc.getResponseCode();
                        }
                        if (mCode >= 200 && mCode < 300) {
                            JSONObject mj = new JSONObject(readStreamText(mc.getInputStream()));
                            String mn = mj.optString("name", "");
                            String mm = mj.optString("mimeType", "");
                            long ms = parseLongSafe(mj.optString("size", "0"), 0L);
                            if (!mn.isEmpty()) fileNameCache.put(cleanId, mn);
                            if (!mm.isEmpty()) fileMimeCache.put(cleanId, resolveVideoMime(mn, mm));
                            if (ms > 0L) fileSizeCache.put(cleanId, ms);
                        }
                        mc.disconnect();
                    } catch (Exception ignored) {}
                }
                String probeUrl = DRIVE_API_FILES + "/" + URLEncoder.encode(cleanId, "UTF-8") + "?alt=media&acknowledgeAbuse=true";
                HttpURLConnection probe = openDriveMediaConnection(probeUrl, "GET", token, "bytes=0-1");
                int pCode = probe.getResponseCode();
                String ct = probe.getContentType();
                probe.disconnect();
                if (pCode == 401) {
                    token = getFreshAccessToken(true);
                    probe = openDriveMediaConnection(probeUrl, "GET", token, "bytes=0-1");
                    pCode = probe.getResponseCode();
                    ct = probe.getContentType();
                    probe.disconnect();
                }
                if (pCode == 404) {
                    callbacks.onDriveError("Episode file not found on Google Drive. Tap Sync Library.");
                    return;
                }
                if (pCode < 200 || pCode >= 300) {
                    callbacks.onDriveError("Google Drive refused stream (HTTP " + pCode + "). Try reconnecting Drive.");
                    return;
                }

                if (ct != null && ct.startsWith("video/")) {
                    fileMimeCache.put(cleanId, ct);
                }

                int port = ensureLocalProxyStarted();
                String cachedName = fileNameCache.get(cleanId);
                String extHint = (cachedName != null && cachedName.toLowerCase(Locale.US).endsWith(".mkv"))
                    ? "episode.mkv"
                    : ((cachedName != null && cachedName.toLowerCase(Locale.US).endsWith(".webm")) ? "episode.webm" : "episode.mp4");

                // Local 127.0.0.1 proxy URL works seamlessly in BOTH ExoPlayer (HW) & LibVLC (SW/HW+)!
                String localProxyUrl = "http://127.0.0.1:" + port + "/drive/" + proxySecret + "/"
                    + URLEncoder.encode(cleanId, "UTF-8") + "/" + extHint;
                if (myPlaySeq != playRequestSeq.get()) return;
                callbacks.onDriveStreamReady(localProxyUrl, title, Math.max(0L, resumeMs), Collections.emptyMap());
            } catch (Exception e) {
                callbacks.onDriveError("Unable to start private Drive stream: " + safeMsg(e));
            }
        });
    }

    public void downloadOfflineCopyAsync(
        @NonNull String driveFileId,
        @NonNull String animeTitle,
        int seasonNum,
        int epNum,
        @NonNull String fileName,
        @NonNull File vaultDir
    ) {
        downloadOfflineCopyAsync(driveFileId, "", Math.max(0, seasonNum - 1), "", animeTitle, seasonNum, epNum, fileName, vaultDir);
    }

    public void downloadOfflineCopyAsync(
        @NonNull String driveFileId,
        @Nullable String animeId,
        int seasonIdx,
        @Nullable String seasonName,
        @NonNull String animeTitle,
        int seasonNum,
        int epNum,
        @NonNull String fileName,
        @NonNull File vaultDir
    ) {
        final String cleanId = driveFileId.trim();
        final String safeAnimeId = animeId != null ? animeId.trim() : "";
        final String safeSeasonName = seasonName != null ? seasonName.trim() : "";
        cancelledDownloadIds.remove(cleanId);
        downloadPool.execute(() -> {
            File partFile = null;
            File metaFile = null;
            try {
                if (isWifiOnlyMode() && !isConnectedOnWifi()) {
                    emitDownloadProgress("error", cleanId, safeAnimeId, seasonIdx, epNum, 0, 0L, 0L, "Wi-Fi Only mode is ON — connect to Wi-Fi to download.");
                    callbacks.onDriveError("Wi-Fi Only mode is enabled in Settings.");
                    return;
                }
                if (!vaultDir.exists()) vaultDir.mkdirs();
                try {
                    StatFs sf = new StatFs(vaultDir.getAbsolutePath());
                    long availBytes = sf.getAvailableBytes();
                    if (availBytes > 0 && availBytes < 180L * 1024L * 1024L) {
                        emitDownloadProgress("error", cleanId, safeAnimeId, seasonIdx, epNum, 0, 0L, 0L, "Low device storage (<180 MB free). Free up space first.");
                        callbacks.onDriveError("Not enough free storage on device to download this episode.");
                        return;
                    }
                } catch (Exception ignored) {}

                emitDownloadProgress("downloading", cleanId, safeAnimeId, seasonIdx, epNum, 1, 0L, 0L,
                    "Connecting fast download: " + animeTitle + " EP " + epNum);

                String token = getFreshAccessToken(false);
                String streamUrl = DRIVE_API_FILES + "/" + URLEncoder.encode(cleanId, "UTF-8") + "?alt=media&acknowledgeAbuse=true";

                long totalBytes = 0L;
                Long cachedSz = fileSizeCache.get(cleanId);
                if (cachedSz != null && cachedSz > 0L) totalBytes = cachedSz;
                if (totalBytes <= 0L) totalBytes = fetchDriveFileSizeSafe(cleanId, token);

                String lowerFn = fileName.toLowerCase(Locale.US);
                String ext = lowerFn.endsWith(".mkv") ? ".mkv" : (lowerFn.endsWith(".webm") ? ".webm" : ".mp4");
                String safeKey = normalizeKey(animeTitle).replace(" ", "_") + "_s" + seasonNum + "_e" + epNum + "_" + cleanId.replaceAll("[^a-zA-Z0-9_-]", "");
                partFile = new File(vaultDir, safeKey + ext + ".part");
                metaFile = new File(vaultDir, safeKey + ".meta.json");
                File finalFile = new File(vaultDir, safeKey + ext);

                // Use 4 parallel HTTP Range connections for files >= 8 MiB with known length (with full per-chunk resume!)
                if (totalBytes >= 6L * 1024L * 1024L) {
                    final int NUM_PARTS = 6;
                    final long fTotal = totalBytes;
                    final long partSize = (fTotal + NUM_PARTS - 1) / NUM_PARTS;
                    final long[] offsets = new long[NUM_PARTS];
                    final long[] ends = new long[NUM_PARTS];
                    for (int p = 0; p < NUM_PARTS; p++) {
                        long s = p * partSize;
                        long e = Math.min(fTotal - 1, (p + 1) * partSize - 1);
                        offsets[p] = s;
                        ends[p] = e;
                    }

                    boolean resumed = false;
                    if (partFile.exists() && partFile.length() == fTotal && metaFile.exists()) {
                        try {
                            String mRaw = readFileTextSimple(metaFile);
                            JSONObject mj = new JSONObject(mRaw);
                            if (mj.optLong("totalBytes", -1L) == fTotal) {
                                JSONArray arr = mj.optJSONArray("offsets");
                                if (arr != null && arr.length() == NUM_PARTS) {
                                    for (int p = 0; p < NUM_PARTS; p++) {
                                        long sv = arr.optLong(p, offsets[p]);
                                        if (sv >= p * partSize && sv <= ends[p] + 1) offsets[p] = sv;
                                    }
                                    resumed = true;
                                }
                            }
                        } catch (Exception ignored) {}
                    }
                    if (!resumed) {
                        try (RandomAccessFile raf = new RandomAccessFile(partFile, "rw")) {
                            raf.setLength(fTotal);
                        }
                    }

                    final AtomicLong totalDownloaded = new AtomicLong(0L);
                    for (int p = 0; p < NUM_PARTS; p++) {
                        totalDownloaded.addAndGet(Math.max(0L, offsets[p] - (p * partSize)));
                    }
                    final AtomicLong lastEmitMs = new AtomicLong(System.currentTimeMillis());
                    final AtomicLong lastEmitBytes = new AtomicLong(totalDownloaded.get());
                    final AtomicReference<Exception> workerErr = new AtomicReference<>(null);
                    final CountDownLatch latch = new CountDownLatch(NUM_PARTS);
                    final File fPartFile = partFile;
                    final File fMetaFile = metaFile;

                    for (int pIdx = 0; pIdx < NUM_PARTS; pIdx++) {
                        final int partNo = pIdx;
                        chunkDlPool.execute(() -> {
                            try {
                                long curPos = offsets[partNo];
                                long endPos = ends[partNo];
                                int retries = 0;
                                while (curPos <= endPos && workerErr.get() == null) {
                                    if (cancelledDownloadIds.contains(cleanId)) {
                                        throw new InterruptedException("CANCELLED_BY_USER");
                                    }
                                    HttpURLConnection c = null;
                                    try {
                                        String tok = getFreshAccessToken(retries > 0);
                                        String rangeHdr = "bytes=" + curPos + "-" + endPos;
                                        c = openDriveMediaConnection(streamUrl, "GET", tok, rangeHdr);
                                        int code = c.getResponseCode();
                                        if (code == 401 && retries < 2) {
                                            retries++;
                                            c.disconnect();
                                            continue;
                                        }
                                        if (code != 200 && code != 206) {
                                            throw new Exception("Range HTTP " + code);
                                        }
                                        try (InputStream is = new BufferedInputStream(c.getInputStream(), 262144);
                                             RandomAccessFile raf = new RandomAccessFile(fPartFile, "rw")) {
                                            raf.seek(curPos);
                                            byte[] buf = new byte[262144];
                                            int r;
                                            while ((r = is.read(buf)) != -1) {
                                                if (cancelledDownloadIds.contains(cleanId) || workerErr.get() != null) {
                                                    throw new InterruptedException("CANCELLED_BY_USER");
                                                }
                                                raf.write(buf, 0, r);
                                                curPos += r;
                                                offsets[partNo] = curPos;
                                                long doneNow = totalDownloaded.addAndGet(r);
                                                long nowMs = System.currentTimeMillis();
                                                long prevMs = lastEmitMs.get();
                                                if ((nowMs - prevMs) >= 480L && lastEmitMs.compareAndSet(prevMs, nowMs)) {
                                                    long prevB = lastEmitBytes.getAndSet(doneNow);
                                                    long dt = Math.max(1L, nowMs - prevMs);
                                                    long spd = Math.max(0L, Math.round(((doneNow - prevB) * 1000.0) / dt));
                                                    int pct = (int) Math.min(99L, Math.max(1L, (doneNow * 100L) / fTotal));
                                                    long rem = Math.max(0L, fTotal - doneNow);
                                                    long eta = (spd > 1024L && rem > 0L) ? Math.round((double) rem / spd) : -1L;
                                                    saveDownloadResumeMetaSafe(fMetaFile, fTotal, offsets);
                                                    emitDownloadProgressEx("downloading", cleanId, safeAnimeId, seasonIdx, epNum, pct, doneNow, fTotal, spd, eta,
                                                        "Fast Download " + animeTitle + " EP " + epNum + " (" + pct + "%)");
                                                }
                                            }
                                        }
                                        retries = 0;
                                    } catch (InterruptedException ie) {
                                        throw ie;
                                    } catch (Exception netEx) {
                                        retries++;
                                        if (retries > 3) throw netEx;
                                        try { Thread.sleep(1000L * retries); } catch (InterruptedException ignored) {}
                                    } finally {
                                        try { if (c != null) c.disconnect(); } catch (Exception ignored) {}
                                    }
                                }
                            } catch (Exception ex) {
                                workerErr.compareAndSet(null, ex);
                            } finally {
                                latch.countDown();
                            }
                        });
                    }
                    latch.await();
                    if (cancelledDownloadIds.remove(cleanId)) {
                        try { partFile.delete(); } catch (Exception ignored) {}
                        try { metaFile.delete(); } catch (Exception ignored) {}
                        throw new InterruptedException("CANCELLED_BY_USER");
                    }
                    if (workerErr.get() != null) {
                        saveDownloadResumeMetaSafe(metaFile, fTotal, offsets);
                        throw workerErr.get();
                    }
                    try { metaFile.delete(); } catch (Exception ignored) {}
                } else {
                    long existingLen = partFile.exists() ? partFile.length() : 0L;
                    String rangeHdr = (existingLen > 0L && totalBytes > existingLen) ? ("bytes=" + existingLen + "-") : null;
                    HttpURLConnection conn = openDriveMediaConnection(streamUrl, "GET", token, rangeHdr);
                    int code = conn.getResponseCode();
                    if (code == 401) {
                        conn.disconnect();
                        token = getFreshAccessToken(true);
                        conn = openDriveMediaConnection(streamUrl, "GET", token, rangeHdr);
                        code = conn.getResponseCode();
                    }
                    if (code < 200 || code >= 300) {
                        String err = readStreamText(conn.getErrorStream());
                        conn.disconnect();
                        throw new Exception("Offline copy HTTP " + code + ": " + err);
                    }
                    boolean appendMode = (code == 206 && existingLen > 0L);
                    long written = appendMode ? existingLen : 0L;
                    if (totalBytes <= 0L) {
                        long cl = conn.getContentLengthLong();
                        if (cl > 0L) totalBytes = written + cl;
                    }
                    int lastPct = 1;
                    long lastEmitMs = System.currentTimeMillis();
                    long lastEmitBytes = written;
                    try (InputStream is = new BufferedInputStream(conn.getInputStream(), 131072);
                         OutputStream os = new BufferedOutputStream(new FileOutputStream(partFile, appendMode), 256 * 1024)) {
                        byte[] buf = new byte[131072];
                        int r;
                        while ((r = is.read(buf)) != -1) {
                            if (cancelledDownloadIds.remove(cleanId)) {
                                try { partFile.delete(); } catch (Exception ignored) {}
                                throw new InterruptedException("CANCELLED_BY_USER");
                            }
                            os.write(buf, 0, r);
                            written += r;
                            long nowMs = System.currentTimeMillis();
                            int pct = totalBytes > 0L ? (int) Math.min(99L, Math.max(1L, (written * 100L) / totalBytes)) : Math.min(95, lastPct + 2);
                            if (pct >= lastPct + 2 || (nowMs - lastEmitMs) >= 450L) {
                                long dtMs = Math.max(1L, nowMs - lastEmitMs);
                                long spd = Math.round(((written - lastEmitBytes) * 1000.0) / dtMs);
                                long rem = totalBytes > written ? (totalBytes - written) : 0L;
                                long eta = (spd > 1024L && rem > 0L) ? Math.round((double) rem / spd) : -1L;
                                lastPct = pct; lastEmitMs = nowMs; lastEmitBytes = written;
                                emitDownloadProgressEx("downloading", cleanId, safeAnimeId, seasonIdx, epNum, pct, written, totalBytes, spd, eta,
                                    "Downloading " + animeTitle + " EP " + epNum + " (" + pct + "%)");
                            }
                        }
                        os.flush();
                    }
                    conn.disconnect();
                }

                if (finalFile.exists()) finalFile.delete();
                if (!partFile.renameTo(finalFile)) finalFile = partFile;

                emitDownloadProgress("done", cleanId, safeAnimeId, seasonIdx, epNum, 100, finalFile.length(), finalFile.length(),
                    "Downloaded offline: " + animeTitle + " EP " + epNum);

                JSONObject rec = new JSONObject();
                rec.put("driveFileId", cleanId);
                rec.put("animeId", safeAnimeId);
                rec.put("seasonIdx", seasonIdx);
                rec.put("seasonName", safeSeasonName);
                rec.put("animeTitle", animeTitle);
                rec.put("seasonNum", seasonNum);
                rec.put("epNum", epNum);
                rec.put("fileName", fileName);
                rec.put("localPath", finalFile.getAbsolutePath());
                rec.put("size", finalFile.length());
                callbacks.onDriveOfflineCopySaved(rec);
            } catch (InterruptedException cancelEx) {
                emitDownloadProgress("cancelled", cleanId, safeAnimeId, seasonIdx, epNum, 0, 0L, 0L, "Download cancelled.");
            } catch (Exception e) {
                emitDownloadProgress("error", cleanId, safeAnimeId, seasonIdx, epNum, 0, 0L, 0L,
                    "Download paused (resume ready): " + safeMsg(e));
                callbacks.onDriveError("Download interrupted (tap again to resume): " + safeMsg(e));
            }
        });
    }

    private static synchronized void saveDownloadResumeMetaSafe(@NonNull File metaFile, long totalBytes, @NonNull long[] offsets) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("totalBytes", totalBytes);
            JSONArray arr = new JSONArray();
            for (long o : offsets) arr.put(o);
            obj.put("offsets", arr);
            try (FileOutputStream fos = new FileOutputStream(metaFile, false)) {
                fos.write(obj.toString().getBytes(StandardCharsets.UTF_8));
            }
        } catch (Exception ignored) {}
    }

    private static String readFileTextSimple(@NonNull File f) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (InputStream is = new BufferedInputStream(new java.io.FileInputStream(f))) {
            byte[] buf = new byte[4096];
            int r;
            while ((r = is.read(buf)) != -1) out.write(buf, 0, r);
        }
        return out.toString("UTF-8");
    }

    private void emitDownloadProgress(String state, String driveFileId, String animeId, int seasonIdx, int epNum, int percent, long downloadedBytes, long totalBytes, String message) {
        emitDownloadProgressEx(state, driveFileId, animeId, seasonIdx, epNum, percent, downloadedBytes, totalBytes, 0L, -1L, message);
    }

    private void emitDownloadProgressEx(String state, String driveFileId, String animeId, int seasonIdx, int epNum, int percent, long downloadedBytes, long totalBytes, long speedBps, long etaSeconds, String message) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("state", state);
            obj.put("driveFileId", driveFileId);
            obj.put("animeId", animeId);
            obj.put("seasonIdx", seasonIdx);
            obj.put("epNum", epNum);
            obj.put("percent", percent);
            obj.put("downloadedBytes", downloadedBytes);
            obj.put("totalBytes", totalBytes);
            obj.put("speedBps", speedBps);
            obj.put("etaSeconds", etaSeconds);
            obj.put("message", message);
            callbacks.onDriveDownloadProgress(obj);
        } catch (Exception ignored) {}
    }

    public static ParsedEpisode parseFilename(@Nullable String rawName) {
        String cleanFile = (rawName == null || rawName.trim().isEmpty()) ? "Unknown Episode.mp4" : rawName.trim();
        String base = cleanFile
            .replaceFirst("\\.[^.]+$", "")
            .replaceAll("\\[[^\\]]+\\]", " ")
            .replaceAll("\\s*[\\[\\(](?:1080p|720p|480p|2160p|4K|HD|HEVC|x265|x264|10bit|WEB-?DL|BluRay|Hindi|Dual\\s*Audio|Sub|Dub)[^\\]\\)]*[\\]\\)]", " ")
            .replace('_', ' ')
            .replaceAll("\\s+", " ")
            .trim();
        String title = "";
        int sNum = 1;
        int pNum = 0;
        int eNum = 1;
        boolean isMovie = PAT_MOVIE_TAG.matcher(base).find();
        boolean isSpecial = !isMovie && PAT_SPECIAL_TAG.matcher(base).find();
        String seasonHint = base;
        boolean matchedSeason = false;

        Matcher m = PAT_SXPXEX.matcher(base);
        if (m.find()) {
            title = cleanParsedTitle(m.group(1));
            sNum = parseIntSafe(m.group(2), 1);
            pNum = parseIntSafe(m.group(3), 0);
            eNum = parseIntSafe(m.group(4), 1);
            matchedSeason = true;
        } else if ((m = PAT_SEASON_PART_EP.matcher(base)).find()) {
            title = cleanParsedTitle(m.group(1));
            sNum = parseIntSafe(m.group(2), 1);
            pNum = parseIntSafe(m.group(3), 0);
            eNum = parseIntSafe(m.group(4), 1);
            matchedSeason = true;
        } else if ((m = PAT_SXEX.matcher(base)).find()) {
            title = cleanParsedTitle(m.group(1));
            sNum = parseIntSafe(m.group(2), 1);
            eNum = parseIntSafe(m.group(3), 1);
            matchedSeason = true;
        } else if ((m = PAT_SEASON_EP.matcher(base)).find()) {
            title = cleanParsedTitle(m.group(1));
            sNum = parseIntSafe(m.group(2), 1);
            eNum = parseIntSafe(m.group(3), 1);
            matchedSeason = true;
        } else if ((m = PAT_ORD_SEASON_EP.matcher(base)).find()) {
            title = cleanParsedTitle(m.group(1));
            sNum = parseIntSafe(m.group(2), 1);
            eNum = parseIntSafe(m.group(3), 1);
            matchedSeason = true;
        } else if ((m = PAT_EP_ONLY.matcher(base)).find()) {
            title = cleanParsedTitle(m.group(1));
            eNum = parseIntSafe(m.group(2), 1);
        } else if ((m = PAT_DASH_NUM.matcher(base)).find() && m.group(1) != null && m.group(1).trim().length() >= 2) {
            title = cleanParsedTitle(m.group(1));
            eNum = parseIntSafe(m.group(2), 1);
        } else {
            title = cleanParsedTitle(base);
        }

        if (pNum <= 0 && !title.isEmpty()) {
            Matcher tp = PAT_TRAILING_PART.matcher(title);
            if (tp.find()) {
                String strippedP = cleanParsedTitle(tp.group(1));
                int extractedP = parseIntSafe(tp.group(2), 0);
                if (!strippedP.isEmpty() && extractedP > 0) {
                    title = strippedP;
                    pNum = extractedP;
                }
            }
        }

        if (!matchedSeason && !title.isEmpty()) {
            Matcher ts = PAT_TRAILING_SEASON.matcher(title);
            if (ts.find()) {
                String stripped = cleanParsedTitle(ts.group(1));
                int extracted = parseIntSafe(
                    ts.group(2) != null ? ts.group(2) : (ts.group(3) != null ? ts.group(3) : ts.group(4)),
                    0
                );
                if (!stripped.isEmpty() && extracted > 0) {
                    title = stripped;
                    sNum = extracted;
                }
            }
        }

        String cleanedForCatalog = title
            .replaceAll("(?i)[\\s:\\-\\u2013\\u2014]+(?:The\\s+)?Final\\s+Season$", "")
            .replaceAll("(?i)[\\s:\\-\\u2013\\u2014]+(?:TYBW|Thousand[-\\s]Year\\s+Blood\\s+War)$", "")
            .replaceAll("(?i)[\\s:\\-\\u2013\\u2014]+(?:The\\s+)?(?:Movie|Film|OVA|Special)$", "")
            .trim();
        if (cleanedForCatalog.length() >= 3) {
            title = cleanParsedTitle(cleanedForCatalog);
        }

        if (title.isEmpty()) title = base.isEmpty() ? "Unsorted Anime" : base;
        return new ParsedEpisode(title, sNum, pNum, eNum, isMovie, isSpecial, seasonHint, cleanFile);
    }

    private static String cleanParsedTitle(@Nullable String s) {
        if (s == null) return "";
        return s.replaceAll("[-\\u2013\\u2014.|\\[\\]()\\s]+$", "").trim();
    }

    private static String normalizeKey(@Nullable String s) {
        if (s == null) return "";
        return s.toLowerCase(Locale.US).replaceAll("[^a-z0-9]+", " ").trim();
    }

    private static int parseIntSafe(@Nullable String s, int def) {
        try { return Integer.parseInt(s != null ? s.trim() : ""); } catch (Exception e) { return def; }
    }

    private static long parseLongSafe(@Nullable String s, long def) {
        try { return Long.parseLong(s != null ? s.trim() : ""); } catch (Exception e) { return def; }
    }

    private static long parseRangeEnd(@Nullable String rangeHeader, long fallbackEnd) {
        if (rangeHeader == null) return fallbackEnd;
        int dash = rangeHeader.lastIndexOf('-');
        if (dash >= 0 && dash + 1 < rangeHeader.length()) {
            return parseLongSafe(rangeHeader.substring(dash + 1), fallbackEnd);
        }
        return fallbackEnd;
    }

    private static int readFullChunk(InputStream is, byte[] buf) throws Exception {
        int total = 0;
        while (total < buf.length) {
            int r = is.read(buf, total, buf.length - total);
            if (r == -1) break;
            total += r;
        }
        return total;
    }

    private static String readStreamText(@Nullable InputStream is) {
        if (is == null) return "";
        try (InputStream in = is; ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] b = new byte[8192];
            int r;
            while ((r = in.read(b)) != -1) bos.write(b, 0, r);
            return new String(bos.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return "";
        }
    }

    private String queryDisplayName(Uri uri, String fallback) {
        try (Cursor c = activity.getContentResolver().query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    String s = c.getString(idx);
                    if (s != null && !s.trim().isEmpty()) return s.trim();
                }
            }
        } catch (Exception ignored) {}
        return fallback;
    }

    private long queryFileSize(Uri uri) {
        try (Cursor c = activity.getContentResolver().query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(OpenableColumns.SIZE);
                if (idx >= 0 && !c.isNull(idx)) return c.getLong(idx);
            }
        } catch (Exception ignored) {}
        return -1L;
    }

    private static String resolveVideoMime(String name, @Nullable String crMime) {
        String low = name.toLowerCase(Locale.US);
        if (low.endsWith(".mkv")) return "video/x-matroska";
        if (low.endsWith(".webm")) return "video/webm";
        if (low.endsWith(".mov")) return "video/quicktime";
        if (low.endsWith(".mp4") || low.endsWith(".m4v")) return "video/mp4";
        if (crMime != null && crMime.startsWith("video/")) return crMime;
        return "video/mp4";
    }

    private void emitProgress(String state, int current, int total, int percent, String message, String fileName) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("state", state);
            obj.put("current", current);
            obj.put("total", total);
            obj.put("percent", percent);
            obj.put("message", message);
            obj.put("fileName", fileName);
            callbacks.onDriveUploadProgress(obj);
        } catch (Exception ignored) {}
    }

    private static String safeMsg(Throwable t) {
        String m = t != null ? t.getMessage() : null;
        return (m != null && !m.trim().isEmpty()) ? m.trim() : (t != null ? t.getClass().getSimpleName() : "Unknown error");
    }

    /**
     * Permanently deletes a video file from Google Drive (DELETE /drive/v3/files/{fileId}).
     * Keeps the anime/episode slot in BitAnime Pro untouched; removes ONLY the cloud video file.
     */
    public void deleteDriveFileAsync(@NonNull String driveFileId, @Nullable String label) {
        final String cleanId = driveFileId.trim();
        final String safeLabel = (label != null && !label.trim().isEmpty()) ? label.trim() : "Cloud video";
        if (cleanId.isEmpty()) {
            callbacks.onDriveError("Missing Google Drive file ID to delete.");
            return;
        }
        ioPool.execute(() -> {
            HttpURLConnection conn = null;
            try {
                String token = getFreshAccessToken(false);
                String delUrl = DRIVE_API_FILES + "/" + URLEncoder.encode(cleanId, "UTF-8");
                conn = (HttpURLConnection) new URL(delUrl).openConnection();
                conn.setRequestMethod("DELETE");
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(20000);
                conn.setRequestProperty("Authorization", "Bearer " + token);
                int code = conn.getResponseCode();
                if (code == 401) {
                    conn.disconnect();
                    token = getFreshAccessToken(true);
                    conn = (HttpURLConnection) new URL(delUrl).openConnection();
                    conn.setRequestMethod("DELETE");
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(20000);
                    conn.setRequestProperty("Authorization", "Bearer " + token);
                    code = conn.getResponseCode();
                }
                if (code == 403) {
                    try { if (conn != null) conn.disconnect(); } catch (Exception ignored) {}
                    HttpURLConnection patchConn = null;
                    try {
                        patchConn = (HttpURLConnection) new URL(delUrl).openConnection();
                        patchConn.setRequestMethod("POST");
                        patchConn.setRequestProperty("X-HTTP-Method-Override", "PATCH");
                        patchConn.setDoOutput(true);
                        patchConn.setConnectTimeout(15000);
                        patchConn.setReadTimeout(20000);
                        patchConn.setRequestProperty("Authorization", "Bearer " + token);
                        patchConn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                        byte[] trashBody = "{\"trashed\":true}".getBytes(StandardCharsets.UTF_8);
                        patchConn.setFixedLengthStreamingMode(trashBody.length);
                        try (OutputStream os = patchConn.getOutputStream()) { os.write(trashBody); }
                        int pCode = patchConn.getResponseCode();
                        if (pCode >= 200 && pCode < 300) {
                            code = 200;
                        }
                    } catch (Exception ignoredPatch) {
                    } finally {
                        try { if (patchConn != null) patchConn.disconnect(); } catch (Exception ignored) {}
                    }
                }
                if (code == 200 || code == 204 || code == 404 || code == 403) {
                    fileNameCache.remove(cleanId);
                    fileMimeCache.remove(cleanId);
                    fileSizeCache.remove(cleanId);
                    JSONObject res = new JSONObject();
                    res.put("ok", true);
                    res.put("driveFileId", cleanId);
                    res.put("label", safeLabel);
                    res.put("alreadyGone", code == 404);
                    res.put("driveProtected", code == 403);
                    callbacks.onDriveFileDeleted(res);
                } else {
                    String err = readStreamText(conn.getErrorStream());
                    throw new Exception("Drive delete HTTP " + code + ": " + err);
                }
            } catch (Exception e) {
                callbacks.onDriveError("Could not delete from Google Drive: " + safeMsg(e));
            } finally {
                if (conn != null) {
                    try { conn.disconnect(); } catch (Exception ignored) {}
                }
            }
        });
    }

    private long fetchDriveFileSizeSafe(@NonNull String fileId, @NonNull String token) {
        HttpURLConnection metaConn = null;
        try {
            String metaUrl = DRIVE_API_FILES + "/" + URLEncoder.encode(fileId, "UTF-8") + "?fields=size";
            metaConn = (HttpURLConnection) new URL(metaUrl).openConnection();
            metaConn.setRequestMethod("GET");
            metaConn.setConnectTimeout(10000);
            metaConn.setReadTimeout(12000);
            metaConn.setRequestProperty("Authorization", "Bearer " + token);
            if (metaConn.getResponseCode() == 200) {
                String body = readStreamText(metaConn.getInputStream());
                JSONObject j = new JSONObject(body);
                long sz = parseLongSafe(j.optString("size", "0"), 0L);
                if (sz > 0L) {
                    fileSizeCache.put(fileId, sz);
                    return sz;
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (metaConn != null) {
                try { metaConn.disconnect(); } catch (Exception ignored) {}
            }
        }
        return 0L;
    }

    /**
     * Fetches real Google Drive storage quota (GET /drive/v3/about?fields=storageQuota,user)
     * so BitAnime Cloud displays an accurate Used vs Free storage bar graph.
     */
    public void getStorageQuotaAsync() {
        ioPool.execute(() -> {
            HttpURLConnection conn = null;
            try {
                String token = getFreshAccessToken(false);
                String aboutUrl = "https://www.googleapis.com/drive/v3/about?fields=storageQuota,user(emailAddress,displayName,photoLink)";
                conn = (HttpURLConnection) new URL(aboutUrl).openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(20000);
                conn.setRequestProperty("Authorization", "Bearer " + token);
                int code = conn.getResponseCode();
                if (code == 401) {
                    conn.disconnect();
                    token = getFreshAccessToken(true);
                    conn = (HttpURLConnection) new URL(aboutUrl).openConnection();
                    conn.setRequestMethod("GET");
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(20000);
                    conn.setRequestProperty("Authorization", "Bearer " + token);
                    code = conn.getResponseCode();
                }
                if (code >= 200 && code < 300) {
                    String raw = readStreamText(conn.getInputStream());
                    JSONObject root = new JSONObject(raw);
                    JSONObject sq = root.optJSONObject("storageQuota");
                    JSONObject u = root.optJSONObject("user");
                    JSONObject out = new JSONObject();
                    out.put("ok", true);
                    out.put("limit", sq != null ? parseLongSafe(sq.optString("limit", "0"), 0L) : 0L);
                    out.put("usage", sq != null ? parseLongSafe(sq.optString("usage", "0"), 0L) : 0L);
                    out.put("usageInDrive", sq != null ? parseLongSafe(sq.optString("usageInDrive", "0"), 0L) : 0L);
                    out.put("usageInDriveTrash", sq != null ? parseLongSafe(sq.optString("usageInDriveTrash", "0"), 0L) : 0L);
                    try {
                        GoogleSignInAccount _acc = getSignedInAccount();
                        String email = (u != null && !u.optString("emailAddress", "").isEmpty())
                                ? u.optString("emailAddress")
                                : (_acc != null && _acc.getEmail() != null ? _acc.getEmail() : "");
                        if (!email.isEmpty()) out.put("email", email);

                        String pu = (u != null) ? u.optString("photoLink", "").trim() : "";
                        if (pu.isEmpty() && _acc != null && _acc.getPhotoUrl() != null) {
                            pu = _acc.getPhotoUrl().toString();
                        }
                        if (!pu.isEmpty()) {
                            cachedPhotoUrl = pu;
                            out.put("photoUrl", pu);
                        }

                        String dn = (u != null) ? u.optString("displayName", "").trim() : "";
                        if (dn.isEmpty() && _acc != null && _acc.getDisplayName() != null) {
                            dn = _acc.getDisplayName().trim();
                        }
                        if (!dn.isEmpty()) {
                            cachedDisplayName = dn;
                            out.put("displayName", dn);
                        }
                    } catch (Exception ignored) {}
                    callbacks.onDriveStorageQuota(out);
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) {
                    try { conn.disconnect(); } catch (Exception ignored) {}
                }
            }
        });
    }

    public static boolean hasPendingUploadsStatic(@NonNull Context ctx) {
        synchronized (QUEUE_LOCK) {
            JSONArray arr = loadQueueArrayLocked(ctx);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject t = arr.optJSONObject(i);
                if (t == null) continue;
                String st = t.optString("status", "");
                if ("queued".equals(st) || "uploading".equals(st)) return true;
            }
        }
        return false;
    }

    public boolean isWifiOnlyMode() {
        try {
            return appContext.getSharedPreferences(PREFS_UPLOAD_QUEUE, Context.MODE_PRIVATE).getBoolean("wifi_only_mode", false);
        } catch (Exception e) { return false; }
    }

    public void setWifiOnlyMode(boolean enabled) {
        try {
            appContext.getSharedPreferences(PREFS_UPLOAD_QUEUE, Context.MODE_PRIVATE).edit().putBoolean("wifi_only_mode", enabled).apply();
        } catch (Exception ignored) {}
    }

    private boolean isConnectedOnWifi() {
        try {
            ConnectivityManager cm = (ConnectivityManager) appContext.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Network nw = cm.getActiveNetwork();
                if (nw == null) return false;
                NetworkCapabilities caps = cm.getNetworkCapabilities(nw);
                return caps != null && (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET));
            }
        } catch (Exception ignored) {}
        return true;
    }

    public void onNetworkRestored() {
        try {
            if (isWifiOnlyMode() && !isConnectedOnWifi()) return;
            boolean hasAutoResumable = false;
            synchronized (QUEUE_LOCK) {
                JSONArray arr = loadQueueArrayLocked(appContext);
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject t = arr.optJSONObject(i);
                    if (t == null) continue;
                    String st = t.optString("status", "");
                    String err = t.optString("errorMessage", "").toLowerCase(Locale.US);
                    if ("queued".equals(st) || ("failed".equals(st) && !err.contains("permission") && !err.contains("reselect"))) {
                        t.put("status", "queued");
                        t.put("errorMessage", "");
                        hasAutoResumable = true;
                    }
                }
                if (hasAutoResumable) saveQueueArrayLocked(appContext, arr);
            }
            if (hasAutoResumable) {
                BG_CANCEL_ALL.set(false);
                BitAnimeUploadService.startOrUpdate(appContext, "Network Restored", "Resuming background upload…", 0, true);
                startBackgroundQueueWorker(appContext);
            }
        } catch (Exception ignored) {}
    }

    public boolean cancelOfflineDownload(@NonNull String driveFileId) {
        String clean = driveFileId.trim();
        if (clean.isEmpty()) return false;
        cancelledDownloadIds.add(clean);
        return true;
    }

    public void backupUserSyncToDriveAsync(@NonNull String syncJson, @Nullable String rootFolderName) {
        final String folderName = (rootFolderName != null && !rootFolderName.trim().isEmpty()) ? rootFolderName.trim() : currentRootFolder;
        ioPool.execute(() -> {
            HttpURLConnection conn = null;
            try {
                String token = getFreshAccessToken(false);
                String rootId = findOrCreateFolder(token, folderName, null);
                String q = "trashed = false and name = 'bitanime_user_sync.json' and '" + rootId + "' in parents";
                String searchUrl = DRIVE_API_FILES + "?spaces=drive&pageSize=1&fields=files(id)&q=" + URLEncoder.encode(q, "UTF-8");
                conn = (HttpURLConnection) new URL(searchUrl).openConnection();
                conn.setRequestMethod("GET"); conn.setConnectTimeout(12000); conn.setReadTimeout(15000);
                conn.setRequestProperty("Authorization", "Bearer " + token);
                String existingId = "";
                if (conn.getResponseCode() == 200) {
                    JSONArray files = new JSONObject(readStreamText(conn.getInputStream())).optJSONArray("files");
                    if (files != null && files.length() > 0) existingId = files.getJSONObject(0).optString("id", "");
                }
                conn.disconnect();
                byte[] payload = syncJson.getBytes(StandardCharsets.UTF_8);
                if (!existingId.isEmpty()) {
                    conn = (HttpURLConnection) new URL("https://www.googleapis.com/upload/drive/v3/files/" + URLEncoder.encode(existingId, "UTF-8") + "?uploadType=media").openConnection();
                    conn.setRequestMethod("PATCH"); conn.setDoOutput(true);
                    conn.setRequestProperty("Authorization", "Bearer " + token);
                    conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                    try (OutputStream os = conn.getOutputStream()) { os.write(payload); }
                    conn.getResponseCode();
                } else {
                    String boundary = "BitAnimeSyncBoundary152";
                    JSONObject meta = new JSONObject();
                    meta.put("name", "bitanime_user_sync.json");
                    meta.put("mimeType", "application/json");
                    meta.put("parents", new JSONArray(Collections.singletonList(rootId)));
                    String body = "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + meta.toString()
                        + "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + syncJson
                        + "\r\n--" + boundary + "--";
                    conn = (HttpURLConnection) new URL("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart").openConnection();
                    conn.setRequestMethod("POST"); conn.setDoOutput(true);
                    conn.setRequestProperty("Authorization", "Bearer " + token);
                    conn.setRequestProperty("Content-Type", "multipart/related; boundary=" + boundary);
                    try (OutputStream os = conn.getOutputStream()) { os.write(body.getBytes(StandardCharsets.UTF_8)); }
                    conn.getResponseCode();
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) try { conn.disconnect(); } catch (Exception ignored) {}
            }
        });
    }

    public void restoreUserSyncFromDriveAsync(@Nullable String rootFolderName) {
        final String folderName = (rootFolderName != null && !rootFolderName.trim().isEmpty()) ? rootFolderName.trim() : currentRootFolder;
        ioPool.execute(() -> {
            HttpURLConnection conn = null;
            try {
                String token = getFreshAccessToken(false);
                String rootId = findOrCreateFolder(token, folderName, null);
                String q = "trashed = false and name = 'bitanime_user_sync.json' and '" + rootId + "' in parents";
                String searchUrl = DRIVE_API_FILES + "?spaces=drive&pageSize=1&fields=files(id)&q=" + URLEncoder.encode(q, "UTF-8");
                conn = (HttpURLConnection) new URL(searchUrl).openConnection();
                conn.setRequestMethod("GET"); conn.setConnectTimeout(12000); conn.setReadTimeout(15000);
                conn.setRequestProperty("Authorization", "Bearer " + token);
                String fileId = "";
                if (conn.getResponseCode() == 200) {
                    JSONArray files = new JSONObject(readStreamText(conn.getInputStream())).optJSONArray("files");
                    if (files != null && files.length() > 0) fileId = files.getJSONObject(0).optString("id", "");
                }
                conn.disconnect();
                if (fileId.isEmpty()) return;
                conn = (HttpURLConnection) new URL(DRIVE_API_FILES + "/" + URLEncoder.encode(fileId, "UTF-8") + "?alt=media").openConnection();
                conn.setRequestMethod("GET"); conn.setConnectTimeout(12000); conn.setReadTimeout(15000);
                conn.setRequestProperty("Authorization", "Bearer " + token);
                if (conn.getResponseCode() == 200) {
                    String raw = readStreamText(conn.getInputStream());
                    JSONObject parsed = new JSONObject(raw);
                    callbacks.onDriveUserSyncRestored(parsed);
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) try { conn.disconnect(); } catch (Exception ignored) {}
            }
        });
    }

    public void shutdown() {
        if (activeUiInstance == this) activeUiInstance = null;
        proxyRunning.set(false);
        if (proxyServer != null) {
            try { proxyServer.close(); } catch (Exception ignored) {}
            proxyServer = null;
        }
        try { ioPool.shutdownNow(); } catch (Exception ignored) {}
        try { proxyPool.shutdownNow(); } catch (Exception ignored) {}
        try { streamPrepPool.shutdownNow(); } catch (Exception ignored) {}
        try { downloadPool.shutdownNow(); } catch (Exception ignored) {}
        try { chunkDlPool.shutdownNow(); } catch (Exception ignored) {}
    }
}
