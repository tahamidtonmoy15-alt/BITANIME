import fs from "node:fs";
import path from "node:path";

const root = process.argv[2] || process.cwd();
const base = path.join(root, "android/app/src/main/java/com/bitanime/pro");
const statePath = path.join(base, "CloudUploadStateStore.java");
const managerPath = path.join(base, "BitAnimeDriveManager.java");
const servicePath = path.join(base, "CloudUploadService.java");
const gradlePath = path.join(root, "android/app/build.gradle");

// The pinned v151.7 archive predates CloudUploadStateStore. Restore the exact
// checked-in support source before patching; never pull code from another ZIP.
fs.mkdirSync(base, { recursive: true });
const supportBase = path.join(root, "tools/v15112-source");
if (!fs.existsSync(statePath)) {
  const supportState = path.join(supportBase, "CloudUploadStateStore.java");
  if (!fs.existsSync(supportState)) throw new Error("Missing pinned v151.12 CloudUploadStateStore support source.");
  fs.copyFileSync(supportState, statePath);
}

function replaceOnce(source, from, to, label) {
  const at = source.indexOf(from);
  if (at < 0) throw new Error("Missing anchor: " + label + "\\nSOURCE_PREVIEW_START\\n" + source.slice(0, 5000) + "\\nSOURCE_PREVIEW_END");
  if (source.indexOf(from, at + from.length) >= 0) throw new Error("Ambiguous anchor: " + label);
  return source.slice(0, at) + to + source.slice(at + from.length);
}
function replaceRange(source, startMarker, endMarker, replacement, label) {
  const start = source.indexOf(startMarker);
  if (start < 0 || source.indexOf(startMarker, start + startMarker.length) >= 0) {
    throw new Error("Missing or ambiguous start anchor: " + label);
  }
  const end = source.indexOf(endMarker, start + startMarker.length);
  if (end < 0) throw new Error("Missing end anchor: " + label);
  return source.slice(0, start) + replacement + source.slice(end);
}

// Encrypted Google resumable-session checkpoint.
let state = fs.readFileSync(statePath, "utf8");
state = replaceOnce(state,
  '    private static final String TOKEN_KEY = "encrypted_access_token";',
  '    private static final String TOKEN_KEY = "encrypted_access_token";\n    private static final String UPLOAD_SESSION_KEY = "encrypted_upload_session";',
  "CloudUploadStateStore session key");
