package io.github.ahmedamgod.khafeef;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;

/**
 * Khafeef (خفيف): WebView shell around the web app in assets/web (same code as ahmedamgod.github.io/khafeef/),
 * with the ffmpeg engine bundled so it works offline. Served under a fake https origin.
 * Native extras for the page (window.Android): save results to Pictures/Movies/Music "Khafeef", share them,
 * keep the screen on while compressing, and files shared INTO the app from the Gallery etc.
 */
public class MainActivity extends Activity {
    static final String HOST = "app.khafeef.local";
    static final String START = "https://" + HOST + "/index.html";
    static final int PICK = 7, PERM = 8;

    private WebView web;
    private ValueCallback<Uri[]> pickCb;
    /** Files shared into the app, served at /shared/N until the page takes them. */
    private final List<Uri> shared = new ArrayList<>();
    private final List<JSONObject> sharedInfo = new ArrayList<>();
    /** Open saves: handle -> stream / uri. */
    private final HashMap<String, OutputStream> outs = new HashMap<>();
    private final HashMap<String, Uri> outUris = new HashMap<>();
    private final HashMap<String, String> outPaths = new HashMap<>();
    private int saveN = 0;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0D1B2A);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " KhafeefApp/" + versionCode());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                openUrl(u.toString());
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String path = u.getPath();
                if (path == null || path.equals("/")) path = "/index.html";
                HashMap<String, String> h = new HashMap<>();
                h.put("Cache-Control", "no-cache");
                h.put("Access-Control-Allow-Origin", "*");
                try {
                    if (path.startsWith("/shared/")) {
                        int i = Integer.parseInt(path.substring(8));
                        Uri su;
                        synchronized (shared) { su = shared.get(i); }
                        InputStream in = getContentResolver().openInputStream(su);
                        String mime = getContentResolver().getType(su);
                        return new WebResourceResponse(mime == null ? "application/octet-stream" : mime, null, 200, "OK", h, in);
                    }
                    String mime = mime(path);
                    InputStream in = getAssets().open("web" + path);
                    boolean text = mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json");
                    return new WebResourceResponse(mime, text ? "utf-8" : null, 200, "OK", h, in);
                } catch (Exception e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, null);
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (pickCb != null) pickCb.onReceiveValue(null);
                pickCb = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "video/*", "audio/*"});
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try {
                    startActivityForResult(Intent.createChooser(i, "اختار ملفات"), PICK);
                } catch (Exception e) {
                    pickCb = null;
                    return false;
                }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        setContentView(web);
        takeShareIntent(getIntent());
        web.loadUrl(START);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (takeShareIntent(intent)) web.evaluateJavascript("window.onShared&&window.onShared()", null);
    }

    /** Remember files shared into the app (ACTION_SEND / SEND_MULTIPLE). */
    private boolean takeShareIntent(Intent in) {
        if (in == null) return false;
        String a = in.getAction();
        List<Uri> got = new ArrayList<>();
        try {
            if (Intent.ACTION_SEND.equals(a)) {
                Uri u = in.getParcelableExtra(Intent.EXTRA_STREAM);
                if (u != null) got.add(u);
            } else if (Intent.ACTION_SEND_MULTIPLE.equals(a)) {
                ArrayList<Uri> l = in.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                if (l != null) got.addAll(l);
            }
            ClipData cd = in.getClipData();
            if (got.isEmpty() && cd != null) for (int i = 0; i < cd.getItemCount(); i++) if (cd.getItemAt(i).getUri() != null) got.add(cd.getItemAt(i).getUri());
        } catch (Exception ignored) { }
        if (got.isEmpty()) return false;
        synchronized (shared) {
            for (Uri u : got) {
                JSONObject o = new JSONObject();
                try {
                    o.put("url", "https://" + HOST + "/shared/" + shared.size());
                    String name = "file", type = getContentResolver().getType(u);
                    long size = -1;
                    try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE}, null, null, null)) {
                        if (c != null && c.moveToFirst()) {
                            if (!c.isNull(0)) name = c.getString(0);
                            if (!c.isNull(1)) size = c.getLong(1);
                        }
                    } catch (Exception ignored) { }
                    if (name.indexOf('.') < 0 && type != null) {
                        String ext = android.webkit.MimeTypeMap.getSingleton().getExtensionFromMimeType(type);
                        if (ext != null) name += "." + ext;
                    }
                    o.put("name", name);
                    o.put("type", type == null ? "" : type);
                    o.put("size", size);
                } catch (Exception ignored) { }
                shared.add(u);
                sharedInfo.add(o);
            }
        }
        return true;
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != PICK || pickCb == null) return;
        Uri[] r = null;
        if (res == RESULT_OK && data != null) {
            ClipData cd = data.getClipData();
            if (cd != null) {
                r = new Uri[cd.getItemCount()];
                for (int i = 0; i < r.length; i++) r[i] = cd.getItemAt(i).getUri();
            } else if (data.getData() != null) r = new Uri[]{data.getData()};
        }
        pickCb.onReceiveValue(r);
        pickCb = null;
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.appBack?appBack():0", v -> {
            if (!"true".equals(v)) moveTaskToBack(true);
        });
    }

    private void openUrl(String url) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) { }
    }

    private int versionCode() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (Exception e) { return 0; }
    }

    static String mime(String p) {
        p = p.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json";
        if (p.endsWith(".wasm")) return "application/wasm";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    // ---------- saving into the phone's public folders ----------
    /** Pictures/Khafeef, Movies/Khafeef or Music/Khafeef depending on the type. */
    private String[] target(String mime) {
        if (mime.startsWith("video/")) return new String[]{Environment.DIRECTORY_MOVIES, "v"};
        if (mime.startsWith("audio/")) return new String[]{Environment.DIRECTORY_MUSIC, "a"};
        return new String[]{Environment.DIRECTORY_PICTURES, "i"};
    }

    private String begin(String name, String mime) throws Exception {
        String[] t = target(mime);
        String h = "s" + (++saveN);
        if (Build.VERSION.SDK_INT >= 29) {
            Uri col = t[1].equals("v") ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                    : t[1].equals("a") ? MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
                    : MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            cv.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            cv.put(MediaStore.MediaColumns.RELATIVE_PATH, t[0] + "/Khafeef");
            cv.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri u = getContentResolver().insert(col, cv);
            if (u == null) throw new IOException("insert failed");
            outs.put(h, getContentResolver().openOutputStream(u));
            outUris.put(h, u);
        } else {
            if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, PERM));
                return "perm";
            }
            File d = new File(Environment.getExternalStoragePublicDirectory(t[0]), "Khafeef");
            d.mkdirs();
            File f = new File(d, name);
            String base = name, ext = "";
            int dot = name.lastIndexOf('.');
            if (dot > 0) { base = name.substring(0, dot); ext = name.substring(dot); }
            for (int i = 2; f.exists(); i++) f = new File(d, base + " (" + i + ")" + ext);
            outs.put(h, new FileOutputStream(f));
            outPaths.put(h, f.getAbsolutePath());
        }
        return h;
    }

    private String folderLabel(String mime) {
        return target(mime)[0] + "/Khafeef";
    }

    class Bridge {
        @JavascriptInterface public int versionCode() { return MainActivity.this.versionCode(); }

        @JavascriptInterface public void openUrl(String url) { MainActivity.this.openUrl(url); }

        @JavascriptInterface public void toast(String msg) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show());
        }

        /** Keep the screen on while compressing (the page asks). */
        @JavascriptInterface public void keepAwake(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        /** Files shared into the app: JSON [{url,name,type,size}], then forgotten by the page side. */
        @JavascriptInterface public String takeShared() {
            synchronized (shared) {
                JSONArray a = new JSONArray();
                for (JSONObject o : sharedInfo) a.put(o);
                sharedInfo.clear();
                return a.toString();
            }
        }

        /** Start saving a file: returns a handle, "perm" (asked for permission, try again) or "err:..." */
        @JavascriptInterface public String saveBegin(String name, String mime) {
            try { return begin(name, mime); } catch (Exception e) { return "err:" + e.getMessage(); }
        }

        @JavascriptInterface public boolean saveChunk(String h, String b64) {
            try {
                OutputStream o = outs.get(h);
                if (o == null) return false;
                o.write(Base64.decode(b64, Base64.DEFAULT));
                return true;
            } catch (Exception e) { return false; }
        }

        /** Finish: returns JSON {ok, where, uri} */
        @JavascriptInterface public String saveEnd(String h, String mime) {
            JSONObject r = new JSONObject();
            try {
                OutputStream o = outs.remove(h);
                if (o != null) o.close();
                Uri u = outUris.remove(h);
                if (u != null) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    getContentResolver().update(u, cv, null, null);
                    r.put("uri", u.toString());
                }
                String p = outPaths.remove(h);
                if (p != null) {
                    MediaScannerConnection.scanFile(MainActivity.this, new String[]{p}, new String[]{mime}, null);
                    r.put("path", p);
                }
                r.put("ok", true);
                r.put("where", folderLabel(mime));
            } catch (Exception e) {
                try { r.put("ok", false); r.put("err", String.valueOf(e.getMessage())); } catch (Exception ignored) { }
            }
            return r.toString();
        }

        /** Drop a half-written save (error / stop). */
        @JavascriptInterface public void saveAbort(String h) {
            try { OutputStream o = outs.remove(h); if (o != null) o.close(); } catch (Exception ignored) { }
            Uri u = outUris.remove(h);
            if (u != null) try { getContentResolver().delete(u, null, null); } catch (Exception ignored) { }
            String p = outPaths.remove(h);
            if (p != null) new File(p).delete();
        }

        /** Share a saved file (uri from saveEnd on Android 10+, or a file path on older phones). */
        @JavascriptInterface public void share(String uriOrPath, String mime) {
            runOnUiThread(() -> {
                if (uriOrPath.startsWith("/")) {
                    MediaScannerConnection.scanFile(MainActivity.this, new String[]{uriOrPath}, new String[]{mime},
                            (path, uri) -> runOnUiThread(() -> sendShare(uri, mime)));
                } else sendShare(Uri.parse(uriOrPath), mime);
            });
        }

        /** Open a saved file in the phone's viewer/player. */
        @JavascriptInterface public void open(String uri, String mime) {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(Uri.parse(uri), mime)
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(i);
                } catch (Exception ignored) { }
            });
        }
    }

    private void sendShare(Uri u, String mime) {
        if (u == null) { Toast.makeText(this, "مقدرتش أشارك الملف", Toast.LENGTH_SHORT).show(); return; }
        Intent i = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, u)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try { startActivity(Intent.createChooser(i, "شارك")); } catch (Exception ignored) { }
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] p, int[] g) {
        if (req == PERM && g.length > 0 && g[0] == PackageManager.PERMISSION_GRANTED)
            web.evaluateJavascript("window.onSavePerm&&onSavePerm()", null);
    }
}
