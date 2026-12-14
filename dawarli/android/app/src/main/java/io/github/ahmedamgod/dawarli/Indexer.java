package io.github.ahmedamgod.dawarli;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.provider.MediaStore;
import android.util.Size;

import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.face.Face;
import com.google.mlkit.vision.face.FaceDetection;
import com.google.mlkit.vision.face.FaceDetector;
import com.google.mlkit.vision.face.FaceDetectorOptions;
import com.google.mlkit.vision.label.ImageLabel;
import com.google.mlkit.vision.label.ImageLabeler;
import com.google.mlkit.vision.label.ImageLabeling;
import com.google.mlkit.vision.label.defaults.ImageLabelerOptions;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Looks at every photo and video once, on the phone (Google ML Kit, offline):
 * what is in it (≈400 kinds of things), English/number text in it, how many faces, main colors.
 */
final class Indexer {

    interface Listener { void progress(int done, int total); }

    static final AtomicBoolean RUNNING = new AtomicBoolean();
    static volatile boolean stop;
    static volatile int done, total;
    static volatile Listener listener;

    private Indexer() { }

    private static final class Pending {
        long id; int kind; String mime, path, bucket, name; long taken;
    }

    /** @return true if everything is indexed */
    static boolean run(Context c, long deadline) {
        if (!RUNNING.compareAndSet(false, true)) return false;
        stop = false;
        ImageLabeler labeler = null;
        TextRecognizer ocr = null;
        FaceDetector faces = null;
        try {
            Db db = Db.get(c);
            db.load();
            ContentResolver cr = c.getContentResolver();
            ArrayList<Pending> all = new ArrayList<>();
            boolean ok1 = list(cr, MediaStore.Images.Media.EXTERNAL_CONTENT_URI, 0, all);
            boolean ok2 = list(cr, MediaStore.Video.Media.EXTERNAL_CONTENT_URI, 1, all);
            if (ok1 && ok2 && !all.isEmpty()) {
                ArrayList<Long> ids = new ArrayList<>();
                for (Pending p : all) ids.add(p.id);
                db.retain(ids);
            }
            ArrayList<Pending> todo = new ArrayList<>();
            for (Pending p : all) if (!db.has(p.id)) todo.add(p);
            todo.sort((a, b) -> Long.compare(b.taken, a.taken));   // newest first
            total = db.count() + todo.size();
            done = db.count();
            notifyListener();
            if (todo.isEmpty()) return true;

            labeler = ImageLabeling.getClient(new ImageLabelerOptions.Builder().setConfidenceThreshold(0.45f).build());
            ocr = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
            faces = FaceDetection.getClient(new FaceDetectorOptions.Builder()
                    .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_FAST)
                    .setMinFaceSize(0.08f).build());

            for (Pending p : todo) {
                if (stop || System.currentTimeMillis() > deadline) return false;
                Db.Item it = new Db.Item();
                it.id = p.id; it.kind = p.kind; it.mime = p.mime; it.path = p.path; it.bucket = p.bucket; it.name = p.name; it.taken = p.taken;
                Calendar cal = Calendar.getInstance(); cal.setTimeInMillis(p.taken); it.hour = cal.get(Calendar.HOUR_OF_DAY);
                look(cr, it, labeler, ocr, faces);
                db.put(it);
                done++;
                notifyListener();
            }
            return true;
        } catch (Throwable t) {
            android.util.Log.w("Dawarli", "index", t);
            return false;
        } finally {
            try { if (labeler != null) labeler.close(); } catch (Throwable ignored) { }
            try { if (ocr != null) ocr.close(); } catch (Throwable ignored) { }
            try { if (faces != null) faces.close(); } catch (Throwable ignored) { }
            RUNNING.set(false);
            notifyListener();
        }
    }

    private static void notifyListener() {
        Listener l = listener;
        if (l != null) try { l.progress(done, total); } catch (Throwable ignored) { }
    }

    private static boolean list(ContentResolver cr, Uri uri, int kind, List<Pending> out) {
        String[] cols = {MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DATA, MediaStore.MediaColumns.BUCKET_DISPLAY_NAME,
                MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.DATE_TAKEN, MediaStore.MediaColumns.DATE_ADDED,
                MediaStore.MediaColumns.MIME_TYPE, MediaStore.MediaColumns.DATE_MODIFIED};
        try (Cursor c = cr.query(uri, cols, null, null, null)) {
            if (c == null) return false;
            while (c.moveToNext()) {
                Pending p = new Pending();
                p.id = c.getLong(0); p.kind = kind;
                p.path = nz(c.getString(1)); p.bucket = nz(c.getString(2)); p.name = nz(c.getString(3));
                long t = c.isNull(4) ? 0 : c.getLong(4);
                if (t <= 0) t = c.getLong(5) * 1000L;
                if (t <= 0) t = c.getLong(7) * 1000L;
                p.taken = t; p.mime = nz(c.getString(6));
                out.add(p);
            }
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    private static String nz(String s) { return s == null ? "" : s; }

    static void look(ContentResolver cr, Db.Item it, ImageLabeler labeler, TextRecognizer ocr, FaceDetector faces) {
        String lp = it.path.toLowerCase();
        if (lp.contains("/stickers/") || lp.contains("/.thumbnails/")) { it.failed = true; return; }
        Bitmap bmp = null;
        try {
            Uri u = ContentUris.withAppendedId(it.kind == 1 ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI, it.id);
            bmp = cr.loadThumbnail(u, new Size(720, 720), null);
            if (bmp.getConfig() != Bitmap.Config.ARGB_8888) {
                Bitmap b2 = bmp.copy(Bitmap.Config.ARGB_8888, false);
                bmp.recycle();
                bmp = b2;
            }
            InputImage img = InputImage.fromBitmap(bmp, 0);
            List<ImageLabel> ls = Tasks.await(labeler.process(img), 20, TimeUnit.SECONDS);
            for (ImageLabel l : ls) it.labels.put(l.getText().toLowerCase().replace('|', ' ').replace('=', ' '), l.getConfidence());
            List<Face> fs = Tasks.await(faces.process(img), 20, TimeUnit.SECONDS);
            it.faces = fs.size();
            if (it.kind == 0) {
                Text t = Tasks.await(ocr.process(img), 20, TimeUnit.SECONDS);
                String s = t.getText().replaceAll("\\s+", " ").trim();
                it.ocr = s.length() > 2000 ? s.substring(0, 2000) : s;
            }
            colors(bmp, it);
        } catch (Throwable t) {
            it.failed = true;
        } finally {
            if (bmp != null) bmp.recycle();
        }
    }

    /** Share of the picture in each basic color (only colors that cover ≥ 8 %). */
    static void colors(Bitmap src, Db.Item it) {
        Bitmap s = Bitmap.createScaledBitmap(src, 40, 40, true);
        int[] px = new int[40 * 40];
        s.getPixels(px, 0, 40, 0, 0, 40, 40);
        if (s != src) s.recycle();
        String[] keys = {"red", "orange", "yellow", "green", "blue", "purple", "pink", "black", "white", "gray", "brown"};
        int[] n = new int[keys.length];
        float[] hsv = new float[3];
        for (int p : px) {
            Color.colorToHSV(p, hsv);
            float h = hsv[0], sat = hsv[1], v = hsv[2];
            int k;
            if (v < 0.18f) k = 7;
            else if (sat < 0.16f) k = v > 0.82f ? 8 : 9;
            else if ((h < 40 || h >= 345) && v < 0.55f && sat > 0.25f) k = 10;
            else if (h < 12 || h >= 345) k = 0;
            else if (h < 40) k = 1;
            else if (h < 68) k = 2;
            else if (h < 165) k = 3;
            else if (h < 255) k = 4;
            else if (h < 290) k = 5;
            else k = 6;
            n[k]++;
        }
        for (int i = 0; i < keys.length; i++) {
            float f = n[i] / (float) px.length;
            if (f >= 0.08f) it.colors.put(keys[i], f);
        }
    }
}
