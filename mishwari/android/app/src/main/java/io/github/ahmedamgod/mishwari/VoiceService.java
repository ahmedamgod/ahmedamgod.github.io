package io.github.ahmedamgod.mishwari;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.widget.Toast;

import java.io.File;

/**
 * Records a money voice note. kind = out|in. From the lock screen / widget (auto = true): stops by itself ~1.8 s after you stop
 * talking (or when you tap the same button again, or after 30 s). From the app (auto = false): hold to talk, the page sends
 * "stop" when the finger is lifted. Then Voice.addPending + Voice.kick (writes it with Gemini when online).
 */
public class VoiceService extends Service {
    static volatile String recKind;
    private final Handler h = new Handler(Looper.getMainLooper());
    private MediaRecorder mr;
    private File file;
    private boolean auto, heard;
    private long start, lastLoud;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent in, int flags, int id) {
        String kind = in == null ? null : in.getStringExtra("kind");
        boolean stopAsk = in != null && "stop".equals(in.getAction());
        boolean mic = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        foreground(mic && recKind == null && !stopAsk);
        if (recKind != null || stopAsk) { // a second tap (or finger lifted in the app) = stop
            if (recKind != null) finish(true); else end();
            return START_NOT_STICKY;
        }
        if (!mic) { toast("افتح مشواري مرة ودوس «🎙️» عشان تسمح بالمايك"); end(); return START_NOT_STICKY; }
        auto = in == null || in.getBooleanExtra("auto", true);
        start = System.currentTimeMillis(); heard = false; lastLoud = start;
        file = new File(Voice.dir(this), "v" + start + ".aac");
        try {
            mr = Build.VERSION.SDK_INT >= 31 ? new MediaRecorder(this) : new MediaRecorder();
            mr.setAudioSource(MediaRecorder.AudioSource.MIC);
            mr.setOutputFormat(MediaRecorder.OutputFormat.AAC_ADTS);
            mr.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            mr.setAudioSamplingRate(16000); mr.setAudioChannels(1); mr.setAudioEncodingBitRate(32000);
            mr.setOutputFile(file.getAbsolutePath());
            mr.prepare(); mr.start();
        } catch (Throwable e) {
            toast("المايك مشغول، جرّب تاني"); release(); end(); return START_NOT_STICKY;
        }
        recKind = "in".equals(kind) ? "in" : "out";
        buzz(60);
        if (auto) toast(("in".equals(recKind) ? "💰 قول دخلت كام ومنين" : "💸 قول خرجت كام وفي إيه") + " 🎙️");
        LockBar.refresh(this); StepsWidget.refresh(this);
        h.postDelayed(this::poll, 150);
        return START_NOT_STICKY;
    }

    private void poll() {
        if (mr == null) return;
        long now = System.currentTimeMillis(); int amp = 0;
        try { amp = mr.getMaxAmplitude(); } catch (Throwable ignored) { }
        if (amp > 2000) { heard = true; lastLoud = now; }
        if (auto && heard && now - lastLoud > 1800) { finish(true); return; }
        if (auto && !heard && now - start > 7000) { toast("ماسمعتش حاجة، جرّب تاني"); finish(false); return; }
        if (now - start > (auto ? 30_000 : 90_000)) { finish(true); return; }
        h.postDelayed(this::poll, 150);
    }

    private void finish(boolean keep) {
        h.removeCallbacksAndMessages(null);
        String kind = recKind; long t = start;
        try { if (mr != null) mr.stop(); } catch (Throwable e) { keep = false; }
        release();
        recKind = null;
        long len = System.currentTimeMillis() - t;
        if (keep && file != null && len > 700 && file.length() > 800) {
            Voice.addPending(this, kind, t, file.getName());
            toast("✍️ بيكتب الكلام…");
            Voice.kick(this);
        } else if (file != null) file.delete();
        buzz(40);
        LockBar.refresh(this); StepsWidget.refresh(this); MainActivity.ping();
        end();
    }

    private void release() { try { if (mr != null) mr.release(); } catch (Throwable ignored) { } mr = null; }

    private void foreground(boolean mic) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel("work") == null) {
            NotificationChannel ch = new NotificationChannel("work", "بيسجّل", NotificationManager.IMPORTANCE_MIN);
            ch.setShowBadge(false); nm.createNotificationChannel(ch);
        }
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, "work") : new Notification.Builder(this);
        Notification n = b.setSmallIcon(R.drawable.n_icon).setContentTitle("🎙️ بيسمعك…").build();
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(78, n, mic ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE : ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE);
            else if (Build.VERSION.SDK_INT >= 30) startForeground(78, n, mic ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE : 0);
            else startForeground(78, n);
        } catch (Throwable e) {
            try { if (Build.VERSION.SDK_INT >= 34) startForeground(78, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE); } catch (Throwable ignored) { }
        }
    }

    private void end() {
        if (mr != null) return;
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override public void onDestroy() { if (mr != null) finish(true); super.onDestroy(); }

    private void toast(String m) { h.post(() -> Toast.makeText(getApplicationContext(), m, Toast.LENGTH_SHORT).show()); }

    private void buzz(int ms) {
        try {
            Vibrator v = getSystemService(Vibrator.class);
            if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE)); else v.vibrate(ms);
        } catch (Throwable ignored) { }
    }
}
