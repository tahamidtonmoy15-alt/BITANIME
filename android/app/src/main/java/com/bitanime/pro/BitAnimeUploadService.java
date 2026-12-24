package com.bitanime.pro;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

public class BitAnimeUploadService extends Service {
    private static final String CHANNEL_ID = "bitanime_cloud_upload";
    private static final int NOTIF_ID = 1758;
    private static final String EXTRA_TITLE = "title";
    private static final String EXTRA_TEXT = "text";
    private static final String EXTRA_PCT = "pct";
    private static final String EXTRA_DONE = "done";

    public static void startOrUpdate(Context ctx, String title, String text, int pct, boolean done) {
        Intent i = new Intent(ctx, BitAnimeUploadService.class);
        i.putExtra(EXTRA_TITLE, title);
        i.putExtra(EXTRA_TEXT, text);
        i.putExtra(EXTRA_PCT, pct);
        i.putExtra(EXTRA_DONE, done);
        if (done) {
            ctx.stopService(i);
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ctx.startForegroundService(i);
        } else {
            ctx.startService(i);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        ensureChannel();
        String title = intent != null ? intent.getStringExtra(EXTRA_TITLE) : "BitAnime Cloud Upload";
        String text = intent != null ? intent.getStringExtra(EXTRA_TEXT) : "Uploading episode...";
        int pct = intent != null ? intent.getIntExtra(EXTRA_PCT, 0) : 0;
        boolean done = intent != null && intent.getBooleanExtra(EXTRA_DONE, false);

        Notification notif = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_upload)
                .setContentTitle(title != null ? title : "BitAnime Cloud")
                .setContentText(text != null ? text : "")
                .setOngoing(!done)
                .setOnlyAlertOnce(true)
                .setProgress(100, Math.max(0, Math.min(100, pct)), pct <= 0)
                .build();

        startForeground(NOTIF_ID, notif);
        if (done) {
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID,
                    "BitAnime Cloud Uploads",
                    NotificationManager.IMPORTANCE_LOW
            );
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(ch);
        }
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
