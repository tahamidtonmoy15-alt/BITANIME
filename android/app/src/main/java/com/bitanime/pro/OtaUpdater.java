package com.bitanime.pro;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;

import androidx.appcompat.app.AlertDialog;
import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class OtaUpdater {
    private final ExecutorService pool = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private long lastCheckedMs = 0L;

    public void onHostActivityResumed(Activity activity) {
        long now = System.currentTimeMillis();
        if (now - lastCheckedMs < 6 * 3600_000L) return;
        lastCheckedMs = now;
        checkForUpdate(activity, false);
    }

    public void checkForUpdate(Activity activity, boolean manual) {
        String repo = BuildConfig.OTA_REPO;
        if (repo == null || repo.trim().isEmpty()) return;
        pool.execute(() -> {
            HttpURLConnection conn = null;
            try {
                String urlStr = "https://github.com/" + repo.trim() + "/releases/latest/download/latest.json";
                conn = (HttpURLConnection) new URL(urlStr).openConnection();
                conn.setConnectTimeout(10000);
                conn.setReadTimeout(12000);
                if (conn.getResponseCode() != 200) return;
                String body = readUtf8(conn.getInputStream());
                JSONObject meta = new JSONObject(body);
                int remoteCode = meta.optInt("versionCode", 0);
                String remoteName = meta.optString("versionName", "");
                String apkUrl = meta.optString("apkUrl", "");
                String expectedSha = meta.optString("sha256", "");
                JSONArray notes = meta.optJSONArray("releaseNotes");
                String noteText = (notes != null && notes.length() > 0) ? notes.optString(0, "") : "New update available.";

                if (remoteCode > BuildConfig.VERSION_CODE && !apkUrl.isEmpty()) {
                    mainHandler.post(() -> {
                        if (activity.isFinishing()) return;
                        new AlertDialog.Builder(activity)
                                .setTitle("BitAnime Pro v" + remoteName + " Available")
                                .setMessage(noteText)
                                .setPositiveButton("Update Now", (d, w) -> downloadAndInstall(activity, apkUrl, expectedSha, remoteName))
                                .setNegativeButton("Later", null)
                                .show();
                    });
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private void downloadAndInstall(Activity activity, String apkUrl, String expectedSha, String verName) {
        pool.execute(() -> {
            HttpURLConnection conn = null;
            try {
                conn = (HttpURLConnection) new URL(apkUrl).openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(30000);
                if (conn.getResponseCode() != 200) return;
                File out = new File(activity.getCacheDir(), "BitAnime-Pro-v" + verName + ".apk");
                MessageDigest md = MessageDigest.getInstance("SHA-256");
                try (InputStream is = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream fos = new FileOutputStream(out)) {
                    byte[] buf = new byte[65536];
                    int r;
                    while ((r = is.read(buf)) != -1) {
                        fos.write(buf, 0, r);
                        md.update(buf, 0, r);
                    }
                }
                if (expectedSha != null && !expectedSha.isEmpty()) {
                    StringBuilder hex = new StringBuilder();
                    for (byte b : md.digest()) hex.append(String.format("%02x", b));
                    if (!hex.toString().equalsIgnoreCase(expectedSha.trim())) {
                        out.delete();
                        return;
                    }
                }
                mainHandler.post(() -> {
                    Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".fileprovider", out);
                    Intent install = new Intent(Intent.ACTION_VIEW);
                    install.setDataAndType(uri, "application/vnd.android.package-archive");
                    install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    activity.startActivity(install);
                });
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private static String readUtf8(InputStream is) throws Exception {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int r;
        while ((r = is.read(buf)) != -1) baos.write(buf, 0, r);
        return baos.toString(StandardCharsets.UTF_8.name());
    }
}
