package com.bitanime.pro;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.provider.OpenableColumns;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;
import android.content.pm.ServiceInfo;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;

/** User-visible foreground service that owns Cloud upload independently of MainActivity/WebView. */
public final class CloudUploadService extends Service {
    public static final String ACTION_START="com.bitanime.pro.CLOUD_UPLOAD_START";
    public static final String ACTION_CANCEL="com.bitanime.pro.CLOUD_UPLOAD_CANCEL";
    public static final String ACTION_STATE="com.bitanime.pro.CLOUD_UPLOAD_STATE";
    public static final String ACTION_STATE_CHANGED="com.bitanime.pro.CLOUD_UPLOAD_STATE_CHANGED";
    private static final String CHANNEL="bitanime_cloud_upload";
    private static final int NOTIFICATION_ID=15112;

    private volatile BitAnimeDriveManager manager;
    private volatile boolean active=false;
    private volatile boolean timingOut=false;
    private PowerManager.WakeLock wakeLock;
    private long[] fileSizes=new long[0];
    private long[] confirmedByFile=new long[0];
    private long[] sentByFile=new long[0];
    private boolean[] finishedByFile=new boolean[0];
    private long lastSampleAt=0L,lastSampleSent=0L,lastNotifyAt=0L;
    private double smoothSpeed=0d;
    private int failedFiles=0,duplicateFiles=0,skippedFiles=0;

    public static void start(Context context,ArrayList<Uri> uris,String rootFolder){
        JSONArray queue=new JSONArray();for(Uri uri:uris)if(uri!=null)queue.put(uri.toString());
        CloudUploadStateStore.saveQueue(context,queue,rootFolder);
        Intent i=new Intent(context,CloudUploadService.class);i.setAction(ACTION_START);
        if(Build.VERSION.SDK_INT>=26)ContextCompat.startForegroundService(context,i);else context.startService(i);
    }
    public static void resumeIfPending(Context context){
        JSONObject state=CloudUploadStateStore.readState(context);
        String status=state.optString("status","");
        if(!("uploading".equals(status)||"queued".equals(status)||"paused_timeout".equals(status)))return;
        resumeSaved(context);
    }
    public static void resumeSaved(Context context){
        JSONArray queue=CloudUploadStateStore.readQueue(context);if(queue.length()==0)return;
        Intent i=new Intent(context,CloudUploadService.class);i.setAction(ACTION_START);
        if(Build.VERSION.SDK_INT>=26)ContextCompat.startForegroundService(context,i);else context.startService(i);
    }
    public static void cancel(Context context){
        Intent i=new Intent(context,CloudUploadService.class);i.setAction(ACTION_CANCEL);context.startService(i);
    }

    @Override public void onCreate(){super.onCreate();createChannel();}

