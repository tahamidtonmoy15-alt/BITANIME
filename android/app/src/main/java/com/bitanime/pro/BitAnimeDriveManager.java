package com.bitanime.pro;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Private Google Drive storage for BitAnime Pro v150.7.
 * Files are created by this app and remain private in the owner's Drive.
 * The only requested OAuth scope is drive.file.
 */
public final class BitAnimeDriveManager {
    public interface Listener {
        void onEvent(JSONObject event);
    }

    private static final String API = "https://www.googleapis.com/drive/v3";
    private static final String UPLOAD_API = "https://www.googleapis.com/upload/drive/v3/files";
    private static final String FOLDER_MIME = "application/vnd.google-apps.folder";
    private static final String APP_KEY = "bitanime_app";
    private static final String APP_VALUE = "com.bitanime.pro";
    private static final int CHUNK_BYTES = 8 * 1024 * 1024; // Google requires chunks in multiples of 256 KiB.

    private final ContentResolver resolver;
    private final Context appContext;
    private volatile String accessToken = "";

    public BitAnimeDriveManager(Context context) {
        this.appContext = context.getApplicationContext();
        this.resolver = appContext.getContentResolver();
    }

    public void setAccessToken(String token) {
        accessToken = token == null ? "" : token.trim();
    }

    public String getAccessToken() { return accessToken; }

    public JSONArray uploadBatch(List<Uri> uris, Listener listener) throws Exception {
        JSONArray uploaded = new JSONArray();
        if (uris == null || uris.isEmpty()) return uploaded;
        if (uris.size() > 100) throw new IOException("Choose up to 100 videos in one batch.");
        String rootId = ensureFolder("BitAnime Cloud", "");
        int total = uris.size();
        int index = 0;
        for (Uri uri : uris) {
            index++;
            String name = queryName(uri);
            long size = querySize(uri);
            if (size <= 0) {
                emit(listener, "file_error", "Could not read file size: " + name, index, total, null);
                continue;
            }
            EpisodeName parsed = parseEpisodeName(name);
            if (parsed == null) {
                emit(listener, "file_skipped", "Filename needs Anime + S01E01 or Season 1 Episode 1: " + name, index, total, null);
                continue;
            }
            String episodeKey = sha256(parsed.normalizedTitle + "|s" + parsed.season + "|e" + parsed.episode);
            String existingId = findExistingEpisode(episodeKey);
            if (!existingId.isEmpty()) {
                CloudUploadStateStore.clearUploadSession(appContext, episodeKey);
                JSONObject duplicate = new JSONObject();
                duplicate.put("id", existingId);
                duplicate.put("name", name);
                duplicate.put("animeTitle", parsed.title);
                duplicate.put("season", parsed.season);
                duplicate.put("episode", parsed.episode);
                duplicate.put("episodeKey", episodeKey);
                duplicate.put("size", size);
                duplicate.put("duplicate", true);
                uploaded.put(duplicate);
                emit(listener, "file_duplicate", "Skipped duplicate: " + name, index, total, duplicate);
                continue;
            }

            String animeFolder = ensureFolder(parsed.title, rootId);
            String seasonFolder = ensureFolder(String.format(Locale.US, "Season %02d", parsed.season), animeFolder);
            String mime = resolver.getType(uri);
            if (mime == null || mime.trim().isEmpty() || mime.trim().equals("video/*")) mime = "application/octet-stream";

            JSONObject props = new JSONObject();
            props.put(APP_KEY, APP_VALUE);
            props.put("episode_key", episodeKey);
            props.put("anime_title", parsed.title.length() > 80 ? parsed.title.substring(0, 80) : parsed.title);
            props.put("season_number", String.valueOf(parsed.season));
            props.put("episode_number", String.valueOf(parsed.episode));

            JSONObject fileMeta = new JSONObject();
            fileMeta.put("name", name);
            fileMeta.put("mimeType", mime);
            JSONArray parents = new JSONArray();
            parents.put(seasonFolder);
            fileMeta.put("parents", parents);
            fileMeta.put("appProperties", props);

            {
                JSONObject result = resumableUpload(fileMeta, uri, size, mime, index, total, name, listener);
                result.put("animeTitle", parsed.title);
                result.put("season", parsed.season);
                result.put("episode", parsed.episode);
                result.put("episodeKey", episodeKey);
                result.put("duplicate", false);
                uploaded.put(result);
                emit(listener, "file_uploaded", "Uploaded: " + name, index, total, result);
            }
        }
        return uploaded;
    }

