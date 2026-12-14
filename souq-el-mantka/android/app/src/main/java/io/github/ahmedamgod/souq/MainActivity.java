package io.github.ahmedamgod.souq;

import io.github.ahmedamgod.shared.Gate;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.PowerManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * The app = the live website (ahmedamgod.github.io/souq) in a WebView, so every site
 * update shows here at once, plus what a website can't do: a loud order alarm that
 * works while the app is closed (AlarmService), saving files, and location / photos.
 */
public class MainActivity extends Activity {
    static volatile boolean visible;
    private static final int REQ_FILE = 11, REQ_LOCATION = 12, REQ_NOTIF = 13;

    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private GeolocationPermissions.Callback geoCallback;
    private String geoOrigin;
    private boolean showingError;

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Gate.attach(this, "souq"); // remote update/stop switch (gate.json)
        web = new WebView(this);
        web.setBackgroundColor(0xFFFFFFFF);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setGeolocationEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);   // the in-app order alarm must play
        s.setSupportMultipleWindows(false);              // target=_blank opens in shouldOverrideUrlLoading
        s.setUserAgentString(s.getUserAgentString() + " SouqApp/" + version(this));
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "SouqNative");

        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return external(r.getUrl()); }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) showOffline();
            }
            @Override public void onPageFinished(WebView v, String url) {
                if (url != null && url.startsWith(Store.SITE)) showingError = false;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
                if (hasLocation()) { cb.invoke(origin, true, false); return; }
                geoOrigin = origin; geoCallback = cb;
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOCATION);
            }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                try {
                    Intent i = p.createIntent();
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    if (p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    startActivityForResult(Intent.createChooser(i, "اختار ملف"), REQ_FILE);
                } catch (ActivityNotFoundException e) { fileCallback = null; return false; }
                return true;
            }
        });

        if (b != null) web.restoreState(b);
        else web.loadUrl(target(getIntent()));
        if (Store.alarmOn(this)) AlarmService.start(this);
        checkAppUpdate();
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (i.getStringExtra("url") != null || i.getData() != null) web.loadUrl(target(i));
    }
    private String target(Intent i) {
        String u = i.getStringExtra("url");
        if (u != null && u.startsWith("#")) return Store.SITE + u;
        Uri d = i.getData();
        if (d != null && d.toString().startsWith(Store.SITE)) return d.toString();
        return Store.SITE;
    }

    @Override protected void onResume() { super.onResume(); visible = true; web.onResume(); AlarmService.stopRinging(this); }
    @Override protected void onPause() { visible = false; web.onPause(); super.onPause(); }
    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }

    @Override public void onBackPressed() {
        if (web.canGoBack() && !showingError) web.goBack(); else super.onBackPressed();
    }

    /** our site stays inside; phone calls, WhatsApp, maps and other sites open in their apps */
    private boolean external(Uri u) {
        String s = u.toString();
        if (s.startsWith(Store.SITE) || s.equals("https://ahmedamgod.github.io/souq")) return false;
        try {
            Intent i = s.startsWith("intent:") ? Intent.parseUri(s, Intent.URI_INTENT_SCHEME) : new Intent(Intent.ACTION_VIEW, u);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception e) {
            Toast.makeText(this, "مفيش تطبيق يفتح اللينك ده", Toast.LENGTH_SHORT).show();
        }
        return true;
    }

    private void showOffline() {
        showingError = true;
        String html = "<html dir='rtl'><body style='font-family:sans-serif;text-align:center;padding:60px 24px;color:#10231e'>"
            + "<div style='font-size:56px'>📶</div><h2>مفيش اتصال بالإنترنت</h2>"
            + "<p style='color:#6b7f79'>اتأكد إن النت شغال وجرّب تاني.</p>"
            + "<button onclick=\"location.href='" + Store.SITE + "'\" style='background:#123C32;color:#fff;border:0;border-radius:14px;padding:14px 28px;font-size:18px'>حاول تاني</button>"
            + "</body></html>";
        web.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
    }

    // ---------------------------------------------------------------- permissions / results

    private boolean hasLocation() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    @Override public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        super.onRequestPermissionsResult(req, perms, res);
        if (req == REQ_LOCATION && geoCallback != null) {
            geoCallback.invoke(geoOrigin, hasLocation(), false);
            geoCallback = null;
        }
    }

    @Override protected void onActivityResult(int req, int code, Intent data) {
        super.onActivityResult(req, code, data);
        if (req != REQ_FILE || fileCallback == null) return;
        Uri[] out = null;
        if (code == RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                out = new Uri[data.getClipData().getItemCount()];
                for (int k = 0; k < out.length; k++) out[k] = data.getClipData().getItemAt(k).getUri();
            } else if (data.getData() != null) out = new Uri[]{data.getData()};
        }
        fileCallback.onReceiveValue(out);
        fileCallback = null;
    }

    // ---------------------------------------------------------------- alarm permissions

    static boolean notificationsOk(Context c) {
        return Build.VERSION.SDK_INT < 33 || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }
    static boolean fullScreenOk(Context c) {
        return Build.VERSION.SDK_INT < 34 || c.getSystemService(NotificationManager.class).canUseFullScreenIntent();
    }
    static boolean batteryOk(Context c) {
        return ((PowerManager) c.getSystemService(POWER_SERVICE)).isIgnoringBatteryOptimizations(c.getPackageName());
    }
    static boolean xiaomi() {
        String m = (Build.MANUFACTURER + " " + Build.BRAND).toLowerCase();
        return m.contains("xiaomi") || m.contains("redmi") || m.contains("poco");
    }

    @SuppressLint("BatteryLife")
    private void openSettings(String which) {
        String pkg = getPackageName();
        Intent i;
        switch (which) {
            case "notifications":
                if (Build.VERSION.SDK_INT >= 33 && !notificationsOk(this) && !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)
                        && !Store.p(this).getBoolean("askedNotif", false)) {
                    Store.p(this).edit().putBoolean("askedNotif", true).apply();
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIF);
                    return;
                }
                i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, pkg);
                break;
            case "fullscreen":
                i = Build.VERSION.SDK_INT >= 34 ? new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + pkg))
                    : new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, pkg);
                break;
            case "battery":
                i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + pkg));
                break;
            case "autostart":
                i = new Intent().setClassName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity");
                break;
            default:
                i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg));
        }
        try { startActivity(i); }
        catch (Exception e) {
            try { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg))); } catch (Exception ignored) { }
        }
    }

    // ---------------------------------------------------------------- bridge for the website

    private class Bridge {
        @JavascriptInterface public String version() { return MainActivity.version(MainActivity.this); }

        @JavascriptInterface public void saveFile(String name, String mime, String base64) {
            byte[] data = Base64.decode(base64, Base64.DEFAULT);
            String safe = name.replaceAll("[^A-Za-z0-9._-]", "_");
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                    v.put(MediaStore.Downloads.MIME_TYPE, mime);
                    Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (u == null) throw new Exception("no uri");
                    try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(data); }
                } else {
                    File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED)
                        dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    dir.mkdirs();
                    try (FileOutputStream o = new FileOutputStream(new File(dir, safe))) { o.write(data); }
                }
                toast("اتحفظ في التنزيلات: " + safe);
            } catch (Exception e) {
                toast("معرفناش نحفظ الملف");
            }
        }

        @JavascriptInterface public void setAlarm(String key, String uid) {
            Store.setAlarm(MainActivity.this, key, uid);
            runOnUiThread(() -> {
                AlarmService.start(MainActivity.this);
                if (!notificationsOk(MainActivity.this)) openSettings("notifications");
                else if (!batteryOk(MainActivity.this)) openSettings("battery");
            });
        }

        @JavascriptInterface public String clearAlarm() {
            String old = Store.clearAlarm(MainActivity.this);
            runOnUiThread(() -> AlarmService.stop(MainActivity.this));
            return old;
        }

        @JavascriptInterface public String alarmState() {
            try {
                JSONObject o = new JSONObject();
                Context c = MainActivity.this;
                o.put("on", Store.alarmOn(c));
                o.put("uid", Store.alarmOn(c) ? Store.uid(c) : JSONObject.NULL);
                o.put("notifications", notificationsOk(c));
                o.put("fullScreen", fullScreenOk(c));
                o.put("battery", batteryOk(c));
                o.put("xiaomi", xiaomi());
                return o.toString();
            } catch (Exception e) { return "{}"; }
        }

        @JavascriptInterface public void openSettings(String which) { runOnUiThread(() -> MainActivity.this.openSettings(which)); }
    }

    private void toast(String s) { runOnUiThread(() -> Toast.makeText(this, s, Toast.LENGTH_LONG).show()); }

    static String version(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception e) { return "?"; }
    }
    static int versionCode(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionCode; } catch (Exception e) { return 0; }
    }

    /** the pages update by themselves; only a new Android shell (rare) needs a new APK */
    private void checkAppUpdate() {
        new Thread(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(Store.SITE + "apk.json?t=" + System.currentTimeMillis()).openConnection();
                c.setConnectTimeout(8000); c.setReadTimeout(8000);
                InputStream in = c.getInputStream();
                byte[] buf = new byte[2048]; int n = in.read(buf); in.close();
                JSONObject j = new JSONObject(new String(buf, 0, Math.max(n, 0), "UTF-8"));
                if (j.optInt("versionCode") > versionCode(this)) runOnUiThread(() -> {
                    if (isFinishing()) return;
                    new AlertDialog.Builder(this)
                        .setTitle("🎉 في تحديث جديد للتطبيق")
                        .setMessage("نزّل النسخة الجديدة (" + j.optString("versionName") + ") وثبّتها فوق القديمة — بياناتك كلها محفوظة.")
                        .setPositiveButton("حمّل التحديث", (d, w) -> {
                            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Store.APK_URL))); } catch (Exception ignored) { }
                        })
                        .setNegativeButton("بعدين", null)
                        .show();
                });
            } catch (Exception ignored) { /* offline */ }
        }).start();
    }
}
