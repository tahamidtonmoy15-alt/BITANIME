import fs from "node:fs";
import path from "node:path";

const root = process.argv[2] || process.cwd();
const srcRoot = path.join(root, "tools/v15112-source");
const javaRoot = path.join(root, "android/app/src/main/java/com/bitanime/pro");
const manifestPath = path.join(root, "android/app/src/main/AndroidManifest.xml");
const activityPath = path.join(javaRoot, "MainActivity.java");
const gradlePath = path.join(root, "android/app/build.gradle");

for (const [name, dest] of [
  ["BitAnimeDriveManager.java", path.join(javaRoot, "BitAnimeDriveManager.java")],
  ["CloudUploadService.java", path.join(javaRoot, "CloudUploadService.java")],
  ["CloudUploadStateStore.java", path.join(javaRoot, "CloudUploadStateStore.java")],
  ["AndroidManifest.xml", manifestPath]
]) {
  const source = path.join(srcRoot, name);
  if (!fs.existsSync(source)) throw new Error("Missing v151.12 template: " + source);
  fs.copyFileSync(source, dest);
}

function replaceOnce(source, from, to, label) {
  const n = source.split(from).length - 1;
  if (n !== 1) throw new Error("Expected exactly one anchor for " + label + ", found " + n);
  return source.replace(from, to);
}
function replaceRangeOnce(source, startMarker, endMarker, replacement, label) {
  const start = source.indexOf(startMarker);
  if (start < 0 || source.indexOf(startMarker, start + startMarker.length) >= 0) {
    throw new Error("Missing or ambiguous start anchor: " + label);
  }
  const end = source.indexOf(endMarker, start + startMarker.length);
  if (end < 0) throw new Error("Missing end anchor: " + label);
  return source.slice(0, start) + replacement + source.slice(end);
}

let activity = fs.readFileSync(activityPath, "utf8");
activity = replaceOnce(activity,
  'import android.content.ClipData;\n',
  'import android.content.ClipData;\nimport android.content.BroadcastReceiver;\nimport android.content.IntentFilter;\n',
  "BroadcastReceiver imports");

activity = replaceOnce(activity,
  '    private String pendingDriveFileId = "";\n',
  [
    '    private String pendingDriveFileId = "";',
    '    private String pendingDriveDeleteFileId = "";',
    '    private boolean cloudUploadReceiverRegistered = false;',
    '    private final BroadcastReceiver cloudUploadStateReceiver = new BroadcastReceiver() {',
    '        @Override public void onReceive(Context context, Intent intent) {',
    '            if (intent == null) return;',
    '            String raw = intent.getStringExtra("event_json");',
    '            if (raw == null || raw.isEmpty()) return;',
    '            try {',
    '                JSONObject event = new JSONObject(raw);',
    '                JSONObject data = event.optJSONObject("data");',
    '                if (data != null) data.remove("sourceUris");',
    '                runOnUiThread(() -> evalJs("if(window.__bitAnimeDriveEvent){window.__bitAnimeDriveEvent(" + event.toString() + ");}"));',
    '            } catch (Exception ignored) {}',
    '        }',
    '    };'
  ].join("\n") + "\n",
  "Cloud service broadcast receiver fields");

activity = replaceOnce(activity,
  '        setupHybridPlayer();\n        driveManager = new BitAnimeDriveManager(this);\n        setupWebView();',
  '        setupHybridPlayer();\n        driveManager = new BitAnimeDriveManager(this);\n        String savedDriveToken = CloudUploadStateStore.readAccessToken(this);\n        if (!savedDriveToken.isEmpty()) driveManager.setAccessToken(savedDriveToken);\n        registerCloudUploadReceiver();\n        CloudUploadService.resumeIfPending(this);\n        setupWebView();',
  "restore saved token and background uploads");

activity = replaceOnce(activity,
  '            @Override\n            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {',
  '            @Override\n            public void onPageFinished(WebView view, String url) {\n                super.onPageFinished(view, url);\n                pushCloudUploadSnapshot();\n            }\n\n            @Override\n            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {',
  "restore upload state after WebView page load");

