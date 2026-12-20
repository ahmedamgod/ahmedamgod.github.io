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
            /** GPS auto steps (Geo.java). geoState → {on, perm: ok|fine|bg, home, site, last, inHome, inSite, watch}; geoHere(kind) answers window.mishwariGeo(json). */
            @JavascriptInterface public String geoState() { return Geo.state(MainActivity.this).toString(); }
            @JavascriptInterface public void geoOn(boolean on) { Geo.setOn(MainActivity.this, on); }
            @JavascriptInterface public void geoPerm() { runOnUiThread(() -> askGeo()); }
            /** 2.3+: the page's map — point + radius (meters). */
            @JavascriptInterface public void geoSet(String kind, double lat, double lng, double r) {
                Geo.setPlace(MainActivity.this, "site".equals(kind) ? "site" : "home", lat, lng, r);
            }
            /** 2.5+: «أماكني» — the whole places list from the page's map. */
            @JavascriptInterface public void geoPlaces(String json) { Geo.setPlaces(MainActivity.this, json); }
            @JavascriptInterface public void geoHere(String kind) {
                Geo.here(MainActivity.this, "site".equals(kind) ? "site" : "home", json -> runOnUiThread(() -> {
                    if (web != null) web.evaluateJavascript("window.mishwariGeo&&window.mishwariGeo(" + org.json.JSONObject.quote(json) + ")", null);
                }));
            }
            @JavascriptInterface public String updateLog() { return getSharedPreferences("upd", 0).getString("log", ""); }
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
            /** Money by voice (Voice.java): hold-to-talk in the page = voiceStart(kind) … voiceStop(). "perm" = asked for the mic. */
            @JavascriptInterface public String voiceStart(String kind) {
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                    runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 62));
                    return "perm";
                }
                Intent i = new Intent(MainActivity.this, VoiceService.class).setAction("voice." + kind).putExtra("kind", kind).putExtra("auto", false);
                if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
                return "ok";
            }
            @JavascriptInterface public void voiceStop() {
                Intent i = new Intent(MainActivity.this, VoiceService.class).setAction("stop");
                if (VoiceService.recKind != null) { if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i); }
            }
            @JavascriptInterface public boolean micOk() { return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED; }
            @JavascriptInterface public String takeMoney() { return Voice.list(MainActivity.this, "money_q").toString(); }
            @JavascriptInterface public void doneMoney(String timesJson) { Voice.done(MainActivity.this, timesJson); }
            @JavascriptInterface public String moneyPending() { return Voice.pendingInfo(MainActivity.this).toString(); }
            @JavascriptInterface public void moneyRetry() { Voice.kick(MainActivity.this); }
            @JavascriptInterface public String voiceData(String name) {
                try {
                    File f = new File(Voice.dir(MainActivity.this), new File(name).getName());
                    return "data:audio/aac;base64," + Base64.encodeToString(Files.readAllBytes(f.toPath()), Base64.NO_WRAP);
                } catch (Exception e) { return ""; }
            }
            /** The side bubble over other apps (Bubble.java): bubble(on) → on|off|perm, bubbleState() → on|off|perm. */
            @JavascriptInterface public String bubble(boolean on) { return Bubble.set(getApplicationContext(), on); }
            @JavascriptInterface public String bubbleState() { return Bubble.state(MainActivity.this); }
            /** The same bubble on the lock screen (LockFace). */
            @JavascriptInterface public String bubbleLock(boolean on) { return Bubble.setLock(getApplicationContext(), on); }
            @JavascriptInterface public boolean bubbleLockOn() { return Bubble.lockWanted(MainActivity.this); }
            @JavascriptInterface public void xiaomiPerms() { Bubble.xiaomiPerms(getApplicationContext()); }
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
        if ((code == 63 || code == 64) && web != null) {
            Geo.register(this);
            if (code == 63 && "bg".equals(Geo.perm(this))) { askGeo(); return; }
            web.evaluateJavascript("window.mishwariGeo&&window.mishwariGeo('{\"perm\":1}')", null);
        }
        if (code == 62 && web != null) web.evaluateJavascript("window.mishwariMic&&window.mishwariMic()", null);
    }

    /** The page that's open now, so background work (StepService / Voice) can tell it to import. */
    private static java.lang.ref.WeakReference<MainActivity> live = new java.lang.ref.WeakReference<>(null);
    static void ping() {
        MainActivity a = live.get();
        if (a != null && a.web != null) a.runOnUiThread(() -> a.web.evaluateJavascript("window.mishwariImport&&window.mishwariImport()", null));
    }

    @Override protected void onResume() {
        super.onResume();
        live = new java.lang.ref.WeakReference<>(this);
        Voice.kick(this);
        LockBar.refresh(this);
        Bubble.sync(this); // back from "Display over other apps": show it
        Geo.register(this);
        // steps pressed on the lock screen while the app was open in the background: let the page pick them up
        if (web != null) web.evaluateJavascript("window.mishwariImport&&window.mishwariImport();window.mishwariBubble&&window.mishwariBubble()", null);
    }

    /** Location for the GPS steps: first "while using", then (Android 11+: a settings screen) "Allow all the time". */
    void askGeo() {
        String p = Geo.perm(this);
        if ("fine".equals(p)) requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 63);
        else if ("bg".equals(p)) requestPermissions(new String[]{Manifest.permission.ACCESS_BACKGROUND_LOCATION}, 64);
    }

    /** Left the app: a quietly downloaded update installs now (Updater, Android 12+). */
    @Override protected void onStop() {
        super.onStop();
        if (!isChangingConfigurations()) Updater.installReady(this);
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
