package io.github.ahmedamgod.mishwari;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.os.Build;
import android.os.IBinder;
import android.os.Looper;

import com.google.android.gms.location.FusedLocationProviderClient;
import com.google.android.gms.location.LocationCallback;
import com.google.android.gms.location.LocationRequest;
import com.google.android.gms.location.LocationResult;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.Priority;

import io.github.ahmedamgod.shared.Gate;

/**
 * Follows the phone's location itself (a foreground "location" service), because Google geofences alone are late or silent
 * on Xiaomi. Every fix → Geo.fix (inside / outside home and site, with a margin) → Geo.at → the same step logic.
 * Runs only while GPS auto steps are on, the location permission is "all the time" and a place is saved (Geo.register starts/stops it).
 */
public class GeoWatch extends Service {
    static final int NID = 81;
    private FusedLocationProviderClient fl;
    private final LocationCallback cb = new LocationCallback() {
        @Override public void onLocationResult(LocationResult r) {
            if (r == null || r.getLocations() == null) return;
            for (Location l : r.getLocations()) Geo.fix(GeoWatch.this, l);
        }
    };

    @Override public IBinder onBind(Intent i) { return null; }

    @SuppressLint("MissingPermission")
    @Override public int onStartCommand(Intent i, int f, int id) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel("geowatch") == null) {
            NotificationChannel ch = new NotificationChannel("geowatch", "متابعة المكان (GPS)", NotificationManager.IMPORTANCE_MIN);
            ch.setShowBadge(false); ch.setSound(null, null); nm.createNotificationChannel(ch);
        }
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, "geowatch") : new Notification.Builder(this);
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Notification n = b.setSmallIcon(R.drawable.n_icon).setContentTitle("📍 مشواري بيسجّل خطواتك بالـ GPS").setContentText("بيعرف لوحده إمتى خرجت ووصلت")
                .setOngoing(true).setContentIntent(PendingIntent.getActivity(this, 13, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            else startForeground(NID, n);
        } catch (Throwable t) { stopSelf(); return START_NOT_STICKY; }
        if (!Gate.guard(this) || !Geo.wantWatch(this)) { stopSelf(); return START_NOT_STICKY; }
        if (fl == null) {
            try {
                fl = LocationServices.getFusedLocationProviderClient(this);
                LocationRequest req = new LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 60_000)
                        .setMinUpdateIntervalMillis(30_000).setMinUpdateDistanceMeters(15).build();
                fl.requestLocationUpdates(req, cb, Looper.getMainLooper());
            } catch (Throwable t) { fl = null; stopSelf(); return START_NOT_STICKY; }
        }
        return START_STICKY;
    }

    @Override public void onDestroy() {
        try { if (fl != null) fl.removeLocationUpdates(cb); } catch (Throwable ignored) { }
        fl = null;
        super.onDestroy();
    }
}
