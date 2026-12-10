package io.github.ahmedamgod.englishquest;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;

/**
 * English Quest: full-screen WebView playing the game bundled in assets/game (works offline).
 * Files are served under a fake https origin so localStorage (XP, stars, progress) persists.
 * Android WebView has no speechSynthesis, so pronunciation goes through the phone's own TTS (Android.speak).
 */
public class MainActivity extends Activity {
    static final String HOST = "app.englishquest.local";
    static final String START = "https://" + HOST + "/game/index.html";

    private WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private TextToSpeech tts;
    private volatile String ttsState = "init";

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        try {
            tts = new TextToSpeech(this, st -> {
                if (st != TextToSpeech.SUCCESS) { ttsState = "missing"; return; }
                int r = tts.setLanguage(Locale.US);
                if (r < 0) r = tts.setLanguage(Locale.UK);
                if (r < 0) r = tts.setLanguage(Locale.ENGLISH);
                ttsState = r < 0 ? "nolang" : "ok";
            });
        } catch (Throwable t) { ttsState = "missing"; }

        web = new WebView(this);
        web.setBackgroundColor(0xFFF4F2FF);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " EnglishQuestApp/" + versionCode());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                openLink(u.toString());
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String path = u.getPath();
                if (path == null || path.endsWith("/")) path = (path == null ? "/" : path) + "index.html";
                if (path.contains("..")) return notFound();
                String mime = mime(path);
                try {
                    InputStream in = getAssets().open(path.substring(1));
                    boolean bin = mime.startsWith("font") || mime.startsWith("image/png");
                    WebResourceResponse res = new WebResourceResponse(mime, bin ? null : "utf-8", in);
                    HashMap<String, String> h = new HashMap<>();
                    h.put("Cache-Control", "no-cache");
                    res.setResponseHeaders(h);
                    return res;
                } catch (IOException e) {
                    return notFound();
                }
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        setContentView(web);
        if (saved != null) web.restoreState(saved);
        else web.loadUrl(START);
    }

    static WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(), null);
    }

    static String mime(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    int versionCode() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (Exception e) { return 0; }
    }

    void openLink(String url) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) {}
    }

    class Bridge {
        @JavascriptInterface public int versionCode() { return MainActivity.this.versionCode(); }
        @JavascriptInterface public void openUrl(String url) { ui.post(() -> openLink(url)); }
        @JavascriptInterface public String ttsState() { return ttsState; }
        @JavascriptInterface public boolean speak(String text, float rate) {
            if (tts == null || !"ok".equals(ttsState)) return false;
            tts.setSpeechRate(rate);
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "eq");
            return true;
        }
        @JavascriptInterface public void hush() { if (tts != null) tts.stop(); }
        @JavascriptInterface public void ttsSettings() {
            ui.post(() -> { try { startActivity(new Intent("com.android.settings.TTS_SETTINGS")); } catch (Exception e) { openLink("https://play.google.com/store/apps/details?id=com.google.android.tts"); } });
        }
        @JavascriptInterface public void exit() { ui.post(MainActivity.this::finish); }
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.appBack ? window.appBack() : false", v -> {
            if (!"true".equals(v)) finish();
        });
    }

    @Override
    protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }

    @Override
    protected void onDestroy() {
        if (tts != null) tts.shutdown();
        super.onDestroy();
    }
}