const stateMethods = [
'    public static void saveUploadSession(Context context, String episodeKey, String sessionUrl) throws Exception {',
'        JSONObject payload = new JSONObject();',
'        payload.put("episodeKey", episodeKey == null ? "" : episodeKey);',
'        payload.put("sessionUrl", sessionUrl == null ? "" : sessionUrl);',
'        payload.put("savedAt", System.currentTimeMillis());',
'        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");',
'        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey());',
'        byte[] encrypted = cipher.doFinal(payload.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));',
'        byte[] iv = cipher.getIV();',
'        ByteBuffer buffer = ByteBuffer.allocate(4 + iv.length + encrypted.length);',
'        buffer.putInt(iv.length);',
'        buffer.put(iv);',
'        buffer.put(encrypted);',
'        prefs(context).edit().putString(UPLOAD_SESSION_KEY, Base64.encodeToString(buffer.array(), Base64.NO_WRAP)).apply();',
'    }',
'',
'    public static String loadUploadSession(Context context, String episodeKey) {',
'        try {',
'            String encoded = prefs(context).getString(UPLOAD_SESSION_KEY, "");',
'            if (encoded == null || encoded.isEmpty()) return "";',
'            byte[] data = Base64.decode(encoded, Base64.NO_WRAP);',
'            ByteBuffer buffer = ByteBuffer.wrap(data);',
'            int ivLength = buffer.getInt();',
'            if (ivLength < 12 || ivLength > 32 || data.length <= 4 + ivLength) return "";',
'            byte[] iv = new byte[ivLength];',
'            buffer.get(iv);',
'            byte[] encrypted = new byte[buffer.remaining()];',
'            buffer.get(encrypted);',
'            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");',
'            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), new GCMParameterSpec(GCM_TAG_BITS, iv));',
'            JSONObject payload = new JSONObject(new String(cipher.doFinal(encrypted), java.nio.charset.StandardCharsets.UTF_8));',
'            if (!String.valueOf(episodeKey == null ? "" : episodeKey).equals(payload.optString("episodeKey", ""))) return "";',
'            return payload.optString("sessionUrl", "");',
'        } catch (Exception ignored) {',
'            return "";',
'        }',
'    }',
'',
'    public static void clearUploadSession(Context context, String episodeKey) {',
'        String activeKey = "";',
'        try {',
'            String encoded = prefs(context).getString(UPLOAD_SESSION_KEY, "");',
'            if (encoded != null && !encoded.isEmpty()) {',
'                byte[] data = Base64.decode(encoded, Base64.NO_WRAP);',
'                ByteBuffer buffer = ByteBuffer.wrap(data);',
'                int ivLength = buffer.getInt();',
'                byte[] iv = new byte[ivLength];',
'                buffer.get(iv);',
'                byte[] encrypted = new byte[buffer.remaining()];',
'                buffer.get(encrypted);',
'                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");',
'                cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), new GCMParameterSpec(GCM_TAG_BITS, iv));',
'                JSONObject payload = new JSONObject(new String(cipher.doFinal(encrypted), java.nio.charset.StandardCharsets.UTF_8));',
'                activeKey = payload.optString("episodeKey", "");',
'            }',
'        } catch (Exception ignored) {}',
'        if (episodeKey == null || episodeKey.isEmpty() || episodeKey.equals(activeKey)) {',
'            prefs(context).edit().remove(UPLOAD_SESSION_KEY).apply();',
'        }',
'    }',
''
].join("\n");
state = replaceOnce(state, "    public static void saveState(Context context, JSONObject state) {", stateMethods + "    public static void saveState(Context context, JSONObject state) {", "insert encrypted upload session methods");
fs.writeFileSync(statePath, state, "utf8");

// DriveManager: resume from the Google server's accepted offset.
let manager = fs.readFileSync(managerPath, "utf8");
if (!manager.includes("interface UploadSessionPersistence")) {
  manager = replaceOnce(manager,
    "public final class BitAnimeDriveManager {",
    "public final class BitAnimeDriveManager {\n    public interface UploadSessionPersistence {\n        String load(String episodeKey);\n        void save(String episodeKey, String sessionUrl) throws Exception;\n        void clear(String episodeKey);\n    }\n",
    "DriveManager upload-session interface");
}
manager = replaceOnce(manager,
  '    private volatile String accessToken = "";',
  '    private volatile String accessToken = "";\n    private volatile UploadSessionPersistence uploadSessionPersistence = null;',
  "DriveManager session store field");
manager = replaceOnce(manager,
  '    public String getAccessToken() { return accessToken; }',
  '    public String getAccessToken() { return accessToken; }\n\n    public void setUploadSessionPersistence(UploadSessionPersistence persistence) {\n        this.uploadSessionPersistence = persistence;\n    }',
  "DriveManager session store setter");
manager = replaceOnce(manager,
  '            String existingId = findExistingEpisode(episodeKey);',
  '            String resumeSession = "";\n            try { if (uploadSessionPersistence != null) resumeSession = uploadSessionPersistence.load(episodeKey); } catch (Exception ignored) {}\n            // Resume unfinished sessions before duplicate lookup: Drive may expose metadata before all bytes arrive.\n            String existingId = resumeSession == null || resumeSession.isEmpty() ? findExistingEpisode(episodeKey) : "";',
  "DriveManager prefer unfinished upload session");