    @Override public int onStartCommand(@Nullable Intent intent,int flags,int startId){
        startForegroundNow(notification("Preparing Cloud upload…",0,true));
        if(intent!=null&&ACTION_CANCEL.equals(intent.getAction())){
            if(manager!=null)manager.cancelUpload();
            saveStatus("paused","Upload paused by you. Your saved progress can be resumed.",false);
            stopTransfer(false);return START_NOT_STICKY;
        }
        if(active)return START_STICKY;

        JSONArray queue=CloudUploadStateStore.readQueue(this);
        ArrayList<Uri> uris=new ArrayList<>();
        for(int n=0;n<queue.length();n++){String raw=queue.optString(n,"");if(!raw.isEmpty())uris.add(Uri.parse(raw));}
        if(uris.isEmpty()){saveStatus("failed","No saved file access is available. Select the videos again.",false);stopTransfer(false);return START_NOT_STICKY;}

        active=true;timingOut=false;failedFiles=0;duplicateFiles=0;skippedFiles=0;smoothSpeed=0d;
        fileSizes=new long[uris.size()];confirmedByFile=new long[uris.size()];sentByFile=new long[uris.size()];finishedByFile=new boolean[uris.size()];
        long total=0L;JSONArray names=new JSONArray();
        for(int n=0;n<uris.size();n++){fileSizes[n]=fileSize(uris.get(n));if(fileSizes[n]>0)total+=fileSizes[n];names.put(fileName(uris.get(n)));}
        final long batchTotalBytes=total;
        JSONObject state=CloudUploadStateStore.readState(this);
        if(!"uploading".equals(state.optString("status")) && !"paused_timeout".equals(state.optString("status")) && !"failed".equals(state.optString("status")) && !"needs_auth".equals(state.optString("status"))){
            state=new JSONObject();
            try{state.put("startedAt",System.currentTimeMillis());state.put("processedBytes",0);state.put("uploadedBytes",0);state.put("sentBytes",0);state.put("percent",0);}catch(Exception ignored){}
        }
        try{
            state.put("status","queued");state.put("message","Preparing "+uris.size()+" video(s) for private Google Drive upload…");
            state.put("totalFiles",uris.size());state.put("totalBytes",batchTotalBytes);state.put("fileNames",names);state.put("updatedAt",System.currentTimeMillis());
        }catch(Exception ignored){}
        CloudUploadStateStore.saveState(this,state);broadcast("upload_state",state);
        acquireWakeLock();

        BitAnimeDriveManager.Callbacks callback=new BitAnimeDriveManager.Callbacks(){
            @Override public void onDriveStatusChanged(@NonNull JSONObject status){}
            @Override public void onDriveSynced(@NonNull JSONObject payload){
                JSONObject done=CloudUploadStateStore.readState(CloudUploadService.this);
                try{
                    done.put("status",failedFiles>0?"completed_with_errors":(skippedFiles>0?"completed_with_warnings":"completed"));
                    done.put("message",failedFiles>0?("Upload finished with "+failedFiles+" failed item(s). Tap Resume / Retry to retry the saved batch."):
                            (skippedFiles>0?("Upload finished; "+skippedFiles+" item(s) need attention."):"All selected videos uploaded and Cloud library synced."));
                    done.put("percent",failedFiles>0?done.optInt("percent",0):100);
                    done.put("failedFiles",failedFiles);done.put("duplicateFiles",duplicateFiles);done.put("skippedFiles",skippedFiles);
                    done.put("processedBytes",done.optLong("processedBytes",0));done.put("totalBytes",batchTotalBytes);
                    done.put("etaSeconds",failedFiles>0?-1:0);done.put("speedBytesPerSecond",0);
                    done.put("completedAt",System.currentTimeMillis());done.put("updatedAt",System.currentTimeMillis());
                    JSONArray files=payload.optJSONArray("episodes");done.put("cloudEpisodeCount",files==null?0:files.length());
                }catch(Exception ignored){}
                CloudUploadStateStore.saveState(CloudUploadService.this,done);
                if(failedFiles==0)CloudUploadStateStore.clearQueue(CloudUploadService.this);
                broadcast("upload_complete",done);updateNotification(done.optString("message","Cloud upload complete"),done.optInt("percent",100),false);
                stopTransfer(false);
            }
            @Override public void onDriveUploadProgress(@NonNull JSONObject progress){handleUploadProgress(progress,uris.size(),total);}
            @Override public void onDriveError(@NonNull String message){
                if(timingOut)return;
                String lower=message==null?"":message.toLowerCase(Locale.ROOT);
                boolean auth=lower.contains("401")||lower.contains("403")||lower.contains("permission")||lower.contains("consent")||lower.contains("sign in");
                saveStatus(auth?"needs_auth":"failed",message==null?"Cloud upload failed.":message,true);
                stopTransfer(false);
            }
            @Override public void onDriveStreamReady(@NonNull String url,@NonNull String title,long resumeMs,@NonNull java.util.Map<String,String> headers){}
            @Override public void onDriveDownloadProgress(@NonNull JSONObject progress){}
            @Override public void onDriveOfflineCopySaved(@NonNull JSONObject record){}
            @Override public void onDriveFileDeleted(@NonNull JSONObject result){}
            @Override public void onDriveStorageQuota(@NonNull JSONObject quota){}
        };

        manager=new BitAnimeDriveManager(getApplicationContext(),callback);
        manager.uploadSelectedVideosAsync(uris,CloudUploadStateStore.readRoot(this));
        return START_STICKY;
    }

