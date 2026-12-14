package io.github.ahmedamgod.safetyhero;

import io.github.ahmedamgod.shared.Gate;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.database.Cursor;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import java.util.Locale;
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

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Full-screen WebView that plays the game bundled in assets/game (works with no internet).
 * Assets are served under a fake https origin so localStorage (progress, stars) persists normally.
 */
public class MainActivity extends Activity {
    static final String HOST = "app.safetyhero.local";
    static final String START = "https://" + HOST + "/game/index.html";
    static final String SITE = "https://ahmedamgod.github.io/safety-game/";
    static final String APK = "https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/safety-latest/SafetyHero.apk";
    /** Game files only (HTML/JS/CSS...): downloaded for an internal update, no APK install needed. */
    static final String ZIP = "https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/safety-latest/SafetyHeroGame.zip";
    /** Version of this Java code. version.json "native" > NATIVE means the update needs a new APK. */
    static final int NATIVE = 6;

    private WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private long dlId = -1;
    private Uri pendingApk = null;
    /** Phone text-to-speech for the game's spoken lines (Egyptian Arabic if the phone has it). */
    private TextToSpeech tts;
    private volatile String ttsState = "init";

    private void initTts() {
        try {
            tts = new TextToSpeech(this, st -> {
                if (st != TextToSpeech.SUCCESS) { ttsState = "missing"; return; }
                int r = tts.setLanguage(new Locale("ar", "EG"));
                if (r < 0) r = tts.setLanguage(new Locale("ar"));
                ttsState = r < 0 ? "nolang" : "ok";
            });
        } catch (Throwable t) { ttsState = "missing"; }
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Gate.attach(this, "safety"); // remote update/stop switch (gate.json)
        cleanBundle();
        initTts();
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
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
                    File bf = bundleFile(path);
                    InputStream in = bf != null ? new FileInputStream(bf) : getAssets().open(path.substring(1));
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

    // ---------- internal (hot) update: newer game files in filesDir/web override the bundled assets ----------
    private File webDir() { return new File(getFilesDir(), "web"); }

    /** The downloaded copy of an asset path like /game/solar.js, or null to use the bundled one. */
    private File bundleFile(String path) {
        if (!path.startsWith("/game/")) return null;
        File d = webDir();
        if (!new File(d, "version.json").exists()) return null;
        File f = new File(d, path.substring(6));
        try { if (!f.getCanonicalPath().startsWith(d.getCanonicalPath() + File.separator)) return null; } catch (IOException e) { return null; }
        return f.isFile() ? f : null;
    }

    static int verOf(InputStream in) {
        try (BufferedReader r = new BufferedReader(new InputStreamReader(in, "UTF-8"))) {
            StringBuilder b = new StringBuilder(); String l;
            while ((l = r.readLine()) != null) b.append(l);
            Matcher m = Pattern.compile("\"versionCode\"\\s*:\\s*(\\d+)").matcher(b);
            return m.find() ? Integer.parseInt(m.group(1)) : 0;
        } catch (Exception e) { return 0; }
    }

    private int assetVer() { try { return verOf(getAssets().open("game/version.json")); } catch (IOException e) { return 0; } }

    private int bundleVer() {
        File f = new File(webDir(), "version.json");
        try { return f.exists() ? verOf(new FileInputStream(f)) : 0; } catch (IOException e) { return 0; }
    }

    /** After a new APK is installed its own files may be newer than the downloaded ones: drop the old download. */
    private void cleanBundle() { if (bundleVer() <= assetVer()) delTree(webDir()); }

    static void delTree(File f) {
        if (f == null || !f.exists()) return;
        File[] k = f.listFiles();
        if (k != null) for (File c : k) delTree(c);
        f.delete();
    }

    /** Game version now running (bundled or downloaded). */
    private int webVersion() { return Math.max(assetVer(), bundleVer()); }

    private boolean hotBusy = false;

    private int hotWant = 0;
    private long zipId = -1;

    /** Internal update: download the game zip (DownloadManager, like the APK; plain HTTP as a fallback), unzip, swap. */
    private void hotUpdate(final int want) {
        if (hotBusy) return;
        hotBusy = true; hotWant = want;
        try {
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            File f = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "SafetyHero-game.zip");
            if (f.exists()) f.delete();
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(ZIP + "?t=" + System.currentTimeMillis()))
                    .setTitle("بطل السلامة – تحديث")
                    .setDescription("جاري تحميل التحديث")
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                    .setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, "SafetyHero-game.zip");
            zipId = dm.enqueue(r);
            ui.postDelayed(this::zipPoll, 300);
        } catch (Exception e) {
            httpThenInstall("dm: " + e);
        }
    }

    private void zipPoll() {
        DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
        try (Cursor c = dm.query(new DownloadManager.Query().setFilterById(zipId))) {
            if (c == null || !c.moveToFirst()) { httpThenInstall("dm: gone"); return; }
            int st = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            long done = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
            long total = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
            if (st == DownloadManager.STATUS_SUCCESSFUL) {
                final File f = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "SafetyHero-game.zip");
                new Thread(() -> {
                    try { installZip(f); } catch (Exception e) { fail("unzip: " + e); }
                    f.delete();
                }).start();
                return;
            }
            if (st == DownloadManager.STATUS_FAILED) {
                int why = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                httpThenInstall("dm reason " + why); return;
            }
            js("window.onUpdateProgress&&onUpdateProgress(" + (total > 0 ? (int) (done * 90 / total) : 0) + ")");
        } catch (Exception e) { httpThenInstall("dm: " + e); return; }
        ui.postDelayed(this::zipPoll, 300);
    }

    /** Fallback: download with plain HTTP in a background thread. */
    private void httpThenInstall(final String why1) {
        new Thread(() -> {
            File zip = new File(getCacheDir(), "game.zip");
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(ZIP + "?t=" + System.currentTimeMillis()).openConnection();
                c.setInstanceFollowRedirects(true);
                c.setConnectTimeout(20000); c.setReadTimeout(30000);
                if (c.getResponseCode() != 200) throw new IOException("http " + c.getResponseCode());
                long total = c.getContentLengthLong(), done = 0; int last = -1;
                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(zip)) {
                    byte[] buf = new byte[32768]; int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n); done += n;
                        int pct = total > 0 ? (int) (done * 90 / total) : 0;
                        if (pct != last) { last = pct; js("window.onUpdateProgress&&onUpdateProgress(" + pct + ")"); }
                    }
                }
                installZip(zip);
            } catch (Exception e) {
                fail(why1 + " | http: " + e);
            }
            zip.delete();
        }).start();
    }

    private void fail(String why) {
        hotBusy = false;
        String w = why.replace("\\", "/").replace("'", " ").replace("\n", " ");
        if (w.length() > 160) w = w.substring(0, 160);
        js("window.onUpdateState&&onUpdateState('fail','" + w + "')");
    }

    /** Unzip into web_new, check its version, then swap it in as the game files. Runs off the UI thread. */
    private void installZip(File zip) throws Exception {
        File tmp = new File(getFilesDir(), "web_new");
        delTree(tmp);
        tmp.mkdirs();
        String root = tmp.getCanonicalPath() + File.separator;
        try (ZipInputStream z = new ZipInputStream(new FileInputStream(zip))) {
            ZipEntry e; byte[] buf = new byte[32768];
            while ((e = z.getNextEntry()) != null) {
                File f = new File(tmp, e.getName());
                if (!f.getCanonicalPath().startsWith(root)) throw new IOException("bad entry " + e.getName());
                if (e.isDirectory()) { f.mkdirs(); continue; }
                File par = f.getParentFile();
                if (par != null) par.mkdirs();
                try (OutputStream out = new FileOutputStream(f)) { int n; while ((n = z.read(buf)) > 0) out.write(buf, 0, n); }
            }
        }
        File vf = new File(tmp, "version.json");
        int got = vf.exists() ? verOf(new FileInputStream(vf)) : 0;
        if (got < hotWant || !new File(tmp, "index.html").exists()) {
            delTree(tmp); hotBusy = false;
            js("window.onUpdateState&&onUpdateState('notyet')");
            return;
        }
        File old = new File(getFilesDir(), "web_old");
        delTree(old);
        if (webDir().exists() && !webDir().renameTo(old)) delTree(webDir());
        if (!tmp.renameTo(webDir())) throw new IOException("swap failed");
        delTree(old);
        hotBusy = false;
        js("window.onUpdateProgress&&onUpdateProgress(100)");
        js("window.onUpdateState&&onUpdateState('ready')");
    }

    /** Reload the game from scratch so the new files are used. */
    private void restartGame() {
        web.clearCache(true);
        web.loadUrl(START);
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
    protected void onPause() { super.onPause(); web.onPause(); if (tts != null) tts.stop(); }

    @Override
    protected void onDestroy() { if (tts != null) tts.shutdown(); super.onDestroy(); }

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
        @JavascriptInterface public long versionCode() { return Math.max(MainActivity.this.versionCode(), webVersion()); }
        @JavascriptInterface public int nativeCode() { return NATIVE; }
        @JavascriptInterface public void hotUpdate(int want) { MainActivity.this.hotUpdate(want); }
        /** "auto" = follows the phone sensor (3D games), anything else = portrait. */
        @JavascriptInterface public void setOrientation(String m) {
            ui.post(() -> setRequestedOrientation("auto".equals(m) ? ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT));
        }
        @JavascriptInterface public void restart() { ui.post(MainActivity.this::restartGame); }
        @JavascriptInterface public void downloadUpdate() { ui.post(MainActivity.this::startDownload); }
        /** "ok" | "nolang" (no Arabic voice installed) | "missing" | "init". */
        @JavascriptInterface public String ttsState() { return ttsState; }
        @JavascriptInterface public void speak(String text, float pitch, float rate) {
            if (tts == null || !"ok".equals(ttsState)) return;
            tts.setPitch(Math.max(.5f, Math.min(2f, pitch)));
            tts.setSpeechRate(Math.max(.5f, Math.min(2f, rate)));
            tts.speak(text, TextToSpeech.QUEUE_ADD, null, "sh" + System.nanoTime());
        }
        @JavascriptInterface public void hush() { if (tts != null) tts.stop(); }
        /** Opens the phone's TTS settings so the user can install the Arabic voice. */
        @JavascriptInterface public void ttsSettings() {
            ui.post(() -> { try { startActivity(new Intent("com.android.settings.TTS_SETTINGS")); } catch (Exception e) {
                try { startActivity(new Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA)); } catch (Exception ignored) { } } });
        }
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