manager = replaceOnce(manager,
  '                JSONObject result = resumableUpload(fileMeta, uri, size, mime, index, total, name, listener);',
  '                JSONObject result = resumableUpload(fileMeta, uri, size, mime, index, total, name, episodeKey, resumeSession, listener);',
  "DriveManager pass persisted session");
manager = replaceOnce(manager,
  '    private JSONObject resumableUpload(JSONObject metadata, Uri sourceUri, long totalBytes,\n                                       String mime, int fileIndex, int fileCount, String name,\n                                       Listener listener) throws Exception {\n        HttpURLConnection init = open(UPLOAD_API + "?uploadType=resumable&fields=id,name,size,mimeType,appProperties", "POST");\n        init.setDoOutput(true);\n        init.setRequestProperty("Content-Type", "application/json; charset=UTF-8");\n        init.setRequestProperty("X-Upload-Content-Type", mime);\n        init.setRequestProperty("X-Upload-Content-Length", String.valueOf(totalBytes));\n        try (OutputStream out = init.getOutputStream()) {\n            out.write(metadata.toString().getBytes(StandardCharsets.UTF_8));\n        }\n        int initCode = init.getResponseCode();\n        String session = init.getHeaderField("Location");\n        if ((initCode < 200 || initCode >= 300) || session == null || session.isEmpty()) {\n            String err = readResponse(init);\n            init.disconnect();\n            throw new IOException("Drive upload could not start (HTTP " + initCode + "): " + err);\n        }\n        init.disconnect();\n\n        long offset = 0L;',
  '    private String createResumableSession(JSONObject metadata, String mime, long totalBytes) throws Exception {\n        HttpURLConnection init = open(UPLOAD_API + "?uploadType=resumable&fields=id,name,size,mimeType,appProperties", "POST");\n        init.setDoOutput(true);\n        init.setRequestProperty("Content-Type", "application/json; charset=UTF-8");\n        init.setRequestProperty("X-Upload-Content-Type", mime);\n        init.setRequestProperty("X-Upload-Content-Length", String.valueOf(totalBytes));\n        try (OutputStream out = init.getOutputStream()) {\n            out.write(metadata.toString().getBytes(StandardCharsets.UTF_8));\n        }\n        int initCode = init.getResponseCode();\n        String session = init.getHeaderField("Location");\n        if ((initCode < 200 || initCode >= 300) || session == null || session.isEmpty()) {\n            String err = readResponse(init);\n            init.disconnect();\n            throw new IOException("Drive upload could not start (HTTP " + initCode + "): " + err);\n        }\n        init.disconnect();\n        return session;\n    }\n\n    private JSONObject resumableUpload(JSONObject metadata, Uri sourceUri, long totalBytes,\n                                       String mime, int fileIndex, int fileCount, String name,\n                                       String episodeKey, String resumeSession, Listener listener) throws Exception {\n        String session = resumeSession == null ? "" : resumeSession;\n        long offset = 0L;\n        if (!session.isEmpty()) {\n            UploadStatus savedStatus = queryUploadStatus(session, totalBytes);\n            if (savedStatus.completed != null) {\n                if (uploadSessionPersistence != null) uploadSessionPersistence.clear(episodeKey);\n                return savedStatus.completed;\n            }\n            if (savedStatus.nextByte >= 0L) {\n                offset = Math.min(totalBytes, savedStatus.nextByte);\n            } else if (savedStatus.nextByte == -2L) {\n                if (uploadSessionPersistence != null) uploadSessionPersistence.clear(episodeKey);\n                session = "";\n            } else {\n                throw new IOException("Could not verify the saved Google Drive upload session. The upload is safely paused; retry when the connection is stable.");\n            }\n        }\n        if (session.isEmpty()) {\n            session = createResumableSession(metadata, mime, totalBytes);\n            if (uploadSessionPersistence != null) uploadSessionPersistence.save(episodeKey, session);\n            offset = 0L;\n        }',
  "replace resumable upload session creation with resume logic");
