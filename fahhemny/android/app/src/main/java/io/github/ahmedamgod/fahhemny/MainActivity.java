package io.github.ahmedamgod.fahhemny;

import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import io.github.ahmedamgod.shared.WebShell;

/**
 * فهّمني: the shared WebShell showing the live site (gate id "fahhemny"), plus window.FahhemnyNative for the page:
 *  - synth(id, text, lang, voice, rate, pitch): phone text-to-speech INTO A FILE (WAV), answered with
 *    window.__fhSynth(id, true, base64) so the voice can be put inside the recorded video (free, no daily limit).
 *  - voices(): JSON [{name, lang, net}] of installed phone voices.
 *  - saveBegin/saveChunk/saveEnd: the finished video written in pieces to Movies/Fahhemny (shows in the Gallery).
 *  - keepOn(on): keep the screen on while recording.
 *  - upBegin/upChunk/upSend(id, url, token, mime): the video written in pieces to a cache file, then POSTed to GitHub
 *    (release asset upload for Nursora lessons) on a thread; progress window.__fhUp('p', 0..1), result
 *    window.__fhUp(id, httpCode, base64Body).
 */
public class MainActivity extends WebShell {
    @Override protected String startUrl() { return "https://ahmedamgod.github.io/fahhemny/"; }
    @Override protected String gateId() { return "fahhemny"; }
    @Override protected String backgroundColor() { return "#5B3BF0"; }

