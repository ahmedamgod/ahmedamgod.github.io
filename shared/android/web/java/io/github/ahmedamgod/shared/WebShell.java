package io.github.ahmedamgod.shared;

import android.Manifest;
import android.app.Activity;
import android.app.DownloadManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.util.Base64;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;
import java.util.List;
import java.util.Locale;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * ONE app shell for every website that became an Android app (haram, rehla, training…).
 * Lives in /shared/android/web (only the web-shell apps add this folder). An app is just:
 *
 *   public class MainActivity extends WebShell {
 *       @Override protected String startUrl() { return "https://ahmedamgod.github.io/rehla/"; }
 *       @Override protected String gateId()   { return "rehla"; }
 *   }
 *
 * The live site is loaded when there is internet, so website updates reach the app at once; only changes here need a new APK.
 * OFFLINE (even the very first open): the APK carries a copy of the site (assets/web-bundle, made by shared/android/web/bundle.py in CI:
 * the app folder, /shared/web and the CDN files listed in <app>/android/offline-urls.txt). With no internet, or when the live page fails,
 * requests are answered from that copy, also for the page's service worker, so it then caches it like an online visit. Gate (gate.json) is attached for you.
 * Gives the page what a plain WebView lacks: Notification / registration.showNotification → real Android
 * notifications, speechSynthesis → the phone's text-to-speech voices, navigator.share → Android share sheet, camera + microphone (getUserMedia), location,
 * file picker, downloads (http, blob: and data: links) saved to Downloads, back button = page back,
 * other sites / whatsapp / tel / mailto open outside the app. The page can detect it: window.AhmedApp.
 */
public abstract class WebShell extends Activity {
    protected abstract String startUrl();
    protected abstract String gateId();
    /** Screen colour behind the page while it loads (#RRGGBB). */
    protected String backgroundColor() { return "#FFFFFF"; }

