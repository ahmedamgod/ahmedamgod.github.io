package io.github.ahmedamgod.mishwari;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.Location;
import android.os.Build;

import com.google.android.gms.location.Geofence;
import com.google.android.gms.location.GeofencingClient;
import com.google.android.gms.location.GeofencingRequest;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.Priority;
import com.google.android.gms.tasks.CancellationTokenSource;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;

/**
 * GPS auto steps: two geofences (Google Play location, battery friendly), "home" and "site", saved by the page
 * («أنا في البيت/الموقع دلوقتي» → here(kind)). GeoReceiver gets the crossings:
 *   leave home (3 AM – 1 PM, nothing today yet) → 🚐 ركبت  (confirmed 10 min later, cancelled if you come back = went downstairs)
 *   enter site → 🏗️ دخلت الموقع now
 *   leave site → 🚪 طلعت  (confirmed 15 min later, cancelled if you come back in)
 *   enter home after leaving the site → 🏠 وصلت
 * Time = when you actually crossed. No photo (phone is in the pocket). Steps.add → the page imports it like the lock bar.
 * Prefs "geo": on, home/site = {lat,lng,r?} (r = radius drawn on the page's map, MishwariApp.geoSet), pend = {k,t}. Needs location "Allow all the time".
 */
final class Geo {
    static final float R_HOME = 150, R_SITE = 300;
    private Geo() { }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("geo", Context.MODE_PRIVATE); }

    static JSONObject state(Context c) {
        SharedPreferences p = prefs(c);
        try {
            return new JSONObject().put("on", p.getBoolean("on", false)).put("perm", perm(c))
                    .put("home", p.getString("home", "")).put("site", p.getString("site", ""))
                    .put("last", p.getString("last", "")).put("inHome", p.getInt("st_home", -1)).put("inSite", p.getInt("st_site", -1))
                    .put("watch", wantWatch(c));
        } catch (Exception e) { return new JSONObject(); }
    }

    /** ok | fine (no location yet) | bg (needs "Allow all the time"). */
    static String perm(Context c) {
        if (c.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) return "fine";
        if (Build.VERSION.SDK_INT >= 29 && c.checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION) != PackageManager.PERMISSION_GRANTED) return "bg";
        return "ok";
    }

    static void setOn(Context c, boolean on) { prefs(c).edit().putBoolean("on", on).apply(); register(c); }

    static PendingIntent fenceIntent(Context c) {
        Intent i = new Intent(c, GeoReceiver.class).setAction("geo.fence");
        int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
        return PendingIntent.getBroadcast(c, 70, i, fl);
    }

    /** (Re)arm the two fences: app open, boot, update, settings change. Geofences are wiped by a reboot. */
    @SuppressLint("MissingPermission")
    static void register(Context c0) {
        Context c = c0.getApplicationContext();
        GeofencingClient gc;
        try { gc = LocationServices.getGeofencingClient(c); } catch (Throwable t) { return; }
        SharedPreferences p = prefs(c);
        try { gc.removeGeofences(fenceIntent(c)); } catch (Throwable ignored) { }
        watch(c);
        if (!p.getBoolean("on", false) || !"ok".equals(perm(c))) return;
        List<Geofence> fs = new ArrayList<>();
        for (String k : new String[]{"home", "site"}) {
            try {
                JSONObject at = new JSONObject(p.getString(k, ""));
                fs.add(new Geofence.Builder().setRequestId(k)
                        .setCircularRegion(at.getDouble("lat"), at.getDouble("lng"), radius(k, at))
                        .setExpirationDuration(Geofence.NEVER_EXPIRE)
                        .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_ENTER | Geofence.GEOFENCE_TRANSITION_EXIT)
                        .setNotificationResponsiveness(60_000)
                        .build());
            } catch (Exception ignored) { }
        }
        if (fs.isEmpty()) return;
        GeofencingRequest req = new GeofencingRequest.Builder().setInitialTrigger(0).addGeofences(fs).build();
        try { gc.addGeofences(req, fenceIntent(c)); } catch (Throwable ignored) { }
    }

    /** The area's radius in meters: chosen on the page's map (r), else the default. */
    static float radius(String k, JSONObject at) {
        double r = at.optDouble("r", 0);
        if (r >= 30 && r <= 3000) return (float) r;
        return "home".equals(k) ? R_HOME : R_SITE;
    }

    /** Saved from the page's map: the point you put + the area you drew around it. */
    static void setPlace(Context c, String kind, double lat, double lng, double r) {
        try {
            String at = new JSONObject().put("lat", lat).put("lng", lng).put("r", Math.max(30, Math.min(3000, r))).put("map", 1).toString();
            prefs(c).edit().putString(kind, at).remove("st_" + kind).apply();
        } catch (Exception ignored) { }
        register(c);
    }

    /** GeoWatch should run: on, "all the time" location, at least one place saved. */
    static boolean wantWatch(Context c) {
        SharedPreferences p = prefs(c);
        return p.getBoolean("on", false) && "ok".equals(perm(c)) && (!p.getString("home", "").isEmpty() || !p.getString("site", "").isEmpty());
    }

    static void watch(Context c) {
        Intent i = new Intent(c, GeoWatch.class);
        if (wantWatch(c)) { try { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i); } catch (Throwable ignored) { } }
        else try { c.stopService(i); } catch (Throwable ignored) { }
    }

    /** A fix from GeoWatch: inside a place = closer than its radius, outside = farther than radius + margin (GPS jumps). */
    static void fix(Context c, Location l) {
        if (l == null) return;
        SharedPreferences p = prefs(c);
        float acc = l.hasAccuracy() ? l.getAccuracy() : 50;
        long t = l.getTime() > 0 && Math.abs(System.currentTimeMillis() - l.getTime()) < 600_000L ? l.getTime() : System.currentTimeMillis();
        try { p.edit().putString("last", new JSONObject().put("lat", l.getLatitude()).put("lng", l.getLongitude()).put("acc", Math.round(acc)).put("t", t).toString()).apply(); } catch (Exception ignored) { }
        // the alarm can be late on Xiaomi: a fix after the wait confirms it too
        JSONObject pd = pending(c);
        if (pd != null && pd.optLong("due") > 0 && System.currentTimeMillis() >= pd.optLong("due")) confirm(c);
        if (acc > 120) return; // too rough to decide
        for (String k : new String[]{"home", "site"}) {
            try {
                JSONObject at = new JSONObject(p.getString(k, ""));
                float[] d = new float[1];
                Location.distanceBetween(at.getDouble("lat"), at.getDouble("lng"), l.getLatitude(), l.getLongitude(), d);
                float r = radius(k, at);
                if (d[0] < r) at(c, k, true, t);
                else if (d[0] > r + Math.max(30, acc)) at(c, k, false, t);
            } catch (Exception ignored) { }
        }
    }

    /** Inside / outside a place, from GeoWatch or a geofence. Acts only when it changes (the first answer just sets it). */
    static synchronized void at(Context c, String fence, boolean inside, long t) {
        SharedPreferences p = prefs(c);
        int was = p.getInt("st_" + fence, -1), now = inside ? 1 : 0;
        if (was == now) return;
        p.edit().putInt("st_" + fence, now).apply();
        if (was == -1) return;
        crossed(c, fence, inside, t);
    }

    interface Done { void run(String json); }

    /** Save where you are now as home / site (the page's «أنا هنا دلوقتي» buttons). */
    @SuppressLint("MissingPermission")
    static void here(Context c0, String kind, Done done) {
        Context c = c0.getApplicationContext();
        if (c.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) { done.run("{\"err\":\"perm\"}"); return; }
        try {
            LocationServices.getFusedLocationProviderClient(c)
                    .getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, new CancellationTokenSource().getToken())
                    .addOnSuccessListener(l -> {
                        if (l == null) { done.run("{\"err\":\"nofix\"}"); return; }
                        try {
                            JSONObject o = new JSONObject().put("lat", l.getLatitude()).put("lng", l.getLongitude()).put("acc", l.getAccuracy());
                            try { double r0 = new JSONObject(prefs(c).getString(kind, "")).optDouble("r", 0); if (r0 > 0) o.put("r", r0); } catch (Exception ignored) { }
                            String at = o.toString();
                            prefs(c).edit().putString(kind, at).remove("st_" + kind).apply();
                            register(c);
                            done.run(new JSONObject().put("ok", kind).put("acc", Math.round(l.getAccuracy())).toString());
                        } catch (Exception e) { done.run("{\"err\":\"x\"}"); }
                    })
                    .addOnFailureListener(e -> done.run("{\"err\":\"nofix\"}"));
        } catch (Throwable t) { done.run("{\"err\":\"gms\"}"); }
    }

    // ---------- what a crossing means ----------

    /** The step a crossing can record now: ride when nothing was recorded today, "done" after 🏠. */
    static String next(Context c) {
        JSONObject st = Steps.state(c);
        if (!Steps.today().equals(st.optString("day"))) return "ride";
        return st.optBoolean("done") ? "done" : st.optString("next", "ride");
    }

    static void crossed(Context c, String fence, boolean enter, long t) {
        String nx = next(c);
        JSONObject pend = pending(c);
        String pk = pend == null ? "" : pend.optString("k");
        if ("home".equals(fence) && !enter) {
            int h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
            if ("ride".equals(nx) && h >= 3 && h < 13) setPending(c, "ride", t, 10);
        } else if ("home".equals(fence)) {
            if ("ride".equals(pk)) clearPending(c);                // came back in a few minutes: not leaving yet
            else if ("home".equals(nx)) record(c, "home", t);
            else if ("out".equals(pk)) { record(c, "out", pend.optLong("t")); record(c, "home", t); }
        } else if (enter) {
            if ("out".equals(pk)) clearPending(c);                 // stepped out of the site for a bit
            else if ("ride".equals(pk)) { record(c, "ride", pend.optLong("t")); record(c, "in", t); }
            else if ("in".equals(nx) || "ride".equals(nx)) record(c, "in", t);
        } else if ("out".equals(nx)) setPending(c, "out", t, 15);
    }

    static void record(Context c, String k, long t) {
        if (Steps.check(c, k) != null) return;
        Steps.add(c, k, t, null);
        clearPending(c);
        MainActivity.ping();
        int i = Steps.idx(k);
        notify(c, "📍 " + Steps.IC[i] + " " + Steps.LBL[i] + " " + Steps.hhmm(t), "اتسجل لوحده بالـ GPS — لو الوقت غلط عدّله من مشواري");
    }

    static JSONObject pending(Context c) {
        try { String s = prefs(c).getString("pend", ""); return s.isEmpty() ? null : new JSONObject(s); } catch (Exception e) { return null; }
    }

    static void setPending(Context c, String k, long t, int minutes) {
        try { prefs(c).edit().putString("pend", new JSONObject().put("k", k).put("t", t).put("due", System.currentTimeMillis() + minutes * 60_000L).toString()).apply(); } catch (Exception ignored) { }
        AlarmManager am = c.getSystemService(AlarmManager.class);
        am.set(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + minutes * 60_000L, confirmIntent(c));
    }

    static void clearPending(Context c) {
        prefs(c).edit().remove("pend").apply();
        try { c.getSystemService(AlarmManager.class).cancel(confirmIntent(c)); } catch (Throwable ignored) { }
    }

    static PendingIntent confirmIntent(Context c) {
        return PendingIntent.getBroadcast(c, 71, new Intent(c, GeoReceiver.class).setAction("geo.confirm"),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** The wait is over and you didn't come back: it counts. */
    static void confirm(Context c) {
        JSONObject p = pending(c);
        if (p != null) record(c, p.optString("k"), p.optLong("t"));
    }

    static void notify(Context c, String title, String text) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel("geo") == null) {
            NotificationChannel ch = new NotificationChannel("geo", "التسجيل التلقائي بالـ GPS", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setSound(null, null); nm.createNotificationChannel(ch);
        }
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, "geo") : new Notification.Builder(c);
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Notification n = b.setSmallIcon(R.drawable.n_icon).setContentTitle(title).setContentText(text).setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(c, 12, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build();
        try { nm.notify(80, n); } catch (Throwable ignored) { }
    }
}