manager = replaceOnce(manager,
  '        InputStream input = resolver.openInputStream(sourceUri);\n        if (input == null) throw new IOException("Cannot open selected file: " + name);',
  '        InputStream input = resolver.openInputStream(sourceUri);\n        if (input == null) throw new IOException("Cannot open selected file: " + name);\n        if (offset > 0L) skipFully(input, offset);',
  "seek source file to server-acknowledged offset");
manager = replaceOnce(manager,
  '                detail.put("fileBytesTotal", totalBytes);',
  '                detail.put("fileBytesTotal", totalBytes);\n                detail.put("episodeKey", episodeKey);\n                detail.put("sourceUri", sourceUri.toString());',
  "include upload session identity in progress event");

manager = replaceOnce(manager,
  '        if (completed == null) throw new IOException("Drive did not confirm completion for " + name);\n        return completed;',
  '        if (completed == null) throw new IOException("Drive did not confirm completion for " + name);\n        if (uploadSessionPersistence != null) uploadSessionPersistence.clear(episodeKey);\n        return completed;',
  "clear upload session after server confirmation");
manager = replaceOnce(manager,
  '            if (code == 200 || code == 201) {\n                String body = readResponse(c);\n                return new UploadStatus(totalBytes, new JSONObject(body));\n            }\n            if (code == 308) {',
  '            if (code == 200 || code == 201) {\n                String body = readResponse(c);\n                return new UploadStatus(totalBytes, new JSONObject(body));\n            }\n            if (code == 404 || code == 410) return new UploadStatus(-2L, null);\n            if (code == 308) {',
  "recognize expired resumable session");
fs.writeFileSync(managerPath, manager, "utf8");

// Foreground service progress accounting / restore behavior.
let service = fs.readFileSync(servicePath, "utf8");
service = replaceOnce(service,
  'import java.util.ArrayList;\nimport java.util.Locale;',
  'import java.util.ArrayList;\nimport java.util.HashSet;\nimport java.util.Set;\nimport java.util.Locale;',
  "service HashSet import");
service = replaceOnce(service,
  '        JSONObject start = new JSONObject();\n        try {\n            start.put("status", "queued");\n            start.put("message", "Preparing your Cloud upload…");\n            start.put("totalFiles", uris.size());\n            start.put("currentIndex", 0);\n            start.put("currentFileName", "");\n            start.put("processedFiles", 0);\n            start.put("uploadedBytes", 0L);\n            start.put("processedBytes", 0L);\n            start.put("totalBytes", 0L);\n            start.put("percent", 0);\n            start.put("speedBytesPerSecond", 0L);\n            start.put("etaSeconds", -1);\n            start.put("startedAt", System.currentTimeMillis());\n            start.put("updatedAt", System.currentTimeMillis());\n            start.put("sourceUris", queue);\n        } catch (Exception ignored) {}\n        CloudUploadStateStore.saveState(this, start);',
  '        boolean stickyRestore = intent == null;\n        JSONObject start = stickyRestore ? CloudUploadStateStore.readState(this) : new JSONObject();\n        try {\n            start.put("status", "queued");\n            start.put("message", stickyRestore ? "Resuming the saved Cloud upload…" : "Preparing your Cloud upload…");\n            start.put("totalFiles", uris.size());\n            if (!stickyRestore) {\n                start.put("currentIndex", 0);\n                start.put("currentFileName", "");\n                start.put("processedFiles", 0);\n                start.put("uploadedBytes", 0L);\n                start.put("processedBytes", 0L);\n                start.put("totalBytes", 0L);\n                start.put("percent", 0);\n                start.put("processedPercent", 0);\n                start.put("speedBytesPerSecond", 0L);\n                start.put("etaSeconds", -1);\n                start.put("startedAt", System.currentTimeMillis());\n                start.put("uploadedEpisodeKeys", new JSONArray());\n            }\n            start.put("updatedAt", System.currentTimeMillis());\n            start.put("sourceUris", queue);\n        } catch (Exception ignored) {}\n        CloudUploadStateStore.saveState(this, start);',
  "preserve state on sticky service restart");

