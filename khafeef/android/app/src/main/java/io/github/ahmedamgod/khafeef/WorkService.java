package io.github.ahmedamgod.khafeef;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

/**
 * Foreground service while compressing: keeps the app (and its WebView) running when you leave it or the screen goes off
 * (HyperOS freezes background apps otherwise). Shows progress in a notification, then a "done" notification.
 */
public class WorkService extends Service {
    static final String CH = "work", CH_DONE = "done";
    static final int ID = 11, ID_DONE = 12;
    private static volatile boolean running;
    private PowerManager.WakeLock wake;

    static void start(Context c) {
        if (running) return;
        running = true;
        Intent i = new Intent(c, WorkService.class);
        try {
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
        } catch (Throwable t) { running = false; }
    }

    static void stop(Context c) {
        running = false;
        try { c.stopService(new Intent(c, WorkService.class)); } catch (Throwable ignored) { }
    }

    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CH, "بيضغط دلوقتي", NotificationManager.IMPORTANCE_LOW));
        nm.createNotificationChannel(new NotificationChannel(CH_DONE, "الضغط خلص", NotificationManager.IMPORTANCE_DEFAULT));
    }

    static PendingIntent open(Context c) {
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static Notification note(Context c, String title, String text, int pct) {
        channels(c);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c);
        b.setSmallIcon(android.R.drawable.stat_sys_download)
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(open(c))
                .setOngoing(true)
                .setOnlyAlertOnce(true);
        if (pct >= 0) b.setProgress(100, pct, false); else b.setProgress(0, 0, true);
        return b.build();
    }

    /** Update the progress notification (only while running). */
    static void progress(Context c, String title, String text, int pct) {
        if (!running) return;
        try { c.getSystemService(NotificationManager.class).notify(ID, note(c, title, text, pct)); } catch (Throwable ignored) { }
    }

    static void done(Context c, String title, String text) {
        channels(c);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH_DONE) : new Notification.Builder(c);
        b.setSmallIcon(android.R.drawable.stat_sys_download_done).setContentTitle(title).setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setContentIntent(open(c)).setAutoCancel(true);
        try { c.getSystemService(NotificationManager.class).notify(ID_DONE, b.build()); } catch (Throwable ignored) { }
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        Notification n = note(this, "خفيف بيضغط…", "سيبه شغال، هيكمّل حتى لو قفلت الشاشة", -1);
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else startForeground(ID, n);
        } catch (Throwable t) {
            running = false;
            stopSelf();
            return START_NOT_STICKY;
        }
        if (!running) { stopForeground(true); stopSelf(); return START_NOT_STICKY; } // stop() came first
        if (wake == null) {
            wake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "khafeef:work");
            wake.setReferenceCounted(false);
            wake.acquire(6 * 3600 * 1000L);
        }
        return START_NOT_STICKY;
    }

    @Override public void onDestroy() {
        running = false;
        if (wake != null && wake.isHeld()) wake.release();
        wake = null;
        stopForeground(true);
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent i) { return null; }
}