    public JSONArray syncLibrary() throws Exception {
        JSONArray all = new JSONArray();
        String pageToken = "";
        String query = "trashed=false and mimeType!='" + FOLDER_MIME + "' and appProperties has { key='" + APP_KEY + "' and value='" + APP_VALUE + "' }";
        do {
            String url = API + "/files?q=" + enc(query)
                    + "&spaces=drive&pageSize=1000&fields=" + enc("nextPageToken,files(id,name,size,mimeType,appProperties,modifiedTime)")
                    + (pageToken.isEmpty() ? "" : "&pageToken=" + enc(pageToken));
            JSONObject response = requestJson("GET", url, null, null);
            JSONArray files = response.optJSONArray("files");
            if (files != null) {
                for (int i = 0; i < files.length(); i++) {
                    JSONObject f = files.optJSONObject(i);
                    if (f == null) continue;
                    JSONObject p = f.optJSONObject("appProperties");
                    if (p == null) continue;
                    JSONObject item = new JSONObject();
                    item.put("id", f.optString("id"));
                    item.put("name", f.optString("name"));
                    item.put("size", f.optString("size", "0"));
                    item.put("mimeType", f.optString("mimeType", "video/*"));
                    item.put("animeTitle", p.optString("anime_title", ""));
                    item.put("season", parseInt(p.optString("season_number", "1"), 1));
                    item.put("episode", parseInt(p.optString("episode_number", "1"), 1));
                    item.put("episodeKey", p.optString("episode_key", ""));
                    item.put("modifiedTime", f.optString("modifiedTime", ""));
                    all.put(item);
                }
            }
            pageToken = response.optString("nextPageToken", "");
        } while (!pageToken.isEmpty() && all.length() < 10000);
        return all;
    }

    public String streamUrl(String fileId) {
        return "https://www.googleapis.com/drive/v3/files/" + fileId + "?alt=media";
    }

    /** Permanently deletes an app-created private Cloud video from the user's Drive. */
    public void deleteFile(String fileId) throws Exception {
        if (fileId == null || fileId.trim().isEmpty()) throw new IOException("Missing Google Drive file ID.");
        requestJson("DELETE", API + "/files/" + encPath(fileId.trim()), null, null);
    }