const oldAuth = [
'        if (driveManager != null) driveManager.setAccessToken(token);',
'        String action = pendingDriveAction == null ? "connect" : pendingDriveAction;',
'        if ("connect".equals(action)) {',
'            emitDriveEvent("connected", "Google Drive connected securely.", null);',
'        } else if ("pick".equals(action)) {',
'            launchDriveBatchPicker();',
'        } else if ("sync".equals(action)) {',
'            syncDriveLibrary();',
'        } else if ("play".equals(action)) {',
'            playDriveFileNow();',
'        }'
].join("\n");
const newAuth = [
'        if (driveManager != null) driveManager.setAccessToken(token);',
'        try { CloudUploadStateStore.saveAccessToken(this, token); } catch (Exception ignored) {}',
'        String action = pendingDriveAction == null ? "connect" : pendingDriveAction;',
'        if ("connect".equals(action)) {',
'            emitDriveEvent("connected", "Google Drive connected securely.", null);',
'        } else if ("pick".equals(action)) {',
'            launchDriveBatchPicker();',
'        } else if ("sync".equals(action)) {',
'            syncDriveLibrary();',
'        } else if ("play".equals(action)) {',
'            playDriveFileNow();',
'        } else if ("resume_upload".equals(action)) {',
'            CloudUploadService.resumeUpload(this, token);',
'            pushCloudUploadSnapshot();',
'        } else if ("delete".equals(action)) {',
'            deleteDriveFileNow();',
'        }'
].join("\n");
activity = replaceOnce(activity, oldAuth, newAuth, "persist Drive token and resume/delete auth actions");

const oldUpload = [
'    private void uploadDriveBatch(List<Uri> selected) {',
'        emitDriveEvent("upload_started", "Preparing " + selected.size() + " videos for private Drive upload…", null);',
'        driveExecutor.execute(() -> {',
'            try {',
'                JSONArray result = driveManager.uploadBatch(selected, event -> runOnUiThread(() -> evalJs(',
'                        "if(window.__bitAnimeDriveEvent){window.__bitAnimeDriveEvent(" + event.toString() + ");}"',
'                )));',
'                JSONObject summary = new JSONObject();',
'                summary.put("count", result.length());',
'                summary.put("files", result);',
'                emitDriveEvent("upload_complete", "Upload batch finished.", summary);',
'                syncDriveLibrary();',
'            } catch (Exception e) {',
'                emitDriveEvent("error", "Drive upload stopped: " + safeDriveError(e), null);',
'            }',
'        });',
'    }'
].join("\n");
const newUpload = [
'    private void uploadDriveBatch(List<Uri> selected) {',
'        if (selected == null || selected.isEmpty()) {',
'            emitDriveEvent("error", "No videos were selected for upload.", null);',
'            return;',
'        }',
'        String token = driveManager != null ? driveManager.getAccessToken() : "";',
'        if (token == null || token.trim().isEmpty()) {',
'            emitDriveEvent("error", "Connect Google Drive before uploading.", null);',
'            return;',
'        }',
'        ArrayList<String> uriStrings = new ArrayList<>();',
'        for (Uri uri : selected) if (uri != null) uriStrings.add(uri.toString());',
'        try {',
'            CloudUploadService.startUpload(this, uriStrings, token);',
'            pushCloudUploadSnapshot();',
'        } catch (Exception error) {',
'            emitDriveEvent("error", "Could not start the background Cloud upload: " + safeDriveError(error), null);',
'        }',
'    }'
].join("\n");
activity = replaceOnce(activity, oldUpload, newUpload, "move upload from Activity executor into foreground service");