const callbackStart = '        final long batchTotalBytes = totalBytes;';
const callbackEnd = '            });\n\n            JSONObject finalState = CloudUploadStateStore.readState(this);';
const callback = [
'        final long batchTotalBytes = totalBytes;',
'        manager.setUploadSessionPersistence(new BitAnimeDriveManager.UploadSessionPersistence() {',
'            @Override public String load(String episodeKey) { return CloudUploadStateStore.loadUploadSession(CloudUploadService.this, episodeKey); }',
'            @Override public void save(String episodeKey, String sessionUrl) throws Exception { CloudUploadStateStore.saveUploadSession(CloudUploadService.this, episodeKey, sessionUrl); }',
'            @Override public void clear(String episodeKey) { CloudUploadStateStore.clearUploadSession(CloudUploadService.this, episodeKey); }',
'        });',
'',
'        final long[] lastSample = {System.currentTimeMillis()};',
'        final long[] lastNetworkBytes = {0L};',
'        final double[] smoothedSpeed = {0.0d};',
'        final boolean[] speedBaselineReady = {false};',
'        final int[] processedFiles = {0};',
'        final int[] duplicateFiles = {0};',
'        final int[] skippedFiles = {0};',
'        final int[] failedFiles = {0};',
'        final long[] progressByFile = new long[uriStrings.size()];',
'        final long[] uploadedByFile = new long[uriStrings.size()];',
'        final boolean[] processedByFile = new boolean[uriStrings.size()];',
'        final long[] networkSent = {0L};',
'        final Set<String> uploadedEpisodeKeys = new HashSet<>();',
'        JSONArray oldUploadedKeys = CloudUploadStateStore.readState(this).optJSONArray("uploadedEpisodeKeys");',
'        if (oldUploadedKeys != null) for (int k = 0; k < oldUploadedKeys.length(); k++) {',
'            String key = oldUploadedKeys.optString(k, ""); if (!key.isEmpty()) uploadedEpisodeKeys.add(key);',
'        }',
'        final long[] lastPersistAt = {0L};',
'        final long[] lastBroadcastAt = {0L};',
'        final long[] lastNotificationAt = {0L};',
'        final int[] lastPersistPercent = {-1};',
'        final int[] lastBroadcastPercent = {-1};',
'        final int[] lastNotificationPercent = {-1};',
'',
'        try {',
'            uploaded = manager.uploadBatch(uris, event -> {',
'                String type = event.optString("type", "");',
'                JSONObject data = event.optJSONObject("data");',
'                int oneBased = Math.max(1, event.optInt("index", 1));',
'                int idx = Math.min(uriStrings.size() - 1, oneBased - 1);',
'                long fileSize = idx >= 0 ? Math.max(0L, sizes[idx]) : 0L;',
'                long fileSent = data != null ? Math.max(0L, data.optLong("fileBytesSent", 0L)) : 0L;',
'                String episodeKey = data != null ? data.optString("episodeKey", "") : "";',
'                if (idx >= 0 && "upload_progress".equals(type)) {',
'                    progressByFile[idx] = Math.min(fileSize, fileSent);',
'                    uploadedByFile[idx] = Math.min(fileSize, fileSent);',
'                    networkSent[0] = 0L; for (long value : uploadedByFile) networkSent[0] += value;',
'                } else if (idx >= 0 && ("file_uploaded".equals(type) || "file_duplicate".equals(type) || "file_skipped".equals(type) || "file_error".equals(type))) {',
'                    if (!processedByFile[idx]) { processedByFile[idx] = true; processedFiles[0]++; }',
'                    progressByFile[idx] = fileSize;',
'                    if ("file_uploaded".equals(type)) { uploadedByFile[idx] = fileSize; if (!episodeKey.isEmpty()) uploadedEpisodeKeys.add(episodeKey); }',
'                    else if ("file_duplicate".equals(type)) { if (!episodeKey.isEmpty() && uploadedEpisodeKeys.contains(episodeKey)) uploadedByFile[idx] = fileSize; else duplicateFiles[0]++; }',
'                    else if ("file_skipped".equals(type)) skippedFiles[0]++;',
'                    else if ("file_error".equals(type)) failedFiles[0]++;',
'                    networkSent[0] = 0L; for (long value : uploadedByFile) networkSent[0] += value;',
'                }',
'                long processedBytes = 0L, uploadedBytes = 0L;',
'                for (int i = 0; i < progressByFile.length; i++) { processedBytes += progressByFile[i]; uploadedBytes += uploadedByFile[i]; }',
'                long now = System.currentTimeMillis();',
'                long speedNow = 0L;',
'                if ("upload_progress".equals(type)) {',
'                    if (!speedBaselineReady[0]) { lastNetworkBytes[0] = networkSent[0]; lastSample[0] = now; speedBaselineReady[0] = true; }',
'                    else {',
'                        long elapsed = Math.max(1L, now - lastSample[0]);',
'                        long delta = Math.max(0L, networkSent[0] - lastNetworkBytes[0]);',
'                        if (elapsed >= 700L && delta > 0L) {',
'                            double instant = delta * 1000.0d / elapsed;',
'                            smoothedSpeed[0] = smoothedSpeed[0] <= 0.0d ? instant : (smoothedSpeed[0] * 0.70d + instant * 0.30d);',
'                            lastSample[0] = now; lastNetworkBytes[0] = networkSent[0];',
'                        }',
'                        speedNow = Math.max(0L, Math.round(smoothedSpeed[0]));',
'                    }',
'                }',
'                JSONObject state = CloudUploadStateStore.readState(CloudUploadService.this);',
'                int pct = (int) Math.min(100L, Math.round(uploadedBytes * 100.0d / Math.max(1L, batchTotalBytes)));',
'                int processedPct = (int) Math.min(100L, Math.round(processedFiles[0] * 100.0d / Math.max(1, uriStrings.size())));',
'                long eta = speedNow > 0L ? Math.max(0L, batchTotalBytes - uploadedBytes) / speedNow : -1L;',
'                try {',
'                    state.put("status", "uploading"); state.put("message", event.optString("message", "Uploading…"));',
'                    state.put("currentIndex", oneBased); state.put("totalFiles", uriStrings.size());',
'                    state.put("currentFileName", data != null ? data.optString("name", names[idx]) : names[idx]);',
'                    state.put("fileBytesSent", fileSent); state.put("fileBytesTotal", fileSize);',
'                    state.put("filePercent", data != null ? data.optInt("percent", 0) : 0);',
'                    state.put("processedBytes", Math.min(batchTotalBytes, processedBytes));',
'                    state.put("uploadedBytes", Math.min(batchTotalBytes, uploadedBytes));',
'                    state.put("totalBytes", batchTotalBytes); state.put("processedFiles", processedFiles[0]);',
'                    state.put("duplicateFiles", duplicateFiles[0]); state.put("skippedFiles", skippedFiles[0]); state.put("failedFiles", failedFiles[0]);',
'                    state.put("percent", pct); state.put("processedPercent", processedPct);',
'                    state.put("speedBytesPerSecond", speedNow); state.put("etaSeconds", eta); state.put("updatedAt", now);',
'                    JSONArray keys = new JSONArray(); for (String key : uploadedEpisodeKeys) keys.put(key); state.put("uploadedEpisodeKeys", keys);',
'                    if (!episodeKey.isEmpty()) state.put("currentEpisodeKey", episodeKey);',
'                } catch (Exception ignored) {}',
'                boolean terminal = "file_uploaded".equals(type) || "file_duplicate".equals(type) || "file_skipped".equals(type) || "file_error".equals(type);',
'                if (terminal || pct != lastPersistPercent[0] || now - lastPersistAt[0] >= 1200L) {',
'                    CloudUploadStateStore.saveState(CloudUploadService.this, state); lastPersistAt[0] = now; lastPersistPercent[0] = pct;',
'                }',
'                if (terminal || pct != lastBroadcastPercent[0] || now - lastBroadcastAt[0] >= 650L) {',
'                    broadcastState("upload_progress", state); lastBroadcastAt[0] = now; lastBroadcastPercent[0] = pct;',
'                }',
'                if (terminal || pct != lastNotificationPercent[0] || now - lastNotificationAt[0] >= 1800L) {',
'                    updateNotification(notificationText(state), pct, true); lastNotificationAt[0] = now; lastNotificationPercent[0] = pct;',
'                }',
'            });'
].join("\n");
service = replaceRange(service, callbackStart, callbackEnd, callback + "\n\n            JSONObject finalState = CloudUploadStateStore.readState(this);", "replace truthful throttled upload callback");
service = replaceOnce(service,
  '            finalState.put("percent", 100);\n            finalState.put("processedFiles", uriStrings.size());\n            finalState.put("processedBytes", batchTotalBytes);\n            finalState.put("totalBytes", batchTotalBytes);',
  '            finalState.put("processedPercent", 100);\n            finalState.put("processedFiles", uriStrings.size());\n            finalState.put("processedBytes", batchTotalBytes);\n            finalState.put("totalBytes", batchTotalBytes);\n            finalState.put("batchComplete", true);',
  "final state uses separate processed percent");
