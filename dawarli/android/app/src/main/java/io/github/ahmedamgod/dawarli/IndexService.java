package io.github.ahmedamgod.dawarli;

import io.github.ahmedamgod.shared.Gate;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.IBinder;
import android.os.PowerManager;

/** The first big look at all photos, while Ahmed sees a notification with the progress. */
public class IndexService extends Service {

    static final String CH = "index";
    private Thread worker;
    private long lastNotify;

    static void start(Context c) {
        if (Indexer.RUNNING.get()) return;
        try { c.startForegroundService(new Intent(c, IndexService.class)); } catch (Throwable ignored) { }
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        channel(this);
        try {
            startForeground(7, note(0, 0), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } catch (Throwable t) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (Gate.guard(this)) { stopForeground(true); return START_NOT_STICKY; } // stopped from gate.json (after startForeground: Android 8+ needs it first)
        if (worker != null && worker.isAlive()) return START_NOT_STICKY;
        worker = new Thread(() -> {
            PowerManager.WakeLock wl = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "dawarli:index");
            wl.acquire(5 * 3600 * 1000L);
            try {
                Indexer.run(this, System.currentTimeMillis() + 5 * 3600 * 1000L);
            } finally {
                if (wl.isHeld()) wl.release();
                stopForeground(STOP_FOREGROUND_REMOVE);
                stopSelf();
            }
        }, "index");
        worker.start();
        // progress in the notification
        new Thread(() -> {
            while (worker.isAlive()) {
                try { Thread.sleep(1500); } catch (InterruptedException e) { return; }
                if (System.currentTimeMillis() - lastNotify > 1400 && Indexer.RUNNING.get()) {
                    lastNotify = System.currentTimeMillis();
                    ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(7, note(Indexer.done, Indexer.total));
                }
            }
        }, "index-note").start();
        return START_NOT_STICKY;
    }

    static void channel(Context c) {
        NotificationChannel ch = new NotificationChannel(CH, "فهم الصور", NotificationManager.IMPORTANCE_LOW);
        ch.setShowBadge(false);
        ((NotificationManager) c.getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(ch);
    }

    private Notification note(int done, int total) {
        PendingIntent pi = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = new Notification.Builder(this, CH)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle("دوّرلي بيتفرّج على صورك 👀")
                .setContentText(total > 0 ? "فهمت " + done + " من " + total + " — مرة واحدة بس، وبعدها البحث فوري" : "بيجهز…")
                .setOngoing(true).setOnlyAlertOnce(true).setContentIntent(pi);
        if (total > 0) b.setProgress(total, done, false);
        return b.build();
    }

    /** Android 14/15: a data-sync service may only run so long a day; stop cleanly, the job continues later. */
    public void onTimeout(int startId) { Indexer.stop = true; stopSelf(); }
    public void onTimeout(int startId, int fgsType) { Indexer.stop = true; stopSelf(); }

    @Override public IBinder onBind(Intent intent) { return null; }
}
