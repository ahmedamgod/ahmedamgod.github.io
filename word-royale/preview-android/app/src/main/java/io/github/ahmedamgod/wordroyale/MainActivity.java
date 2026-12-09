package io.github.ahmedamgod.wordroyale;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.Locale;

// Word Royale preview: the Phase 1 screens (Mission + Mini quiz) in a WebView,
// with Android Text-to-Speech for pronunciation (works on Android 4.4 too).
public class MainActivity extends Activity implements TextToSpeech.OnInitListener {
    private WebView web;
    private TextToSpeech tts;
    private volatile boolean ttsOk;
    private volatile int ttsState; // 0 = starting, 1 = ready, 2 = failed / no English voice

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(), "Android");
        setContentView(web);
        web.loadUrl("file:///android_asset/www/index.html");
        tts = new TextToSpeech(this, this);
    }

    @Override
    public void onInit(int status) {
        if (status != TextToSpeech.SUCCESS) { ttsState = 2; return; }
        int r = tts.setLanguage(Locale.US);
        if (r < 0) r = tts.setLanguage(Locale.UK);
        if (r < 0) r = tts.setLanguage(Locale.ENGLISH);
        ttsOk = r >= 0;
        if (ttsOk) tts.setSpeechRate(0.8f);
        ttsState = ttsOk ? 1 : 2;
    }

    @Override
    public void onBackPressed() {
        web.loadUrl("javascript:window.onBack&&onBack()");
    }

    @Override
    protected void onDestroy() {
        if (tts != null) { tts.stop(); tts.shutdown(); }
        super.onDestroy();
    }

    class Bridge {
        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public void speak(String text) {
            if (ttsOk && text != null) tts.speak(text, TextToSpeech.QUEUE_FLUSH, null);
        }

        @JavascriptInterface
        public int ttsState() { return ttsState; }

        @JavascriptInterface
        public String readAsset(String path) {
            try {
                InputStream in = getAssets().open(path);
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                in.close();
                return out.toString("UTF-8");
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void openTtsSettings() {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        Intent i = new Intent("com.android.settings.TTS_SETTINGS");
                        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(i);
                    } catch (Exception e) {
                        try { startActivity(new Intent(android.provider.Settings.ACTION_SETTINGS)); } catch (Exception ignored) { }
                    }
                }
            });
        }

        @JavascriptInterface
        public void exit() {
            runOnUiThread(new Runnable() { public void run() { finish(); } });
        }
    }
}
