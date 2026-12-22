package io.github.ahmedamgod.khafeef;

import io.github.ahmedamgod.shared.Gate;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaMetadataRetriever;
import android.media.MediaScannerConnection;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;

import androidx.media3.common.Effect;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.audio.AudioProcessor;
import androidx.media3.effect.Presentation;
import androidx.media3.transformer.Composition;
import androidx.media3.transformer.DefaultEncoderFactory;
import androidx.media3.transformer.EditedMediaItem;
import androidx.media3.transformer.EditedMediaItemSequence;
import androidx.media3.transformer.Effects;
import androidx.media3.transformer.ExportException;
import androidx.media3.transformer.ExportResult;
import androidx.media3.transformer.ProgressHolder;
import androidx.media3.transformer.Transformer;
import androidx.media3.transformer.VideoEncoderSettings;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.DocumentsContract;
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
import java.io.FileInputStream;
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
    static final int PICK = 7, PERM = 8, DEL = 9;

    private WebView web;
    private ValueCallback<Uri[]> pickCb;
    /** Files shared into the app, served at /shared/N until the page takes them. */
    private final List<Uri> shared = new ArrayList<>();
    private final List<JSONObject> sharedInfo = new ArrayList<>();
    /** Open saves: handle -> stream / uri. */
    private int saveN = 0;
    /** Files from the last file-chooser pick: [{uri,name,size}], so the page can hand MP4s to the hardware encoder. */
    private JSONArray picked = new JSONArray();
    private final Handler ui = new Handler(Looper.getMainLooper());
    private Transformer hwT;
    private String hwId;
    private File hwFile;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Gate.attach(this, "khafeef"); // remote update/stop switch (gate.json)
        delTree(new File(getCacheDir(), "hw"));
        delTree(new File(getCacheDir(), "save"));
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
                    if (path.startsWith("/hwout/")) {
                        File f = new File(new File(getCacheDir(), "hw"), path.substring(7).replaceAll("[^A-Za-z0-9_.]", ""));
                        h.put("Content-Length", String.valueOf(f.length()));
                        return new WebResourceResponse("video/mp4", null, 200, "OK", h, new FileInputStream(f));
                    }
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
        // keep the page's renderer at full priority when the app is in the background (compression keeps going)
        if (Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        web.addJavascriptInterface(new Bridge(), "Android");
        setContentView(web);
        takeShareIntent(getIntent());
        web.loadUrl(START);
    }

    private volatile boolean visible;

    @Override
    protected void onResume() {
        super.onResume();
        visible = true;
        web.evaluateJavascript("window.onAppResume&&onAppResume()", null);
    }

    @Override
    protected void onPause() {
        super.onPause();
        visible = false;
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
                    if (size < 0) size = statSize(u);
                    o.put("uri", u.toString());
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
        if (req == DEL) {
            for (String id : delPendingIds) (res == RESULT_OK ? delDeleted : delFailed).put(id);
            delPendingIds.clear();
            finishDelete();
            return;
        }
        if (req != PICK || pickCb == null) return;
        Uri[] r = null;
        if (res == RESULT_OK && data != null) {
            ClipData cd = data.getClipData();
            if (cd != null) {
                r = new Uri[cd.getItemCount()];
                for (int i = 0; i < r.length; i++) r[i] = cd.getItemAt(i).getUri();
            } else if (data.getData() != null) r = new Uri[]{data.getData()};
        }
        picked = new JSONArray();
        if (r != null) for (Uri u : r) {
            try {
                JSONObject o = new JSONObject();
                String name = null; long size = -1;
                try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE}, null, null, null)) {
                    if (c != null && c.moveToFirst()) {
                        if (!c.isNull(0)) name = c.getString(0);
                        if (!c.isNull(1)) size = c.getLong(1);
                    }
                } catch (Exception ignored) { }
                if (size < 0) size = statSize(u);
                o.put("uri", u.toString()); o.put("name", name == null ? "" : name); o.put("size", size);
                picked.put(o);
            } catch (Exception ignored) { }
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

    /** MediaStore uri for a picked/shared item (Gallery items, or Files-app documents that live in MediaStore), else null. */
    private Uri mediaUri(Uri u) {
        if (u == null) return null;
        if (MediaStore.AUTHORITY.equals(u.getAuthority())) return u;
        if (Build.VERSION.SDK_INT >= 29) {
            try { if (DocumentsContract.isDocumentUri(this, u)) return MediaStore.getMediaUri(this, u); } catch (Exception ignored) { }
        }
        return null;
    }

    /** One save in progress: the bytes go to a temp file first, get the original's date/EXIF, then are published. */
    static final class Job { String name, mime, src; File tmp; OutputStream out; }
    private final HashMap<String, Job> jobs = new HashMap<>();

    private String begin(String name, String mime, String src) throws Exception {
        if (Build.VERSION.SDK_INT < 29 && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, PERM));
            return "perm";
        }
        String h = "s" + (++saveN);
        File d = new File(getCacheDir(), "save"); d.mkdirs();
        Job j = new Job();
        j.name = name; j.mime = mime; j.src = src;
        j.tmp = new File(d, h + ".tmp");
        j.out = new FileOutputStream(j.tmp);
        jobs.put(h, j);
        return h;
    }

    /**
     * Put a finished file into Pictures|Movies|Music/Khafeef with the ORIGINAL's date and time (EXIF / MP4 times /
     * last-modified / DATE_TAKEN), so the Gallery keeps it where the original was. Returns JSON {ok, uri|path, where}.
     */
    private String publish(File file, String name, String mime, String src) throws Exception {
        Uri su = src == null || src.isEmpty() ? null : Uri.parse(src);
        Uri media = mediaUri(su);
        long time = su == null ? 0 : Meta.time(this, su, media, mime);
        Meta.fix(this, file, mime, su, time);
        String[] t = target(mime);
        boolean dated = time > 0 && !t[1].equals("a"); // audio has no DATE_TAKEN
        JSONObject r = new JSONObject();
        if (Build.VERSION.SDK_INT >= 29) {
            Uri col = t[1].equals("v") ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                    : t[1].equals("a") ? MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
                    : MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            cv.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            cv.put(MediaStore.MediaColumns.RELATIVE_PATH, t[0] + "/Khafeef");
            cv.put(MediaStore.MediaColumns.IS_PENDING, 1);
            if (dated) cv.put(MediaStore.MediaColumns.DATE_TAKEN, time);
            Uri u = getContentResolver().insert(col, cv);
            if (u == null) throw new IOException("insert failed");
            try {
                try (OutputStream o = getContentResolver().openOutputStream(u); InputStream in = new FileInputStream(file)) {
                    byte[] buf = new byte[1 << 16]; int n;
                    while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
                }
                if (time > 0) { // file's own "last modified" = original's (the Gallery falls back to it)
                    try (Cursor c = getContentResolver().query(u, new String[]{MediaStore.MediaColumns.DATA}, null, null, null)) {
                        if (c != null && c.moveToFirst() && !c.isNull(0)) new File(c.getString(0)).setLastModified(time);
                    } catch (Exception ignored) { }
                }
                ContentValues done = new ContentValues();
                done.put(MediaStore.MediaColumns.IS_PENDING, 0);
                if (dated) done.put(MediaStore.MediaColumns.DATE_TAKEN, time);
                getContentResolver().update(u, done, null, null);
                if (dated) { // the media scan after IS_PENDING=0 can overwrite it: set it once more
                    ContentValues again = new ContentValues();
                    again.put(MediaStore.MediaColumns.DATE_TAKEN, time);
                    try { getContentResolver().update(u, again, null, null); } catch (Exception ignored) { }
                }
            } catch (Exception e) {
                try { getContentResolver().delete(u, null, null); } catch (Exception ignored) { }
                throw e;
            }
            r.put("uri", u.toString());
        } else {
            File d = new File(Environment.getExternalStoragePublicDirectory(t[0]), "Khafeef");
            d.mkdirs();
            File f = new File(d, name);
            String base = name, ext = "";
            int dot = name.lastIndexOf('.');
            if (dot > 0) { base = name.substring(0, dot); ext = name.substring(dot); }
            for (int i = 2; f.exists(); i++) f = new File(d, base + " (" + i + ")" + ext);
            try (OutputStream o = new FileOutputStream(f); InputStream in = new FileInputStream(file)) {
                byte[] buf = new byte[1 << 16]; int n;
                while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
            }
            if (time > 0) f.setLastModified(time);
            MediaScannerConnection.scanFile(this, new String[]{f.getAbsolutePath()}, new String[]{mime}, null);
            r.put("path", f.getAbsolutePath());
        }
        r.put("ok", true);
        r.put("where", folderLabel(mime));
        return r.toString();
    }

    private String folderLabel(String mime) {
        return target(mime)[0] + "/Khafeef";
    }

    private long statSize(Uri u) {
        try (ParcelFileDescriptor fd = getContentResolver().openFileDescriptor(u, "r")) { return fd == null ? -1 : fd.getStatSize(); }
        catch (Exception e) { return -1; }
    }

    static void delTree(File f) {
        if (f == null || !f.exists()) return;
        File[] k = f.listFiles();
        if (k != null) for (File c : k) delTree(c);
        f.delete();
    }

    private void js(String id, String ev, String valJs) {
        ui.post(() -> web.evaluateJavascript("window.onHw&&onHw(" + JSONObject.quote(id) + "," + JSONObject.quote(ev) + "," + valJs + ")", null));
    }

    static int even(double v) { int i = (int) Math.round(v); return Math.max(2, i - (i % 2)); }

    /**
     * MP4 -> smaller MP4 with the phone's hardware H.264 encoder (Media3 Transformer): many times faster than ffmpeg.wasm.
     * level 0/1/2 sets bits per pixel, maxSide caps the long side (0 = keep). Runs on the main looper.
     */
    private String hwStart(String id, String uri, int level, int maxSide, boolean mute) {
        if (hwT != null) return "busy";
        Uri u = Uri.parse(uri);
        int w = 0, h = 0, rot = 0; long origBr = 0; float fps = 30;
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(this, u);
            w = Integer.parseInt(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH));
            h = Integer.parseInt(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT));
            String ro = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION);
            if (ro != null) rot = Integer.parseInt(ro);
            String br = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_BITRATE);
            if (br != null) origBr = Long.parseLong(br);
        } catch (Exception e) {
            return "probe: " + e.getMessage();
        } finally {
            try { r.release(); } catch (Exception ignored) { }
        }
        MediaExtractor ex = new MediaExtractor();
        try {
            ex.setDataSource(this, u, null);
            for (int i = 0; i < ex.getTrackCount(); i++) {
                MediaFormat f = ex.getTrackFormat(i);
                String m = f.getString(MediaFormat.KEY_MIME);
                if (m != null && m.startsWith("video/") && f.containsKey(MediaFormat.KEY_FRAME_RATE)) {
                    try { fps = f.getInteger(MediaFormat.KEY_FRAME_RATE); } catch (Exception e2) { fps = f.getFloat(MediaFormat.KEY_FRAME_RATE); }
                }
            }
        } catch (Exception ignored) {
        } finally { ex.release(); }
        if (rot == 90 || rot == 270) { int t = w; w = h; h = t; } // display orientation
        if (w <= 0 || h <= 0) return "size";
        double sc = maxSide > 0 && Math.max(w, h) > maxSide ? (double) maxSide / Math.max(w, h) : 1;
        int tw = even(w * sc), th = even(h * sc);
        fps = Math.max(15, Math.min(fps, 60));
        double bpp = new double[]{0.11, 0.075, 0.05}[Math.max(0, Math.min(2, level))];
        long bitrate = (long) (tw * (double) th * fps * bpp);
        if (origBr > 0) bitrate = Math.min(bitrate, (long) (origBr * 0.75));
        bitrate = Math.max(bitrate, 400_000);

        File dir = new File(getCacheDir(), "hw"); dir.mkdirs();
        hwFile = new File(dir, id.replaceAll("[^A-Za-z0-9_]", "") + ".mp4");
        if (hwFile.exists()) hwFile.delete();
        hwId = id;
        final long br = bitrate;
        try {
            List<Effect> ve = new ArrayList<>();
            ve.add(Presentation.createForWidthAndHeight(tw, th, Presentation.LAYOUT_SCALE_TO_FIT));
            EditedMediaItem item = new EditedMediaItem.Builder(MediaItem.fromUri(u))
                    .setRemoveAudio(mute)
                    .setEffects(new Effects(new ArrayList<AudioProcessor>(), ve))
                    .build();
            Composition comp = new Composition.Builder(new EditedMediaItemSequence(item))
                    .setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL)
                    .build();
            hwT = new Transformer.Builder(this)
                    .setVideoMimeType(MimeTypes.VIDEO_H264)
                    .setEncoderFactory(new DefaultEncoderFactory.Builder(this)
                            .setRequestedVideoEncoderSettings(new VideoEncoderSettings.Builder().setBitrate((int) Math.min(br, Integer.MAX_VALUE)).build())
                            .setEnableFallback(true)
                            .build())
                    .addListener(new Transformer.Listener() {
                        @Override public void onCompleted(Composition c, ExportResult res) {
                            String idd = hwId; File f = hwFile;
                            hwT = null; hwId = null;
                            JSONObject o = new JSONObject();
                            try {
                                o.put("size", f.length());
                                o.put("path", f.getAbsolutePath());
                                o.put("url", "https://" + HOST + "/hwout/" + f.getName());
                            } catch (Exception ignored) { }
                            js(idd, "done", JSONObject.quote(o.toString()));
                        }
                        @Override public void onError(Composition c, ExportResult res, ExportException e) {
                            String idd = hwId;
                            hwT = null; hwId = null;
                            if (hwFile != null) hwFile.delete();
                            js(idd, "err", JSONObject.quote(e.getErrorCodeName() + ": " + e.getMessage()));
                        }
                    })
                    .build();
            hwT.start(comp, hwFile.getAbsolutePath());
            ui.postDelayed(this::hwPoll, 500);
            return "ok";
        } catch (Throwable t) {
            hwT = null; hwId = null;
            return "start: " + t;
        }
    }

    private JSONArray delDeleted, delFailed;
    private final List<String> delPendingIds = new ArrayList<>();

    private void startDelete(String json) {
        delDeleted = new JSONArray(); delFailed = new JSONArray(); delPendingIds.clear();
        List<Uri> media = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(json);
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                String id = o.getString("id");
                Uri u = Uri.parse(o.getString("uri"));
                Uri m = mediaUri(u);
                if (m != null && Build.VERSION.SDK_INT >= 30) { media.add(m); delPendingIds.add(id); continue; }
                boolean ok = false;
                try {
                    if (m != null) ok = getContentResolver().delete(m, null, null) > 0;          // Android 10 and older: own files only
                    if (!ok && DocumentsContract.isDocumentUri(this, u)) ok = DocumentsContract.deleteDocument(getContentResolver(), u);
                } catch (Exception ignored) { }
                (ok ? delDeleted : delFailed).put(id);
            }
        } catch (Exception ignored) { }
        if (!media.isEmpty()) {
            try {
                android.app.PendingIntent pi = MediaStore.createDeleteRequest(getContentResolver(), media);
                startIntentSenderForResult(pi.getIntentSender(), DEL, null, 0, 0, 0);
                return; // finishDelete() from onActivityResult
            } catch (Exception e) {
                for (String id : delPendingIds) delFailed.put(id);
                delPendingIds.clear();
            }
        }
        finishDelete();
    }

    private void finishDelete() {
        JSONObject r = new JSONObject();
        try { r.put("deleted", delDeleted); r.put("failed", delFailed); } catch (Exception ignored) { }
        web.evaluateJavascript("window.onDeleted&&onDeleted(" + r + ")", null);
    }

    private final ProgressHolder ph = new ProgressHolder();
    private void hwPoll() {
        if (hwT == null) return;
        try {
            if (hwT.getProgress(ph) == Transformer.PROGRESS_STATE_AVAILABLE) js(hwId, "prog", String.valueOf(ph.progress / 100.0));
        } catch (Exception ignored) { }
        ui.postDelayed(this::hwPoll, 500);
    }

    class Bridge {
        /** Start the hardware MP4 compression: "ok" (then window.onHw(id,'prog'|'done'|'err',v)) or an error text. */
        @JavascriptInterface public String hwCompress(String id, String uri, int level, int maxSide, boolean mute) {
            final String[] res = {"timeout"};
            final Object lock = new Object();
            synchronized (lock) {
                ui.post(() -> { String v = hwStart(id, uri, level, maxSide, mute); synchronized (lock) { res[0] = v; lock.notifyAll(); } });
                try { lock.wait(15000); } catch (InterruptedException ignored) { }
            }
            return res[0];
        }

        @JavascriptInterface public void hwCancel() {
            ui.post(() -> {
                if (hwT != null) try { hwT.cancel(); } catch (Exception ignored) { }
                hwT = null; hwId = null;
                if (hwFile != null) hwFile.delete();
            });
        }

        /**
         * Delete the originals after their compressed copies were saved. JSON [{id, uri}] → later window.onDeleted({deleted:[id], failed:[id]}).
         * Gallery/MediaStore files: one system "Allow … to delete" confirmation for all of them (Android 11+). Others: DocumentsContract.
         */
        @JavascriptInterface public String deleteOriginals(String json) {
            ui.post(() -> startDelete(json));
            return "ok";
        }

        /** Compression started: foreground service so it keeps running outside the app (asks for notifications once, Android 13+). */
        @JavascriptInterface public void bgStart() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                        && !getSharedPreferences("k", 0).getBoolean("askedNotif", false)) {
                    getSharedPreferences("k", 0).edit().putBoolean("askedNotif", true).apply();
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 10);
                }
                WorkService.start(MainActivity.this);
            });
        }

        @JavascriptInterface public void bgProgress(String title, String text, int pct) { WorkService.progress(MainActivity.this, title, text, pct); }

        /** Finished: stop the service; a "done" notification if the app isn't on screen. */
        @JavascriptInterface public void bgDone(String title, String text) {
            WorkService.stop(MainActivity.this);
            if (!visible && title != null && !title.isEmpty()) WorkService.done(MainActivity.this, title, text);
        }

        @JavascriptInterface public boolean isVisible() { return visible; }

        /** Last file-chooser pick as JSON [{uri,name,size}] (then forgotten). */
        @JavascriptInterface public String takePicked() { String r = picked.toString(); picked = new JSONArray(); return r; }

        /** Save a result that is already a file (hardware encoder output) into the public folder. */
        @JavascriptInterface public String saveCopy(String path, String name, String mime, String src) {
            try {
                File file = new File(path);
                if (!file.getCanonicalPath().startsWith(new File(getCacheDir(), "hw").getCanonicalPath())) return "{\"ok\":false,\"err\":\"path\"}";
                if (Build.VERSION.SDK_INT < 29 && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                    runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, PERM));
                    return "{\"perm\":true}";
                }
                return publish(file, name, mime, src);
            } catch (Exception e) {
                try { return new JSONObject().put("ok", false).put("err", String.valueOf(e.getMessage())).toString(); } catch (Exception e2) { return "{}"; }
            }
        }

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
        @JavascriptInterface public String saveBegin(String name, String mime, String src) {
            try { return begin(name, mime, src); } catch (Exception e) { return "err:" + e.getMessage(); }
        }

        @JavascriptInterface public boolean saveChunk(String h, String b64) {
            try {
                Job j = jobs.get(h);
                if (j == null) return false;
                j.out.write(Base64.decode(b64, Base64.DEFAULT));
                return true;
            } catch (Exception e) { return false; }
        }

        /** Finish: returns JSON {ok, where, uri|path} */
        @JavascriptInterface public String saveEnd(String h, String mime) {
            Job j = jobs.remove(h);
            try {
                if (j == null) throw new IOException("no save");
                j.out.close();
                return publish(j.tmp, j.name, j.mime, j.src);
            } catch (Exception e) {
                try { return new JSONObject().put("ok", false).put("err", String.valueOf(e.getMessage())).toString(); } catch (Exception e2) { return "{}"; }
            } finally {
                if (j != null) j.tmp.delete();
            }
        }

        /** Drop a half-written save (error / stop). */
        @JavascriptInterface public void saveAbort(String h) {
            Job j = jobs.remove(h);
            if (j == null) return;
            try { j.out.close(); } catch (Exception ignored) { }
            j.tmp.delete();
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
