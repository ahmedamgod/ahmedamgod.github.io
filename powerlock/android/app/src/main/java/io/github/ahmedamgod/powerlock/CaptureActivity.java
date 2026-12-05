package io.github.ahmedamgod.powerlock;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.ImageFormat;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.CaptureResult;
import android.hardware.camera2.TotalCaptureResult;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.media.Image;
import android.media.ImageReader;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.util.Size;
import android.view.WindowManager;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Date;
import java.util.Locale;

/**
 * Invisible screen opened by the protection while the PIN pad is shown (a visible activity is needed:
 * Android blocks the camera for background apps). Order: a front photo the moment the camera is ready,
 * a second one once exposure settles, one back photo, then the front camera stays open and takes a photo every 2 seconds until the PIN pad goes away.
 * Photos go to Pictures/PowerLock (own folder, so Google Photos can back up just this one).
 */
public class CaptureActivity extends Activity {

    static final String EXTRA_SESSION = "session";
    static volatile boolean running;
    static volatile long alive;          // last sign of life, for the service's watchdog

    private static final long EVERY_MS = 2_000;
    private static final long MAX_LIFE_MS = 70_000;

    private HandlerThread thread;
    private Handler bg;
    private volatile long session;
    private long started;
    private String frontId, backId;
    private boolean backDone;
    private int frontShots;