    private TextToSpeech tts;
    private boolean ttsReady;
    private final List<Runnable> waiting = new ArrayList<>();
    private OutputStream saveOut;
    private Uri saveUri;
    private File saveFile;
    private OutputStream upOut;
    private File upFile;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        web.addJavascriptInterface(new Native(), "FahhemnyNative");
        initTts();
    }

    @Override
    protected void onDestroy() {
        if (tts != null) tts.shutdown();
        super.onDestroy();
    }

    private void initTts() {
        if (tts != null) return;
        tts = new TextToSpeech(getApplicationContext(), st -> runOnUiThread(() -> {
            ttsReady = st == TextToSpeech.SUCCESS;
            for (Runnable r : waiting) r.run();
            waiting.clear();
        }));
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { done(id, true); }
            @Override public void onError(String id) { done(id, false); }
            @Override public void onError(String id, int code) { done(id, false); }
        });
    }

    private File wav(String id) { return new File(getCacheDir(), "tts-" + id.replaceAll("[^A-Za-z0-9]", "") + ".wav"); }

    private void done(String id, boolean ok) {
        String data = "tts";
        File f = wav(id);
        if (ok) {
            try (FileInputStream in = new FileInputStream(f)) {
                byte[] buf = new byte[(int) f.length()];
                int off = 0, n;
                while (off < buf.length && (n = in.read(buf, off, buf.length - off)) > 0) off += n;
                data = Base64.encodeToString(buf, Base64.NO_WRAP);
            } catch (Exception e) { ok = false; }
        }
        f.delete();
        final boolean fok = ok;
        final String fdata = data;
        runOnUiThread(() -> web.evaluateJavascript("window.__fhSynth&&window.__fhSynth('" + id.replaceAll("[^A-Za-z0-9]", "") + "'," + fok + ",'" + fdata + "')", null));
    }

    private void synthNow(String id, String text, String lang, String voice, float rate, float pitch) {
        if (!ttsReady) { done(id, false); return; }
        boolean set = false;
        if (voice.length() > 0) {
            try { for (Voice v : tts.getVoices()) if (v.getName().equals(voice)) { tts.setVoice(v); set = true; break; } } catch (Exception ignored) { }
        }
        if (!set) tts.setLanguage(Locale.forLanguageTag(lang.length() > 0 ? lang : "ar-EG"));
        tts.setSpeechRate(rate);
        tts.setPitch(pitch);
        int max = TextToSpeech.getMaxSpeechInputLength();
        if (text.length() > max) text = text.substring(0, max);
        if (tts.synthesizeToFile(text, new Bundle(), wav(id), id) != TextToSpeech.SUCCESS) done(id, false);
    }

    private final class Native {
        @JavascriptInterface public void synth(String id, String text, String lang, String voice, float rate, float pitch) {
            runOnUiThread(() -> {
                Runnable r = () -> synthNow(id, text, lang == null ? "" : lang, voice == null ? "" : voice, rate, pitch);
                if (tts == null) initTts();
                if (ttsReady || tts == null) r.run(); else waiting.add(r);
            });
        }

        @JavascriptInterface public String voices() {
            JSONArray a = new JSONArray();
            try {
                if (ttsReady) for (Voice v : tts.getVoices()) {
                    if (v.getFeatures() != null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                    JSONObject o = new JSONObject();
                    o.put("name", v.getName());
                    o.put("lang", v.getLocale().toLanguageTag());
                    o.put("net", v.isNetworkConnectionRequired());
                    a.put(o);
                }
            } catch (Exception ignored) { }
            return a.toString();
        }

        @JavascriptInterface public void keepOn(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface public boolean upBegin() {
            try {
                if (upOut != null) upOut.close();
                upFile = new File(getCacheDir(), "upload.bin");
                upOut = new FileOutputStream(upFile);
                return true;
            } catch (Exception e) { upOut = null; return false; }
        }

        @JavascriptInterface public boolean upChunk(String b64) {
            try { upOut.write(Base64.decode(b64, Base64.DEFAULT)); return true; } catch (Exception e) { return false; }
        }

        @JavascriptInterface public void upSend(String id, String url, String token, String mime) {
            final String rid = id.replaceAll("[^A-Za-z0-9]", "");
            new Thread(() -> {
                int code = 0;
                byte[] body = new byte[0];
                java.net.HttpURLConnection c = null;
                try {
                    upOut.close();
                    upOut = null;
                    long len = upFile.length();
                    c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
                    c.setRequestMethod("POST");
                    c.setDoOutput(true);
                    c.setFixedLengthStreamingMode(len);
                    c.setConnectTimeout(30000);
                    c.setReadTimeout(300000);
                    c.setRequestProperty("Authorization", "Bearer " + token);
                    c.setRequestProperty("Accept", "application/vnd.github+json");
                    c.setRequestProperty("Content-Type", mime == null || mime.isEmpty() ? "video/mp4" : mime);
                    try (FileInputStream in = new FileInputStream(upFile); OutputStream out = c.getOutputStream()) {
                        byte[] buf = new byte[64 * 1024];
                        long sent = 0, last = 0;
                        int n;
                        while ((n = in.read(buf)) > 0) {
                            out.write(buf, 0, n);
                            sent += n;
                            if (sent - last > len / 50 + 1) {
                                last = sent;
                                final double p = (double) sent / Math.max(1, len);
                                runOnUiThread(() -> web.evaluateJavascript("window.__fhUp&&window.__fhUp('p'," + p + ")", null));
                            }
                        }
                    }
                    code = c.getResponseCode();
                    java.io.InputStream is = code < 400 ? c.getInputStream() : c.getErrorStream();
                    if (is != null) {
                        java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                        byte[] buf = new byte[8192];
                        int n;
                        while ((n = is.read(buf)) > 0) bo.write(buf, 0, n);
                        is.close();
                        body = bo.toByteArray();
                    }
                } catch (Exception e) {
                    if (code == 0) code = -1;
                } finally {
                    if (c != null) c.disconnect();
                    if (upFile != null) upFile.delete();
                }
                final String js = "window.__fhUp&&window.__fhUp('" + rid + "'," + code + ",'" + Base64.encodeToString(body, Base64.NO_WRAP) + "')";
                runOnUiThread(() -> web.evaluateJavascript(js, null));
            }).start();
        }

        @JavascriptInterface public boolean saveBegin(String name, String mime) {
            closeSave();
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Video.Media.DISPLAY_NAME, name);
                    v.put(MediaStore.Video.Media.MIME_TYPE, mime == null || mime.isEmpty() ? "video/mp4" : mime);
                    v.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/Fahhemny");
                    v.put(MediaStore.Video.Media.IS_PENDING, 1);
                    saveUri = getContentResolver().insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, v);
                    saveOut = getContentResolver().openOutputStream(saveUri);
                } else {
                    File d = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES), "Fahhemny");
                    d.mkdirs();
                    saveFile = new File(d, name);
                    saveOut = new FileOutputStream(saveFile);
                }
                return saveOut != null;
            } catch (Exception e) { closeSave(); return false; }
        }

        @JavascriptInterface public boolean saveChunk(String b64) {
            try { saveOut.write(Base64.decode(b64, Base64.DEFAULT)); return true; } catch (Exception e) { return false; }
        }

        @JavascriptInterface public String saveEnd() {
            try {
                saveOut.close();
                saveOut = null;
                if (saveUri != null) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Video.Media.IS_PENDING, 0);
                    getContentResolver().update(saveUri, v, null, null);
                } else if (saveFile != null) {
                    sendBroadcast(new android.content.Intent(android.content.Intent.ACTION_MEDIA_SCANNER_SCAN_FILE, Uri.fromFile(saveFile)));
                }
                saveUri = null;
                saveFile = null;
                return "Movies/Fahhemny";
            } catch (Exception e) { closeSave(); return ""; }
        }
    }

    private void closeSave() {
        try { if (saveOut != null) saveOut.close(); } catch (Exception ignored) { }
        saveOut = null;
        if (saveUri != null) try { getContentResolver().delete(saveUri, null, null); } catch (Exception ignored) { }
        saveUri = null;
        saveFile = null;
    }
}
