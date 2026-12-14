package io.github.ahmedamgod.tawasol;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.webkit.MimeTypeMap;
import android.widget.Toast;

import java.io.File;
import java.util.Locale;

/**
 * Opens received files with the right app, and installs APKs. Telegram often labels files as the generic
 * "application/octet-stream", which no app accepts — so the type is worked out from the file name too.
 */
final class Opener {

    static final String APK = "application/vnd.android.package-archive";

    private Opener() { }

    static boolean isApk(String name) { return name != null && name.toLowerCase(Locale.US).endsWith(".apk"); }

    static String mime(File f, String given) {
        String name = f.getName().toLowerCase(Locale.US);
        if (name.endsWith(".apk")) return APK;
        if (given != null && !given.isEmpty() && !given.equals("application/octet-stream") && !given.equals("*/*")) return given;
        int dot = name.lastIndexOf('.');
        String t = dot >= 0 ? MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substring(dot + 1)) : null;
        return t != null ? t : "*/*";
    }

    /** Open with the matching app; if none, offer every app that can open files. Returns false if nothing could. */
    static boolean open(Context c, File f, String given) {
        String type = mime(f, given);
        Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(Uri.fromFile(f), type)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            c.startActivity(i);
            return true;
        } catch (Throwable t) {
            try {
                Intent any = new Intent(Intent.ACTION_VIEW).setDataAndType(Uri.fromFile(f), "*/*");
                c.startActivity(Intent.createChooser(any, "افتح الملف بـ...").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                return true;
            } catch (Throwable t2) {
                Toast.makeText(c, "مفيش برنامج يفتح الملف ده. اتحفظ في: " + f.getParent(), Toast.LENGTH_LONG).show();
                return false;
            }
        }
    }

    /** Show Android's install screen for an APK (the person taps «Install»). */
    static void install(Context c, File apk) {
        apk.setReadable(true, false);
        Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(Uri.fromFile(apk), APK)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        c.startActivity(i);
    }
}
