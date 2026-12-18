package io.github.ahmedamgod.mishwari;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.ImageFormat;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.media.ExifInterface;
import android.media.Image;
import android.media.ImageReader;
import android.os.Handler;
import android.util.Size;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Date;
import java.util.Locale;

/** Silent photo with Camera2 (no camera screen): a few preview frames so the exposure settles, then one JPEG. */
final class Shot {
    interface Done { void done(byte[] jpeg); }

    private CameraDevice cam;
    private ImageReader jr, pr;
    private boolean finished;
    private final Handler h;
    private final Done cb;

    private Shot(Handler h, Done cb) { this.h = h; this.cb = cb; }

    static void take(Context c, boolean front, Handler h, Done cb) {
        Shot s = new Shot(h, cb);
        h.postDelayed(() -> s.finish(null), 8000);
        try { s.open(c, front); } catch (Throwable t) { s.finish(null); }
    }

    private void open(Context c, boolean front) throws Exception {
        CameraManager cm = (CameraManager) c.getSystemService(Context.CAMERA_SERVICE);
        String id = null; CameraCharacteristics ch = null;
        int want = front ? CameraCharacteristics.LENS_FACING_FRONT : CameraCharacteristics.LENS_FACING_BACK;
        for (String x : cm.getCameraIdList()) { // first camera facing the wanted way, else the first one
            CameraCharacteristics cc = cm.getCameraCharacteristics(x);
            Integer f = cc.get(CameraCharacteristics.LENS_FACING);
            if (f != null && f == want) { id = x; ch = cc; break; }
            if (id == null) { id = x; ch = cc; }
        }
        if (id == null) { finish(null); return; }
        StreamConfigurationMap map = ch.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
        Size js = near(map.getOutputSizes(ImageFormat.JPEG), 1600 * 1200), ps = near(map.getOutputSizes(ImageFormat.YUV_420_888), 640 * 480);
        Integer so = ch.get(CameraCharacteristics.SENSOR_ORIENTATION);
        int orient = so == null ? 90 : so;
        jr = ImageReader.newInstance(js.getWidth(), js.getHeight(), ImageFormat.JPEG, 2);
        pr = ImageReader.newInstance(ps.getWidth(), ps.getHeight(), ImageFormat.YUV_420_888, 4);
        pr.setOnImageAvailableListener(r -> { Image im = r.acquireLatestImage(); if (im != null) im.close(); }, h);
        cm.openCamera(id, new CameraDevice.StateCallback() {
            @Override public void onOpened(CameraDevice d) {
                cam = d;
                try {
                    d.createCaptureSession(Arrays.asList(pr.getSurface(), jr.getSurface()), new CameraCaptureSession.StateCallback() {
                        @Override public void onConfigured(CameraCaptureSession s) {
                            try {
                                CaptureRequest.Builder pb = d.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
                                pb.addTarget(pr.getSurface());
                                s.setRepeatingRequest(pb.build(), null, h);
                                h.postDelayed(() -> {
                                    try {
                                        CaptureRequest.Builder b = d.createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE);
                                        b.addTarget(jr.getSurface());
                                        b.set(CaptureRequest.JPEG_ORIENTATION, orient);
                                        b.set(CaptureRequest.JPEG_QUALITY, (byte) 88);
                                        jr.setOnImageAvailableListener(r -> {
                                            Image im = r.acquireNextImage(); if (im == null) return;
                                            ByteBuffer buf = im.getPlanes()[0].getBuffer(); byte[] data = new byte[buf.remaining()]; buf.get(data); im.close();
                                            finish(data);
                                        }, h);
                                        s.capture(b.build(), null, h);
                                    } catch (Throwable t) { finish(null); }
                                }, 1100);
                            } catch (Throwable t) { finish(null); }
                        }
                        @Override public void onConfigureFailed(CameraCaptureSession s) { finish(null); }
                    }, h);
                } catch (Throwable t) { finish(null); }
            }
            @Override public void onDisconnected(CameraDevice d) { cam = d; finish(null); }
            @Override public void onError(CameraDevice d, int e) { cam = d; finish(null); }
        }, h);
    }

    private static Size near(Size[] all, int area) {
        Size best = all[0];
        for (Size s : all) if (Math.abs(s.getWidth() * s.getHeight() - area) < Math.abs(best.getWidth() * best.getHeight() - area)) best = s;
        return best;
    }

    private void finish(byte[] data) {
        if (finished) return; finished = true;
        try { if (cam != null) cam.close(); } catch (Throwable ignored) { }
        try { if (jr != null) jr.close(); if (pr != null) pr.close(); } catch (Throwable ignored) { }
        cb.done(data);
    }

    /** Same stamp as the page (app.js stampImg): step, big time, date + seconds, «مشواري». */
    static byte[] stamp(byte[] jpeg, int step, long t, String color) {
        try {
            BitmapFactory.Options o = new BitmapFactory.Options(); o.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length, o);
            int sample = 1; while (Math.max(o.outWidth, o.outHeight) / (sample * 2) >= 1280) sample *= 2;
            o = new BitmapFactory.Options(); o.inSampleSize = sample; o.inMutable = true;
            Bitmap b = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length, o);
            int rot = 0;
            try {
                int e = new ExifInterface(new ByteArrayInputStream(jpeg)).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1);
                rot = e == 6 ? 90 : e == 3 ? 180 : e == 8 ? 270 : 0;
            } catch (Throwable ignored) { }
            float sc = Math.min(1f, 1280f / Math.max(b.getWidth(), b.getHeight()));
            Matrix m = new Matrix(); m.postScale(sc, sc); m.postRotate(rot);
            Bitmap bm = Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true).copy(Bitmap.Config.ARGB_8888, true);
            int W = bm.getWidth(), H = bm.getHeight(); float u = Math.min(W, H) / 100f, band = u * 30;
            Canvas cv = new Canvas(bm);
            Paint g = new Paint();
            g.setShader(new LinearGradient(0, H - band * 1.3f, 0, H, new int[]{0x00000000, 0xA6000000, 0xD9000000}, new float[]{0f, .35f, 1f}, Shader.TileMode.CLAMP));
            cv.drawRect(0, H - band * 1.3f, W, H, g);
            int col = Color.parseColor(color);
            Paint bar = new Paint(); bar.setColor(col); cv.drawRect(0, H - u * 1.2f, W, H, bar);
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG); p.setTextAlign(Paint.Align.RIGHT); p.setTypeface(Typeface.DEFAULT_BOLD);
            float R = W - u * 4;
            Date d = new Date(t);
            String hm = new SimpleDateFormat("h:mm", Locale.US).format(d) + (new SimpleDateFormat("a", Locale.US).format(d).equals("AM") ? " ص" : " م");
            p.setColor(Color.WHITE); p.setTextSize(u * 11); cv.drawText(hm, R, H - u * 13, p);
            p.setColor(col); p.setTextSize(u * 5); cv.drawText(Steps.IC[step] + " " + Steps.LBL[step], R, H - u * 25, p);
            p.setColor(0xFFE5E7EB); p.setTextSize(u * 4);
            cv.drawText(new SimpleDateFormat("EEEE d MMMM yyyy  •  HH:mm:ss", Locale.forLanguageTag("ar-EG-u-nu-latn")).format(d), R, H - u * 5.5f, p);
            p.setTextAlign(Paint.Align.LEFT); p.setColor(0xBFFFFFFF); p.setTextSize(u * 3.6f); cv.drawText("مشواري 🔒", u * 4, H - u * 5.5f, p);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            bm.compress(Bitmap.CompressFormat.JPEG, 82, out);
            return out.toByteArray();
        } catch (Throwable e) {
            return jpeg;
        }
    }
}
