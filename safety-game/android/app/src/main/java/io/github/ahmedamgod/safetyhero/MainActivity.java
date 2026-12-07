package io.github.ahmedamgod.safetyhero;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;

/**
 * Full-screen WebView that plays the game bundled in assets/game (works with no internet).
 * Assets are served under a fake https origin so localStorage (progress, stars) persists normally.
 */
public class MainActivity extends Activity {
    static final String HOST = "app.safetyhero.local";
    static final String START = "https://" + HOST + "/game/index.html";
    static final String SITE = "https://ahmedamgod.github.io/safety-game/";
    static final String APK = "https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/safety-latest/SafetyHero.apk";

    private WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private long dlId = -1;
    private Uri pendingApk = null;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0B1736);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " SafetyHeroApp/" + versionCode());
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
                String mime = mime(path);
                try {
                    InputStream in = getAssets().open(path.substring(1));
                    WebResourceResponse res = new WebResourceResponse(mime, mime.startsWith("font") || mime.startsWith("image/png") ? null : "utf-8", in);
                    HashMap<String, String> h = new HashMap<>();
                    h.put("Cache-Control", "no-cache");
                    h.put("Access-Control-Allow-Origin", "*");
                    res.setResponseHeaders(h);
                    return res;
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(), null);
                }
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        setContentView(web);
        if (saved != null) web.restoreState(saved);
        else web.loadUrl(START);
    }

    static String mime(String p) {
        p = p.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json";
        return "application/octet-stream";
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("(window.appBack ? appBack() : false)", v -> {
            if (!"true".equals(v)) finish();
        });
    }

    @Override
    protected void onPause() { super.onPause(); web.onPause(); }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        // came back from "Install unknown apps" settings: install the downloaded update if now allowed
        if (pendingApk != null && canInstall()) { Uri u = pendingApk; pendingApk = null; install(u); }
    }

    private void openLink(String url) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) { }
    }

    @SuppressWarnings("deprecation")
    private long versionCode() {
        try {
            PackageInfo p = getPackageManager().getPackageInfo(getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
        } catch (Exception e) { return 0; }
    }

    /** Called from the game page (window.Android). */
    class Bridge {
        @JavascriptInterface public long versionCode() { return MainActivity.this.versionCode(); }
        @JavascriptInterface public void downloadUpdate() { ui.post(MainActivity.this::startDownload); }
    }

    private void js(String code) { ui.post(() -> web.evaluateJavascript(code, null)); }

    private boolean canInstall() { return Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls(); }

    /** Downloads the newest APK with DownloadManager, reports progress to the page, then opens the installer. */
    private void startDownload() {
        try {
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            File f = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "SafetyHero-update.apk");
            if (f.exists()) f.delete();
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(APK + "?t=" + System.currentTimeMillis()))
                    .setTitle("بطل السلامة – تحديث")
                    .setDescription("جاري تحميل الإصدار الجديد")
                    .setMimeType("application/vnd.android.package-archive")
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                    .setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, "SafetyHero-update.apk");
            dlId = dm.enqueue(r);
            ui.postDelayed(this::poll, 400);
        } catch (Exception e) {
            js("window.onUpdateState&&onUpdateState('fail')");
            openLink(APK);
        }
    }

    private void poll() {
        DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
        try (Cursor c = dm.query(new DownloadManager.Query().setFilterById(dlId))) {
            if (c == null || !c.moveToFirst()) { js("window.onUpdateState&&onUpdateState('fail')"); return; }
            int st = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            long done = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
            long total = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
            if (st == DownloadManager.STATUS_SUCCESSFUL) {
                js("window.onUpdateProgress&&onUpdateProgress(100)");
                install(dm.getUriForDownloadedFile(dlId));
                return;
            }
            if (st == DownloadManager.STATUS_FAILED) { js("window.onUpdateState&&onUpdateState('fail')"); return; }
            int pct = total > 0 ? (int) (done * 100 / total) : 0;
            js("window.onUpdateProgress&&onUpdateProgress(" + pct + ")");
        } catch (Exception e) { js("window.onUpdateState&&onUpdateState('fail')"); return; }
        ui.postDelayed(this::poll, 400);
    }

    private void install(Uri u) {
        if (u == null) { js("window.onUpdateState&&onUpdateState('fail')"); return; }
        if (!canInstall()) {
            pendingApk = u;
            js("window.onUpdateState&&onUpdateState('perm')");
            new AlertDialog.Builder(this)
                    .setTitle("خطوة واحدة 👍")
                    .setMessage("عشان التحديث يتثبت، فعّل «Allow from this source» في الشاشة الجاية وارجع للتطبيق.")
                    .setPositiveButton("تمام", (d, w) -> {
                        try { startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); }
                        catch (Exception e) { startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS)); }
                    })
                    .show();
            return;
        }
        try {
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(u, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
            js("window.onUpdateState&&onUpdateState('idle')");
        } catch (Exception e) {
            js("window.onUpdateState&&onUpdateState('fail')");
            openLink(APK);
        }
    }
}
