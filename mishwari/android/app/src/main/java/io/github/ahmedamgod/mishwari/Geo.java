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

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;

/**
 * GPS auto steps. «أماكني»: any number of places the page puts on one map (MishwariApp.geoPlaces), each
 * {id, name, ic, lat, lng, r (m), enter: step|"", exit: step|""} = what arriving / leaving there records.
 * Old setups (home / site only) become two places: home {enter home, exit ride}, site {enter in, exit out}.
 * Leaving records after a wait (ride 10 min, out 15, else 5) and is cancelled if you come back in; arriving records now
 * (and first records a step still waiting from another place). Leaving → ride only 3 AM – 1 PM.
 * Seen by GeoWatch (own location updates) and geofences, both through at() = only changes count.
 * Time = when you actually crossed. No photo. Steps.add → the page imports it like the lock bar.
 * Prefs "geo": on, places, st_<id> (1 in / 0 out), pend {k,t,due,pid}, last {lat,lng,acc,t}. Needs location "Allow all the time".
 */
final class Geo {
    static final float R_HOME = 150, R_SITE = 300;
    private Geo() { }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("geo", Context.MODE_PRIVATE); }

    /** All places (migrates the old home / site once). */
    static synchronized JSONArray places(Context c) {
        SharedPreferences p = prefs(c);
        String s = p.getString("places", null);
        if (s != null) { try { return new JSONArray(s); } catch (Exception e) { return new JSONArray(); } }
        JSONArray a = new JSONArray();
        for (String k : new String[]{"home", "site"}) {
            try {
                JSONObject at = new JSONObject(p.getString(k, ""));
                a.put(def(k).put("lat", at.getDouble("lat")).put("lng", at.getDouble("lng")).put("r", radius(k, at)));
            } catch (Exception ignored) { }
        }
        p.edit().putString("places", a.toString()).apply();
        return a;
    }

    static JSONObject def(String k) throws Exception {
        boolean home = "home".equals(k);
        return new JSONObject().put("id", k).put("name", home ? "البيت" : "الموقع").put("ic", home ? "🏠" : "🏗️")
                .put("enter", home ? "home" : "in").put("exit", home ? "ride" : "out");
    }

    static JSONObject place(Context c, String id) {
        JSONArray a = places(c);
        for (int i = 0; i < a.length(); i++) { JSONObject o = a.optJSONObject(i); if (o != null && id.equals(o.optString("id"))) return o; }
        return null;
    }

    /** From the page's map: the whole list. Places that moved or are new start fresh (their in/out state is re-learnt). */
    static synchronized void setPlaces(Context c, String json) {
        try {
            JSONArray a = new JSONArray(json), old = places(c);
            SharedPreferences.Editor e = prefs(c).edit().putString("places", a.toString());
            for (int i = 0; i < a.length(); i++) {
                JSONObject n = a.getJSONObject(i), o = null;
                for (int j = 0; j < old.length(); j++) if (n.optString("id").equals(old.getJSONObject(j).optString("id"))) o = old.getJSONObject(j);
                if (o == null || o.optDouble("lat") != n.optDouble("lat") || o.optDouble("lng") != n.optDouble("lng") || o.optDouble("r") != n.optDouble("r"))
                    e.remove("st_" + n.optString("id"));
            }
            e.apply();
        } catch (Exception ignored) { }
        register(c);
    }

    /** Old bridge (2.3 page): home / site point + radius. */
    static synchronized void setPlace(Context c, String kind, double lat, double lng, double r) {
        try {
            JSONArray a = places(c); JSONObject o = place(c, kind);
            if (o == null) { o = def(kind); a.put(o); }
            else for (int i = 0; i < a.length(); i++) if (kind.equals(a.getJSONObject(i).optString("id"))) o = a.getJSONObject(i);
            o.put("lat", lat).put("lng", lng).put("r", Math.max(30, Math.min(3000, r)));
            prefs(c).edit().putString("places", a.toString()).remove("st_" + kind).apply();
        } catch (Exception ignored) { }
        register(c);
    }

    static JSONObject state(Context c) {
        SharedPreferences p = prefs(c);
        try {
            JSONArray a = places(c);
            JSONObject st = new JSONObject();
            String home = "", site = "";
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i); String id = o.optString("id");
                st.put(id, p.getInt("st_" + id, -1));
                if ("home".equals(id)) home = o.toString();
                if ("site".equals(id)) site = o.toString();
            }
            return new JSONObject().put("on", p.getBoolean("on", false)).put("perm", perm(c))
                    .put("places", a.toString()).put("st", st).put("home", home).put("site", site)
                    .put("inHome", st.optInt("home", -1)).put("inSite", st.optInt("site", -1))
                    .put("last", p.getString("last", "")).put("watch", wantWatch(c)).put("v", 2).put("pend", p.getString("pend", ""));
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

    /** (Re)arm the fences + GeoWatch: app open, boot, update, settings change. Geofences are wiped by a reboot. */
    @SuppressLint("MissingPermission")
    static void register(Context c0) {
        Context c = c0.getApplicationContext();
        watch(c);
        GeofencingClient gc;
        try { gc = LocationServices.getGeofencingClient(c); } catch (Throwable t) { return; }
        try { gc.removeGeofences(fenceIntent(c)); } catch (Throwable ignored) { }
        if (!prefs(c).getBoolean("on", false) || !"ok".equals(perm(c))) return;
        List<Geofence> fs = new ArrayList<>();
        JSONArray a = places(c);
        for (int i = 0; i < a.length() && fs.size() < 90; i++) {
            try {
                JSONObject at = a.getJSONObject(i);
                fs.add(new Geofence.Builder().setRequestId(at.getString("id"))
                        .setCircularRegion(at.getDouble("lat"), at.getDouble("lng"), radius(at.getString("id"), at))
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

    /** The place's radius in meters (r), else the old default. */
    static float radius(String k, JSONObject at) {
        double r = at.optDouble("r", 0);
        if (r >= 30 && r <= 3000) return (float) r;
        return "site".equals(k) ? R_SITE : R_HOME;
    }

    /** GeoWatch should run: on, "all the time" location, at least one place. */
    static boolean wantWatch(Context c) {
        return prefs(c).getBoolean("on", false) && "ok".equals(perm(c)) && places(c).length() > 0;
    }

    static void watch(Context c) {
        Intent i = new Intent(c, GeoWatch.class);
        if (wantWatch(c)) { try { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i); } catch (Throwable ignored) { } }
        else try { c.stopService(i); } catch (Throwable ignored) { }
    }

    /** A fix from GeoWatch: inside = closer than the radius, outside = farther than radius + margin (GPS jumps). */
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
        JSONArray a = places(c);
        for (int i = 0; i < a.length(); i++) {
            try {
                JSONObject at = a.getJSONObject(i); String id = at.getString("id");
                float[] d = new float[1];
                Location.distanceBetween(at.getDouble("lat"), at.getDouble("lng"), l.getLatitude(), l.getLongitude(), d);
                float r = radius(id, at);
                if (d[0] < r) at(c, id, true, t);
                else if (d[0] > r + Math.max(30, acc)) at(c, id, false, t);
            } catch (Exception ignored) { }
        }
    }

    /** Inside / outside a place, from GeoWatch or a geofence. Acts only when it changes (the first answer just sets it). */
    static synchronized void at(Context c, String id, boolean inside, long t) {
        SharedPreferences p = prefs(c);
        int was = p.getInt("st_" + id, -1), now = inside ? 1 : 0;
        if (was == now) return;
        p.edit().putInt("st_" + id, now).apply();
        if (was == -1) return;
        crossed(c, id, inside, t);
    }

    interface Done { void run(String json); }

    /** Save where you are now as home / site (old «أنا هنا دلوقتي» buttons). */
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
                            JSONObject o = place(c, kind);
                            setPlace(c, kind, l.getLatitude(), l.getLongitude(), o != null ? radius(kind, o) : "site".equals(kind) ? R_SITE : R_HOME);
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

    /** May an automatic k be recorded now? The next step, a later one once the day started, or «in» when ride was missed. */
    static boolean fits(Context c, String k) {
        String nx = next(c);
        int i = Steps.idx(k), n = Steps.idx(nx);
        if (i < 0) return false;
        if ("done".equals(nx)) return "ride".equals(k);
        if (k.equals(nx)) return true;
        if ("ride".equals(nx)) return "in".equals(k);
        return i > n;
    }

    static int waitFor(String k) { return "ride".equals(k) ? 5 : "out".equals(k) ? 15 : 5; }

    static void crossed(Context c, String id, boolean enter, long t) {
        JSONObject pl = place(c, id);
        if (pl == null) return;
        JSONObject pend = pending(c);
        if (enter) {
            if (pend != null && id.equals(pend.optString("pid"))) { clearPending(c); return; } // came back: you didn't really leave
            if (pend != null) record(c, pend.optString("k"), pend.optLong("t"));          // left there, now here: that one counts
            String k = pl.optString("enter");
            if (!k.isEmpty() && fits(c, k)) record(c, k, t);
        } else {
            String k = pl.optString("exit");
            if (k.isEmpty() || !fits(c, k)) return;
            int h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
            if ("ride".equals(k) && (h < 3 || h >= 13)) return;
            setPending(c, k, t, waitFor(k), id);
            int i = Steps.idx(k);
            // say it now, so you know it saw you leave (the step itself comes after the wait)
            notify(c, "📍 خرجت من " + pl.optString("ic") + " " + pl.optString("name") + " " + Steps.hhmm(t),
                    "هسجّل «" + Steps.IC[i] + " " + Steps.LBL[i] + "» الساعة " + Steps.hhmm(t) + " لو مارجعتش خلال " + waitFor(k) + " دقايق");
            Bubble.refresh();
        }
    }

    static void record(Context c, String k, long t) {
        if (k == null || k.isEmpty() || Steps.check(c, k) != null) { clearPending(c); return; }
        Steps.add(c, k, t, null);
        clearPending(c);
        MainActivity.ping();
        int i = Steps.idx(k);
        notify(c, "📍 " + Steps.IC[i] + " " + Steps.LBL[i] + " " + Steps.hhmm(t), "اتسجل لوحده بالـ GPS — لو الوقت غلط عدّله من مشواري");
    }

    static JSONObject pending(Context c) {
        try { String s = prefs(c).getString("pend", ""); return s.isEmpty() ? null : new JSONObject(s); } catch (Exception e) { return null; }
    }

    static void setPending(Context c, String k, long t, int minutes, String pid) {
        try { prefs(c).edit().putString("pend", new JSONObject().put("k", k).put("t", t).put("pid", pid).put("due", System.currentTimeMillis() + minutes * 60_000L).toString()).apply(); } catch (Exception ignored) { }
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