    private JSONObject resumableUpload(JSONObject metadata, Uri sourceUri, long totalBytes,
                                       String mime, int fileIndex, int fileCount, String name,
                                       Listener listener) throws Exception {
        JSONObject appProps = metadata.optJSONObject("appProperties");
        String episodeKey = appProps != null ? appProps.optString("episode_key", "") : "";
        String session = episodeKey.isEmpty() ? "" : CloudUploadStateStore.readUploadSession(appContext, episodeKey);
        long offset = 0L;

        // If Android restarted the foreground service, query Drive's real acknowledged
        // byte range and resume the same resumable session instead of sending the file again.
        if (!session.isEmpty()) {
            UploadStatus savedStatus = queryUploadStatus(session, totalBytes);
            if (savedStatus.httpCode == 401 || savedStatus.httpCode == 403) {
                throw new IOException("Google Drive authorization expired while checking the saved upload session (HTTP " + savedStatus.httpCode + "). Reconnect and retry.");
            }
            if (savedStatus.completed != null) {
                CloudUploadStateStore.clearUploadSession(appContext, episodeKey);
                return savedStatus.completed;
            }
            if (savedStatus.nextByte >= 0L) {
                offset = Math.min(totalBytes, savedStatus.nextByte);
            } else if (savedStatus.expired) {
                CloudUploadStateStore.clearUploadSession(appContext, episodeKey);
                session = "";
            } else {
                throw new IOException("Cannot verify the saved Google Drive upload session. Check your internet connection and retry.");
            }
        }

        if (session.isEmpty()) {
            HttpURLConnection init = open(UPLOAD_API + "?uploadType=resumable&fields=id,name,size,mimeType,appProperties", "POST");
            init.setDoOutput(true);
            init.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            init.setRequestProperty("X-Upload-Content-Type", mime);
            init.setRequestProperty("X-Upload-Content-Length", String.valueOf(totalBytes));
            try (OutputStream out = init.getOutputStream()) {
                out.write(metadata.toString().getBytes(StandardCharsets.UTF_8));
            }
            int initCode = init.getResponseCode();
            session = init.getHeaderField("Location");
            if ((initCode < 200 || initCode >= 300) || session == null || session.isEmpty()) {
                String err = readResponse(init);
                init.disconnect();
                throw new IOException("Drive upload could not start (HTTP " + initCode + "): " + err);
            }
            init.disconnect();
            if (!episodeKey.isEmpty()) CloudUploadStateStore.saveUploadSession(appContext, episodeKey, session);
        }

        int retryCount = 0;
        byte[] chunk = new byte[CHUNK_BYTES];
        JSONObject completed = null;
        InputStream input = resolver.openInputStream(sourceUri);
        if (input == null) throw new IOException("Cannot open selected file: " + name);
        try {
            if (offset > 0L) skipFully(input, offset);
            while (offset < totalBytes && completed == null) {
                int need = (int) Math.min((long) CHUNK_BYTES, totalBytes - offset);
                int got = readFullyUpTo(input, chunk, need);
                if (got != need) throw new IOException("The selected file ended unexpectedly: " + name);

                try {
                    HttpURLConnection put = (HttpURLConnection) new URL(session).openConnection();
                    put.setConnectTimeout(30000);
                    put.setReadTimeout(120000);
                    put.setRequestMethod("PUT");
                    put.setDoOutput(true);
                    put.setFixedLengthStreamingMode((long) got);
                    put.setRequestProperty("Content-Type", mime);
                    put.setRequestProperty("Content-Range", "bytes " + offset + "-" + (offset + got - 1) + "/" + totalBytes);
                    try (OutputStream out = put.getOutputStream()) {
                        int sentInChunk = 0;
                        long lastProgressAt = System.currentTimeMillis();
                        while (sentInChunk < got) {
                            int part = Math.min(256 * 1024, got - sentInChunk);
                            out.write(chunk, sentInChunk, part);
                            sentInChunk += part;
                            long now = System.currentTimeMillis();
                            if (now - lastProgressAt >= 350L || sentInChunk == got) {
                                int sentPct = (int) Math.min(100L,
                                        Math.round(((offset + sentInChunk) * 100.0d) / Math.max(1L, totalBytes)));
                                JSONObject detail = new JSONObject();
                                detail.put("name", name);
                                detail.put("percent", sentPct);
                                detail.put("fileBytesSent", offset + sentInChunk);
                                detail.put("fileBytesConfirmed", offset);
                                detail.put("fileBytesTotal", totalBytes);
                                emit(listener, "upload_sending",
                                        "Sending " + name + " · " + sentPct + "%", fileIndex, fileCount, detail);
                                lastProgressAt = now;
                            }
                        }
                    }
                    int code;
                    try {
                        code = put.getResponseCode();
                        if (code == 200 || code == 201) {
                            String body = readResponse(put);
                            completed = new JSONObject(body);
                            offset = totalBytes;
                        } else if (code == 308) {
                            // Google may acknowledge fewer bytes than the chunk we sent.
                            // Always use the server's Range header; never assume the whole chunk arrived.
                            long previousOffset = offset;
                            String range = put.getHeaderField("Range");
                            long nextOffset = 0L;
                            if (range != null) {
                                Matcher accepted = Pattern.compile("bytes=0-(\\d+)").matcher(range.trim());
                                if (accepted.find()) nextOffset = Long.parseLong(accepted.group(1)) + 1L;
                            }
                            if (nextOffset < previousOffset || nextOffset > previousOffset + got || nextOffset > totalBytes) {
                                throw new IOException("Google Drive returned an invalid upload offset.");
                            }
                            if (nextOffset != previousOffset + got) {
                                try { input.close(); } catch (Exception ignored) {}
                                input = resolver.openInputStream(sourceUri);
                                if (input == null) throw new IOException("Cannot resume reading: " + name);
                                skipFully(input, nextOffset);
                            }
                            if (nextOffset == previousOffset) {
                                if (++retryCount > 3) throw new IOException("Google Drive made no upload progress for: " + name);
                            } else {
                                retryCount = 0;
                            }
                            offset = nextOffset;
                            if (!episodeKey.isEmpty()) CloudUploadStateStore.saveUploadSession(appContext, episodeKey, session);
                        } else {
                            String err = readResponse(put);
                            throw new IOException("Drive upload failed (HTTP " + code + "): " + err);
                        }
                    } finally {
                        put.disconnect();
                    }
                    if (code == 200 || code == 201) retryCount = 0;
                } catch (Exception transferError) {
                    UploadStatus status = queryUploadStatus(session, totalBytes);
                    if (status.completed != null) {
                        completed = status.completed;
                        offset = totalBytes;
                    } else if (status.nextByte >= 0 && retryCount < 6) {
                        retryCount++;
                        try { Thread.sleep(Math.min(8000L, 750L << Math.min(retryCount, 3))); }
                        catch (InterruptedException interrupted) { Thread.currentThread().interrupt(); throw new IOException("Upload interrupted.", interrupted); }
                        if (status.nextByte != offset + got) {
                            try { input.close(); } catch (Exception ignored) {}
                            input = resolver.openInputStream(sourceUri);
                            if (input == null) throw new IOException("Cannot resume reading: " + name);
                            skipFully(input, status.nextByte);
                        }
                        offset = status.nextByte;
                        if (!episodeKey.isEmpty()) CloudUploadStateStore.saveUploadSession(appContext, episodeKey, session);
                    } else if (status.expired) {
                        if (!episodeKey.isEmpty()) CloudUploadStateStore.clearUploadSession(appContext, episodeKey);
                        throw new IOException("Google Drive upload session expired. Retry this video to start a fresh resumable session.", transferError);
                    } else if (isRetryableUploadError(transferError) && retryCount < 6) {
                        retryCount++;
                        try { Thread.sleep(Math.min(8000L, 750L << Math.min(retryCount, 3))); }
                        catch (InterruptedException interrupted) { Thread.currentThread().interrupt(); throw new IOException("Upload interrupted.", interrupted); }
                        try { input.close(); } catch (Exception ignored) {}
                        input = resolver.openInputStream(sourceUri);
                        if (input == null) throw new IOException("Cannot resume reading: " + name);
                        skipFully(input, offset);
                        continue;
                    } else {
                        throw transferError;
                    }
                }

                int pct = (int) Math.min(100, Math.round((offset * 100.0d) / Math.max(1L, totalBytes)));
                JSONObject detail = new JSONObject();
                detail.put("name", name);
                detail.put("percent", pct);
                detail.put("fileBytesSent", offset);
                detail.put("fileBytesConfirmed", offset);
                detail.put("fileBytesTotal", totalBytes);
                emit(listener, "upload_progress", "Uploading " + name + " · " + pct + "%", fileIndex, fileCount, detail);
            }
        } finally {
            try { input.close(); } catch (Exception ignored) {}
        }
        if (completed == null) throw new IOException("Drive did not confirm completion for " + name);
        if (!episodeKey.isEmpty()) CloudUploadStateStore.clearUploadSession(appContext, episodeKey);
        return completed;
    }

