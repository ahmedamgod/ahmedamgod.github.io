package io.github.ahmedamgod.mishwari;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;

/**
 * One tap on the lock-screen bar or the widget: records the step NOW (time = the tap), takes a silent photo if allowed
 * (state.photo + camera permission), queues it for the page (Steps.add) and stops. No screen opens.
 */
public class StepService extends Service {
    static final String COLORS[] = {"#FFB020", "#22C55E", "#EF4444", "#3B82F6"};
    private final Handler ui = new Handler(Looper.getMainLooper());
    private HandlerThread ht;
    private boolean busy;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        long t = System.currentTimeMillis();
        String k = intent == null ? null : intent.getStringExtra("k");
        int i = Steps.idx(k);
        JSONObject st = Steps.state(this);
        boolean photo = i >= 0 && st.optBoolean("qphoto", true) && st.optBoolean("photo", true)
                && checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
        photo = foreground(i, photo);
        if (busy || i < 0) { if (i >= 0) toast("استنى ثانية…"); if (!busy) stop(); return START_NOT_STICKY; }
        String err = Steps.check(this, k);
        if (err != null) { toast(err); buzz(30); stop(); return START_NOT_STICKY; }
        busy = true;
        buzz(40);
        if (!photo) { save(k, i, t, null); return START_NOT_STICKY; }
        ht = new HandlerThread("shot"); ht.start();
        Handler h = new Handler(ht.getLooper());
        Shot.take(this, st.optBoolean("front"), h, jpeg -> save(k, i, t, jpeg));
        return START_NOT_STICKY;
    }

    /** startForeground: type camera when taking a photo, else a short task. false = no photo after all. */
    private boolean foreground(int i, boolean photo) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel("work") == null) {
            NotificationChannel ch = new NotificationChannel("work", "بيسجّل الخطوة", NotificationManager.IMPORTANCE_MIN);
            ch.setShowBadge(false); nm.createNotificationChannel(ch);
        }
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, "work") : new Notification.Builder(this);
        Notification n = b.setSmallIcon(R.drawable.n_icon).setContentTitle(i >= 0 ? Steps.IC[i] + " " + Steps.LBL[i] + "…" : "مشواري").build();
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(77, n, photo ? ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA : ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE);
            else startForeground(77, n);
            return photo;
        } catch (Throwable e) {
            if (!photo) return false;
            try { if (Build.VERSION.SDK_INT >= 34) startForeground(77, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE); } catch (Throwable ignored) { }
            return false;
        }
    }

    private void save(String k, int i, long t, byte[] jpeg) {
        String name = null;
        if (jpeg != null) {
            try {
                byte[] out = Shot.stamp(jpeg, i, t, COLORS[i]);
                name = "q" + t + ".jpg";
                try (FileOutputStream f = new FileOutputStream(new File(Steps.dir(this), name))) { f.write(out); }
            } catch (Throwable e) { name = null; }
        }
        Steps.add(this, k, t, name);
        MainActivity.ping();
        String msg = Steps.IC[i] + " " + Steps.LBL[i] + " — " + Steps.hhmm(t) + (name != null ? " 📸" : "");
        ui.post(() -> { toast(msg); buzz(90); stop(); });
    }

    private void stop() {
        busy = false;
        if (ht != null) { ht.quitSafely(); ht = null; }
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    private void toast(String m) { ui.post(() -> Toast.makeText(getApplicationContext(), m, Toast.LENGTH_SHORT).show()); }

    private void buzz(int ms) {
        try {
            Vibrator v = getSystemService(Vibrator.class);
            if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE)); else v.vibrate(ms);
        } catch (Throwable ignored) { }
    }
}
