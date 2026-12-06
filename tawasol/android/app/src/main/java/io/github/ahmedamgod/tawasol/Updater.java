package io.github.ahmedamgod.tawasol;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;

import org.json.JSONObject;

import java.io.File;

/**
 * Self-update: CI publishes version.json next to Tawasol.apk in the "tawasol-latest" release. We compare its
 * versionCode with ours, download the new APK in the background, then offer the install screen (Android
 * always asks the person to tap "Install"; an app can't install itself silently without root).
 */
final class Updater {

    private static final String BASE = "https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/tawasol-latest/";
    private static final long EVERY = 6 * 3600 * 1000L;
    private static volatile boolean busy;

    private Updater() { }

    static int myCode(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionCode; } catch (Throwable t) { return 0; }
    }

    static String myName(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Throwable t) { return "?"; }
    }

    /** A downloaded APK newer than us, or null. */
    static File ready(Context c) {
        int v = Store.prefs(c).getInt("updCode", 0);
        String p = Store.prefs(c).getString("updFile", null);
        if (v <= myCode(c) || p == null) return null;
        File f = new File(p);
        return f.exists() && f.length() > 100_000 ? f : null;
    }

    static String readyName(Context c) { return Store.prefs(c).getString("updName", ""); }
    static String readyNotes(Context c) { return Store.prefs(c).getString("updNotes", ""); }

    /** Check now if forced, else at most every 6 hours. Blocking: call from a background thread. */
    static String check(Context c, boolean force) {
        if (busy) return "busy";
        long last = Store.prefs(c).getLong("updChecked", 0);
        if (!force && System.currentTimeMillis() - last < EVERY) return "skip";
        busy = true;
        try {
            Net.init(c);
            JSONObject v = new JSONObject(Net.getText(BASE + "version.json"));
            Store.prefs(c).edit().putLong("updChecked", System.currentTimeMillis()).apply();
            int code = v.optInt("versionCode");
            if (code <= myCode(c)) return "latest";
            if (ready(c) != null && Store.prefs(c).getInt("updCode", 0) == code) { notifyReady(c); return "ready"; }
            File old = ready(c);
            if (old != null) old.delete();
            File dir = Store.mediaDir(c);
            File apk = new File(dir, "Tawasol-" + v.optString("versionName", String.valueOf(code)) + ".apk");
            Net.download(BASE + "Tawasol.apk", apk);
            apk.setReadable(true, false);
            Store.prefs(c).edit().putInt("updCode", code).putString("updFile", apk.getPath())
                    .putString("updName", v.optString("versionName")).putString("updNotes", v.optString("notes")).apply();
            notifyReady(c);
            Store.changed();
            return "ready";
        } catch (Throwable t) {
            return "error: " + ChatService.why(t);
        } finally {
            busy = false;
        }
    }

    static void install(Context c) {
        File f = ready(c);
        if (f == null) return;
        Intent i = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(Uri.fromFile(f), "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        c.startActivity(i);
    }

    private static void notifyReady(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel("upd", "التحديثات", NotificationManager.IMPORTANCE_DEFAULT));
        }
        PendingIntent pi = PendingIntent.getActivity(c, 2,
                new Intent(c, MainActivity.class).putExtra("install", true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, "upd") : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_launcher)
         .setContentTitle("🔄 تحديث جديد لـ«تواصل» جاهز")
         .setContentText("دوس هنا وبعدين «تثبيت»")
         .setContentIntent(pi)
         .setAutoCancel(true);
        nm.notify(2, b.build());
    }
}