const deleteMethod = [
'    private void deleteDriveFileNow() {',
'        final String fileId = pendingDriveDeleteFileId == null ? "" : pendingDriveDeleteFileId.trim();',
'        if (fileId.isEmpty() || driveManager == null) {',
'            emitDriveEvent("cloud_delete_error", "Missing Google Drive file ID or Drive connection.", null);',
'            return;',
'        }',
'        driveExecutor.execute(() -> {',
'            try {',
'                driveManager.deleteFile(fileId);',
'                JSONObject data = new JSONObject();',
'                data.put("id", fileId);',
'                emitDriveEvent("cloud_file_deleted", "Permanently deleted from Google Drive.", data);',
'                pendingDriveDeleteFileId = "";',
'                syncDriveLibrary();',
'            } catch (Exception error) {',
'                emitDriveEvent("cloud_delete_error", "Google Drive permanent delete failed: " + safeDriveError(error), null);',
'            }',
'        });',
'    }',
'',
'    private void playDriveFileNow() {'
].join("\n");
activity = replaceOnce(activity, '    private void playDriveFileNow() {', deleteMethod, "add native Drive permanent deletion");

const lifecycleHelpers = [
'    private void registerCloudUploadReceiver() {',
'        try {',
'            IntentFilter filter = new IntentFilter(CloudUploadService.ACTION_STATE_CHANGED);',
'            if (Build.VERSION.SDK_INT >= 33) {',
'                ContextCompat.registerReceiver(this, cloudUploadStateReceiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED);',
'            } else {',
'                registerReceiver(cloudUploadStateReceiver, filter);',
'            }',
'            cloudUploadReceiverRegistered = true;',
'        } catch (Exception ignored) {}',
'    }',
'',
'    private void pushCloudUploadSnapshot() {',
'        if (webView == null) return;',
'        try {',
'            JSONObject state = CloudUploadStateStore.readState(this);',
'            if (!state.has("status")) return;',
'            state.remove("sourceUris");',
'            JSONObject event = new JSONObject();',
'            event.put("type", "upload_state");',
'            event.put("message", state.optString("message", ""));',
'            event.put("data", state);',
'            evalJs("if(window.__bitAnimeDriveEvent){window.__bitAnimeDriveEvent(" + event.toString() + ");}");',
'        } catch (Exception ignored) {}',
'    }',
'',
'    @Override\n    protected void onResume() {'
].join("\n");
activity = replaceOnce(activity, '    @Override\n    protected void onResume() {', lifecycleHelpers, "add Cloud upload state receiver and restore helper");

activity = replaceOnce(activity,
  '        if (otaUpdater != null) otaUpdater.onHostActivityResumed(this);\n        notifyWebNetworkState();',
  '        if (otaUpdater != null) otaUpdater.onHostActivityResumed(this);\n        notifyWebNetworkState();\n        if (webView != null) webView.postDelayed(this::pushCloudUploadSnapshot, 600L);',
  "restore upload progress on Activity resume");

activity = replaceOnce(activity,
  '    protected void onDestroy() {\n        try { driveExecutor.shutdownNow(); } catch (Exception ignored) {}',
  '    protected void onDestroy() {\n        if (cloudUploadReceiverRegistered) {\n            try { unregisterReceiver(cloudUploadStateReceiver); } catch (Exception ignored) {}\n            cloudUploadReceiverRegistered = false;\n        }\n        try { driveExecutor.shutdownNow(); } catch (Exception ignored) {}',
  "unregister receiver on Activity destroy");

const bridgeOld = [
'        @JavascriptInterface',
'        public void syncGoogleDriveLibrary() { requestGoogleDriveAccess("sync"); }'
].join("\n");
const bridgeNew = [
'        @JavascriptInterface',
'        public void syncGoogleDriveLibrary() { requestGoogleDriveAccess("sync"); }',
'',
'        @JavascriptInterface',
'        public String getCloudUploadState() {',
'            try {',
'                JSONObject state = CloudUploadStateStore.readState(MainActivity.this);',
'                state.remove("sourceUris");',
'                return state.toString();',
'            } catch (Exception ignored) { return "{}"; }',
'        }',
'',
'        @JavascriptInterface',
'        public boolean resumeCloudUpload() {',
'            pendingDriveAction = "resume_upload";',
'            requestGoogleDriveAccess("resume_upload");',
'            return true;',
'        }',
'',
'        @JavascriptInterface',
'        public void deleteGoogleDriveFile(String fileId) {',
'            if (fileId == null || fileId.trim().isEmpty()) return;',
'            pendingDriveDeleteFileId = fileId.trim();',
'            String token = driveManager != null ? driveManager.getAccessToken() : "";',
'            if (token == null || token.trim().isEmpty()) requestGoogleDriveAccess("delete");',
'            else deleteDriveFileNow();',
'        }'
].join("\n");
activity = replaceOnce(activity, bridgeOld, bridgeNew, "add native JavaScript Cloud upload/delete bridge");

