package com.bitanime.pro;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.provider.OpenableColumns;
import android.content.pm.ServiceInfo;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * User-visible foreground service for private Google Drive batch uploads.
 * The Activity/WebView can be closed while this service continues.
 */
public final class CloudUploadService extends Service {
    public static final String ACTION_START = "com.bitanime.pro.cloudupload.START";
    public static final String ACTION_STATE = "com.bitanime.pro.cloudupload.STATE";
    public static final String ACTION_STATE_CHANGED = "com.bitanime.pro.CLOUD_UPLOAD_STATE_CHANGED";
    private static final String CHANNEL_ID = "bitanime_cloud_upload";
    private static final int NOTIFICATION_ID = 15112;

    private ExecutorService worker;
    private PowerManager.WakeLock wakeLock;
    private volatile boolean working = false;
    private volatile boolean stopping = false;
    private volatile boolean timedOut = false;

    public static void startUpload(android.content.Context context, ArrayList<String> uriStrings, String accessToken) {
        startUpload(context, uriStrings, accessToken, false);
    }

    private static void startUpload(android.content.Context context, ArrayList<String> uriStrings, String accessToken, boolean resumeExisting) {
        Intent intent = new Intent(context, CloudUploadService.class);
        intent.setAction(ACTION_START);
        intent.putStringArrayListExtra("uris", uriStrings);
        intent.putExtra("access_token", accessToken == null ? "" : accessToken);
        intent.putExtra("resume_existing", resumeExisting);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ContextCompat.startForegroundService(context, intent);
        } else {
            context.startService(intent);
        }
    }

    public static void resumeUpload(android.content.Context context, String accessToken) {
        JSONArray stored = CloudUploadStateStore.readQueue(context);
        ArrayList<String> uris = new ArrayList<>();
        for (int i = 0; i < stored.length(); i++) {
            String value = stored.optString(i, "");
            if (!value.isEmpty()) uris.add(value);
        }
        if (!uris.isEmpty()) startUpload(context, uris, accessToken, true);
    }

    /** Restart a pending foreground service after the user reopens the app. */
    public static void resumeIfPending(android.content.Context context) {
        JSONObject state = CloudUploadStateStore.readState(context);
        String status = state.optString("status", "");
        if (!"uploading".equals(status) && !"queued".equals(status) && !"paused_timeout".equals(status)) return;
        String token = CloudUploadStateStore.readAccessToken(context);
        if (token.isEmpty()) return;
        JSONArray stored = CloudUploadStateStore.readQueue(context);
        ArrayList<String> uris = new ArrayList<>();
        for (int i = 0; i < stored.length(); i++) {
            String value = stored.optString(i, "");
            if (!value.isEmpty()) uris.add(value);
        }
        if (!uris.isEmpty()) startUpload(context, uris, token, true);
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        worker = Executors.newSingleThreadExecutor();
    }

    @Override
    public int onStartCommand(@Nullable Intent intent, int flags, int startId) {
        if (working) return START_STICKY;
        startForegroundNow(buildNotification("Preparing Cloud upload…", 0, true));

        ArrayList<String> uris = null;
        String token = "";
        boolean resumeExisting = intent == null;
        if (intent != null && ACTION_START.equals(intent.getAction())) {
            uris = intent.getStringArrayListExtra("uris");
            token = intent.getStringExtra("access_token");
            resumeExisting = intent.getBooleanExtra("resume_existing", false);
        } else if (intent == null) {
            JSONObject saved = CloudUploadStateStore.readState(this);
            String status = saved.optString("status", "");
            if (!"uploading".equals(status) && !"queued".equals(status) && !"paused_timeout".equals(status)) {
                stopAfterWork();
                return START_NOT_STICKY;
            }
            JSONArray queue = CloudUploadStateStore.readQueue(this);
            uris = new ArrayList<>();
            for (int i = 0; i < queue.length(); i++) {
                String uri = queue.optString(i, "");
                if (!uri.isEmpty()) uris.add(uri);
            }
            token = CloudUploadStateStore.readAccessToken(this);
        }

        if (uris == null || uris.isEmpty()) {
            stopAfterWork();
            return START_NOT_STICKY;
        }

        if (token == null || token.trim().isEmpty()) {
            setState("needs_auth", "Reconnect Google Drive to continue the saved upload.", null);
            updateNotification("Reconnect Google Drive to resume upload", 0, false);
            stopAfterWork();
            return START_NOT_STICKY;
        }

        try { CloudUploadStateStore.saveAccessToken(this, token); } catch (Exception ignored) {}
        JSONArray queue = new JSONArray();
        for (String uri : uris) queue.put(uri);
        CloudUploadStateStore.saveQueue(this, queue);

        JSONObject start = resumeExisting ? CloudUploadStateStore.readState(this) : new JSONObject();
        try {
            start.put("status", "queued");
            start.put("message", resumeExisting ? "Resuming saved Cloud upload…" : "Preparing your Cloud upload…");
            start.put("totalFiles", uris.size());
            if (!resumeExisting) {
                start.put("currentIndex", 0);
                start.put("currentFileName", "");
                start.put("processedFiles", 0);
                start.put("uploadedBytes", 0L);
                start.put("sentBytes", 0L);
                start.put("processedBytes", 0L);
                start.put("totalBytes", 0L);
                start.put("percent", 0);
                start.put("speedBytesPerSecond", 0L);
                start.put("etaSeconds", -1);
                start.put("startedAt", System.currentTimeMillis());
            }
            start.put("updatedAt", System.currentTimeMillis());
            start.put("sourceUris", queue);
        } catch (Exception ignored) {}
        CloudUploadStateStore.saveState(this, start);

        startForegroundNow(buildNotification("Preparing Cloud upload…", 0, true));
        working = true;
        stopping = false;
        timedOut = false;
        acquireWakeLock();
        final ArrayList<String> stableUris = new ArrayList<>(uris);
        final String stableToken = token.trim();
        worker.execute(() -> runUpload(stableUris, stableToken));
        return START_STICKY;
    }

    private void runUpload(ArrayList<String> uriStrings, String token) {
        JSONArray uploaded;
        long[] sizes = new long[uriStrings.size()];
        String[] names = new String[uriStrings.size()];
        long totalBytes = 0L;
        ArrayList<Uri> uris = new ArrayList<>();

        for (int i = 0; i < uriStrings.size(); i++) {
            Uri uri = Uri.parse(uriStrings.get(i));
            uris.add(uri);
            names[i] = queryName(uri);
            sizes[i] = querySize(uri);
            if (sizes[i] > 0) totalBytes += sizes[i];
        }
        if (totalBytes <= 0L) {
            finishWithError("Could not read the selected video sizes. Re-select the files and try again.", false);
            return;
        }

        JSONObject initial = CloudUploadStateStore.readState(this);
        try {
            initial.put("status", "uploading");
            initial.put("totalBytes", totalBytes);
            initial.put("totalFiles", uriStrings.size());
            initial.put("message", "Uploading to your private Google Drive…");
            initial.put("updatedAt", System.currentTimeMillis());
        } catch (Exception ignored) {}
        CloudUploadStateStore.saveState(this, initial);
        broadcastState("upload_state", initial);
        updateNotification("Uploading to Google Drive…", initial.optInt("percent", 0), true);

        BitAnimeDriveManager manager = new BitAnimeDriveManager(this);
        manager.setAccessToken(token);
        final long batchTotalBytes = totalBytes;
        final long[] lastSample = {System.currentTimeMillis()};
        final long[] lastNetworkBytes = {0L};
        final double[] smoothedSpeed = {0.0d};
        final int[] processedFiles = {0};
        final int[] skippedFiles = {0};
        final int[] failedFiles = {0};
        final int[] duplicateFiles = {0};
        final long[] progressByFile = new long[uriStrings.size()];
        final long[] uploadedByFile = new long[uriStrings.size()];
        final long[] sentByFile = new long[uriStrings.size()];
        final boolean[] processedByFile = new boolean[uriStrings.size()];
        final long[] networkSent = {0L};

        try {
            uploaded = manager.uploadBatch(uris, event -> {
                String type = event.optString("type", "");
                JSONObject data = event.optJSONObject("data");
                int oneBased = Math.max(1, event.optInt("index", 1));
                int idx = Math.min(uriStrings.size() - 1, oneBased - 1);
                long fileSize = idx >= 0 ? Math.max(0L, sizes[idx]) : 0L;
                long fileSent = data != null ? Math.max(0L, data.optLong("fileBytesSent", 0L)) : 0L;
                if (idx >= 0 && ("upload_sending".equals(type) || "upload_progress".equals(type))) {
                    long safeFileSent = Math.min(fileSize, fileSent);
                    sentByFile[idx] = Math.max(sentByFile[idx], safeFileSent);
                    progressByFile[idx] = Math.max(progressByFile[idx], safeFileSent);
                    if ("upload_progress".equals(type)) {
                        uploadedByFile[idx] = Math.max(uploadedByFile[idx], safeFileSent);
                    }
                } else if (idx >= 0 && ("file_uploaded".equals(type) || "file_duplicate".equals(type) || "file_skipped".equals(type) || "file_error".equals(type))) {
                    if (!processedByFile[idx]) {
                        processedByFile[idx] = true;
                        processedFiles[0]++;
                    }
                    progressByFile[idx] = fileSize;
                    if ("file_uploaded".equals(type)) {
                        sentByFile[idx] = fileSize;
                        uploadedByFile[idx] = fileSize;
                    } else if ("file_duplicate".equals(type)) {
                        duplicateFiles[0]++; // Already present in the private Drive library; no network bytes sent.
                    } else if ("file_skipped".equals(type)) {
                        skippedFiles[0]++;
                    } else if ("file_error".equals(type)) {
                        failedFiles[0]++;
                    }
                }
                long processedBytes = 0L;
                long uploadedBytes = 0L;
                long sentBytes = 0L;
                for (int i = 0; i < progressByFile.length; i++) {
                    processedBytes += progressByFile[i];
                    uploadedBytes += uploadedByFile[i];
                    sentBytes += sentByFile[i];
                }
                networkSent[0] = sentBytes;
                long now = System.currentTimeMillis();
                long speedNow = 0L;
                if ("upload_sending".equals(type) || "upload_progress".equals(type)) {
                    long elapsed = Math.max(1L, now - lastSample[0]);
                    long delta = Math.max(0L, networkSent[0] - lastNetworkBytes[0]);
                    if (elapsed >= 350L && delta > 0L) {
                        double instant = delta * 1000.0d / elapsed;
                        smoothedSpeed[0] = smoothedSpeed[0] <= 0.0d ? instant : (smoothedSpeed[0] * 0.65d + instant * 0.35d);
                        lastSample[0] = now;
                        lastNetworkBytes[0] = networkSent[0];
                    }
                    speedNow = Math.max(0L, Math.round(smoothedSpeed[0]));
                }

                JSONObject state = CloudUploadStateStore.readState(CloudUploadService.this);
                try {
                    state.put("status", "uploading");
                    state.put("message", event.optString("message", "Uploading…"));
                    state.put("currentIndex", oneBased);
                    state.put("totalFiles", uriStrings.size());
                    state.put("currentFileName", data != null ? data.optString("name", names[idx]) : names[idx]);
                    state.put("fileBytesSent", fileSent);
                    state.put("fileBytesConfirmed", data != null ? data.optLong("fileBytesConfirmed", uploadedByFile[idx]) : uploadedByFile[idx]);
                    state.put("fileBytesTotal", fileSize);
                    state.put("sentBytes", Math.min(batchTotalBytes, sentBytes));
                    state.put("processedBytes", Math.min(batchTotalBytes, processedBytes));
                    state.put("uploadedBytes", Math.min(batchTotalBytes, uploadedBytes));
                    state.put("totalBytes", batchTotalBytes);
                    state.put("processedFiles", processedFiles[0]);
                    state.put("skippedFiles", skippedFiles[0]);
                    state.put("failedFiles", failedFiles[0]);
                    state.put("duplicateFiles", duplicateFiles[0]);
                    int pct = (int) Math.min(100L, Math.round(sentBytes * 100.0d / batchTotalBytes));
                    state.put("percent", pct);
                    state.put("confirmedPercent", (int) Math.min(100L, Math.round(uploadedBytes * 100.0d / batchTotalBytes)));
                    state.put("speedBytesPerSecond", speedNow);
                    long remaining = Math.max(0L, batchTotalBytes - processedBytes);
                    long eta = speedNow > 0L ? remaining / speedNow : -1L;
                    state.put("etaSeconds", eta);
                    state.put("updatedAt", now);
                    if (data != null && data.has("episodeKey")) state.put("lastEpisodeKey", data.optString("episodeKey"));
                } catch (Exception ignored) {}
                CloudUploadStateStore.saveState(CloudUploadService.this, state);
                broadcastState("upload_progress", state);
                updateNotification(notificationText(state), state.optInt("percent", 0), true);
            });

            JSONObject finalState = CloudUploadStateStore.readState(this);
            finalState.put("status", "syncing");
            finalState.put("message", "Upload batch finished. Syncing Cloud library…");
            finalState.put("percent", 100);
            finalState.put("skippedFiles", skippedFiles[0]);
            finalState.put("failedFiles", failedFiles[0]);
            finalState.put("duplicateFiles", duplicateFiles[0]);
            finalState.put("processedFiles", uriStrings.size());
            finalState.put("processedBytes", batchTotalBytes);
            finalState.put("totalBytes", batchTotalBytes);
            finalState.put("updatedAt", System.currentTimeMillis());
            CloudUploadStateStore.saveState(this, finalState);
            broadcastState("upload_state", finalState);
            updateNotification("Upload complete · Syncing library…", 100, true);

            JSONArray files = manager.syncLibrary();
            JSONObject syncData = new JSONObject();
            syncData.put("files", files);
            syncData.put("count", files.length());
            JSONObject event = new JSONObject();
            event.put("type", "library_sync_complete");
            event.put("message", "Cloud library synced.");
            event.put("data", syncData);
            broadcastEvent(event);

            JSONObject complete = CloudUploadStateStore.readState(this);
            boolean hasFailures = failedFiles[0] > 0;
            complete.put("status", hasFailures ? "completed_with_errors" : (skippedFiles[0] > 0 ? "completed_with_warnings" : "completed"));
            complete.put("message", hasFailures
                    ? ("Upload finished with " + failedFiles[0] + " failed file(s). Retry the batch to resume.")
                    : (skippedFiles[0] > 0
                        ? ("Upload finished. " + skippedFiles[0] + " file(s) were skipped because their names or metadata need attention.")
                        : "All selected videos have been processed."));
            complete.put("percent", hasFailures ? complete.optInt("percent", 0) : 100);
            complete.put("skippedFiles", skippedFiles[0]);
            complete.put("failedFiles", failedFiles[0]);
            complete.put("duplicateFiles", duplicateFiles[0]);
            complete.put("processedFiles", processedFiles[0]);
            complete.put("sentBytes", complete.optLong("sentBytes", 0L));
            complete.put("processedBytes", complete.optLong("processedBytes", 0L));
            complete.put("uploadedBytes", complete.optLong("uploadedBytes", 0L));
            complete.put("totalBytes", batchTotalBytes);
            complete.put("speedBytesPerSecond", 0L);
            complete.put("etaSeconds", hasFailures ? -1L : 0L);
            complete.put("completedAt", System.currentTimeMillis());
            complete.put("updatedAt", System.currentTimeMillis());
            CloudUploadStateStore.saveState(this, complete);
            if (!hasFailures) CloudUploadStateStore.clearQueue(this);
            broadcastState("upload_complete", complete);
            updateNotification("Cloud upload complete ✓", 100, false);
            stopAfterWork();
        } catch (Exception error) {
            if (timedOut) return;
            String message = safeMessage(error);
            boolean needsAuth = message.contains("HTTP 401") || message.contains("HTTP 403")
                    || message.toLowerCase(Locale.ROOT).contains("expired") || message.toLowerCase(Locale.ROOT).contains("auth");
            finishWithError(needsAuth ? "Google Drive permission expired. Reconnect to retry the saved batch." : "Upload paused: " + message, needsAuth);
        }
    }

    private void finishWithError(String message, boolean needsAuth) {
        JSONObject state = CloudUploadStateStore.readState(this);
        try {
            state.put("status", needsAuth ? "needs_auth" : "failed");
            state.put("message", message);
            state.put("updatedAt", System.currentTimeMillis());
            state.put("speedBytesPerSecond", 0L);
            state.put("etaSeconds", -1);
        } catch (Exception ignored) {}
        CloudUploadStateStore.saveState(this, state);
        broadcastState("upload_state", state);
        updateNotification(message, state.optInt("percent", 0), false);
        stopAfterWork();
    }

    private void stopAfterWork() {
        working = false;
        stopping = true;
        releaseWakeLock();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(STOP_FOREGROUND_REMOVE);
        else stopForeground(true);
        stopSelf();
    }

    private void setState(String status, String message, JSONObject data) {
        JSONObject state = CloudUploadStateStore.readState(this);
        try {
            state.put("status", status);
            state.put("message", message);
            state.put("updatedAt", System.currentTimeMillis());
        } catch (Exception ignored) {}
        CloudUploadStateStore.saveState(this, state);
        broadcastState("upload_state", state);
    }

    private void broadcastState(String type, JSONObject state) {
        try {
            JSONObject event = new JSONObject();
            event.put("type", type);
            event.put("message", state.optString("message", ""));
            event.put("data", state);
            broadcastEvent(event);
        } catch (Exception ignored) {}
    }

    private void broadcastEvent(JSONObject event) {
        Intent intent = new Intent(ACTION_STATE_CHANGED);
        intent.setPackage(getPackageName());
        intent.putExtra("event_json", event.toString());
        sendBroadcast(intent);
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID, "BitAnime Cloud Upload", NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Shows real progress while videos upload to your private Google Drive.");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) manager.createNotificationChannel(channel);
        }
    }

    private void startForegroundNow(Notification notification) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private Notification buildNotification(String text, int progress, boolean ongoing) {
        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pending = PendingIntent.getActivity(
                this, 15112, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_splash_bitanime_vector)
                .setContentTitle("BitAnime Cloud Upload")
                .setContentText(text)
                .setSubText("Private Google Drive")
                .setContentIntent(pending)
                .setOnlyAlertOnce(true)
                .setOngoing(ongoing)
                .setCategory(NotificationCompat.CATEGORY_PROGRESS)
                .setPriority(NotificationCompat.PRIORITY_LOW);
        if (ongoing) builder.setProgress(100, Math.max(0, Math.min(100, progress)), false);
        else builder.setProgress(0, 0, false);
        return builder.build();
    }

    private void updateNotification(String text, int progress, boolean ongoing) {
        Notification notification = buildNotification(text, progress, ongoing);
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (manager != null) manager.notify(NOTIFICATION_ID, notification);
    }

    private String notificationText(JSONObject state) {
        long sent = state.optLong("sentBytes", state.optLong("processedBytes", 0L));
        long total = state.optLong("totalBytes", 0L);
        String file = state.optString("currentFileName", "Video");
        return state.optInt("percent", 0) + "% · " + formatBytes(sent) + " / " + formatBytes(total) + " · " + file;
    }

    private String queryName(Uri uri) {
        try (Cursor c = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int i = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (i >= 0 && c.getString(i) != null) return c.getString(i);
            }
        } catch (Exception ignored) {}
        String last = uri.getLastPathSegment();
        return last == null ? "Video" : last;
    }

    private long querySize(Uri uri) {
        try (Cursor c = getContentResolver().query(uri, new String[]{OpenableColumns.SIZE}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int i = c.getColumnIndex(OpenableColumns.SIZE);
                if (i >= 0) return c.getLong(i);
            }
        } catch (Exception ignored) {}
        return -1L;
    }

    private void acquireWakeLock() {
        try {
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, getPackageName() + ":CloudUpload");
                wakeLock.setReferenceCounted(false);
                wakeLock.acquire(6L * 60L * 60L * 1000L);
            }
        } catch (Exception ignored) {}
    }

    private void releaseWakeLock() {
        try { if (wakeLock != null && wakeLock.isHeld()) wakeLock.release(); } catch (Exception ignored) {}
        wakeLock = null;
    }

    private String safeMessage(Exception error) {
        String message = error == null ? "" : error.getMessage();
        if (message == null || message.trim().isEmpty()) return "Unknown upload error.";
        if (message.length() > 220) return message.substring(0, 220);
        return message;
    }

    private String formatBytes(long bytes) {
        if (bytes >= 1024L * 1024L * 1024L) return String.format(Locale.US, "%.2f GB", bytes / 1073741824.0d);
        if (bytes >= 1024L * 1024L) return String.format(Locale.US, "%.1f MB", bytes / 1048576.0d);
        return String.format(Locale.US, "%.1f KB", bytes / 1024.0d);
    }

    @Override
    public void onTimeout(int startId, int fgsType) {
        timedOut = true;
        JSONObject state = CloudUploadStateStore.readState(this);
        try {
            state.put("status", "paused_timeout");
            state.put("message", "Android paused this long-running upload. Reopen BitAnime and tap Resume to continue from the last Drive-confirmed byte.");
            state.put("updatedAt", System.currentTimeMillis());
            state.put("speedBytesPerSecond", 0L);
            state.put("etaSeconds", -1L);
        } catch (Exception ignored) {}
        CloudUploadStateStore.saveState(this, state);
        broadcastState("upload_state", state);
        updateNotification("Upload paused by Android · Reopen BitAnime to resume", state.optInt("percent", 0), false);
        working = false;
        releaseWakeLock();
        if (worker != null) {
            try { worker.shutdownNow(); } catch (Exception ignored) {}
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(STOP_FOREGROUND_REMOVE);
        else stopForeground(true);
        stopSelf(startId);
    }

    @Override
    public void onDestroy() {
        working = false;
        releaseWakeLock();
        if (worker != null) {
            try { worker.shutdownNow(); } catch (Exception ignored) {}
        }
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) { return null; }
}
