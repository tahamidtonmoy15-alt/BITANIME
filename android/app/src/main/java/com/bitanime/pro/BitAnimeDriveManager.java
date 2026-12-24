package com.bitanime.pro;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.StatFs;
import android.provider.OpenableColumns;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import com.google.android.gms.auth.GoogleAuthUtil;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.Scope;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

public class BitAnimeDriveManager {
    public static final String SCOPE_DRIVE_FILE = "https://www.googleapis.com/auth/drive.file";
    private static final String DRIVE_API_FILES = "https://www.googleapis.com/drive/v3/files";
    private static final String DRIVE_API_ABOUT = "https://www.googleapis.com/drive/v3/about";
    private static final String DRIVE_UPLOAD_FILES = "https://www.googleapis.com/upload/drive/v3/files";
    private static final int CHUNK_SIZE_BYTES = 2 * 1024 * 1024; // 2 MiB resumable chunks

    public interface Callbacks {
        void onDriveStatus(JSONObject status);
        void onDriveQuota(JSONObject quota);
        void onDriveLibrarySynced(JSONObject payload);
        void onDriveStreamReady(String url, Map<String, String> headers, String title, long resumeMs);
        void onDriveUploadProgress(JSONObject snapshot);
        void onDriveDownloadProgress(JSONObject progress);
        void onDriveOfflineCopySaved(JSONObject rec);
        void onDriveFileDeleted(JSONObject res);
        void onDriveUserSyncRestored(JSONObject data);
        void onDriveUserSyncBackedUp(JSONObject data);
        void onDriveError(String message);
    }

    private final Context appContext;
    private final Callbacks callbacks;
    private GoogleSignInClient signInClient;

    private final ExecutorService ioPool = Executors.newCachedThreadPool();
    private final ExecutorService streamPrepPool = Executors.newCachedThreadPool();
    private final ExecutorService downloadPool = Executors.newFixedThreadPool(3);
    private final ExecutorService chunkDlPool = Executors.newFixedThreadPool(12);
    private final AtomicLong playRequestSeq = new AtomicLong(0L);
    private final AtomicBoolean cancelUploads = new AtomicBoolean(false);
    private final Set<String> cancelledDownloadIds = ConcurrentHashMap.newKeySet();
    private final Map<String, Long> fileSizeCache = new ConcurrentHashMap<>();
    private volatile long lastResumeRefreshMs = 0L;
    private volatile String cachedFolderId = null;
    private volatile String cachedFolderName = null;

    // Item 4c/4d/4e: live upload tracking, read by getUploadQueueState() and
    // used by retryOrResumeUploads(). Updated inside uploadLocalUriAsync.
    private final AtomicBoolean uploadRunning = new AtomicBoolean(false);
    private volatile String currentUploadFileName = "";
    private volatile long currentUploadedBytes = 0L;
    private volatile long currentUploadTotalBytes = 0L;
    private volatile int currentUploadPercent = 0;
    private volatile String lastUploadUriString = null;
    private volatile String lastUploadTitle = "";
    private volatile int lastUploadSeason = 1;
    private volatile int lastUploadEp = 1;
    private volatile boolean lastUploadFailed = false;

    public BitAnimeDriveManager(Context context, Callbacks callbacks) {
        this.appContext = context.getApplicationContext();
        this.callbacks = callbacks;
        initSignInClient();
        refreshSignInSilentlyIfAvailable();
    }

    private void initSignInClient() {
        GoogleSignInOptions gso = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestEmail()
                .requestScopes(new Scope(SCOPE_DRIVE_FILE))
                .build();
        signInClient = GoogleSignIn.getClient(appContext, gso);
    }

    public Intent getSignInIntent() {
        if (signInClient == null) initSignInClient();
        return signInClient.getSignInIntent();
    }

    public void handleSignInResult(Intent data, String rootFolder) {
        try {
            GoogleSignInAccount acc = GoogleSignIn.getSignedInAccountFromIntent(data).getResult();
            if (acc != null) {
                notifyCurrentStatus();
                getStorageQuotaAsync();
                syncLibraryAsync(rootFolder);
            }
        } catch (Exception e) {
            callbacks.onDriveError("Google Sign-In failed: " + e.getMessage());
        }
    }

    public void signOut() {
        if (signInClient != null) {
            signInClient.signOut().addOnCompleteListener(t -> notifyCurrentStatus());
        }
    }

