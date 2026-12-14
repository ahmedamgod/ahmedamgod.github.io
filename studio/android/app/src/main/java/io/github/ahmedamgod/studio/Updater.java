package io.github.ahmedamgod.studio;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Environment;
import android.os.StrictMode;

import org.json.JSONObject;

import java.io.File;

/** Self-update from the "studio-latest" GitHub release (version.json + Studio.apk). The person taps Install. */
final class Updater {

    private static final String BASE = "https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/studio-latest/";
    private static volatile boolean busy;
    private static boolean offered;

    private Updater() { }

    static int myCode(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionCode; } catch (Throwable t) { return 0; }
    }

    static String myName(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Throwable t) { return "?"; }
    }

    static File ready(Context c) {
        int v = MainActivity.prefs(c).getInt("updCode", 0);
        String p = MainActivity.prefs(c).getString("updFile", null);
        if (v <= myCode(c) || p == null) return null;
        File f = new File(p);
        return f.exists() && f.length() > 100_000 ? f : null;
    }

    static String check(Context c, boolean force) {
        if (busy) return "busy";
        if (!force && System.currentTimeMillis() - MainActivity.prefs(c).getLong("updChecked", 0) < 6 * 3600 * 1000L) return "skip";
        busy = true;
        try {
            Net.init(c);
            JSONObject v = new JSONObject(Net.getText(BASE + "version.json"));
            MainActivity.prefs(c).edit().putLong("updChecked", System.currentTimeMillis()).apply();
            int code = v.optInt("versionCode");
            if (code <= myCode(c)) return "latest";
            if (ready(c) != null && MainActivity.prefs(c).getInt("updCode", 0) == code) return "ready";
            File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Studio");
            dir.mkdirs();
            if (!dir.canWrite()) dir = c.getExternalFilesDir(null);
            if (dir == null) dir = c.getFilesDir();
            File apk = new File(dir, "Studio-" + v.optString("versionName", String.valueOf(code)) + ".apk");
            Net.download(BASE + "Studio.apk", apk);
            apk.setReadable(true, false);
            MainActivity.prefs(c).edit().putInt("updCode", code).putString("updFile", apk.getPath())
                    .putString("updName", v.optString("versionName")).putString("updNotes", v.optString("notes")).apply();
            Activity a = MainActivity.visible;
            if (a != null) a.runOnUiThread(() -> offer(a));
            return "ready";
        } catch (Throwable t) {
            return "error: " + t.getClass().getSimpleName();
        } finally {
            busy = false;
        }
    }

    static void offer(final Activity a) {
        if (offered || ready(a) == null) return;
        offered = true;
        String notes = MainActivity.prefs(a).getString("updNotes", "");
        new AlertDialog.Builder(a).setTitle("🔄 تحديث جديد")
                .setMessage("نسخة " + MainActivity.prefs(a).getString("updName", "") + " جاهزة." + (notes.isEmpty() ? "" : "\n\n" + notes)
                        + "\n\nدوس «تحديث» وبعدين «Install».")
                .setPositiveButton("تحديث", (d, w) -> install(a))
                .setNegativeButton("بعدين", null).show();
    }

    static void install(Context c) {
        File f = ready(c);
        if (f == null) return;
        if (android.os.Build.VERSION.SDK_INT >= 24) {
            // Newer Android can't install from a file:// link: let the browser download the APK.
            c.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(BASE + "Studio.apk")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return;
        }
        StrictMode.setVmPolicy(new StrictMode.VmPolicy.Builder().build());
        try {
            c.startActivity(new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(Uri.fromFile(f), "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION));
        } catch (Throwable t) {
            // Newer Android refuses file:// links: open the download page instead.
            c.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(BASE + "Studio.apk")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        }
    }
}
