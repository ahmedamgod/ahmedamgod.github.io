package io.github.ahmedamgod.powerlock;

import android.app.Activity;
import android.content.ContentValues;
import android.content.pm.PackageManager;
import android.graphics.ImageFormat;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.media.Image;
import android.media.ImageReader;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.HandlerThread;
import android.provider.MediaStore;
import android.util.Size;
import android.view.WindowManager;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.text.SimpleDateFormat;
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Date;
import java.util.Locale;

/**
 * Invisible screen opened by the protection when the PIN pad appears: takes one silent photo with the
 * front camera and one with the back camera, saves them in DCIM/Camera (backed up by Google Photos),
 * then closes. A visible activity is needed because Android blocks the camera for background apps.
 */
public class CaptureActivity extends Activity {

    static final String EXTRA_SESSION = "session";
    static volatile boolean running;
    static volatile long startedAt;

    private HandlerThread thread;
    private Handler bg;
    private long session;
    private final ArrayDeque<String> queue = new ArrayDeque<>();
    private CameraDevice camera;
    private ImageReader still, preview;
    private boolean finished;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 27) setShowWhenLocked(true);
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);
        session = getIntent().getLongExtra(EXTRA_SESSION, 0);
        running = true;
        startedAt = android.os.SystemClock.elapsedRealtime();

        if (checkSelfPermission(android.Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            PowerLockService.logStatic("📸 مفيش إذن كاميرا");
            running = false;
            finish();
            return;
        }
        PowerLockService.logStatic("📸 بدأ التصوير");
        thread = new HandlerThread("capture");
        thread.start();
        bg = new Handler(thread.getLooper());

        CameraManager cm = (CameraManager) getSystemService(CAMERA_SERVICE);
        try {
            String front = null, back = null;
            for (String id : cm.getCameraIdList()) {
                Integer f = cm.getCameraCharacteristics(id).get(CameraCharacteristics.LENS_FACING);
                if (f == null) continue;
                if (f == CameraCharacteristics.LENS_FACING_FRONT && front == null) front = id;
                if (f == CameraCharacteristics.LENS_FACING_BACK && back == null) back = id;
            }
            if (front != null) queue.add(front);
            if (back != null) queue.add(back);
        } catch (Exception e) {
            PowerLockService.logStatic("📸 خطأ في الكاميرا: " + e.getClass().getSimpleName());
        }
        bg.post(this::next);
        bg.postDelayed(this::done, 12_000);   // never stay open for long, whatever happens
    }

    private void next() {
        closeCamera();
        String id = queue.poll();
        if (id == null) { done(); return; }
        try { shoot(id); }
        catch (Exception e) {
            PowerLockService.logStatic("📸 الكاميرا " + id + " مشتغلتش: " + e.getClass().getSimpleName());
            bg.post(this::next);
        }
    }

    private void shoot(String id) throws Exception {
        CameraManager cm = (CameraManager) getSystemService(CAMERA_SERVICE);
        CameraCharacteristics ch = cm.getCameraCharacteristics(id);
        Integer facing = ch.get(CameraCharacteristics.LENS_FACING);
        boolean isFront = facing != null && facing == CameraCharacteristics.LENS_FACING_FRONT;
        Integer sensor = ch.get(CameraCharacteristics.SENSOR_ORIENTATION);
        StreamConfigurationMap map = ch.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
        Size size = pick(map.getOutputSizes(ImageFormat.JPEG), 1920);
        Size small = pick(map.getOutputSizes(ImageFormat.YUV_420_888), 640);

        still = ImageReader.newInstance(size.getWidth(), size.getHeight(), ImageFormat.JPEG, 2);
        preview = ImageReader.newInstance(small.getWidth(), small.getHeight(), ImageFormat.YUV_420_888, 3);
        preview.setOnImageAvailableListener(r -> {
            Image i = r.acquireLatestImage();
            if (i != null) i.close();
        }, bg);
        still.setOnImageAvailableListener(r -> {
            Image img = r.acquireLatestImage();
            if (img == null) return;
            ByteBuffer buf = img.getPlanes()[0].getBuffer();
            byte[] bytes = new byte[buf.remaining()];
            buf.get(bytes);
            img.close();
            save(bytes, isFront ? "front" : "back");
            bg.post(this::next);
        }, bg);

        cm.openCamera(id, new CameraDevice.StateCallback() {
            @Override public void onOpened(CameraDevice cd) {
                camera = cd;
                try {
                    cd.createCaptureSession(Arrays.asList(preview.getSurface(), still.getSurface()),
                            new CameraCaptureSession.StateCallback() {
                                @Override public void onConfigured(CameraCaptureSession s) {
                                    try {
                                        CaptureRequest.Builder p = cd.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
                                        p.addTarget(preview.getSurface());
                                        p.set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO);
                                        s.setRepeatingRequest(p.build(), null, bg);
                                        // Let exposure settle (otherwise photos come out dark), then take the photo.
                                        bg.postDelayed(() -> {
                                            try {
                                                CaptureRequest.Builder c = cd.createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE);
                                                c.addTarget(still.getSurface());
                                                c.set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO);
                                                if (sensor != null) c.set(CaptureRequest.JPEG_ORIENTATION, sensor);
                                                c.set(CaptureRequest.JPEG_QUALITY, (byte) 85);
                                                s.capture(c.build(), null, bg);
                                            } catch (Exception e) { fail(e); }
                                        }, 1200);
                                    } catch (Exception e) { fail(e); }
                                }
                                @Override public void onConfigureFailed(CameraCaptureSession s) { fail(null); }
                            }, bg);
                } catch (Exception e) { fail(e); }
            }
            @Override public void onDisconnected(CameraDevice cd) { cd.close(); }
            @Override public void onError(CameraDevice cd, int error) {
                cd.close();
                PowerLockService.logStatic("📸 الكاميرا رفضت (كود " + error + ")");
                bg.post(CaptureActivity.this::next);
            }
        }, bg);
    }

    private void fail(Exception e) {
        PowerLockService.logStatic("📸 التصوير فشل" + (e == null ? "" : ": " + e.getClass().getSimpleName()));
        bg.post(this::next);
    }

    /** The biggest size not wider than max (or the smallest one if all are bigger). */
    private static Size pick(Size[] sizes, int max) {
        Size best = null, smallest = null;
        for (Size s : sizes) {
            int w = Math.max(s.getWidth(), s.getHeight());
            if (smallest == null || w < Math.max(smallest.getWidth(), smallest.getHeight())) smallest = s;
            if (w <= max && (best == null || w > Math.max(best.getWidth(), best.getHeight()))) best = s;
        }
        return best != null ? best : smallest;
    }

    private void save(byte[] jpeg, String which) {
        if (PowerLockService.isOwnerSession(session)) return;   // owner typed the right PIN meanwhile
        String name = "PowerLock_" + new SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(new Date()) + "_" + which + ".jpg";
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Images.Media.DISPLAY_NAME, name);
                v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_DCIM + "/Camera");
                v.put(MediaStore.Images.Media.IS_PENDING, 1);
                Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                if (uri == null) throw new IllegalStateException("no uri");
                try (OutputStream out = getContentResolver().openOutputStream(uri)) { out.write(jpeg); }
                v.clear();
                v.put(MediaStore.Images.Media.IS_PENDING, 0);
                getContentResolver().update(uri, v, null, null);
                PowerLockService.addShot(session, uri, this);
            } else {
                File dir = getExternalFilesDir(Environment.DIRECTORY_PICTURES);
                try (FileOutputStream out = new FileOutputStream(new File(dir, name))) { out.write(jpeg); }
            }
            PowerLockService.logStatic("📸 اتحفظت صورة (" + (which.equals("front") ? "أمامية" : "خلفية") + ")");
        } catch (Exception e) {
            PowerLockService.logStatic("📸 الحفظ فشل: " + e.getClass().getSimpleName());
        }
    }

    private void closeCamera() {
        try { if (camera != null) camera.close(); } catch (Exception ignored) { }
        camera = null;
        try { if (still != null) still.close(); } catch (Exception ignored) { }
        try { if (preview != null) preview.close(); } catch (Exception ignored) { }
        still = null;
        preview = null;
    }

    private void done() {
        if (finished) return;
        finished = true;
        closeCamera();
        running = false;
        runOnUiThread(this::finish);
    }

    @Override
    protected void onDestroy() {
        running = false;
        if (bg != null) bg.post(() -> { closeCamera(); thread.quitSafely(); });
        super.onDestroy();
    }
}