    public void onHostActivityResumed() {
        long now = System.currentTimeMillis();
        if (now - lastResumeRefreshMs < 60_000L) return;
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
            if (signInClient != null) {
                signInClient.silentSignIn().addOnCompleteListener(task -> {
                    if (task != null && task.isSuccessful() && task.getResult() != null) {
                        notifyCurrentStatus();
                    }
                });
            }
        } catch (Exception ignored) {}
    }

    public JSONObject buildStatusJson() {
        JSONObject obj = new JSONObject();
        try {
            GoogleSignInAccount acc = GoogleSignIn.getLastSignedInAccount(appContext);
            boolean connected = acc != null && GoogleSignIn.hasPermissions(acc, new Scope(SCOPE_DRIVE_FILE));
            obj.put("connected", connected);
            obj.put("email", connected && acc.getEmail() != null ? acc.getEmail() : "");
            obj.put("displayName", connected && acc.getDisplayName() != null ? acc.getDisplayName() : "");
            Uri pu = connected ? acc.getPhotoUrl() : null;
            obj.put("photoUrl", pu != null ? pu.toString() : "");
        } catch (Exception ignored) {}
        return obj;
    }

    public void notifyCurrentStatus() {
        callbacks.onDriveStatus(buildStatusJson());
    }

    private String getFreshAccessToken(boolean invalidateFirst) throws Exception {
        GoogleSignInAccount acc = GoogleSignIn.getLastSignedInAccount(appContext);
        if (acc == null || acc.getAccount() == null) throw new Exception("Not signed in to Google Drive.");
        String scope = "oauth2:" + SCOPE_DRIVE_FILE;
        String token = GoogleAuthUtil.getToken(appContext, acc.getAccount(), scope);
        if (invalidateFirst && token != null) {
            GoogleAuthUtil.clearToken(appContext, token);
            token = GoogleAuthUtil.getToken(appContext, acc.getAccount(), scope);
        }
        return token;
    }

    public void getStorageQuotaAsync() {
        ioPool.execute(() -> {
            HttpURLConnection conn = null;
            try {
                String token = getFreshAccessToken(false);
                String url = DRIVE_API_ABOUT + "?fields=user(displayName,emailAddress,photoLink),storageQuota(limit,usage,usageInDrive,usageInDriveTrash)";
                conn = openJsonConn(url, "GET", token);
                if (conn.getResponseCode() == 401) {
                    conn.disconnect();
                    token = getFreshAccessToken(true);
                    conn = openJsonConn(url, "GET", token);
                }
                if (conn.getResponseCode() >= 200 && conn.getResponseCode() < 300) {
                    JSONObject raw = new JSONObject(readStreamText(conn.getInputStream()));
                    JSONObject q = raw.optJSONObject("storageQuota");
                    JSONObject u = raw.optJSONObject("user");
                    JSONObject out = new JSONObject();
                    out.put("limit", q != null ? q.optLong("limit", 0L) : 0L);
                    out.put("usage", q != null ? q.optLong("usage", 0L) : 0L);
                    out.put("usageInDrive", q != null ? q.optLong("usageInDrive", 0L) : 0L);
                    out.put("email", u != null ? u.optString("emailAddress", "") : "");
                    GoogleSignInAccount acc = GoogleSignIn.getLastSignedInAccount(appContext);
                    Uri pu = acc != null ? acc.getPhotoUrl() : null;
                    if (pu != null) out.put("photoUrl", pu.toString());
                    String dn = u != null ? u.optString("displayName", "") : "";
                    if ((dn == null || dn.trim().isEmpty()) && acc != null) dn = acc.getDisplayName();
                    if (dn != null && !dn.trim().isEmpty()) out.put("displayName", dn.trim());
                    callbacks.onDriveQuota(out);
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    /**
     * v2.0: resolve the "BITANIME CLOUD" folder id once (cached). Sync and
     * upload are scoped to this folder only — never the whole Drive.
     * Creates the folder if it does not exist yet.
     * Item 5: a 401 on either the lookup or the create retries ONCE with a
     * freshly invalidated token (getFreshAccessToken(true)). Any other error
     * is not retried and propagates as before.
     */
    private String resolveFolderId(String rootFolder, String token) throws Exception {
        String folderName = rootFolder != null && !rootFolder.trim().isEmpty() ? rootFolder.trim() : "BITANIME CLOUD";
        if (folderName.equals(cachedFolderName) && cachedFolderId != null) return cachedFolderId;
        String tok = token;
        Exception lastError = null;
        for (int attempt = 0; attempt < 2; attempt++) {
            String folderId = null;
            boolean authFailed = false;
            String q = "mimeType = 'application/vnd.google-apps.folder' and name = '" + folderName.replace("'", "\\'") + "' and trashed = false";
            String url = DRIVE_API_FILES + "?q=" + URLEncoder.encode(q, "UTF-8") + "&fields=files(id,name)&pageSize=5";
            HttpURLConnection conn = openJsonConn(url, "GET", tok);
            try {
                int code = conn.getResponseCode();
                if (code == 401) {
                    authFailed = true;
                } else if (code >= 200 && code < 300) {
                    JSONObject raw = new JSONObject(readStreamText(conn.getInputStream()));
                    JSONArray filesArr = raw.optJSONArray("files");
                    if (filesArr != null && filesArr.length() > 0) {
                        folderId = filesArr.optJSONObject(0).optString("id", "");
                    }
                }
            } finally {
                conn.disconnect();
            }
            if (!authFailed && (folderId == null || folderId.isEmpty())) {
                HttpURLConnection create = (HttpURLConnection) new URL(DRIVE_API_FILES).openConnection();
                create.setRequestMethod("POST");
                create.setDoOutput(true);
                create.setRequestProperty("Authorization", "Bearer " + tok);
                create.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                String body = new JSONObject()
                        .put("name", folderName)
                        .put("mimeType", "application/vnd.google-apps.folder")
                        .toString();
                try (OutputStream os = create.getOutputStream()) {
                    os.write(body.getBytes(StandardCharsets.UTF_8));
                }
                try {
                    int code = create.getResponseCode();
                    if (code == 401) {
                        authFailed = true;
                    } else if (code >= 200 && code < 300) {
                        JSONObject raw = new JSONObject(readStreamText(create.getInputStream()));
                        folderId = raw.optString("id", "");
                    }
                } finally {
                    create.disconnect();
                }
            }
            if (authFailed) {
                // Token expired mid-call: invalidate and retry once, then give up.
                lastError = new Exception("Drive auth expired while resolving folder: " + folderName);
                if (attempt == 0) {
                    try { tok = getFreshAccessToken(true); } catch (Exception e) { throw e; }
                    continue;
                }
                throw lastError;
            }
            if (folderId != null && !folderId.isEmpty()) {
                cachedFolderId = folderId;
                cachedFolderName = folderName;
                return folderId;
            }
            throw new Exception("Could not resolve Drive folder: " + folderName);
        }
        throw lastError != null ? lastError : new Exception("Could not resolve Drive folder: " + folderName);
    }

    public void syncLibraryAsync(String rootFolder) {
        ioPool.execute(() -> {
            HttpURLConnection conn = null;
            try {
                String token = getFreshAccessToken(false);
                String folderId = resolveFolderId(rootFolder, token);
                String q = "'" + folderId + "' in parents and trashed = false and mimeType != 'application/vnd.google-apps.folder' "
                        + "and (mimeType contains 'video/' or name contains '.mkv' or name contains '.mp4' "
                        + "or name contains '.webm' or name contains '.mov' or name contains '.avi' or name contains '.m4v')";
                String url = DRIVE_API_FILES + "?q=" + URLEncoder.encode(q, "UTF-8")
                        + "&fields=files(id,name,mimeType,size,modifiedTime,appProperties)&pageSize=200";
                conn = openJsonConn(url, "GET", token);
                if (conn.getResponseCode() == 401) {
                    conn.disconnect();
                    token = getFreshAccessToken(true);
                    conn = openJsonConn(url, "GET", token);
                }
                JSONObject raw = new JSONObject(readStreamText(conn.getInputStream()));
                JSONArray filesArr = raw.optJSONArray("files");
                JSONArray episodes = new JSONArray();
                if (filesArr != null) {
                    for (int i = 0; i < filesArr.length(); i++) {
                        JSONObject f = filesArr.optJSONObject(i);
                        if (f == null) continue;
                        String fid = f.optString("id", "").trim();
                        String fname = f.optString("name", "").trim();
                        String fmime = f.optString("mimeType", "").trim();
                        long fsize = f.optLong("size", 0L);
                        if (fid.isEmpty() || fname.isEmpty()) continue;
                        String fLow = fname.toLowerCase(Locale.US);
                        if (fLow.contains("bitanime_user_sync") || fLow.endsWith(".json")) continue;
                        fileSizeCache.put(fid, fsize);
                        JSONObject props = f.optJSONObject("appProperties");
                        JSONObject ep = new JSONObject();
                        ep.put("driveFileId", fid);
                        ep.put("fileName", fname);
                        ep.put("mimeType", fmime);
                        ep.put("size", fsize);
                        // v2.0: attribution comes ONLY from appProperties
                        // written at upload time (real values passed from JS).
                        // Never derive season/episode from filename or file
                        // index — unknown stays 0, it is never fabricated.
                        String titleFromProps = props != null ? props.optString("animeTitle", "").trim() : "";
                        ep.put("animeTitle", !titleFromProps.isEmpty() ? titleFromProps
                                : fname.replaceAll("\\.[^.]+$", "").replaceAll("\\[[^\\]]+\\]", " ").trim());
                        if (props != null && props.has("animeId")) ep.put("animeId", props.optString("animeId", ""));
                        ep.put("seasonNum", props != null ? props.optInt("seasonNum", 0) : 0);
                        ep.put("epNum", props != null ? props.optInt("epNum", 0) : 0);
                        episodes.put(ep);
                    }
                }
                JSONObject out = new JSONObject();
                out.put("episodes", episodes);
                callbacks.onDriveLibrarySynced(out);
            } catch (Exception e) {
                callbacks.onDriveError("Cloud sync failed: " + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    public void playEpisodeAsync(@NonNull String driveFileId, @NonNull String title, long resumeMs) {
        final String cleanId = driveFileId.trim();
        final long mySeq = playRequestSeq.incrementAndGet();
        streamPrepPool.execute(() -> {
            try {
                String token = getFreshAccessToken(false);
                String streamUrl = DRIVE_API_FILES + "/" + URLEncoder.encode(cleanId, "UTF-8") + "?alt=media&acknowledgeAbuse=true";
                Map<String, String> headers = new HashMap<>();
                headers.put("Authorization", "Bearer " + token);
                if (mySeq != playRequestSeq.get()) return;
                callbacks.onDriveStreamReady(streamUrl, headers, title, resumeMs);
            } catch (Exception e) {
                callbacks.onDriveError("Stream prep failed: " + e.getMessage());
            }
        });
    }

    public void uploadLocalUriAsync(Uri uri, String animeTitle, int seasonNum, int epNum) {
        cancelUploads.set(false);
        uploadRunning.set(true);
        lastUploadFailed = false;
        currentUploadFileName = "";
        currentUploadedBytes = 0L;
        currentUploadTotalBytes = 0L;
        currentUploadPercent = 0;
        ioPool.execute(() -> {
            try {
                String token = getFreshAccessToken(false);
                String fileName = queryFileName(uri);
                long totalBytes = queryFileSize(uri);
                currentUploadFileName = fileName;
                currentUploadTotalBytes = totalBytes;
                // v2.0: upload INTO the BITANIME CLOUD folder and store the
                // real attribution (passed from JS) in appProperties so sync
                // can read it back. No parents = Drive root (the old bug).
                String folderId = resolveFolderId("BITANIME CLOUD", token);
                String metaJson = new JSONObject()
                        .put("name", fileName)
                        .put("parents", new JSONArray().put(folderId))
                        .put("appProperties", new JSONObject()
                                .put("bitanimeManaged", "1")
                                .put("animeTitle", animeTitle != null ? animeTitle : "Anime")
                                .put("seasonNum", String.valueOf(Math.max(1, seasonNum)))
                                .put("epNum", String.valueOf(Math.max(1, epNum))))
                        .toString();

                HttpURLConnection init = (HttpURLConnection) new URL(DRIVE_UPLOAD_FILES + "?uploadType=resumable").openConnection();
                init.setRequestMethod("POST");
                init.setDoOutput(true);
                init.setRequestProperty("Authorization", "Bearer " + token);
                init.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                init.setRequestProperty("X-Upload-Content-Type", "video/mp4");
                if (totalBytes > 0) init.setRequestProperty("X-Upload-Content-Length", String.valueOf(totalBytes));
                try (OutputStream os = init.getOutputStream()) {
                    os.write(metaJson.getBytes(StandardCharsets.UTF_8));
                }
                String uploadUrl = init.getHeaderField("Location");
                init.disconnect();
                if (uploadUrl == null || uploadUrl.isEmpty()) throw new Exception("No resumable upload Location header.");

                byte[] buf = new byte[CHUNK_SIZE_BYTES];
                long offset = 0L;
                try (InputStream is = appContext.getContentResolver().openInputStream(uri)) {
                    if (is == null) throw new Exception("Cannot open selected video file.");
                    while (!cancelUploads.get()) {
                        int read = readFully(is, buf);
                        if (read <= 0) break;
                        long endByte = offset + read - 1;
                        long t0 = System.currentTimeMillis();
                        HttpURLConnection put = (HttpURLConnection) new URL(uploadUrl).openConnection();
                        put.setRequestMethod("PUT");
                        put.setDoOutput(true);
                        put.setFixedLengthStreamingMode(read);
                        put.setRequestProperty("Content-Type", "video/mp4");
                        put.setRequestProperty("Content-Range", "bytes " + offset + "-" + endByte + "/" + (totalBytes > 0 ? totalBytes : "*"));
                        try (OutputStream os = new BufferedOutputStream(put.getOutputStream(), 131072)) {
                            os.write(buf, 0, read);
                        }
                        int code = put.getResponseCode();
                        put.disconnect();
                        offset += read;
                        long dt = Math.max(120L, System.currentTimeMillis() - t0);
                        long spd = Math.round((read * 1000.0) / dt);
                        int pct = totalBytes > 0 ? (int) Math.min(100L, (offset * 100L) / totalBytes) : 50;
                        currentUploadedBytes = offset;
                        currentUploadPercent = pct;
                        BitAnimeUploadService.startOrUpdate(appContext, "Uploading " + animeTitle, pct + "%", pct, code == 200 || code == 201);
                        JSONObject snap = new JSONObject()
                                .put("isRunning", !(code == 200 || code == 201))
                                .put("percent", pct)
                                .put("uploadedBytes", offset)
                                .put("totalBytes", totalBytes)
                                .put("speedBps", spd);
                        callbacks.onDriveUploadProgress(snap);
                        if (code == 200 || code == 201) break;
                    }
                }
                BitAnimeUploadService.startOrUpdate(appContext, "", "", 100, true);
                if (cancelUploads.get()) currentUploadPercent = 0;
                uploadRunning.set(false);
                syncLibraryAsync("BITANIME CLOUD");
            } catch (Exception e) {
                // Item 4d: remember the failed upload so retryOrResumeUploads()
                // can re-run it with the same attribution.
                lastUploadUriString = uri != null ? uri.toString() : null;
                lastUploadTitle = animeTitle != null ? animeTitle : "Anime";
                lastUploadSeason = Math.max(1, seasonNum);
                lastUploadEp = Math.max(1, epNum);
                lastUploadFailed = true;
                uploadRunning.set(false);
                BitAnimeUploadService.startOrUpdate(appContext, "", "", 0, true);
                callbacks.onDriveError("Upload failed: " + e.getMessage());
            }
        });
    }

    public void deleteDriveFileAsync(@NonNull String driveFileId, @NonNull String label) {
        ioPool.execute(() -> {
            HttpURLConnection conn = null;
            try {
                String token = getFreshAccessToken(false);
                String url = DRIVE_API_FILES + "/" + URLEncoder.encode(driveFileId.trim(), "UTF-8");
                conn = openJsonConn(url, "DELETE", token);
                int code = conn.getResponseCode();
                conn.disconnect();
                if (code == 403) {
                    HttpURLConnection patch = openJsonConn(url, "POST", token);
                    patch.setRequestProperty("X-HTTP-Method-Override", "PATCH");
                    patch.setDoOutput(true);
                    try (OutputStream os = patch.getOutputStream()) {
                        os.write("{\"trashed\":true}".getBytes(StandardCharsets.UTF_8));
                    }
                    code = patch.getResponseCode();
                    patch.disconnect();
                }
                JSONObject res = new JSONObject()
                        .put("ok", code == 200 || code == 204 || code == 404 || code == 403)
                        .put("driveFileId", driveFileId.trim())
                        .put("label", label)
                        .put("driveProtected", code == 403);
                callbacks.onDriveFileDeleted(res);
            } catch (Exception e) {
                callbacks.onDriveError("Delete failed: " + e.getMessage());
            }
        });
    }

    public void downloadOfflineCopyAsync(
            @NonNull String driveFileId, @Nullable String animeId, int seasonIdx,
            @NonNull String animeTitle, int seasonNum, int epNum, @NonNull String fileName, @NonNull File vaultDir
    ) {
        final String cleanId = driveFileId.trim();
        cancelledDownloadIds.remove(cleanId);
        downloadPool.execute(() -> {
            try {
                if (!vaultDir.exists()) vaultDir.mkdirs();
                StatFs sf = new StatFs(vaultDir.getAbsolutePath());
                if (sf.getAvailableBytes() < 180L * 1024L * 1024L) {
                    callbacks.onDriveError("Low device storage (<180 MB free).");
                    return;
                }
                String token = getFreshAccessToken(false);
                String streamUrl = DRIVE_API_FILES + "/" + URLEncoder.encode(cleanId, "UTF-8") + "?alt=media&acknowledgeAbuse=true";
                long totalBytes = fileSizeCache.containsKey(cleanId) ? fileSizeCache.get(cleanId) : 0L;
                String ext = fileName.toLowerCase(Locale.US).endsWith(".mkv") ? ".mkv" : ".mp4";
                String safeKey = animeTitle.toLowerCase(Locale.US).replaceAll("[^a-z0-9]+", "_") + "_s" + seasonNum + "_e" + epNum + "_" + cleanId.replaceAll("[^a-zA-Z0-9_-]", "");
                File partFile = new File(vaultDir, safeKey + ext + ".part");
                File finalFile = new File(vaultDir, safeKey + ext);

                if (totalBytes >= 6L * 1024L * 1024L) {
                    final int PARTS = 6;
                    final long partSize = (totalBytes + PARTS - 1) / PARTS;
                    try (RandomAccessFile raf = new RandomAccessFile(partFile, "rw")) {
                        raf.setLength(totalBytes);
                    }
                    AtomicLong doneBytes = new AtomicLong(0L);
                    AtomicReference<Exception> err = new AtomicReference<>(null);
                    CountDownLatch latch = new CountDownLatch(PARTS);
                    for (int p = 0; p < PARTS; p++) {
                        final long start = p * partSize;
                        final long end = Math.min(totalBytes - 1, (p + 1) * partSize - 1);
                        chunkDlPool.execute(() -> {
                            HttpURLConnection c = null;
                            try {
                                c = (HttpURLConnection) new URL(streamUrl).openConnection();
                                c.setRequestProperty("Authorization", "Bearer " + token);
                                c.setRequestProperty("Range", "bytes=" + start + "-" + end);
                                try (InputStream is = new BufferedInputStream(c.getInputStream(), 262144);
                                     RandomAccessFile raf = new RandomAccessFile(partFile, "rw")) {
                                    raf.seek(start);
                                    byte[] b = new byte[262144];
                                    int r;
                                    while ((r = is.read(b)) != -1) {
                                        if (cancelledDownloadIds.contains(cleanId) || err.get() != null) break;
                                        raf.write(b, 0, r);
                                        long d = doneBytes.addAndGet(r);
                                        int pct = (int) Math.min(99L, (d * 100L) / totalBytes);
                                        callbacks.onDriveDownloadProgress(new JSONObject()
                                                .put("state", "downloading").put("driveFileId", cleanId)
                                                .put("animeId", animeId).put("seasonIdx", seasonIdx).put("epNum", epNum).put("percent", pct));
                                    }
                                }
                            } catch (Exception ex) {
                                err.compareAndSet(null, ex);
                            } finally {
                                if (c != null) c.disconnect();
                                latch.countDown();
                            }
                        });
                    }
                    latch.await();
                    if (err.get() != null) throw err.get();
                } else {
                    HttpURLConnection c = (HttpURLConnection) new URL(streamUrl).openConnection();
                    c.setRequestProperty("Authorization", "Bearer " + token);
                    try (InputStream is = new BufferedInputStream(c.getInputStream());
                         OutputStream os = new BufferedOutputStream(new FileOutputStream(partFile))) {
                        byte[] b = new byte[65536];
                        int r;
                        while ((r = is.read(b)) != -1) os.write(b, 0, r);
                    }
                    c.disconnect();
                }
                if (finalFile.exists()) finalFile.delete();
                partFile.renameTo(finalFile);
                callbacks.onDriveOfflineCopySaved(new JSONObject()
                        .put("driveFileId", cleanId).put("animeId", animeId).put("seasonIdx", seasonIdx)
                        .put("epNum", epNum).put("localPath", finalFile.getAbsolutePath()).put("size", finalFile.length()));
            } catch (Exception e) {
                callbacks.onDriveError("Offline download failed: " + e.getMessage());
            }
        });
    }

    public void cancelDownload(String driveFileId) {
        if (driveFileId != null) cancelledDownloadIds.add(driveFileId.trim());
    }

    public void cancelUploads() {
        cancelUploads.set(true);
    }

    // ---- Item 4: user-sync backup / restore + upload-queue state ----------

    private static final String USER_SYNC_FILE_NAME = "bitanime_user_sync.json";

    // Find bitanime_user_sync.json inside the folder; "" when absent.
    private String findSyncFileId(String folderId, String token) throws Exception {
        String q = "name = '" + USER_SYNC_FILE_NAME + "' and '" + folderId + "' in parents and trashed = false";
        String url = DRIVE_API_FILES + "?q=" + URLEncoder.encode(q, "UTF-8") + "&fields=files(id,name)&pageSize=5";
        HttpURLConnection conn = openJsonConn(url, "GET", token);
        try {
            if (conn.getResponseCode() == 401) {
                conn.disconnect();
                token = getFreshAccessToken(true);
                conn = openJsonConn(url, "GET", token);
            }
            if (conn.getResponseCode() >= 200 && conn.getResponseCode() < 300) {
                JSONObject raw = new JSONObject(readStreamText(conn.getInputStream()));
                JSONArray filesArr = raw.optJSONArray("files");
                if (filesArr != null && filesArr.length() > 0) {
                    return filesArr.optJSONObject(0).optString("id", "");
                }
            }
            return "";
        } finally {
            conn.disconnect();
        }
    }

    // 4a: upload/replace bitanime_user_sync.json in the BITANIME CLOUD folder.
    // Existing file -> PATCH content (uploadType=media); missing -> create
    // with uploadType=multipart + parents. Emits onDriveUserSyncBackedUp.
    public void backupUserSyncAsync(String jsonPayload, String rootFolder) {
        final String payload = jsonPayload != null ? jsonPayload : "{}";
        ioPool.execute(() -> {
            HttpURLConnection conn = null;
            try {
                String token = getFreshAccessToken(false);
                String folderId = resolveFolderId(rootFolder, token);
                String existingId = findSyncFileId(folderId, token);
                byte[] body = payload.getBytes(StandardCharsets.UTF_8);
                if (existingId != null && !existingId.isEmpty()) {
                    String url = DRIVE_UPLOAD_FILES + "/" + URLEncoder.encode(existingId, "UTF-8") + "?uploadType=media";
                    conn = (HttpURLConnection) new URL(url).openConnection();
                    conn.setRequestMethod("PATCH");
                    conn.setDoOutput(true);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(25000);
                    conn.setRequestProperty("Authorization", "Bearer " + token);
                    conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                    conn.setFixedLengthStreamingMode(body.length);
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write(body);
                    }
                    int code = conn.getResponseCode();
                    conn.disconnect();
                    conn = null;
                    if (code == 401) {
                        token = getFreshAccessToken(true);
                        backupUserSyncAsync(payload, rootFolder);
                        return;
                    }
                    if (code < 200 || code >= 300) throw new Exception("Sync backup PATCH failed (HTTP " + code + ").");
                    callbacks.onDriveUserSyncBackedUp(new JSONObject()
                            .put("ok", true).put("fileId", existingId).put("replaced", true));
                } else {
                    String boundary = "bitanime_sync_" + System.currentTimeMillis();
                    String meta = new JSONObject()
                            .put("name", USER_SYNC_FILE_NAME)
                            .put("mimeType", "application/json")
                            .put("parents", new JSONArray().put(folderId))
                            .toString();
                    ByteArrayOutputStream multipart = new ByteArrayOutputStream();
                    multipart.write(("--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n").getBytes(StandardCharsets.UTF_8));
                    multipart.write(meta.getBytes(StandardCharsets.UTF_8));
                    multipart.write(("\r\n--" + boundary + "\r\nContent-Type: application/json\r\n\r\n").getBytes(StandardCharsets.UTF_8));
                    multipart.write(body);
                    multipart.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
                    byte[] multiBody = multipart.toByteArray();
                    String url = DRIVE_UPLOAD_FILES + "?uploadType=multipart";
                    conn = (HttpURLConnection) new URL(url).openConnection();
                    conn.setRequestMethod("POST");
                    conn.setDoOutput(true);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(25000);
                    conn.setRequestProperty("Authorization", "Bearer " + token);
                    conn.setRequestProperty("Content-Type", "multipart/related; boundary=" + boundary);
                    conn.setFixedLengthStreamingMode(multiBody.length);
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write(multiBody);
                    }
                    int code = conn.getResponseCode();
                    String resp = readStreamText(code >= 200 && code < 300 ? conn.getInputStream() : conn.getErrorStream());
                    conn.disconnect();
                    conn = null;
                    if (code == 401) {
                        token = getFreshAccessToken(true);
                        backupUserSyncAsync(payload, rootFolder);
                        return;
                    }
                    if (code < 200 || code >= 300) throw new Exception("Sync backup create failed (HTTP " + code + ").");
                    String newId = "";
                    try { newId = new JSONObject(resp).optString("id", ""); } catch (Exception ignored) {}
                    callbacks.onDriveUserSyncBackedUp(new JSONObject()
                            .put("ok", true).put("fileId", newId).put("replaced", false));
                }
            } catch (Exception e) {
                callbacks.onDriveError("Sync backup failed: " + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    // 4b: download bitanime_user_sync.json (alt=media). Missing file emits
    // onDriveUserSyncRestored {"found":false}; success emits
    // {"found":true,"data":<parsed sync object>}.
    public void restoreUserSyncAsync(String rootFolder) {
        ioPool.execute(() -> {
            HttpURLConnection conn = null;
            try {
                String token = getFreshAccessToken(false);
                String folderId = resolveFolderId(rootFolder, token);
                String fileId = findSyncFileId(folderId, token);
                if (fileId == null || fileId.isEmpty()) {
                    callbacks.onDriveUserSyncRestored(new JSONObject().put("found", false));
                    return;
                }
                String url = DRIVE_API_FILES + "/" + URLEncoder.encode(fileId, "UTF-8") + "?alt=media";
                conn = openJsonConn(url, "GET", token);
                if (conn.getResponseCode() == 401) {
                    conn.disconnect();
                    token = getFreshAccessToken(true);
                    conn = openJsonConn(url, "GET", token);
                }
                if (conn.getResponseCode() >= 200 && conn.getResponseCode() < 300) {
                    String text = readStreamText(conn.getInputStream());
                    JSONObject data;
                    try {
                        data = new JSONObject(text);
                    } catch (Exception parseErr) {
                        data = new JSONObject().put("raw", text);
                    }
                    callbacks.onDriveUserSyncRestored(new JSONObject()
                            .put("found", true).put("fileId", fileId).put("data", data));
                } else {
                    callbacks.onDriveUserSyncRestored(new JSONObject().put("found", false));
                }
            } catch (Exception e) {
                callbacks.onDriveError("Sync restore failed: " + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    // 4c: synchronous snapshot of the current upload state.
    public JSONObject getUploadQueueState() {
        JSONObject out = new JSONObject();
        try {
            out.put("isRunning", uploadRunning.get() && !cancelUploads.get());
            out.put("fileName", currentUploadFileName != null ? currentUploadFileName : "");
            out.put("percent", currentUploadPercent);
            out.put("uploadedBytes", currentUploadedBytes);
            out.put("totalBytes", currentUploadTotalBytes);
            out.put("lastFailed", lastUploadFailed);
        } catch (Exception ignored) {}
        return out;
    }

    // 4d: re-run the last failed upload with its original attribution.
    // No-op when nothing failed (or the URI was a one-shot content URI that
    // can no longer be opened — that failure surfaces via onDriveError).
    public void retryOrResumeUploads() {
        if (!lastUploadFailed || lastUploadUriString == null || lastUploadUriString.isEmpty()) return;
        if (uploadRunning.get()) return;
        final String uriStr = lastUploadUriString;
        final String title = lastUploadTitle;
        final int season = lastUploadSeason;
        final int ep = lastUploadEp;
        lastUploadFailed = false;
        lastUploadUriString = null;
        try {
            Uri uri = Uri.parse(uriStr);
            uploadLocalUriAsync(uri, title, season, ep);
        } catch (Exception e) {
            lastUploadFailed = true;
            lastUploadUriString = uriStr;
            callbacks.onDriveError("Upload retry failed: " + e.getMessage());
        }
    }

    // 4e: clear the tracked upload state (finished / cancelled uploads).
    public void clearFinishedUploads() {
        uploadRunning.set(false);
        cancelUploads.set(false);
        currentUploadFileName = "";
        currentUploadedBytes = 0L;
        currentUploadTotalBytes = 0L;
        currentUploadPercent = 0;
        lastUploadFailed = false;
        lastUploadUriString = null;
        lastUploadTitle = "";
        lastUploadSeason = 1;
        lastUploadEp = 1;
    }

    public void shutdown() {
        ioPool.shutdownNow();
        streamPrepPool.shutdownNow();
        downloadPool.shutdownNow();
        chunkDlPool.shutdownNow();
    }

    private HttpURLConnection openJsonConn(String url, String method, String token) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setRequestMethod(method);
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(25000);
        conn.setRequestProperty("Authorization", "Bearer " + token);
        conn.setRequestProperty("Accept", "application/json");
        return conn;
    }

    private String queryFileName(Uri uri) {
        try (Cursor c = appContext.getContentResolver().query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) return c.getString(idx);
            }
        } catch (Exception ignored) {}
        return "episode_" + System.currentTimeMillis() + ".mp4";
    }

    private long queryFileSize(Uri uri) {
        try (Cursor c = appContext.getContentResolver().query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(OpenableColumns.SIZE);
                if (idx >= 0) return c.getLong(idx);
            }
        } catch (Exception ignored) {}
        return 0L;
    }

    private static int readFully(InputStream is, byte[] buf) throws Exception {
        int off = 0;
        while (off < buf.length) {
            int r = is.read(buf, off, buf.length - off);
            if (r == -1) break;
            off += r;
        }
        return off;
    }

    private static String readStreamText(InputStream is) throws Exception {
        if (is == null) return "";
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int r;
        while ((r = is.read(buf)) != -1) out.write(buf, 0, r);
        return out.toString(StandardCharsets.UTF_8.name());
    }
}
