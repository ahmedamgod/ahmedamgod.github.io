package io.github.ahmedamgod.le3bna;

import io.github.ahmedamgod.shared.Gate;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import android.os.Vibrator;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;

import javax.net.ssl.HttpsURLConnection;

/**
 * The games are web pages (assets/www). This screen shows them in a WebView and does their networking:
 * Android 4.4's WebView can't reach modern HTTPS sites, so JS hands messages to Java (Conscrypt TLS).
 */
public class MainActivity extends Activity {

    static volatile MainActivity visible;
    private WebView web;
    private boolean pageReady;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("le3bna", MODE_PRIVATE); }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Gate.attach(this, "le3bna"); // remote update/stop switch (gate.json)
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
        Net.init(this);
        web = new WebView(this);
        WebSettings ws = web.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setAllowFileAccess(true);
        ws.setTextZoom(100);
        ws.setMediaPlaybackRequiresUserGesture(false);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView v, String url) { pageReady = true; }
            // links to other places (WhatsApp / call in the «عن المطوّر» card…) open outside the game
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
                if (url.startsWith("file:")) return false;
                try { startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url))); }
                catch (Throwable ignored) { }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setBackgroundColor(0xFF283593);
        setContentView(web);
        web.loadUrl("file:///android_asset/www/index.html");
    }

    @Override
    protected void onResume() {
        super.onResume();
        visible = this;
        ((android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancelAll();
        if (prefs(this).getString("room", null) != null) GameService.start(this);
        new Thread(() -> Updater.check(this, false)).start();
        if (Updater.ready(this) != null) Updater.offer(this);
    }

    @Override
    protected void onPause() {
        if (visible == this) visible = null;
        super.onPause();
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("onBack()", v -> { if (!"true".equals(v)) finish(); });
    }

    /** Hand one ntfy message to the page (any thread). */
    void deliver(final String id, final String msg) {
        prefs(this).edit().putString("jsSince", id).apply();
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript("window.NET_recv&&NET_recv(" + JSONObject.quote(id) + "," + JSONObject.quote(msg) + ")", null);
        });
    }

    /** Tell the page why sending failed (shown in «سجل المشاكل»). */
    void netError(final String why) {
        runOnUiThread(() -> { if (web != null && pageReady) web.evaluateJavascript("window.NET_err&&NET_err(" + JSONObject.quote(why) + ")", null); });
    }

    void toast(final String t, final boolean longer) {
        runOnUiThread(() -> Toast.makeText(this, t, longer ? Toast.LENGTH_LONG : Toast.LENGTH_SHORT).show());
    }

    void status(final boolean ok) {
        runOnUiThread(() -> { if (web != null && pageReady) web.evaluateJavascript("window.NET_status&&NET_status(" + ok + ")", null); });
    }

    /** Fetch what was sent while the app was closed (one-shot poll), then the service streams live. */
    private void catchUp(final String topic, final String since) {
        new Thread(() -> {
            HttpsURLConnection con = null;
            try {
                con = Net.openGet(GameService.NTFY + topic + "/json?poll=1&since=" + (since.isEmpty() ? "12h" : since), 30000);
                BufferedReader r = new BufferedReader(new InputStreamReader(con.getInputStream(), "UTF-8"));
                String line;
                while ((line = r.readLine()) != null) {
                    JSONObject o = new JSONObject(line);
                    if ("message".equals(o.optString("event"))) deliver(o.optString("id"), o.optString("message"));
                }
                status(true);
            } catch (Throwable t) {
                status(false);
            } finally {
                if (con != null) con.disconnect();
            }
        }).start();
    }

    private class Bridge {
        @JavascriptInterface public void start(String room, String me, String since) {
            String old = prefs(MainActivity.this).getString("room", "");
            prefs(MainActivity.this).edit().putString("room", room).putString("me", me).putString("jsSince", since).apply();
            if (!old.equals(room)) GameService.restart(MainActivity.this); else GameService.start(MainActivity.this);
            catchUp("le3bna_" + room, since);
        }

        @JavascriptInterface public void send(final String raw) {
            if (prefs(MainActivity.this).getString("room", null) == null) return;
            Sender.add(MainActivity.this, raw);
        }

        @JavascriptInterface public void reconnect() {
            GameService.restart(MainActivity.this);
            String room = prefs(MainActivity.this).getString("room", null);
            String since = prefs(MainActivity.this).getString("jsSince", "");
            if (room != null) catchUp("le3bna_" + room, since.isEmpty() ? "10m" : since);
        }

        @JavascriptInterface public void vibrate(int ms) {
            try { ((Vibrator) getSystemService(VIBRATOR_SERVICE)).vibrate(Math.min(ms, 1000)); } catch (Throwable ignored) { }
        }

        @JavascriptInterface public String version() { return Updater.myName(MainActivity.this); }

        @JavascriptInterface public void update() {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, "🔎 بيدوّر على تحديث...", Toast.LENGTH_SHORT).show());
            new Thread(() -> {
                String r = Updater.check(MainActivity.this, true);
                runOnUiThread(() -> {
                    if ("ready".equals(r)) Updater.offer(MainActivity.this);
                    else Toast.makeText(MainActivity.this, "latest".equals(r) ? "✅ عندك آخر نسخة" : "⚠️ " + r, Toast.LENGTH_LONG).show();
                });
            }).start();
        }
    }
}
