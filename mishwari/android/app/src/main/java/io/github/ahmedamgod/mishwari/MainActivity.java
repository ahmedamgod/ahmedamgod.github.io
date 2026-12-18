package io.github.ahmedamgod.mishwari;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.JavascriptInterface;

import java.io.File;
import java.nio.file.Files;

import io.github.ahmedamgod.shared.WebShell;

/**
 * The whole app: the shared WebShell (/shared/android/web) showing the live website. Gate id "mishwari" in gate.json.
 * Lock screen: LockBar (ongoing notification with 4 round buttons) + widget → StepService records in the background;
 * the page imports those steps with MishwariApp.takeQueue() / photoData() / doneQueue().
 * window.MishwariApp: version() + checkUpdate() (Updater: in-app update from the mishwari-latest release, auto every 6 h).
 * Plus window.MishwariWidget.state(json): the page tells the home-screen widget (StepsWidget) what's done / next.
 * Widget and shortcuts open the app with the "url" extra ".../mishwari/?do=<step>" (WebShell loads it).
 */
public class MainActivity extends WebShell {
    @Override protected String startUrl() { return "https://ahmedamgod.github.io/mishwari/"; }
    @Override protected String gateId() { return "mishwari"; }
    @Override protected String backgroundColor() { return "#0F1420"; }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface public void state(String json) { StepsWidget.save(getApplicationContext(), json); }
        }, "MishwariWidget");
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface public String version() { return Updater.myName(MainActivity.this); }
            @JavascriptInterface public void checkUpdate() { runOnUiThread(() -> Updater.check(MainActivity.this, true)); }
            /** Asks the launcher to put the 4-button widget on the home screen. false = launcher can't (add it by hand). */
            @JavascriptInterface public boolean pinWidget() {
                if (Build.VERSION.SDK_INT < 26) return false;
                try {
                    AppWidgetManager m = getSystemService(AppWidgetManager.class);
                    return m.isRequestPinAppWidgetSupported() && m.requestPinAppWidget(new ComponentName(MainActivity.this, StepsWidget.class), null, null);
                } catch (Exception e) { return false; }
            }
            /** Steps recorded from the lock screen / widget, waiting for the page (Steps.java). */
            @JavascriptInterface public String takeQueue() { return Steps.queue(MainActivity.this); }
            @JavascriptInterface public String photoData(String name) {
                try {
                    File f = new File(Steps.dir(MainActivity.this), new File(name).getName());
                    return "data:image/jpeg;base64," + Base64.encodeToString(Files.readAllBytes(f.toPath()), Base64.NO_WRAP);
                } catch (Exception e) { return ""; }
            }
            @JavascriptInterface public void doneQueue(String timesJson) { Steps.done(MainActivity.this, timesJson); }
            /** One step (ride|in|out|home) as its own home-screen icon. */
            @JavascriptInterface public boolean pinShortcut(String k) { return pin(k); }
        }, "MishwariApp");
        web.postDelayed(() -> { if (!isFinishing()) Updater.check(this, false); }, 3000);
        // the lock-screen bar is a notification: Android 13+ asks once
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 61);
        LockBar.refresh(this);
    }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        super.onRequestPermissionsResult(code, p, r);
        if (code == 61) LockBar.refresh(this);
    }

    @Override protected void onResume() {
        super.onResume();
        LockBar.refresh(this);
        // steps pressed on the lock screen while the app was open in the background: let the page pick them up
        if (web != null) web.evaluateJavascript("window.mishwariImport&&window.mishwariImport()", null);
    }

    static final String[][] STEPS = {{"ride", "ركبت", "ركبت العربية"}, {"in", "الموقع", "دخلت الموقع"}, {"out", "طلعت", "طلعت من الموقع"}, {"home", "البيت", "وصلت البيت"}};

    private boolean pin(String k) {
        if (Build.VERSION.SDK_INT < 26) return false;
        for (String[] st : STEPS) {
            if (!st[0].equals(k)) continue;
            try {
                ShortcutManager sm = getSystemService(ShortcutManager.class);
                if (!sm.isRequestPinShortcutSupported()) return false;
                int icon = getResources().getIdentifier("sc_" + k, "drawable", getPackageName());
                ShortcutInfo si = new ShortcutInfo.Builder(this, "pin_" + k).setShortLabel(st[1]).setLongLabel(st[2])
                        .setIcon(Icon.createWithResource(this, icon))
                        .setIntent(new Intent(this, MainActivity.class).setAction(Intent.ACTION_VIEW)
                                .putExtra("url", "https://ahmedamgod.github.io/mishwari/?do=" + k)
                                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP))
                        .build();
                return sm.requestPinShortcut(si, null);
            } catch (Exception e) { return false; }
        }
        return false;
    }
}
