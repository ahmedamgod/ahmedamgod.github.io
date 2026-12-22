package io.github.ahmedamgod.waraqa;

import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;

import androidx.core.content.FileProvider;

import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult;

import org.json.JSONArray;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

import io.github.ahmedamgod.shared.WebShell;

/**
 * ورقة: the shared WebShell showing the live site (gate id "waraqa"), plus window.WaraqaNative for the page:
 *  - scan(): Google's document scanner (ML Kit, in Play services). Pages come back as window.__waraqa('scan', [paths]);
 *    window.__waraqa('noscan') when it isn't available (old phone, model not downloaded yet) so the page opens its own camera.
 *  - ready(): the page is up; pictures shared INTO the app are then handed over with window.__waraqa('in', [paths]).
 *  - read(path): base64 of one of those files (then it is deleted).
 *  - fileBegin(name)/fileChunk(base64)/fileEnd() → path: a finished PDF/JPG written in pieces to cache/out,
 *    then share(jsonPaths, mime) = Android share sheet, save(jsonPaths, mime) → folder name ("" = failed):
 *    PDF → Documents/Waraqa, pictures → Pictures/Waraqa.
 */
public class MainActivity extends WebShell {
    @Override protected String startUrl() { return "https://ahmedamgod.github.io/waraqa/"; }
    @Override protected String gateId() { return "waraqa"; }
    @Override protected String backgroundColor() { return "#0B5D4B"; }