    private static boolean isRetryableUploadError(Exception error) {
        String message = error == null ? "" : String.valueOf(error.getMessage()).toLowerCase(Locale.ROOT);
        return !(message.contains("http 400") || message.contains("http 401") || message.contains("http 403")
                || message.contains("http 404") || message.contains("invalid upload offset")
                || message.contains("selected file ended unexpectedly") || message.contains("missing google drive"));
    }

    private static final class UploadStatus {
        final long nextByte;
        final JSONObject completed;
        final boolean expired;
        final int httpCode;
        UploadStatus(long nextByte, JSONObject completed, boolean expired, int httpCode) {
            this.nextByte = nextByte;
            this.completed = completed;
            this.expired = expired;
            this.httpCode = httpCode;
        }
    }

    private UploadStatus queryUploadStatus(String sessionUrl, long totalBytes) {
        HttpURLConnection c = null;
        int code = -1;
        try {
            c = (HttpURLConnection) new URL(sessionUrl).openConnection();
            c.setConnectTimeout(30000);
            c.setReadTimeout(30000);
            c.setRequestMethod("PUT");
            c.setDoOutput(true);
            c.setFixedLengthStreamingMode(0L);
            c.setRequestProperty("Content-Range", "bytes */" + totalBytes);
            try (OutputStream out = c.getOutputStream()) { out.flush(); }
            code = c.getResponseCode();
            if (code == 200 || code == 201) {
                String body = readResponse(c);
                return new UploadStatus(totalBytes, new JSONObject(body), false, code);
            }
            if (code == 308) {
                String range = c.getHeaderField("Range");
                if (range == null || range.trim().isEmpty()) return new UploadStatus(0L, null, false, code);
                Matcher m = Pattern.compile("bytes=0-(\\d+)").matcher(range.trim());
                if (m.find()) return new UploadStatus(Long.parseLong(m.group(1)) + 1L, null, false, code);
                return new UploadStatus(0L, null, false, code);
            }
            if (code == 404 || code == 410) return new UploadStatus(-1L, null, true, code);
            return new UploadStatus(-1L, null, false, code);
        } catch (Exception ignored) {
        } finally {
            if (c != null) c.disconnect();
        }
        return new UploadStatus(-1L, null, false, code);
    }