// Send live local download-copy byte/speed/ETA values to the Downloads UI.
activity = replaceOnce(activity,
  '        runOnUiThread(() -> evalJs(\n            "if(window.__bitAnimeVaultCopyProgress){window.__bitAnimeVaultCopyProgress("\n            + JSONObject.quote(epKey) + ",1," + JSONObject.quote(displayName) + ");}"\n        ));',
  '        runOnUiThread(() -> evalJs(\n            "if(window.__bitAnimeVaultCopyProgress){window.__bitAnimeVaultCopyProgress("\n            + JSONObject.quote(epKey) + ",1," + JSONObject.quote(displayName) + ",0,"\n            + Math.max(0L, expectedSize) + ",0,-1);}"\n        ));',
  "offline copy initial progress with total size");

activity = replaceOnce(activity,
  '                long copied = 0L;\n                int lastPct = 1;\n                long lastNotifyTs = System.currentTimeMillis();',
  '                long copied = 0L;\n                int lastPct = 1;\n                long lastNotifyTs = System.currentTimeMillis();\n                long speedSampleTs = lastNotifyTs;\n                long speedSampleBytes = 0L;\n                double smoothedBytesPerSecond = 0.0d;',
  "offline copy speed samples");

activity = replaceOnce(activity,
  '                        if (pct >= lastPct + 3 || (now - lastNotifyTs) >= 220) {\n                            lastPct = pct;\n                            lastNotifyTs = now;\n                            final int reportPct = pct;\n                            runOnUiThread(() -> evalJs(\n                                "if(window.__bitAnimeVaultCopyProgress){window.__bitAnimeVaultCopyProgress("\n                                + JSONObject.quote(epKey) + "," + reportPct + "," + JSONObject.quote(displayName) + ");}"\n                            ));\n                        }',
  '                        if (pct >= lastPct + 3 || (now - lastNotifyTs) >= 400) {\n                            lastPct = pct;\n                            lastNotifyTs = now;\n                            long sampleElapsed = Math.max(1L, now - speedSampleTs);\n                            long sampleDelta = Math.max(0L, copied - speedSampleBytes);\n                            if (sampleElapsed >= 300L && sampleDelta > 0L) {\n                                double instantSpeed = sampleDelta * 1000.0d / sampleElapsed;\n                                smoothedBytesPerSecond = smoothedBytesPerSecond <= 0.0d ? instantSpeed : (smoothedBytesPerSecond * 0.65d + instantSpeed * 0.35d);\n                                speedSampleTs = now;\n                                speedSampleBytes = copied;\n                            }\n                            final int reportPct = pct;\n                            final long reportBytes = copied;\n                            final long reportTotal = expectedSize > 0L ? expectedSize : copied;\n                            final long reportSpeed = Math.max(0L, Math.round(smoothedBytesPerSecond));\n                            final long reportEta = reportSpeed > 0L && reportTotal > reportBytes ? (reportTotal - reportBytes) / reportSpeed : -1L;\n                            runOnUiThread(() -> evalJs(\n                                "if(window.__bitAnimeVaultCopyProgress){window.__bitAnimeVaultCopyProgress("\n                                + JSONObject.quote(epKey) + "," + reportPct + "," + JSONObject.quote(displayName)\n                                + "," + reportBytes + "," + reportTotal + "," + reportSpeed + "," + reportEta + ");}"\n                            ));\n                        }',
  "offline copy speed and remaining time");

