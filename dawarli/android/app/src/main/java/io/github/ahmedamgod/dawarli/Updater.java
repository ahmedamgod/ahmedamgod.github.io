package io.github.ahmedamgod.dawarli;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Checks the "dawarli-latest" GitHub release; a newer version opens the APK download in the browser. */
final class Updater {

    static final String BASE = "https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/dawarli-latest/";

    private Updater() { }

    static int myCode(Context c) {
        try { return (int) c.getPackageManager().getPackageInfo(c.getPackageName(), 0).getLongVersionCode(); } catch (Throwable t) { return 0; }
    }

    static String myName(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Throwable t) { return "?"; }
    }

    /** background thread. @return the newer version's json, or null */
    static JSONObject check(Context c) {
        try {
            HttpURLConnection h = (HttpURLConnection) new URL(BASE + "version.json").openConnection();
            h.setConnectTimeout(10_000); h.setReadTimeout(10_000); h.setInstanceFollowRedirects(true);
            try (InputStream in = h.getInputStream()) {
                ByteArrayOutputStream b = new ByteArrayOutputStream();
                byte[] buf = new byte[4096]; int n;
                while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
                JSONObject v = new JSONObject(b.toString("UTF-8"));
                return v.optInt("versionCode") > myCode(c) ? v : null;
            }
        } catch (Throwable t) {
            return null;
        }
    }

    static void offer(Activity a, JSONObject v) {
        String notes = v.optString("notes");
        new AlertDialog.Builder(a).setTitle("🔄 تحديث جديد")
                .setMessage("نسخة " + v.optString("versionName") + " نزلت." + (notes.isEmpty() ? "" : "\n\n" + notes)
                        + "\n\nدوس «تحديث» ← هيتحمّل الملف ← افتحه ← «Update».")
                .setPositiveButton("تحديث", (d, w) -> a.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(BASE + "Dawarli.apk"))))
                .setNegativeButton("بعدين", null).show();
    }
}
