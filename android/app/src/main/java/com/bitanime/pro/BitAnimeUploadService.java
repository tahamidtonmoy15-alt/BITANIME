package com.bitanime.pro;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.os.SystemClock;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

public class BitAnimeUploadService extends Service {
    public static final String CHANNEL_ID = "bitanime_cloud_upload_v1";
    public static final int NOTIF_ID = 41881;
    public static final String ACTION_UPDATE_PROGRESS = "com.bitanime.pro.action.UPDATE_UPLOAD_PROGRESS";
    public static final String ACTION_STOP = "com.bitanime.pro.action.STOP_UPLOAD_SERVICE";

    public static void startOrUpdate(@NonNull Context ctx, String title, String text, int percent, boolean indeterminate) {
        try {
            Context appCtx = ctx.getApplicationContext();
            Intent it = new Intent(appCtx, BitAnimeUploadService.class);
            it.setAction(ACTION_UPDATE_PROGRESS);
            it.putExtra("title", title != null ? title : "BitAnime Cloud Upload");
            it.putExtra("text", text != null ? text : "Uploading video in background…");
            it.putExtra("percent", Math.max(0, Math.min(100, percent)));
            it.putExtra("indeterminate", indeterminate);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) appCtx.startForegroundService(it);
            else appCtx.startService(it);
        } catch (Exception ignored) {}
    }

    public static void stopServiceSafe(@NonNull Context ctx) {
        try {
            Context appCtx = ctx.getApplicationContext();
            Intent it = new Intent(appCtx, BitAnimeUploadService.class);
            it.setAction(ACTION_STOP);
            appCtx.stopService(it);
        } catch (Exception ignored) {}
    }

    @Override
    public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && nm.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "BitAnime Cloud Uploads", NotificationManager.IMPORTANCE_LOW);
                ch.setShowBadge(false);
                nm.createNotificationChannel(ch);
            }
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : ACTION_UPDATE_PROGRESS;
        if (ACTION_STOP.equals(action)) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(STOP_FOREGROUND_REMOVE);
            else stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }
        String title = intent != null ? intent.getStringExtra("title") : "BitAnime Cloud Upload";
        String text = intent != null ? intent.getStringExtra("text") : "Uploading in background…";
        int percent = intent != null ? intent.getIntExtra("percent", 0) : 0;
        boolean indeterminate = intent != null && intent.getBooleanExtra("indeterminate", false);

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? (PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE) : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pi = PendingIntent.getActivity(this, 0, openIntent, piFlags);

        Notification notif = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_splash_bitanime_vector)
            .setContentTitle(title != null ? title : "BitAnime Cloud Upload")
            .setContentText(text != null ? text : "Uploading in background…")
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setProgress(100, percent, indeterminate)
            .setContentIntent(pi)
            .build();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else startForeground(NOTIF_ID, notif);
        } catch (Exception ignored) {}
        BitAnimeDriveManager.resumePersistedQueueFromService(getApplicationContext());
        return START_STICKY;
    }

    @Nullable @Override public IBinder onBind(Intent intent) { return null; }
}