    private static void skipFully(InputStream input, long amount) throws IOException {
        long left = amount;
        byte[] discard = new byte[32768];
        while (left > 0) {
            long skipped = input.skip(left);
            if (skipped > 0) { left -= skipped; continue; }
            int n = input.read(discard, 0, (int) Math.min((long) discard.length, left));
            if (n < 0) throw new IOException("Unable to resume selected video at expected offset.");
            left -= n;
        }
    }

    private String ensureFolder(String name, String parentId) throws Exception {
        StringBuilder q = new StringBuilder();
        q.append("trashed=false and mimeType='").append(FOLDER_MIME).append("' and name='").append(escapeQuery(name)).append("'");
        q.append(" and appProperties has { key='").append(APP_KEY).append("' and value='").append(APP_VALUE).append("' }");
        if (parentId != null && !parentId.isEmpty()) q.append(" and '").append(escapeQuery(parentId)).append("' in parents");
        String url = API + "/files?q=" + enc(q.toString()) + "&spaces=drive&pageSize=10&fields=" + enc("files(id,name)");
        JSONObject found = requestJson("GET", url, null, null);
        JSONArray arr = found.optJSONArray("files");
        if (arr != null && arr.length() > 0) {
            JSONObject first = arr.optJSONObject(0);
            if (first != null && !first.optString("id").isEmpty()) return first.optString("id");
        }
        JSONObject body = new JSONObject();
        body.put("name", name);
        body.put("mimeType", FOLDER_MIME);
        if (parentId != null && !parentId.isEmpty()) {
            JSONArray parents = new JSONArray(); parents.put(parentId); body.put("parents", parents);
        }
        JSONObject props = new JSONObject(); props.put(APP_KEY, APP_VALUE); body.put("appProperties", props);
        JSONObject created = requestJson("POST", API + "/files?fields=id,name", body, "application/json; charset=UTF-8");
        String id = created.optString("id", "");
        if (id.isEmpty()) throw new IOException("Google Drive did not create folder: " + name);
        return id;
    }

    private String findExistingEpisode(String episodeKey) throws Exception {
        String q = "trashed=false and appProperties has { key='" + APP_KEY + "' and value='" + APP_VALUE + "' }"
                + " and appProperties has { key='episode_key' and value='" + escapeQuery(episodeKey) + "' }";
        String url = API + "/files?q=" + enc(q) + "&spaces=drive&pageSize=5&fields=" + enc("files(id,name)");
        JSONObject result = requestJson("GET", url, null, null);
        JSONArray files = result.optJSONArray("files");
        if (files != null && files.length() > 0) return files.optJSONObject(0).optString("id", "");
        return "";
    }

    private JSONObject requestJson(String method, String url, JSONObject body, String contentType) throws Exception {
        HttpURLConnection c = open(url, method);
        if (body != null) {
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", contentType == null ? "application/json; charset=UTF-8" : contentType);
            try (OutputStream out = c.getOutputStream()) { out.write(body.toString().getBytes(StandardCharsets.UTF_8)); }
        }
        int code = c.getResponseCode();
        String response = readResponse(c);
        c.disconnect();
        if (code < 200 || code >= 300) throw new IOException("Google Drive API HTTP " + code + ": " + response);
        return response.trim().isEmpty() ? new JSONObject() : new JSONObject(response);
    }

    private HttpURLConnection open(String url, String method) throws Exception {
        String token = accessToken;
        if (token.isEmpty()) throw new IOException("Connect Google Drive first.");
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(30000);
        c.setReadTimeout(120000);
        c.setRequestMethod(method);
        c.setRequestProperty("Authorization", "Bearer " + token);
        c.setRequestProperty("Accept", "application/json");
        return c;
    }

