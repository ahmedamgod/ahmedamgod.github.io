package io.github.ahmedamgod.le3bna;

import io.github.ahmedamgod.shared.Gate;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import android.os.SystemClock;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;

import javax.net.ssl.HttpsURLConnection;

/**
 * Keeps the room's ntfy stream open: passes every message to the open game screen, and when the app is closed
 * shows a notification for game invites and "your turn". Restarted by an alarm / boot / network change.
 */
public class GameService extends Service {

    static final String NTFY = "https://ntfy.sh/";
    private static volatile Thread thread;
    private static volatile String streaming;
    private static volatile HttpsURLConnection con;

    static void start(Context c) {
        try {
            Intent i = new Intent(c, GameService.class);
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
        } catch (Throwable ignored) { }
    }

    static void restart(Context c) {
        streaming = null;
        try { if (con != null) con.disconnect(); } catch (Throwable ignored) { }
        start(c);
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            nm.createNotificationChannel(new NotificationChannel("bg", "شغال في الخلفية", NotificationManager.IMPORTANCE_MIN));
            Notification n = new Notification.Builder(this, "bg").setSmallIcon(R.drawable.ic_launcher)
                    .setContentTitle("🎮 لعبنا").setContentText("مستني دعوات اللعب").build();
            try {
                if (Build.VERSION.SDK_INT >= 34) startForeground(7, n, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
                else startForeground(7, n);
            } catch (Throwable ignored) { }
        }
        if (Gate.guard(this)) { stopForeground(true); return START_NOT_STICKY; } // stopped from gate.json (after startForeground: Android 8+ needs it first)
        if (MainActivity.prefs(this).getString("room", null) == null) { stopSelf(); return START_NOT_STICKY; }
        Net.init(this);
        scheduleAlarm();
        if (thread == null || !thread.isAlive()) {
            thread = new Thread(this::loop, "room");
            thread.start();
        }
        return START_STICKY;
    }

    private void scheduleAlarm() {
        AlarmManager am = (AlarmManager) getSystemService(ALARM_SERVICE);
        PendingIntent pi = PendingIntent.getService(this, 1, new Intent(this, GameService.class),
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        long every = 10 * 60 * 1000L;
        am.setInexactRepeating(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + every, every, pi);
    }

    private void loop() {
        int backoff = 2;
        while (true) {
            String room = MainActivity.prefs(this).getString("room", null);
            if (room == null) return;
            streaming = room;
            String since = MainActivity.prefs(this).getString("svcSince_" + room, "");
            try {
                con = Net.openGet(NTFY + "le3bna_" + room + "/json?since=" + (since.isEmpty() ? "1m" : since), 75000);
                BufferedReader r = new BufferedReader(new InputStreamReader(con.getInputStream(), "UTF-8"));
                MainActivity a = MainActivity.visible;
                if (a != null) a.status(true);
                backoff = 2;
                String line;
                while (room.equals(streaming) && (line = r.readLine()) != null) {
                    JSONObject o = new JSONObject(line);
                    if (!"message".equals(o.optString("event"))) continue;
                    String id = o.optString("id"), msg = o.optString("message");
                    MainActivity.prefs(this).edit().putString("svcSince_" + room, id).apply();
                    a = MainActivity.visible;
                    if (a != null) a.deliver(id, msg); else maybeNotify(msg);
                }
            } catch (Throwable t) {
                MainActivity a = MainActivity.visible;
                if (a != null) a.status(false);
                try { Thread.sleep(backoff * 1000L); } catch (InterruptedException ignored) { }
                backoff = Math.min(backoff * 2, 60);
            } finally {
                try { if (con != null) con.disconnect(); } catch (Throwable ignored) { }
            }
        }
    }

    private void maybeNotify(String raw) {
        try {
            JSONObject m = new JSONObject(raw);
            if (m.optString("from").equals(MainActivity.prefs(this).getString("me", ""))) return;
            if (System.currentTimeMillis() - m.optLong("ts") > 15 * 60 * 1000L) return;
            String t = m.optString("t"), who = m.optString("nm", "صاحبك"), title, text;
            if ("inv".equals(t)) { title = "🎮 " + who + " عايز يلعب معاك"; text = m.optString("gn") + " — دوس عشان تلعب"; }
            else if ("mv".equals(t)) { title = "🎮 دورك!"; text = "في " + m.optString("gn"); }
            else if ("ch".equals(t)) { title = "💬 " + who; text = m.optString("tx"); }
            else return;
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= 26) {
                nm.createNotificationChannel(new NotificationChannel("play", "دعوات اللعب", NotificationManager.IMPORTANCE_HIGH));
            }
            PendingIntent pi = PendingIntent.getActivity(this, 0,
                    new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                    PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
            Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, "play") : new Notification.Builder(this);
            b.setSmallIcon(R.drawable.ic_launcher).setContentTitle(title).setContentText(text)
                    .setContentIntent(pi).setAutoCancel(true)
                    .setDefaults(Notification.DEFAULT_ALL).setPriority(Notification.PRIORITY_HIGH);
            nm.notify("inv".equals(t) ? 3 : "ch".equals(t) ? 5 : 4, b.build());
        } catch (Throwable ignored) { }
    }
}
