package io.github.ahmedamgod.souq;

import io.github.ahmedamgod.shared.Gate;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Keeps running while the app is closed and asks the server every few seconds for new
 * notifications of the signed-in shop / courier (alarm_poll with this phone's own key).
 * New orders ring at ALARM volume (works in silent mode) and pop up over the lock screen.
 */
public class AlarmService extends Service {
    static final String CH_SERVICE = "service", CH_ORDERS = "orders_alarm", CH_UPDATES = "updates";
    static final int ID_SERVICE = 1, ID_RING = 100;
    static final long POLL_MS = 10_000, RING_MAX_MS = 120_000;

    private static MediaPlayer player;
    private static Integer savedVolume;
    private static final Handler main = new Handler(Looper.getMainLooper());

    private volatile boolean running;
    private Thread loop;
    private PowerManager.WakeLock wake;

    static void start(Context c) {
        Intent i = new Intent(c, AlarmService.class);
        try {
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
        } catch (Exception ignored) { /* not allowed from background right now: next app start */ }
    }
    static void stop(Context c) { c.stopService(new Intent(c, AlarmService.class)); stopRinging(c); }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        channels(this);
        Notification n = new Notification.Builder(this, CH_SERVICE)
            .setSmallIcon(R.drawable.ic_stat)
            .setContentTitle("سوق المنطقة: استقبال الطلبات شغال")
            .setContentText("هيرن أول ما ييجي أوردر جديد، حتى والتطبيق مقفول")
            .setContentIntent(openApp(this, "#/merchant/orders", 1))
            .setOngoing(true)
            .build();
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(ID_SERVICE, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(ID_SERVICE, n);
        } catch (Exception e) { stopSelf(); return START_NOT_STICKY; }
        if (Gate.guard(this)) { stopForeground(true); return START_NOT_STICKY; } // stopped from gate.json (after startForeground: Android 8+ needs it first)
        if (!Store.alarmOn(this)) { stopSelf(); return START_NOT_STICKY; }
        if (wake == null) {
            wake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "souq:alarm");
            wake.setReferenceCounted(false);
            wake.acquire();
        }
        if (loop == null || !loop.isAlive()) {
            running = true;
            loop = new Thread(this::run, "souq-alarm");
            loop.start();
        }
        return START_STICKY;
    }

    @Override public void onDestroy() {
        running = false;
        if (loop != null) loop.interrupt();
        if (wake != null && wake.isHeld()) wake.release();
        super.onDestroy();
    }

    private void run() {
        long wait = POLL_MS;
        while (running) {
            try {
                if (!Store.alarmOn(this)) { stopSelf(); return; }
                poll();
                wait = POLL_MS;
            } catch (Exception e) {
                wait = Math.min(wait * 2, 60_000);   // offline: back off, keep trying
            }
            try { Thread.sleep(wait); } catch (InterruptedException e) { return; }
        }
    }

    private void poll() throws Exception {
        long last = Store.last(this);
        JSONObject body = new JSONObject();
        body.put("p_key", Store.key(this));
        body.put("p_after", last < 0 ? JSONObject.NULL : last);
        JSONObject r = new JSONObject(post(Store.SUPABASE + "/rest/v1/rpc/alarm_poll", body.toString()));
        if (!r.optBoolean("ok")) {           // key removed (signed out on another device / account deleted)
            Store.clearAlarm(this);
            stopSelf();
            return;
        }
        JSONArray items = r.optJSONArray("items");
        if (last >= 0 && items != null) {
            for (int k = 0; k < items.length(); k++) {
                JSONObject it = items.getJSONObject(k);
                if (it.optBoolean("urgent")) ring(this, it.optString("title"), it.optString("body"), it.optString("url"));
                else notifyQuiet(this, it.optLong("id"), it.optString("title"), it.optString("body"), it.optString("url"));
            }
        }
        Store.setLast(this, Math.max(last, r.optLong("last_id", last)));
    }

    static String post(String url, String json) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(10_000);
        c.setReadTimeout(15_000);
        c.setRequestMethod("POST");
        c.setDoOutput(true);
        c.setRequestProperty("Content-Type", "application/json");
        c.setRequestProperty("apikey", Store.API_KEY);
        try (OutputStream o = c.getOutputStream()) { o.write(json.getBytes(StandardCharsets.UTF_8)); }
        int code = c.getResponseCode();
        InputStream in = code < 400 ? c.getInputStream() : c.getErrorStream();
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while (in != null && (n = in.read(buf)) > 0) b.write(buf, 0, n);
        c.disconnect();
        if (code >= 400) throw new Exception("HTTP " + code);
        return b.toString("UTF-8");
    }

    // ---------------------------------------------------------------- notifications

    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel s = new NotificationChannel(CH_SERVICE, "تشغيل في الخلفية", NotificationManager.IMPORTANCE_MIN);
        s.setShowBadge(false);
        nm.createNotificationChannel(s);
        NotificationChannel o = new NotificationChannel(CH_ORDERS, "منبّه الأوردرات الجديدة", NotificationManager.IMPORTANCE_HIGH);
        o.setSound(null, null);            // the service plays the alarm itself (alarm volume)
        o.enableVibration(false);
        o.setBypassDnd(true);
        o.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(o);
        NotificationChannel u = new NotificationChannel(CH_UPDATES, "تحديثات الطلبات", NotificationManager.IMPORTANCE_HIGH);
        nm.createNotificationChannel(u);
    }

    static PendingIntent openApp(Context c, String url, int req) {
        Intent i = new Intent(c, MainActivity.class).putExtra("url", url)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void notifyQuiet(Context c, long id, String title, String body, String url) {
        channels(c);
        Notification n = new Notification.Builder(c, CH_UPDATES)
            .setSmallIcon(R.drawable.ic_stat).setContentTitle(title).setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setAutoCancel(true).setContentIntent(openApp(c, url, (int) (id % 100000) + 1000)).build();
        c.getSystemService(NotificationManager.class).notify((int) (id % 100000) + 1000, n);
    }

    /** loud: alarm sound on the alarm stream + vibration + full-screen pop-up */
    static void ring(Context c, String title, String body, String url) {
        if (MainActivity.visible) return;   // the open app rings by itself
        channels(c);
        Intent full = new Intent(c, AlarmActivity.class).putExtra("title", title).putExtra("body", body).putExtra("url", url)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent fullPi = PendingIntent.getActivity(c, 7, full, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent mute = PendingIntent.getBroadcast(c, 8, new Intent(c, AlarmActionReceiver.class), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(c, CH_ORDERS)
            .setSmallIcon(R.drawable.ic_stat).setContentTitle("🔔 " + title).setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setCategory(Notification.CATEGORY_ALARM).setPriority(Notification.PRIORITY_MAX)
            .setFullScreenIntent(fullPi, true)
            .setContentIntent(openApp(c, url, 9))
            .addAction(new Notification.Action.Builder(null, "افتح الطلبات", openApp(c, url, 10)).build())
            .addAction(new Notification.Action.Builder(null, "إسكات", mute).build())
            .setDeleteIntent(mute)
            .setOngoing(true).setAutoCancel(true).build();
        c.getSystemService(NotificationManager.class).notify(ID_RING, n);
        main.post(() -> startSound(c.getApplicationContext()));
    }

    private static void startSound(Context c) {
        main.removeCallbacksAndMessages(null);
        main.postDelayed(() -> stopRinging(c), RING_MAX_MS);
        if (player != null) return;            // already ringing (several orders): keep going
        try {
            AudioManager am = (AudioManager) c.getSystemService(AUDIO_SERVICE);
            int max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM);
            int cur = am.getStreamVolume(AudioManager.STREAM_ALARM);
            int want = Math.max(1, (int) Math.ceil(max * 0.85));
            if (cur < want) { savedVolume = cur; am.setStreamVolume(AudioManager.STREAM_ALARM, want, 0); }
        } catch (Exception ignored) { }
        try {
            Uri u = RingtoneManager.getActualDefaultRingtoneUri(c, RingtoneManager.TYPE_ALARM);
            if (u == null) u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            player.setDataSource(c, u);
            player.setLooping(true);
            player.prepare();
            player.start();
        } catch (Exception e) { player = null; }
        try {
            Vibrator v = (Vibrator) c.getSystemService(VIBRATOR_SERVICE);
            long[] pattern = {0, 900, 400, 900, 400, 1500, 800};
            if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createWaveform(pattern, 0),
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
            else v.vibrate(pattern, 0);
        } catch (Exception ignored) { }
    }

    static void stopRinging(Context c) {
        main.removeCallbacksAndMessages(null);
        if (player != null) { try { player.stop(); player.release(); } catch (Exception ignored) { } player = null; }
        try { ((Vibrator) c.getSystemService(VIBRATOR_SERVICE)).cancel(); } catch (Exception ignored) { }
        if (savedVolume != null) {
            try { ((AudioManager) c.getSystemService(AUDIO_SERVICE)).setStreamVolume(AudioManager.STREAM_ALARM, savedVolume, 0); } catch (Exception ignored) { }
            savedVolume = null;
        }
        c.getSystemService(NotificationManager.class).cancel(ID_RING);
        AlarmActivity.closeAll();
    }
}