    private static final int REQ_SCAN = 71;
    private boolean pageReady;
    private Intent sharedIn;
    private OutputStream out;
    private File outFile;
    private int outN;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        web.addJavascriptInterface(new Native(), "WaraqaNative");
        clean(dir("in"));
        clean(dir("out"));
        if (b == null) takeShared(getIntent());
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        takeShared(i);
    }

    // ---------- Google's scanner ----------

    private void startScan() {
        try {
            GmsDocumentScannerOptions o = new GmsDocumentScannerOptions.Builder()
                    .setGalleryImportAllowed(true)
                    .setPageLimit(50)
                    .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
                    .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
                    .build();
            GmsDocumentScanning.getClient(o).getStartScanIntent(this)
                    .addOnSuccessListener(s -> {
                        try { startIntentSenderForResult(s, REQ_SCAN, null, 0, 0, 0); } catch (Exception e) { call("noscan", null); }
                    })
                    .addOnFailureListener(e -> call("noscan", null));
        } catch (Throwable e) { call("noscan", null); }
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != REQ_SCAN || res != RESULT_OK) return;
        GmsDocumentScanningResult r = GmsDocumentScanningResult.fromActivityResultIntent(data);
        List<Uri> l = new ArrayList<>();
        if (r != null && r.getPages() != null) for (GmsDocumentScanningResult.Page p : r.getPages()) l.add(p.getImageUri());
        copyIn("scan", l);
    }

    // ---------- pictures coming in ----------

    @SuppressWarnings("deprecation")
    private void takeShared(Intent i) {
        if (i == null || i.getAction() == null || !i.getAction().startsWith(Intent.ACTION_SEND)) return;
        if (!pageReady) { sharedIn = i; return; }
        List<Uri> l = new ArrayList<>();
        if (Intent.ACTION_SEND_MULTIPLE.equals(i.getAction())) {
            ArrayList<Uri> a = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (a != null) l.addAll(a);
        } else {
            Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) l.add(u);
        }
        copyIn("in", l);
    }

    private void copyIn(String ev, List<Uri> l) {
        if (l.isEmpty()) return;
        new Thread(() -> {
            JSONArray a = new JSONArray();
            for (Uri u : l) {
                if (u == null || !"content".equals(u.getScheme()) && !isScanFile(u)) continue; // never read private files for another app
                File f = new File(dir("in"), System.nanoTime() + ".jpg");
                try (InputStream in = getContentResolver().openInputStream(u); OutputStream o = new FileOutputStream(f)) {
                    pipe(in, o);
                    a.put(f.getPath());
                } catch (Exception ignored) { f.delete(); }
            }
            if (a.length() > 0) call(ev, a);
        }).start();
    }

    /** Google's scanner answers with files inside this app's own cache. */
    private boolean isScanFile(Uri u) {
        try {
            return "file".equals(u.getScheme()) && new File(u.getPath()).getCanonicalPath().startsWith(new File(getCacheDir(), "mlkit").getCanonicalPath());
        } catch (Exception e) { return false; }
    }

    private void call(String ev, JSONArray a) {
        runOnUiThread(() -> web.evaluateJavascript("window.__waraqa&&window.__waraqa('" + ev + "'," + (a == null ? "[]" : a.toString()) + ")", null));
    }

    // ---------- files ----------

    private File dir(String n) { File d = new File(getCacheDir(), n); d.mkdirs(); return d; }

    private static void clean(File d) {
        File[] l = d.listFiles();
        if (l != null) for (File f : l) { if (f.isDirectory()) clean(f); f.delete(); }
    }

    private static void pipe(InputStream in, OutputStream o) throws java.io.IOException {
        byte[] b = new byte[64 * 1024];
        int n;
        while ((n = in.read(b)) > 0) o.write(b, 0, n);
    }

    /** Only files this app itself wrote. */
    private File mine(String path, String folder) throws java.io.IOException {
        File f = new File(path).getCanonicalFile();
        if (!f.getPath().startsWith(dir(folder).getCanonicalPath() + File.separator)) throw new java.io.IOException("path");
        return f;
    }

    private List<File> files(String json) throws Exception {
        JSONArray a = new JSONArray(json);
        List<File> l = new ArrayList<>();
        for (int i = 0; i < a.length(); i++) l.add(mine(a.getString(i), "out"));
        return l;
    }

    private final class Native {
        @JavascriptInterface public void scan() { runOnUiThread(MainActivity.this::startScan); }

        @JavascriptInterface public void ready() {
            runOnUiThread(() -> {
                pageReady = true;
                Intent i = sharedIn;
                sharedIn = null;
                takeShared(i);
            });
        }

        @JavascriptInterface public String read(String path) {
            try {
                File f = mine(path, "in");
                ByteArrayOutputStream o = new ByteArrayOutputStream((int) f.length());
                try (InputStream in = new FileInputStream(f)) { pipe(in, o); }
                f.delete();
                return Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP);
            } catch (Exception e) { return ""; }
        }

        @JavascriptInterface public boolean fileBegin(String name) {
            try {
                if (out != null) out.close();
                File d = new File(dir("out"), String.valueOf(++outN));
                d.mkdirs();
                outFile = new File(d, name.replaceAll("[\\\\/:*?\"<>|]", "-"));
                out = new FileOutputStream(outFile);
                return true;
            } catch (Exception e) { out = null; return false; }
        }

        @JavascriptInterface public boolean fileChunk(String b64) {
            try { out.write(Base64.decode(b64, Base64.DEFAULT)); return true; } catch (Exception e) { return false; }
        }

        @JavascriptInterface public String fileEnd() {
            try { out.close(); out = null; return outFile.getPath(); } catch (Exception e) { return ""; }
        }

        @JavascriptInterface public void share(String json, String mime) {
            runOnUiThread(() -> {
                try {
                    ArrayList<Uri> u = new ArrayList<>();
                    for (File f : files(json)) u.add(FileProvider.getUriForFile(MainActivity.this, "io.github.ahmedamgod.waraqa.files", f));
                    Intent i = new Intent(u.size() > 1 ? Intent.ACTION_SEND_MULTIPLE : Intent.ACTION_SEND).setType(mime);
                    if (u.size() > 1) i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, u); else i.putExtra(Intent.EXTRA_STREAM, u.get(0));
                    ClipData c = ClipData.newRawUri(null, u.get(0)); // lets every app in the sheet read (and preview) the files
                    for (int k = 1; k < u.size(); k++) c.addItem(new ClipData.Item(u.get(k)));
                    i.setClipData(c);
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(i, null));
                } catch (Exception e) { android.widget.Toast.makeText(MainActivity.this, "المشاركة فشلت", android.widget.Toast.LENGTH_LONG).show(); }
            });
        }

        @JavascriptInterface public String save(String json, String mime) {
            boolean pic = mime.startsWith("image/");
            String root = pic ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOCUMENTS;
            try {
                for (File f : files(json)) {
                    if (Build.VERSION.SDK_INT >= 29) {
                        ContentValues v = new ContentValues();
                        v.put(MediaStore.MediaColumns.DISPLAY_NAME, f.getName());
                        v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                        v.put(MediaStore.MediaColumns.RELATIVE_PATH, root + "/Waraqa");
                        Uri u = getContentResolver().insert(pic ? MediaStore.Images.Media.EXTERNAL_CONTENT_URI : MediaStore.Files.getContentUri("external"), v);
                        try (InputStream in = new FileInputStream(f); OutputStream o = getContentResolver().openOutputStream(u)) { pipe(in, o); }
                        catch (Exception e) { getContentResolver().delete(u, null, null); throw e; }
                    } else {
                        if (checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                            runOnUiThread(() -> requestPermissions(new String[]{android.Manifest.permission.WRITE_EXTERNAL_STORAGE}, 72));
                            return "";
                        }
                        File d = new File(Environment.getExternalStoragePublicDirectory(root), "Waraqa");
                        d.mkdirs();
                        try (InputStream in = new FileInputStream(f); OutputStream o = new FileOutputStream(new File(d, f.getName()))) { pipe(in, o); }
                    }
                }
                return root + "/Waraqa";
            } catch (Exception e) { return ""; }
        }
    }
}