    private void handleUploadProgress(JSONObject p,int totalFiles,long totalBytes){
        if(timingOut)return;
        String phase=p.optString("state","");
        int idx=Math.max(0,Math.min(totalFiles-1,p.optInt("current",1)-1));
        long fileSent=Math.max(0,p.optLong("fileBytesSent",0));
        long fileConfirmed=Math.max(0,p.optLong("fileBytesConfirmed",0));
        if(idx>=0&&idx<totalFiles){
            sentByFile[idx]=Math.max(sentByFile[idx],Math.min(fileSizes[idx],fileSent));
            confirmedByFile[idx]=Math.max(confirmedByFile[idx],Math.min(fileSizes[idx],fileConfirmed));
            if("item_done".equals(phase)){
                finishedByFile[idx]=true;
                confirmedByFile[idx]=fileSizes[idx];
                sentByFile[idx]=fileSizes[idx];
            }else if("duplicate".equals(phase)){
                finishedByFile[idx]=true;
                duplicateFiles++;
            }else if("item_error".equals(phase)){finishedByFile[idx]=true;failedFiles++;}
        }
        long sent=0,confirmed=0,processed=0;int complete=0;
        for(int i=0;i<totalFiles;i++){
            sent+=sentByFile[i];confirmed+=confirmedByFile[i];
            if(finishedByFile[i]){processed+=fileSizes[i];complete++;}
            else if(i==idx){processed+=Math.max(0,Math.min(fileSizes[i],fileSent));}
        }
        long now=System.currentTimeMillis();long speed=0;
        if(now-lastSampleAt>=350L){
            long delta=Math.max(0,sent-lastSampleSent),elapsed=Math.max(1,now-lastSampleAt);
            if(delta>0){double instant=delta*1000d/elapsed;smoothSpeed=smoothSpeed<=0?instant:(smoothSpeed*.65d+instant*.35d);}
            lastSampleAt=now;lastSampleSent=sent;
        }
        speed=Math.max(0,Math.round(smoothSpeed));
        long eta=speed>0&&totalBytes>processed?(totalBytes-processed)/speed:-1;
        JSONObject state=CloudUploadStateStore.readState(this);
        try{
            state.put("status","uploading");state.put("message",p.optString("message","Uploading to BITANIME CLOUD…"));
            state.put("currentIndex",p.optInt("current",0));state.put("totalFiles",totalFiles);
            state.put("currentFileName",p.optString("fileName",""));
            state.put("fileBytesSent",fileSent);state.put("fileBytesConfirmed",fileConfirmed);
            state.put("sentBytes",sent);state.put("uploadedBytes",confirmed);
            state.put("processedBytes",Math.min(totalBytes,processed));state.put("totalBytes",totalBytes);
            state.put("processedFiles",complete);state.put("failedFiles",failedFiles);state.put("duplicateFiles",duplicateFiles);
            int percent=totalBytes>0?(int)Math.min(100,Math.round(processed*100d/totalBytes)):p.optInt("percent",0);
            state.put("percent",percent);state.put("confirmedPercent",totalBytes>0?(int)Math.min(100,Math.round(confirmed*100d/totalBytes)):0);
            state.put("speedBytesPerSecond",speed);state.put("etaSeconds",eta);state.put("updatedAt",now);
        }catch(Exception ignored){}
        CloudUploadStateStore.saveState(this,state);broadcast("upload_progress",state);
        if(now-lastNotifyAt>=1000L||"item_done".equals(phase)||"item_error".equals(phase)||"duplicate".equals(phase)){
            lastNotifyAt=now;updateNotification(notificationText(state),state.optInt("percent",0),true);
        }
        if("complete".equals(phase)){
            try{state.put("status","syncing");state.put("message",p.optString("message","Upload finished. Syncing Cloud library…"));}catch(Exception ignored){}
            CloudUploadStateStore.saveState(this,state);broadcast("upload_state",state);
        }
    }