    private static final int REQ_FILE = 41, REQ_PERM = 42;
    private static final String CHANNEL = "web";
    protected WebView web;
    private ValueCallback<Uri[]> fileCb;
    private PermissionRequest pendingWeb;
    private GeolocationPermissions.Callback geoCb;
    private String geoOrigin;
    private boolean errorShown;
    private int notifId = 100;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Gate.attach(this, gateId());
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor(backgroundColor()));
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setGeolocationEnabled(true);
        s.setAllowFileAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " AhmedApp/" + gateId());
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.addJavascriptInterface(new Bridge(), "AhmedAppNative");

        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return outside(r.getUrl()); }
            @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap f) { inject(); }
            @Override public void onPageFinished(WebView v, String url) { inject(); }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return fromBundle(r); }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (!r.isForMainFrame()) return;
                if (!useBundle && hasBundle()) { useBundle = true; v.post(() -> web.loadUrl(r.getUrl().toString())); } // no real internet: open the copy
                else offline();
            }
        });
        try { // requests made by the page's service worker go through here
            ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
                @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest r) { return fromBundle(r); }
            });
        } catch (Throwable ignored) { }
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent pick = p.createIntent();
                pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                Intent chooser = Intent.createChooser(pick, null);
                if ((p.isCaptureEnabled() || accepts(p, "image")) && (has(Manifest.permission.CAMERA) || !declares(Manifest.permission.CAMERA))) {
                    Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                    camUri = cameraFile();
                    if (camUri != null) {
                        cam.putExtra(MediaStore.EXTRA_OUTPUT, camUri);
                        cam.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                        chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{cam});
                    }
                }
                try { startActivityForResult(chooser, REQ_FILE); }
                catch (ActivityNotFoundException e) { fileCb = null; return false; }
                return true;
            }
            @Override public void onPermissionRequest(PermissionRequest r) {
                List<String> need = new ArrayList<>();
                for (String res : r.getResources()) {
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) need.add(Manifest.permission.CAMERA);
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) need.add(Manifest.permission.RECORD_AUDIO);
                }
                if (!(r.getOrigin().toString().startsWith(origin()))) { r.deny(); return; }
                pendingWeb = r;
                askOrRun(need.toArray(new String[0]));
            }
            @Override public void onGeolocationPermissionsShowPrompt(String o, GeolocationPermissions.Callback cb) {
                geoOrigin = o; geoCb = cb;
                askOrRun(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION});
            }
        });
        web.setDownloadListener((url, ua, cd, mime, len) -> download(url, URLUtil.guessFileName(url, cd, mime), mime));

        if (b != null) web.restoreState(b);
        else web.loadUrl(openUrl(getIntent()));
    }

    // ---------- navigation ----------

    private String origin() { Uri u = Uri.parse(startUrl()); return u.getScheme() + "://" + u.getHost(); }

    private String openUrl(Intent i) {
        String u = i == null ? null : i.getStringExtra("url");
        return u != null && u.startsWith(origin()) ? u : startUrl();
    }

    /** true = handled outside the app (other site, whatsapp, tel, mailto…). */
    private boolean outside(Uri u) {
        String s = u.toString();
        Uri start = Uri.parse(startUrl());
        if (s.startsWith(origin()) && u.getPath() != null && u.getPath().startsWith(start.getPath())) return false;
        try {
            Intent i = s.startsWith("intent:") ? Intent.parseUri(s, Intent.URI_INTENT_SCHEME) : new Intent(Intent.ACTION_VIEW, u);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception e) {
            toast("مفيش تطبيق يفتح الرابط ده");
        }
        return true;
    }

    @Override public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (i != null && i.getStringExtra("url") != null) web.loadUrl(openUrl(i));
    }

    @Override protected void onSaveInstanceState(Bundle o) { super.onSaveInstanceState(o); web.saveState(o); }
    @Override protected void onPause() { super.onPause(); web.onPause(); CookieManager.getInstance().flush(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); if (useBundle && online()) useBundle = false; } // internet is back: next pages are live
    @Override protected void onDestroy() {
        if (tts != null) tts.shutdown();
        if (web != null) web.destroy();
        super.onDestroy();
    }

    // ---------- offline copy of the site (assets/web-bundle) ----------

    private volatile boolean useBundle;
    private Boolean bundled;
    private Map<String, String[]> ext; // CDN url → {asset file, mime}

    private boolean hasBundle() {
        if (bundled == null) {
            try (InputStream in = getAssets().open("web-bundle/site/index.html")) { bundled = true; } catch (Exception e) { bundled = false; }
        }
        return bundled;
    }

    /** true = the phone has a network that reaches the internet. */
    private boolean online() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            Network n = cm.getActiveNetwork();
            NetworkCapabilities c = n == null ? null : cm.getNetworkCapabilities(n);
            return c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                    && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
        } catch (Throwable e) { return true; }
    }

    private WebResourceResponse fromBundle(WebResourceRequest r) {
        try {
            if (!"GET".equalsIgnoreCase(r.getMethod()) || !hasBundle()) return null;
            if (!useBundle && online()) return null; // internet: the live site (and its service worker) as usual
            Uri u = r.getUrl();
            String file = null, mime = null;
            Uri start = Uri.parse(startUrl());
            String path = u.getPath() == null ? "/" : u.getPath();
            if (start.getHost().equals(u.getHost())) {
                String site = start.getPath() == null ? "/" : start.getPath();
                if (!site.endsWith("/")) site = site.substring(0, site.lastIndexOf('/') + 1);
                if (path.startsWith(site)) file = "web-bundle/site/" + path.substring(site.length());
                else if (path.startsWith("/shared/web/")) file = "web-bundle/shared/web/" + path.substring(12);
                if (file != null && (file.endsWith("/") || file.endsWith("site/"))) file += "index.html";
            } else {
                String[] e = extMap().get(u.toString());
                if (e == null) e = extMap().get(u.buildUpon().clearQuery().build().toString());
                if (e != null) { file = "web-bundle/ext/" + e[0]; mime = e[1]; }
            }
            if (file == null) return null;
            InputStream in;
            try { in = getAssets().open(file); } catch (Exception notThere) { return null; }
            if (mime == null) mime = mimeOf(file);
            Map<String, String> h = new HashMap<>();
            h.put("Access-Control-Allow-Origin", "*");
            h.put("Cache-Control", "no-cache");
            boolean text = mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json") || mime.contains("svg");
            return new WebResourceResponse(mime, text ? "utf-8" : null, 200, "OK", h, in);
        } catch (Throwable e) {
            return null;
        }
    }

    private synchronized Map<String, String[]> extMap() {
        if (ext != null) return ext;
        ext = new HashMap<>();
        try (InputStream in = getAssets().open("web-bundle/ext.json")) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[8192]; int n;
            while ((n = in.read(b)) > 0) o.write(b, 0, n);
            JSONObject j = new JSONObject(o.toString("UTF-8"));
            for (java.util.Iterator<String> it = j.keys(); it.hasNext(); ) {
                String k = it.next();
                JSONArray a = j.getJSONArray(k);
                ext.put(k, new String[]{a.getString(0), a.getString(1)});
            }
        } catch (Exception ignored) { }
        return ext;
    }

    private static String mimeOf(String f) {
        String x = f.substring(f.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        switch (x) {
            case "html": case "htm": return "text/html";
            case "js": case "mjs": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "webmanifest": return "application/manifest+json";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "webp": return "image/webp";
            case "gif": return "image/gif";
            case "ico": return "image/x-icon";
            case "woff2": return "font/woff2";
            case "woff": return "font/woff";
            case "ttf": return "font/ttf";
            case "mp3": return "audio/mpeg";
            case "ogg": return "audio/ogg";
            case "wav": return "audio/wav";
            case "mp4": return "video/mp4";
            case "wasm": return "application/wasm";
            case "txt": return "text/plain";
            default: return "application/octet-stream";
        }
    }

    private void offline() {
        if (errorShown) return;
        errorShown = true;
        String bg = backgroundColor();
        String html = "<html dir=rtl><head><meta name=viewport content='width=device-width,initial-scale=1'></head>"
                + "<body style='margin:0;height:100vh;display:flex;align-items:center;justify-content:center;font-family:sans-serif;background:" + bg + "'>"
                + "<div style='text-align:center;padding:24px;background:#fff;border-radius:16px;max-width:320px;box-shadow:0 4px 20px #0003'>"
                + "<div style='font-size:48px'>📶</div><h3>مفيش نت</h3><p>أول مرة التطبيق محتاج نت علشان يفتح. افتح النت ودوس «حاول تاني».</p>"
                + "<button style='font-size:18px;padding:10px 28px;border:0;border-radius:10px;background:#1a73e8;color:#fff' "
                + "onclick='AhmedAppNative.retry()'>حاول تاني</button></div></body></html>";
        web.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
    }

    // ---------- page extras (Notification, share, blob downloads) ----------

    private static final String SHIM = "(function(){if(window.AhmedApp)return;var N=AhmedAppNative;"
            + "window.AhmedApp={id:N.id(),native:true};"
            + "function show(t,o){o=o||{};var d=o.data&&o.data.url?o.data.url:'';N.notify(String(t||''),String(o.body||''),String(o.tag||''),String(d));}"
            + "function Nt(t,o){show(t,o);this.title=t;this.close=function(){};}"
            + "Object.defineProperty(Nt,'permission',{get:function(){return N.notifPermission();}});"
            + "Nt.requestPermission=function(cb){return new Promise(function(res){window.__ahmedPerm=function(r){if(cb)cb(r);res(r);};N.askNotif();});};"
            + "window.Notification=Nt;"
            + "if(window.ServiceWorkerRegistration)ServiceWorkerRegistration.prototype.showNotification=function(t,o){show(t,o);return Promise.resolve();};"
            + "var vs=[];function lv(){try{vs=JSON.parse(N.voices());}catch(e){vs=[];}return vs;}"
            + "function U(t){this.text=String(t||'');this.lang='';this.voice=null;this.rate=1;this.pitch=1;this.volume=1;}"
            + "window.SpeechSynthesisUtterance=U;"
            + "window.speechSynthesis={speaking:false,pending:false,paused:false,onvoiceschanged:null,"
            + "getVoices:function(){return lv().map(function(v){return {name:v.name,voiceURI:v.name,lang:v.lang,localService:true,default:false};});},"
            + "speak:function(u){N.speak(u.text,u.voice?u.voice.voiceURI:'',u.lang||'',+u.rate||1,+u.pitch||1);},"
            + "cancel:function(){N.stopSpeak();},pause:function(){},resume:function(){},"
            + "addEventListener:function(n,f){if(n==='voiceschanged')this.onvoiceschanged=f;},removeEventListener:function(){}};"
            + "window.__ahmedVoices=function(){var f=speechSynthesis.onvoiceschanged;if(f)try{f();}catch(e){}};"
            + "navigator.share=function(d){d=d||{};N.share(String(d.title||''),[d.text,d.url].filter(Boolean).join('\\n'));return Promise.resolve();};"
            + "navigator.canShare=function(){return true;};"
            + "window.__ahmedBlob=function(u,name,mime){fetch(u).then(function(r){return r.blob();}).then(function(b){var f=new FileReader();"
            + "f.onload=function(){N.saveData(name,mime||b.type||'',String(f.result));};f.readAsDataURL(b);}).catch(function(){N.saveFailed();});};"
            + "})();";

    private void inject() { web.evaluateJavascript(SHIM, null); }

    private final class Bridge {
        @JavascriptInterface public String id() { return gateId(); }
        @JavascriptInterface public void retry() { runOnUiThread(() -> { errorShown = false; web.loadUrl(startUrl()); }); }
        @JavascriptInterface public String notifPermission() { return notifAllowed() ? "granted" : "default"; }
        @JavascriptInterface public void askNotif() {
            runOnUiThread(() -> {
                if (notifAllowed() || Build.VERSION.SDK_INT < 33) { answerNotif(); return; }
                askingNotif = true;
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_PERM);
            });
        }
        @JavascriptInterface public void notify(String title, String body, String tag, String url) { post(title, body, tag, url); }
        @JavascriptInterface public void share(String title, String text) {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
                if (title.length() > 0) i.putExtra(Intent.EXTRA_SUBJECT, title);
                try { startActivity(Intent.createChooser(i, title.length() > 0 ? title : null)); } catch (Exception ignored) { }
            });
        }
        @JavascriptInterface public void saveData(String name, String mime, String dataUrl) { saveDataUrl(name, mime, dataUrl); }
        @JavascriptInterface public String voices() { return voiceList(); }
        @JavascriptInterface public void speak(String text, String voice, String lang, float rate, float pitch) { say(text, voice, lang, rate, pitch); }
        @JavascriptInterface public void stopSpeak() { if (tts != null) tts.stop(); }
        @JavascriptInterface public void saveFailed() { toast("التحميل فشل"); }
    }

    // ---------- text to speech (speechSynthesis) ----------

    private TextToSpeech tts;
    private boolean ttsReady;
    private String[] queued;

    private void startTts() {
        if (tts != null) return;
        tts = new TextToSpeech(getApplicationContext(), st -> runOnUiThread(() -> {
            ttsReady = st == TextToSpeech.SUCCESS;
            if (!ttsReady) return;
            web.evaluateJavascript("window.__ahmedVoices&&window.__ahmedVoices()", null);
            if (queued != null) { String[] q = queued; queued = null; say(q[0], q[1], q[2], Float.parseFloat(q[3]), Float.parseFloat(q[4])); }
        }));
    }

    private String voiceList() {
        JSONArray a = new JSONArray();
        if (!ttsReady) { runOnUiThread(this::startTts); return a.toString(); }
        try {
            for (Voice v : tts.getVoices()) {
                if (v.getFeatures() != null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                a.put(new JSONObject().put("name", v.getName()).put("lang", v.getLocale().toLanguageTag()));
            }
        } catch (Exception ignored) { }
        return a.toString();
    }

    private void say(String text, String voice, String lang, float rate, float pitch) {
        runOnUiThread(() -> {
            if (!ttsReady) { queued = new String[]{text, voice, lang, String.valueOf(rate), String.valueOf(pitch)}; startTts(); return; }
            boolean set = false;
            if (voice.length() > 0) {
                try { for (Voice v : tts.getVoices()) if (v.getName().equals(voice)) { tts.setVoice(v); set = true; break; } } catch (Exception ignored) { }
            }
            if (!set) tts.setLanguage(lang.length() > 0 ? Locale.forLanguageTag(lang) : Locale.forLanguageTag("ar-EG"));
            tts.setSpeechRate(rate);
            tts.setPitch(pitch);
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "web");
        });
    }

    // ---------- notifications ----------

    private boolean askingNotif;

    private boolean notifAllowed() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        return nm == null || Build.VERSION.SDK_INT < 24 || nm.areNotificationsEnabled();
    }

    private void answerNotif() {
        web.evaluateJavascript("window.__ahmedPerm&&window.__ahmedPerm('" + (notifAllowed() ? "granted" : "denied") + "')", null);
    }

    private void post(String title, String body, String tag, String url) {
        if (!notifAllowed()) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null)
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "الإشعارات", NotificationManager.IMPORTANCE_HIGH));
        Intent open = new Intent(this, getClass()).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (url.length() > 0) {
            try { open.putExtra("url", new java.net.URL(new java.net.URL(startUrl()), url).toString()); } catch (Exception ignored) { }
        }
        int id = tag.length() > 0 ? tag.hashCode() : notifId++;
        PendingIntent pi = PendingIntent.getActivity(this, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder nb = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        nb.setSmallIcon(android.R.drawable.stat_notify_chat).setContentTitle(title).setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body)).setAutoCancel(true).setContentIntent(pi);
        try { nm.notify(id, nb.build()); } catch (Exception ignored) { }
    }

    // ---------- runtime permissions (camera, mic, location) ----------

    private void askOrRun(String[] perms) {
        List<String> missing = new ArrayList<>();
        for (String p : perms) if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) missing.add(p);
        if (missing.isEmpty()) { answerPermissions(); return; }
        requestPermissions(missing.toArray(new String[0]), REQ_PERM);
    }

    private void answerPermissions() {
        if (pendingWeb != null) {
            List<String> ok = new ArrayList<>();
            for (String res : pendingWeb.getResources()) {
                if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res) && has(Manifest.permission.CAMERA)) ok.add(res);
                else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res) && has(Manifest.permission.RECORD_AUDIO)) ok.add(res);
                else if (!PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res) && !PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) ok.add(res);
            }
            if (ok.isEmpty()) pendingWeb.deny(); else pendingWeb.grant(ok.toArray(new String[0]));
            pendingWeb = null;
        }
        if (geoCb != null) {
            geoCb.invoke(geoOrigin, has(Manifest.permission.ACCESS_FINE_LOCATION) || has(Manifest.permission.ACCESS_COARSE_LOCATION), false);
            geoCb = null;
        }
    }

    /** Camera intents work without the permission, unless the manifest declares CAMERA (then it must be granted). */
    private boolean declares(String perm) {
        try {
            String[] r = getPackageManager().getPackageInfo(getPackageName(), PackageManager.GET_PERMISSIONS).requestedPermissions;
            if (r != null) for (String x : r) if (perm.equals(x)) return true;
        } catch (Exception ignored) { }
        return false;
    }

    private boolean has(String p) { return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        super.onRequestPermissionsResult(code, p, r);
        if (code != REQ_PERM) return;
        if (askingNotif) { askingNotif = false; answerNotif(); }
        answerPermissions();
    }

    // ---------- file picker ----------

    private Uri camUri;

    private static boolean accepts(WebChromeClient.FileChooserParams p, String kind) {
        String[] a = p.getAcceptTypes();
        if (a == null || a.length == 0) return false;
        for (String t : a) if (t != null && (t.startsWith(kind) || t.equals("*/*"))) return true;
        return false;
    }

    private Uri cameraFile() {
        try {
            ContentValues v = new ContentValues();
            v.put(MediaStore.Images.Media.DISPLAY_NAME, "photo_" + System.currentTimeMillis() + ".jpg");
            v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
            if (Build.VERSION.SDK_INT >= 29) v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES);
            return getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
        } catch (Exception e) { return null; }
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != REQ_FILE || fileCb == null) return;
        Uri[] out = null;
        if (res == RESULT_OK) {
            if (data != null && data.getClipData() != null) {
                out = new Uri[data.getClipData().getItemCount()];
                for (int i = 0; i < out.length; i++) out[i] = data.getClipData().getItemAt(i).getUri();
            } else if (data != null && data.getData() != null) out = new Uri[]{data.getData()};
            else if (camUri != null) out = new Uri[]{camUri};
        } else if (camUri != null) {
            try { getContentResolver().delete(camUri, null, null); } catch (Exception ignored) { }
        }
        camUri = null;
        fileCb.onReceiveValue(out);
        fileCb = null;
    }

    // ---------- downloads ----------

    private void download(String url, String name, String mime) {
        if (url.startsWith("blob:")) {
            web.evaluateJavascript("window.__ahmedBlob&&window.__ahmedBlob(" + q(url) + "," + q(name) + "," + q(mime == null ? "" : mime) + ")", null);
        } else if (url.startsWith("data:")) {
            saveDataUrl(name, mime, url);
        } else {
            try {
                DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
                r.setMimeType(mime);
                String ck = CookieManager.getInstance().getCookie(url);
                if (ck != null) r.addRequestHeader("Cookie", ck);
                r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
                ((DownloadManager) getSystemService(DOWNLOAD_SERVICE)).enqueue(r);
                toast("بيتحمّل في Downloads");
            } catch (Exception e) { toast("التحميل فشل"); }
        }
    }

    private static String q(String s) {
        return "'" + s.replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ") + "'";
    }

    private void saveDataUrl(String name, String mime, String dataUrl) {
        try {
            int comma = dataUrl.indexOf(',');
            String head = dataUrl.substring(0, comma);
            byte[] bytes = head.endsWith(";base64") ? Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT)
                    : Uri.decode(dataUrl.substring(comma + 1)).getBytes("UTF-8");
            if (mime == null || mime.length() == 0) mime = head.length() > 5 ? head.substring(5).replace(";base64", "") : "application/octet-stream";
            if (name == null || name.length() == 0) name = "file";
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, name);
                v.put(MediaStore.Downloads.MIME_TYPE, mime);
                v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(bytes); }
            } else {
                File d = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                d.mkdirs();
                try (OutputStream o = new FileOutputStream(new File(d, name))) { o.write(bytes); }
            }
            toast("اتحفظ في Downloads: " + name);
        } catch (Exception e) {
            toast("الحفظ فشل");
        }
    }

    private void toast(String s) { runOnUiThread(() -> Toast.makeText(this, s, Toast.LENGTH_LONG).show()); }
}