activity = replaceOnce(activity,
  '                    evalJs("if(window.__bitAnimeVaultCopyProgress){window.__bitAnimeVaultCopyProgress("\n                        + JSONObject.quote(epKey) + ",100," + JSONObject.quote(displayName) + ");}");',
  '                    evalJs("if(window.__bitAnimeVaultCopyProgress){window.__bitAnimeVaultCopyProgress("\n                        + JSONObject.quote(epKey) + ",100," + JSONObject.quote(displayName) + ","\n                        + finalBytes + "," + finalBytes + ",0,0);}");',
  "offline copy completion detail");

const nativeHostStart = "if (nativePlayerHost.getParent() != mainVerticalStack) {";
const nativeHostEnd = "nativePlayerHost.setBackgroundColor(Color.BLACK);";
const nativeHostReplacement = [
"if (nativePlayerHost.getParent() != mainVerticalStack) {",
"                                ViewGroup curParent = (ViewGroup) nativePlayerHost.getParent();",
"                                if (curParent != null) curParent.removeView(nativePlayerHost);",
"                                LinearLayout.LayoutParams initial = new LinearLayout.LayoutParams(",
"                                        ViewGroup.LayoutParams.MATCH_PARENT, 0",
"                                );",
"                                mainVerticalStack.addView(nativePlayerHost, 0, initial);",
"                            }",
"",
"                            // XML defines this host at 0dp; always resize it even when already parented.",
"                            int targetH = fs ? ViewGroup.LayoutParams.MATCH_PARENT",
"                                    : (mode == BitAnimeHybridPlayer.VIEW_HIDDEN ? 0",
"                                    : Math.max(Math.round(210 * density), Math.round(Math.min(",
"                                            getResources().getDisplayMetrics().widthPixels,",
"                                            getResources().getDisplayMetrics().heightPixels) * 9f / 16f)));",
"                            ViewGroup.LayoutParams rawParams = nativePlayerHost.getLayoutParams();",
"                            LinearLayout.LayoutParams playerParams;",
"                            if (rawParams instanceof LinearLayout.LayoutParams) playerParams = (LinearLayout.LayoutParams) rawParams;",
"                            else playerParams = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, targetH);",
"                            playerParams.width = ViewGroup.LayoutParams.MATCH_PARENT;",
"                            playerParams.height = targetH;",
"                            nativePlayerHost.setLayoutParams(playerParams);",
"                            if (mainVerticalStack.indexOfChild(nativePlayerHost) != 0) {",
"                                mainVerticalStack.removeView(nativePlayerHost);",
"                                mainVerticalStack.addView(nativePlayerHost, 0, playerParams);",
"                            }",
"                            nativePlayerHost.setVisibility(mode == BitAnimeHybridPlayer.VIEW_HIDDEN ? View.GONE : View.VISIBLE);",
"                            "
].join("\n") + nativeHostEnd;
activity = replaceRangeOnce(activity, nativeHostStart, nativeHostEnd, nativeHostReplacement, "restore native video surface height fix");

const rasterBlock = '        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {\n            try { ws.setOffscreenPreRaster(true); } catch (Exception ignored) {}\n        }\n        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);';
const rasterSafe = '        // AndroidManifest already enables hardware acceleration. Avoid another full-page WebView raster buffer.\n        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {\n            try { ws.setOffscreenPreRaster(false); } catch (Exception ignored) {}\n        }';
if (activity.includes(rasterBlock)) activity = replaceOnce(activity, rasterBlock, rasterSafe, "disable full-page WebView offscreen pre-raster");
else if (!activity.includes("ws.setOffscreenPreRaster(false)")) throw new Error("Could not verify WebView raster memory fix.");
fs.writeFileSync(activityPath, activity, "utf8");

let gradle = fs.readFileSync(gradlePath, "utf8");
gradle = replaceOnce(gradle, "versionCode 196", "versionCode 197", "Build 196 versionCode");
gradle = replaceOnce(gradle, 'versionName "151.11"', 'versionName "151.12"', "v151.11 versionName");
fs.writeFileSync(gradlePath, gradle, "utf8");

console.log("Applied v151.12 native foreground uploads, encrypted resumable state, Drive delete, local-download speed/ETA bridge, native-player host fix, WebView raster tuning, and Build 197 metadata.");