    private void saveStatus(String status,String message,boolean preserveQueue){
        JSONObject state=CloudUploadStateStore.readState(this);
        try{state.put("status",status);state.put("message",message);state.put("updatedAt",System.currentTimeMillis());state.put("speedBytesPerSecond",0);state.put("etaSeconds",-1);}catch(Exception ignored){}
        CloudUploadStateStore.saveState(this,state);broadcast("upload_state",state);
        if(!preserveQueue)CloudUploadStateStore.clearQueue(this);
    }
    private void broadcast(String type,JSONObject data){
        try{JSONObject event=new JSONObject();event.put("type",type);event.put("message",data.optString("message",""));event.put("data",data);Intent i=new Intent(ACTION_STATE_CHANGED);i.setPackage(getPackageName());i.putExtra("event_json",event.toString());sendBroadcast(i);}catch(Exception ignored){}
    }
    private void createChannel(){if(Build.VERSION.SDK_INT>=26){NotificationChannel ch=new NotificationChannel(CHANNEL,"BitAnime Cloud Upload",NotificationManager.IMPORTANCE_LOW);ch.setDescription("Progress of private Google Drive uploads");getSystemService(NotificationManager.class).createNotificationChannel(ch);}}
    private Notification notification(String message,int progress,boolean ongoing){
        Intent open=new Intent(this,MainActivity.class);open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi=PendingIntent.getActivity(this,15112,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b=Build.VERSION.SDK_INT>=26?new Notification.Builder(this,CHANNEL):new Notification.Builder(this);
        b.setSmallIcon(android.R.drawable.stat_sys_upload).setContentTitle("BitAnime Cloud Upload").setContentText(message).setContentIntent(pi).setOnlyAlertOnce(true).setOngoing(ongoing);
        if(ongoing)b.setProgress(100,Math.max(0,Math.min(100,progress)),false);
        return b.build();
    }
    private void startForegroundNow(Notification n){if(Build.VERSION.SDK_INT>=29)startForeground(NOTIFICATION_ID,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);else startForeground(NOTIFICATION_ID,n);}
    private void updateNotification(String msg,int pct,boolean ongoing){NotificationManager nm=(NotificationManager)getSystemService(NOTIFICATION_SERVICE);if(nm!=null)nm.notify(NOTIFICATION_ID,notification(msg,pct,ongoing));}
    private String notificationText(JSONObject d){long sent=d.optLong("sentBytes",0),total=d.optLong("totalBytes",0);return d.optInt("percent",0)+"% · "+fmt(sent)+" / "+fmt(total)+" · "+d.optString("currentFileName","Video");}
    private long fileSize(Uri uri){try(Cursor c=getContentResolver().query(uri,new String[]{OpenableColumns.SIZE},null,null,null)){if(c!=null&&c.moveToFirst()){int i=c.getColumnIndex(OpenableColumns.SIZE);if(i>=0)return Math.max(0,c.getLong(i));}}catch(Exception ignored){}return 0;}
    private String fileName(Uri uri){try(Cursor c=getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){if(c!=null&&c.moveToFirst()){int i=c.getColumnIndex(OpenableColumns.DISPLAY_NAME);if(i>=0)return c.getString(i);}}catch(Exception ignored){}return uri.getLastPathSegment();}
    private String fmt(long n){if(n>=1073741824L)return String.format(Locale.US,"%.2f GB",n/1073741824d);if(n>=1048576L)return String.format(Locale.US,"%.1f MB",n/1048576d);return String.format(Locale.US,"%.1f KB",n/1024d);}
    private void acquireWakeLock(){try{PowerManager pm=(PowerManager)getSystemService(POWER_SERVICE);if(pm!=null){wakeLock=pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,getPackageName()+":CloudUpload");wakeLock.setReferenceCounted(false);wakeLock.acquire(6L*60L*60L*1000L);}}catch(Exception ignored){}}
    private void releaseWakeLock(){try{if(wakeLock!=null&&wakeLock.isHeld())wakeLock.release();}catch(Exception ignored){}wakeLock=null;}
    private void stopTransfer(boolean clearQueue){active=false;releaseWakeLock();if(manager!=null){manager.shutdown();manager=null;}if(clearQueue)CloudUploadStateStore.clearQueue(this);if(Build.VERSION.SDK_INT>=24)stopForeground(STOP_FOREGROUND_REMOVE);else stopForeground(true);stopSelf();}
    @Override public void onTimeout(int startId,int fgsType){timingOut=true;if(manager!=null)manager.cancelUpload();saveStatus("paused_timeout","Android paused this long-running transfer. Reopen BitAnime and tap Resume to continue from the last Drive-confirmed chunk.",true);stopTransfer(false);}
    @Override public void onDestroy(){active=false;releaseWakeLock();if(manager!=null){manager.shutdown();manager=null;}super.onDestroy();}
    @Nullable @Override public IBinder onBind(Intent intent){return null;}
}