    private CameraDevice camera;
    private CameraCaptureSession capSession;
    private ImageReader still, preview;
    private String openId;
    private boolean openIsFront;
    private Integer sensor;
    private long openedAt, lastShot;
    private volatile boolean aeReady;
    private boolean shooting;
    private volatile boolean finished;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 27) setShowWhenLocked(true);
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);
        session = getIntent().getLongExtra(EXTRA_SESSION, 0);
        running = true;
        alive = started = SystemClock.elapsedRealtime();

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
            for (String id : cm.getCameraIdList()) {
                Integer f = cm.getCameraCharacteristics(id).get(CameraCharacteristics.LENS_FACING);
                if (f == null) continue;
                if (f == CameraCharacteristics.LENS_FACING_FRONT && frontId == null) frontId = id;
                if (f == CameraCharacteristics.LENS_FACING_BACK && backId == null) backId = id;
            }
        } catch (Exception e) {
            PowerLockService.logStatic("📸 خطأ في الكاميرا: " + e.getClass().getSimpleName());
        }
        backDone = backId == null;
        bg.post(() -> open(frontId != null ? frontId : backId));
        bg.post(tick);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        session = intent.getLongExtra(EXTRA_SESSION, session);
    }

    /** Runs every 30 ms: stops when the PIN pad is gone, otherwise takes the next photo when due. */
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (finished) return;
            long now = SystemClock.elapsedRealtime();
            alive = now;
            if (!PowerLockService.pinShowing || session != PowerLockService.currentSession
                    || now - started > MAX_LIFE_MS) { done(); return; }
            if (capSession != null && !shooting) {
                long since = now - openedAt;
                boolean due;
                if (openIsFront && frontShots == 0) due = since >= 30;          // 1st: the moment the camera is ready
                else if (openIsFront && frontShots == 1)                       // 2nd: as soon as the light is right
                    due = (aeReady && since > 150) || since > 700;
                else due = (lastShot == 0 && ((aeReady && since > 150) || since > 700))
                        || (lastShot != 0 && now - lastShot >= EVERY_MS);
                if (due) shoot();
            }
            bg.postDelayed(this, 30);
        }
    };

    private void open(String id) {
        closeCamera();
        if (id == null || finished) { done(); return; }
        try {
            CameraManager cm = (CameraManager) getSystemService(CAMERA_SERVICE);
            CameraCharacteristics ch = cm.getCameraCharacteristics(id);
            Integer facing = ch.get(CameraCharacteristics.LENS_FACING);
            openIsFront = facing != null && facing == CameraCharacteristics.LENS_FACING_FRONT;
            sensor = ch.get(CameraCharacteristics.SENSOR_ORIENTATION);
            int[] af = ch.get(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES);
            boolean hasContAf = false;
            if (af != null) for (int m : af) if (m == CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE) hasContAf = true;
            final boolean contAf = hasContAf;
            StreamConfigurationMap map = ch.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
            Size size = pick(map.getOutputSizes(ImageFormat.JPEG), 4000);   // big and clear: space doesn't matter
            Size small = pick(map.getOutputSizes(ImageFormat.YUV_420_888), 640);

            still = ImageReader.newInstance(size.getWidth(), size.getHeight(), ImageFormat.JPEG, 2);
            preview = ImageReader.newInstance(small.getWidth(), small.getHeight(), ImageFormat.YUV_420_888, 3);
            preview.setOnImageAvailableListener(r -> {
                Image i = r.acquireLatestImage();
                if (i != null) i.close();
            }, bg);
            still.setOnImageAvailableListener(this::onPhoto, bg);
            openId = id;
            aeReady = false;
            shooting = false;

            cm.openCamera(id, new CameraDevice.StateCallback() {
                @Override public void onOpened(CameraDevice cd) {
                    if (finished || !id.equals(openId)) { cd.close(); return; }
                    camera = cd;
                    try {
                        cd.createCaptureSession(Arrays.asList(preview.getSurface(), still.getSurface()),
                                new CameraCaptureSession.StateCallback() {
                                    @Override public void onConfigured(CameraCaptureSession s) {
                                        try {
                                            CaptureRequest.Builder p = cd.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
                                            p.addTarget(preview.getSurface());
                                            p.set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO);
                                            if (contAf) p.set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE);
                                            s.setRepeatingRequest(p.build(), new CameraCaptureSession.CaptureCallback() {
                                                @Override public void onCaptureCompleted(CameraCaptureSession ss, CaptureRequest r, TotalCaptureResult res) {
                                                    Integer ae = res.get(CaptureResult.CONTROL_AE_STATE);
                                                    if (ae == null || ae == CaptureResult.CONTROL_AE_STATE_CONVERGED
                                                            || ae == CaptureResult.CONTROL_AE_STATE_FLASH_REQUIRED
                                                            || ae == CaptureResult.CONTROL_AE_STATE_LOCKED) aeReady = true;
                                                }
                                            }, bg);
                                            capSession = s;
                                            openedAt = SystemClock.elapsedRealtime();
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
                    switchAfterFailure();
                }
            }, bg);
        } catch (Exception e) { fail(e); }
    }

    private void shoot() {
        try {
            shooting = true;
            CaptureRequest.Builder c = camera.createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE);
            c.addTarget(still.getSurface());
            c.set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO);
            if (sensor != null) c.set(CaptureRequest.JPEG_ORIENTATION, sensor);
            c.set(CaptureRequest.JPEG_QUALITY, (byte) 92);
            capSession.capture(c.build(), null, bg);
            lastShot = SystemClock.elapsedRealtime();
        } catch (Exception e) { fail(e); }
    }

    private void onPhoto(ImageReader r) {
        Image img = r.acquireLatestImage();
        if (img == null) return;
        ByteBuffer buf = img.getPlanes()[0].getBuffer();
        byte[] bytes = new byte[buf.remaining()];
        buf.get(bytes);
        img.close();
        save(bytes, openIsFront ? "front" : "back");
        shooting = false;
        if (finished) return;
        if (openIsFront) frontShots++;
        // Two quick front photos (instant + well lit), one back photo, then stay on the front camera (the face).
        if (openIsFront && frontShots >= 2 && !backDone) { backDone = true; open(backId); }
        else if (!openIsFront && frontId != null) { lastShot = 0; open(frontId); }
    }

    private void fail(Exception e) {
        PowerLockService.logStatic("📸 التصوير فشل" + (e == null ? "" : ": " + e.getClass().getSimpleName()));
        bg.post(this::switchAfterFailure);
    }

    private void switchAfterFailure() {
        shooting = false;
        if (finished) return;
        if (openIsFront && !backDone && backId != null) { backDone = true; open(backId); }
        else if (!openIsFront && frontId != null) open(frontId);
        else { String id = openId; bg.postDelayed(() -> open(id), 1000); }   // same camera: try again in a second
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
        long sess = session;
        if (PowerLockService.isOwnerSession(sess)) return;   // owner typed the right PIN meanwhile
        String name = "PowerLock_" + new SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(new Date())
                + "_" + (SystemClock.elapsedRealtime() % 1000) + "_" + which + ".jpg";
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Images.Media.DISPLAY_NAME, name);
                v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/PowerLock");
                v.put(MediaStore.Images.Media.IS_PENDING, 1);
                Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                if (uri == null) throw new IllegalStateException("no uri");
                try (OutputStream out = getContentResolver().openOutputStream(uri)) { out.write(jpeg); }
                v.clear();
                v.put(MediaStore.Images.Media.IS_PENDING, 0);
                getContentResolver().update(uri, v, null, null);
                PowerLockService.addShot(sess, uri, this);
            } else {
                File dir = getExternalFilesDir(Environment.DIRECTORY_PICTURES);
                try (FileOutputStream out = new FileOutputStream(new File(dir, name))) { out.write(jpeg); }
            }
            PowerLockService.logStatic("📸 اتحفظت صورة (" + (which.equals("front") ? "أمامية" : "خلفية") + ")");
            TelegramSender.enqueuePhoto(this, sess, which, jpeg);
        } catch (Exception e) {
            PowerLockService.logStatic("📸 الحفظ فشل: " + e.getClass().getSimpleName());
        }
    }

    private void closeCamera() {
        try { if (capSession != null) capSession.close(); } catch (Exception ignored) { }
        capSession = null;
        try { if (camera != null) camera.close(); } catch (Exception ignored) { }
        camera = null;
        try { if (still != null) still.close(); } catch (Exception ignored) { }
        try { if (preview != null) preview.close(); } catch (Exception ignored) { }
        still = null;
        preview = null;
    }

    private void done() {
        if (finished && camera == null) { running = false; runOnUiThread(this::finish); return; }
        finished = true;
        closeCamera();
        running = false;
        runOnUiThread(this::finish);
    }

    @Override
    protected void onDestroy() {
        running = false;
        finished = true;
        if (bg != null) bg.post(() -> { closeCamera(); thread.quitSafely(); });
        super.onDestroy();
    }
}