    private static String readResponse(HttpURLConnection c) throws IOException {
        InputStream in = null;
        try { in = c.getResponseCode() >= 400 ? c.getErrorStream() : c.getInputStream(); }
        catch (Exception ignored) { in = c.getErrorStream(); }
        if (in == null) return "";
        try (InputStream stream = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192]; int n;
            while ((n = stream.read(buf)) != -1) out.write(buf, 0, n);
            return out.toString("UTF-8");
        }
    }

    private String queryName(Uri uri) {
        try (Cursor c = resolver.query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int ix = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (ix >= 0) { String s = c.getString(ix); if (s != null && !s.trim().isEmpty()) return s.trim(); }
            }
        } catch (Exception ignored) {}
        String tail = uri.getLastPathSegment();
        return tail == null ? "Episode_video" : tail;
    }

    private long querySize(Uri uri) {
        try (Cursor c = resolver.query(uri, new String[]{OpenableColumns.SIZE}, null, null, null)) {
            if (c != null && c.moveToFirst()) { int ix = c.getColumnIndex(OpenableColumns.SIZE); if (ix >= 0) return c.getLong(ix); }
        } catch (Exception ignored) {}
        return -1L;
    }

    private static int readFullyUpTo(InputStream in, byte[] buffer, int wanted) throws IOException {
        int count = 0;
        while (count < wanted) {
            int n = in.read(buffer, count, wanted - count);
            if (n < 0) break;
            if (n == 0) continue;
            count += n;
        }
        return count;
    }

    private static String escapeQuery(String value) {
        return String.valueOf(value).replace("\\", "\\\\").replace("'", "\\'");
    }
    private static String enc(String value) throws Exception { return URLEncoder.encode(value, "UTF-8"); }
    private static String encPath(String value) throws Exception { return URLEncoder.encode(value, "UTF-8"); }
    private static int parseInt(String s, int fallback) { try { return Integer.parseInt(s); } catch (Exception e) { return fallback; } }

    private static String sha256(String text) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8));
        StringBuilder out = new StringBuilder();
        for (byte b : digest) out.append(String.format(Locale.US, "%02x", b & 0xff));
        return out.toString();
    }

    private static void emit(Listener listener, String type, String message, int index, int total, JSONObject data) {
        if (listener == null) return;
        try {
            JSONObject event = new JSONObject();
            event.put("type", type); event.put("message", message == null ? "" : message);
            event.put("index", index); event.put("total", total);
            if (data != null) event.put("data", data);
            listener.onEvent(event);
        } catch (Exception ignored) {}
    }

    private static final class EpisodeName {
        final String title, normalizedTitle;
        final int season, episode;
        EpisodeName(String title, int season, int episode) {
            this.title = title; this.season = season; this.episode = episode;
            this.normalizedTitle = normalize(title);
        }
    }

    private static EpisodeName parseEpisodeName(String input) {
        String base = input == null ? "" : input.replaceFirst("(?i)\\.[a-z0-9]{2,5}$", "").trim();
        Pattern[] patterns = new Pattern[]{
            Pattern.compile("(?i)^(.*?)[ ._\\-]*S(\\d{1,2})[ ._\\-]*E(\\d{1,3})(?:\\b|[ ._\\-].*)$"),
            Pattern.compile("(?i)^(.*?)Season[ ._\\-]*(\\d{1,2}).*?(?:Episode|Ep)[ ._\\-]*(\\d{1,3})(?:\\b|[ ._\\-].*)$"),
            Pattern.compile("(?i)^(.*?)[ ._\\-]*(?:Episode|Ep)[ ._\\-]*(\\d{1,3})(?:\\b|[ ._\\-].*)$")
        };
        for (int i = 0; i < patterns.length; i++) {
            Matcher m = patterns[i].matcher(base);
            if (m.matches()) {
                String title = cleanTitle(m.group(1));
                int season = i == 2 ? 1 : parseInt(m.group(2), 1);
                int episode = parseInt(m.group(i == 2 ? 2 : 3), -1);
                if (!title.isEmpty() && season > 0 && episode > 0) return new EpisodeName(title, season, episode);
            }
        }
        return null;
    }

    private static String cleanTitle(String title) {
        String s = title == null ? "" : title.trim();
        s = s.replaceFirst("^\\[[^\\]]{1,40}\\]\\s*", "");
        s = s.replaceAll("[._]+", " ").replaceAll("[-_ ]+$", "").replaceAll("\\s+", " ").trim();
        return s;
    }

    private static String normalize(String title) {
        String normalized = Normalizer.normalize(cleanTitle(title), Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
        return normalized.replaceAll("[^\\p{L}\\p{N}]+", " ").trim().replaceAll("\\s+", " ");
    }
}
