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

/** Persistent Cloud transfer queue/state and encrypted OAuth/resumable-session secrets. */
public final class CloudUploadStateStore {
    private static final String PREFS="bitanime_cloud_transfer_v1", STATE="upload_state", QUEUE="upload_queue", ROOT="upload_root", TOKEN="encrypted_oauth_token", SESSION="encrypted_session_", ALIAS="BitAnimeCloudTransferKey_v1";
    private CloudUploadStateStore(){}
    private static SharedPreferences prefs(Context c){return c.getApplicationContext().getSharedPreferences(PREFS,Context.MODE_PRIVATE);}
    private static SecretKey key() throws Exception {
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        java.security.Key k=ks.getKey(ALIAS,null);if(k instanceof SecretKey)return (SecretKey)k;
        KeyGenerator g=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setRandomizedEncryptionRequired(true).build());
        return g.generateKey();
    }
    private static String enc(String value)throws Exception{
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key());
        byte[] body=c.doFinal(value.getBytes(java.nio.charset.StandardCharsets.UTF_8)),iv=c.getIV();
        ByteBuffer b=ByteBuffer.allocate(4+iv.length+body.length);b.putInt(iv.length);b.put(iv);b.put(body);
        return Base64.encodeToString(b.array(),Base64.NO_WRAP);
    }
    private static String dec(String value){
        try{if(value==null||value.isEmpty())return "";byte[] raw=Base64.decode(value,Base64.NO_WRAP);ByteBuffer b=ByteBuffer.wrap(raw);int n=b.getInt();if(n<12||n>32||raw.length<=4+n)return "";byte[]iv=new byte[n];b.get(iv);byte[]body=new byte[b.remaining()];b.get(body);Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,iv));return new String(c.doFinal(body),java.nio.charset.StandardCharsets.UTF_8);}catch(Exception e){return "";}
    }
    public static void saveToken(Context c,String token)throws Exception{if(token==null||token.trim().isEmpty())prefs(c).edit().remove(TOKEN).commit();else prefs(c).edit().putString(TOKEN,enc(token.trim())).commit();}
    public static String readToken(Context c){return dec(prefs(c).getString(TOKEN,""));}
    public static void saveSession(Context c,String episodeKey,String url)throws Exception{if(episodeKey!=null&&url!=null&&!episodeKey.trim().isEmpty()&&!url.trim().isEmpty())prefs(c).edit().putString(SESSION+episodeKey.trim(),enc(url.trim())).commit();}
    public static String readSession(Context c,String episodeKey){return episodeKey==null?"":dec(prefs(c).getString(SESSION+episodeKey.trim(),""));}
    public static void clearSession(Context c,String episodeKey){if(episodeKey!=null)prefs(c).edit().remove(SESSION+episodeKey.trim()).commit();}
    public static void saveQueue(Context c,JSONArray uris,String root){prefs(c).edit().putString(QUEUE,uris==null?"[]":uris.toString()).putString(ROOT,root==null||root.trim().isEmpty()?"BITANIME CLOUD":root.trim()).commit();}
    public static JSONArray readQueue(Context c){try{return new JSONArray(prefs(c).getString(QUEUE,"[]"));}catch(Exception e){return new JSONArray();}}
    public static String readRoot(Context c){return prefs(c).getString(ROOT,"BITANIME CLOUD");}
    public static void clearQueue(Context c){prefs(c).edit().remove(QUEUE).commit();}
    public static void saveState(Context c,JSONObject state){if(state!=null)prefs(c).edit().putString(STATE,state.toString()).commit();}
    public static JSONObject readState(Context c){try{return new JSONObject(prefs(c).getString(STATE,"{}"));}catch(Exception e){return new JSONObject();}}
}