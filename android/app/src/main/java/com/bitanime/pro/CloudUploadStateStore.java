package com.bitanime.pro;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.nio.ByteBuffer;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Device-private Cloud upload state. OAuth access tokens are encrypted with an
 * Android Keystore AES/GCM key; upload queue/progress is stored in app-private prefs.
 */
public final class CloudUploadStateStore {
    private static final String PREFS = "bitanime_cloud_upload_v1";
    private static final String STATE_KEY = "state_json";
    private static final String TOKEN_KEY = "encrypted_access_token";
    private static final String SESSION_PREFIX = "encrypted_upload_session_";
    private static final String KEY_ALIAS = "BitAnimeCloudUploadToken_v1";
    private static final int GCM_TAG_BITS = 128;

    private CloudUploadStateStore() {}

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static SecretKey getOrCreateKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        java.security.Key existing = keyStore.getKey(KEY_ALIAS, null);
        if (existing instanceof SecretKey) return (SecretKey) existing;

        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build();
        generator.init(spec);
        return generator.generateKey();
    }

    private static String encryptValue(String value) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey());
        byte[] encrypted = cipher.doFinal(value.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        byte[] iv = cipher.getIV();
        ByteBuffer buffer = ByteBuffer.allocate(4 + iv.length + encrypted.length);
        buffer.putInt(iv.length);
        buffer.put(iv);
        buffer.put(encrypted);
        return Base64.encodeToString(buffer.array(), Base64.NO_WRAP);
    }

    private static String decryptValue(String encoded) {
        try {
            if (encoded == null || encoded.isEmpty()) return "";
            byte[] data = Base64.decode(encoded, Base64.NO_WRAP);
            ByteBuffer buffer = ByteBuffer.wrap(data);
            int ivLength = buffer.getInt();
            if (ivLength < 12 || ivLength > 32 || data.length <= 4 + ivLength) return "";
            byte[] iv = new byte[ivLength];
            buffer.get(iv);
            byte[] encrypted = new byte[buffer.remaining()];
            buffer.get(encrypted);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), new GCMParameterSpec(GCM_TAG_BITS, iv));
            byte[] plain = cipher.doFinal(encrypted);
            return new String(plain, java.nio.charset.StandardCharsets.UTF_8);
        } catch (Exception ignored) {
            return "";
        }
    }

    public static void saveAccessToken(Context context, String token) throws Exception {
        if (token == null || token.trim().isEmpty()) {
            prefs(context).edit().remove(TOKEN_KEY).commit();
            return;
        }
        prefs(context).edit().putString(TOKEN_KEY, encryptValue(token.trim())).commit();
    }

    public static String readAccessToken(Context context) {
        return decryptValue(prefs(context).getString(TOKEN_KEY, ""));
    }

    /** Persist a Google resumable upload session as an encrypted, per-episode capability URL. */
    public static void saveUploadSession(Context context, String episodeKey, String sessionUrl) throws Exception {
        if (episodeKey == null || episodeKey.trim().isEmpty() || sessionUrl == null || sessionUrl.trim().isEmpty()) return;
        prefs(context).edit().putString(SESSION_PREFIX + episodeKey.trim(), encryptValue(sessionUrl.trim())).commit();
    }

    public static String readUploadSession(Context context, String episodeKey) {
        if (episodeKey == null || episodeKey.trim().isEmpty()) return "";
        return decryptValue(prefs(context).getString(SESSION_PREFIX + episodeKey.trim(), ""));
    }

    public static void clearUploadSession(Context context, String episodeKey) {
        if (episodeKey == null || episodeKey.trim().isEmpty()) return;
        prefs(context).edit().remove(SESSION_PREFIX + episodeKey.trim()).commit();
    }

    public static void saveState(Context context, JSONObject state) {
        if (state == null) return;
        prefs(context).edit().putString(STATE_KEY, state.toString()).commit();
    }

    public static JSONObject readState(Context context) {
        try {
            String raw = prefs(context).getString(STATE_KEY, "");
            return raw == null || raw.isEmpty() ? new JSONObject() : new JSONObject(raw);
        } catch (Exception ignored) {
            return new JSONObject();
        }
    }

    public static void saveQueue(Context context, JSONArray uris) {
        JSONObject state = readState(context);
        try {
            state.put("sourceUris", uris == null ? new JSONArray() : uris);
            saveState(context, state);
        } catch (Exception ignored) {}
    }

    public static JSONArray readQueue(Context context) {
        JSONObject state = readState(context);
        JSONArray queue = state.optJSONArray("sourceUris");
        return queue == null ? new JSONArray() : queue;
    }

    public static void clearQueue(Context context) {
        JSONObject state = readState(context);
        try {
            state.put("sourceUris", new JSONArray());
            saveState(context, state);
        } catch (Exception ignored) {}
    }
}
