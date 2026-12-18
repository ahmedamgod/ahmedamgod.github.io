package io.github.ahmedamgod.mishwari;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Update from inside the app: reads version.json of the "mishwari-latest" release (CI uploads it next to the APK);
 * a newer versionCode → «تحديث» downloads Mishwari.apk straight into a PackageInstaller session and the phone shows
 * its own "Update" screen (UpdateDone receives the result). Needs "Install unknown apps" allowed for مشواري once.
 * Silent updates: once مشواري installed itself (it's the phone's "installer" of itself, Android 12+), the auto check downloads
 * the new APK quietly to filesDir/upd.apk and installs it with USER_ACTION_NOT_REQUIRED when you leave the app (MainActivity.onStop),
 * so no screen and no button. If Android still wants a tap, the next open shows the normal «تحديث» dialog.
 */
final class Updater {
    static final String BASE = "https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/mishwari-latest/";
    private static boolean running;

    private Updater() { }

    static int myCode(Context c) {
        try { return (int) c.getPackageManager().getPackageInfo(c.getPackageName(), 0).getLongVersionCode(); } catch (Throwable t) { return 0; }
    }

    static String myName(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Throwable t) { return "?"; }
    }

    /** Auto check (at most every 6 hours) or the «دوّر على تحديث» button (manual = says "you're up to date"). */
    static void check(Activity a, boolean manual) {
        if (!manual) {
            long last = a.getSharedPreferences("upd", 0).getLong("last", 0);
            if (System.currentTimeMillis() - last < 3600_000L) return;
            a.getSharedPreferences("upd", 0).edit().putLong("last", System.currentTimeMillis()).apply();
        }
        if (manual) toast(a, "بدوّر على تحديث…");
        new Thread(() -> {
            JSONObject v = null; boolean err = false;
            try {
                JSONObject j = new JSONObject(new String(get(BASE + "version.json"), "UTF-8"));
                if (j.optInt("versionCode") > myCode(a)) v = j;
            } catch (Throwable t) { err = true; }
            JSONObject fv = v; boolean fe = err;
            a.runOnUiThread(() -> {
                if (a.isFinishing()) return;
                if (fv != null && !manual && canSilent(a)) download(a, fv.optInt("versionCode"));
                else if (fv != null) offer(a, fv);
                else if (manual) toast(a, fe ? "مفيش نت، جرّب تاني" : "عندك آخر نسخة ✅ (" + myName(a) + ")");
            });
        }).start();
    }

    /** Android 12+, allowed to install, we installed ourselves last time, and silent didn't fail before for this version. */
    static boolean canSilent(Context c) {
        if (Build.VERSION.SDK_INT < 31 || !c.getPackageManager().canRequestPackageInstalls()) return false;
        try {
            String by = c.getPackageManager().getInstallSourceInfo(c.getPackageName()).getInstallingPackageName();
            int failed = c.getSharedPreferences("upd", 0).getInt("silentFail", 0); // a version silent couldn't install
            return c.getPackageName().equals(by) && (failed == 0 || failed <= myCode(c));
        } catch (Throwable t) { return false; }
    }

    static java.io.File file(Context c) { return new java.io.File(c.getFilesDir(), "upd.apk"); }

    /** Quietly fetch the new APK; it gets installed when the app goes to the background. */
    static void download(Context c0, int code) {
        Context c = c0.getApplicationContext();
        if (running || c.getSharedPreferences("upd", 0).getInt("ready", 0) == code && file(c).length() > 0) return;
        running = true;
        new Thread(() -> {
            java.io.File tmp = new java.io.File(c.getFilesDir(), "upd.part");
            try {
                HttpURLConnection h = open(BASE + "Mishwari.apk");
                try (InputStream in = h.getInputStream(); OutputStream out = new java.io.FileOutputStream(tmp)) {
                    byte[] buf = new byte[65536]; int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                }
                if (tmp.renameTo(file(c))) c.getSharedPreferences("upd", 0).edit().putInt("ready", code).apply();
            } catch (Throwable t) { tmp.delete(); } finally { running = false; }
        }).start();
    }

    /** Leaving the app: install the downloaded update with no screen (the app restarts on its own next time). */
    static void installReady(Context c0) {
        Context c = c0.getApplicationContext();
        int code = c.getSharedPreferences("upd", 0).getInt("ready", 0);
        java.io.File f = file(c);
        if (code <= myCode(c)) { if (f.exists()) f.delete(); return; }
        if (running || !f.exists() || !canSilent(c) || VoiceService.recKind != null) return;
        running = true;
        new Thread(() -> {
            PackageInstaller.Session s = null;
            try {
                PackageInstaller pi = c.getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                p.setAppPackageName(c.getPackageName());
                p.setSize(f.length());
                p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
                s = pi.openSession(pi.createSession(p));
                try (InputStream in = new java.io.FileInputStream(f); OutputStream out = s.openWrite("Mishwari.apk", 0, f.length())) {
                    byte[] buf = new byte[65536]; int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    s.fsync(out);
                }
                Intent done = new Intent(c, UpdateDone.class).putExtra("silent", code);
                s.commit(PendingIntent.getBroadcast(c, 8, done, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE).getIntentSender());
                s.close();
            } catch (Throwable t) {
                if (s != null) try { s.abandon(); } catch (Throwable ignored) { }
            } finally { running = false; }
        }).start();
    }

    static void offer(Activity a, JSONObject v) {
        String notes = v.optString("notes");
        new AlertDialog.Builder(a).setTitle("🔄 تحديث جديد لمشواري")
                .setMessage("نسخة " + v.optString("versionName") + " نزلت (اللي عندك " + myName(a) + ")."
                        + (notes.isEmpty() ? "" : "\n\n" + notes) + "\n\nبياناتك وصورك مش هتتمسح.")
                .setPositiveButton("تحديث", (d, w) -> start(a))
                .setNegativeButton("بعدين", null).show();
    }

    static void start(Activity a) {
        if (running) return;
        if (Build.VERSION.SDK_INT >= 26 && !a.getPackageManager().canRequestPackageInstalls()) {
            new AlertDialog.Builder(a).setTitle("محتاج إذن مرة واحدة")
                    .setMessage("هفتحلك الإعدادات: فعّل «Allow from this source» لمشواري، وارجع دوس «تحديث» تاني.")
                    .setPositiveButton("افتح الإعدادات", (d, w) -> {
                        try { a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.getPackageName()))); }
                        catch (Exception e) { a.startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS)); }
                    })
                    .setNegativeButton("إلغاء", null).show();
            return;
        }
        LinearLayout box = new LinearLayout(a); box.setOrientation(LinearLayout.VERTICAL);
        int pad = (int) (20 * a.getResources().getDisplayMetrics().density); box.setPadding(pad, pad, pad, pad / 2);
        TextView tv = new TextView(a); tv.setText("بيتحمّل… 0%"); tv.setGravity(Gravity.CENTER); tv.setTextSize(16);
        ProgressBar pb = new ProgressBar(a, null, android.R.attr.progressBarStyleHorizontal); pb.setMax(100);
        box.addView(tv); box.addView(pb);
        AlertDialog dlg = new AlertDialog.Builder(a).setTitle("🔄 تحديث مشواري").setView(box).setCancelable(false).show();
        running = true;
        boolean quiet = canSilent(a); // ask Android for no "Update" screen only when that can work; else the normal screen
        new Thread(() -> {
            PackageInstaller.Session s = null;
            try {
                HttpURLConnection h = open(BASE + "Mishwari.apk");
                long total = h.getContentLengthLong();
                PackageInstaller pi = a.getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                p.setAppPackageName(a.getPackageName());
                if (total > 0) p.setSize(total);
                if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(quiet ? PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED
                        : PackageInstaller.SessionParams.USER_ACTION_REQUIRED);
                s = pi.openSession(pi.createSession(p));
                try (InputStream in = h.getInputStream(); OutputStream out = s.openWrite("Mishwari.apk", 0, total > 0 ? total : -1)) {
                    byte[] buf = new byte[65536]; long done = 0; int n, lastPct = -1;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n); done += n;
                        int pct = total > 0 ? (int) (done * 100 / total) : 0;
                        if (pct != lastPct) { lastPct = pct; a.runOnUiThread(() -> { pb.setProgress(pct); tv.setText("بيتحمّل… " + pct + "%"); }); }
                    }
                    s.fsync(out);
                }
                a.getSharedPreferences("upd", 0).edit().putBoolean("reopen", true).apply(); // Boot opens the app again after the update
                Intent done = new Intent(a, UpdateDone.class).putExtra("quiet", quiet);
                int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                s.commit(PendingIntent.getBroadcast(a, 7, done, fl).getIntentSender());
                s.close();
                a.runOnUiThread(() -> { try { dlg.dismiss(); } catch (Exception ignored) { } toast(a, quiet ? "بيتركّب… مشواري هيقفل ويفتح تاني لوحده بالنسخة الجديدة" : "دوس «Update» في الشاشة اللي هتظهر"); });
            } catch (Throwable t) {
                if (s != null) try { s.abandon(); } catch (Throwable ignored) { }
                a.runOnUiThread(() -> { try { dlg.dismiss(); } catch (Exception ignored) { } toast(a, "التحميل وقف، اتأكد من النت وجرّب تاني"); });
            } finally { running = false; }
        }).start();
    }

    private static HttpURLConnection open(String url) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setConnectTimeout(15_000); h.setReadTimeout(30_000); h.setInstanceFollowRedirects(true);
        h.setRequestProperty("Cache-Control", "no-cache");
        if (h.getResponseCode() >= 400) throw new Exception("HTTP " + h.getResponseCode());
        return h;
    }

    private static byte[] get(String url) throws Exception {
        HttpURLConnection h = open(url);
        try (InputStream in = h.getInputStream()) {
            ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] buf = new byte[4096]; int n;
            while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
            return b.toByteArray();
        }
    }

    /** What happened last time (for the page's update card). */
    static void log(Context c, String m) {
        c.getSharedPreferences("upd", 0).edit().putString("log", new java.text.SimpleDateFormat("d/M HH:mm", java.util.Locale.US).format(new java.util.Date()) + " — " + m).apply();
    }

    static void toast(Context c, String m) { Toast.makeText(c, m, Toast.LENGTH_LONG).show(); }
}