service = replaceOnce(service,
  '            complete.put("percent", 100);\n            complete.put("processedFiles", uriStrings.size());\n            complete.put("processedBytes", batchTotalBytes);\n            complete.put("totalBytes", batchTotalBytes);',
  '            complete.put("processedPercent", 100);\n            complete.put("processedFiles", uriStrings.size());\n            complete.put("processedBytes", batchTotalBytes);\n            complete.put("totalBytes", batchTotalBytes);\n            complete.put("batchComplete", true);',
  "complete state keeps actual uploaded percentage");
service = replaceOnce(service,
  '    @Override\n    public void onDestroy() {',
  '    @Override\n    public void onTimeout(int startId, int foregroundServiceType) {\n        JSONObject state = CloudUploadStateStore.readState(this);\n        try {\n            state.put("status", "paused");\n            state.put("message", "Upload paused by Android background transfer time limit. Reopen BitAnime and tap Resume to continue.");\n            state.put("updatedAt", System.currentTimeMillis());\n            state.put("speedBytesPerSecond", 0L);\n            state.put("etaSeconds", -1L);\n        } catch (Exception ignored) {}\n        CloudUploadStateStore.saveState(this, state);\n        broadcastState("upload_state", state);\n        working = false;\n        releaseWakeLock();\n        stopSelf();\n    }\n\n    @Override\n    public void onDestroy() {',
  "Android 15 foreground service timeout handler");
fs.writeFileSync(servicePath, service, "utf8");

// In-place version bump from the last build-time patch.
let gradle = fs.readFileSync(gradlePath, "utf8");
gradle = replaceOnce(gradle, "versionCode 196", "versionCode 197", "Gradle versionCode 196");
gradle = replaceOnce(gradle, 'versionName "151.11"', 'versionName "151.12"', "Gradle versionName 151.11");
fs.writeFileSync(gradlePath, gradle, "utf8");

console.log("Applied v151.12 Cloud transfer core: encrypted resumable-session checkpoints, true server-acknowledged offsets, truthful uploaded vs processed bytes, sticky-service restoration, throttled persistence/notifications, Android 15 FGS timeout pause, and Build 197 metadata.");
