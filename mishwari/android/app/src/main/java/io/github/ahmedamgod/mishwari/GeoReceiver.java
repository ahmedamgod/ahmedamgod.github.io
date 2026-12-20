package io.github.ahmedamgod.mishwari;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.location.Location;

import com.google.android.gms.location.Geofence;
import com.google.android.gms.location.GeofencingEvent;

import java.util.List;

/** Geofence crossings (home / site) and the "you didn't come back" alarm → Geo. */
public class GeoReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        if ("geo.confirm".equals(i.getAction())) { Geo.confirm(c); return; }
        GeofencingEvent ev = GeofencingEvent.fromIntent(i);
        if (ev == null || ev.hasError()) return;
        int tr = ev.getGeofenceTransition();
        if (tr != Geofence.GEOFENCE_TRANSITION_ENTER && tr != Geofence.GEOFENCE_TRANSITION_EXIT) return;
        Location l = ev.getTriggeringLocation();
        long t = l != null && l.getTime() > 0 && Math.abs(System.currentTimeMillis() - l.getTime()) < 3 * 3600_000L ? l.getTime() : System.currentTimeMillis();
        List<Geofence> fs = ev.getTriggeringGeofences();
        if (fs == null) return;
        for (Geofence f : fs) Geo.at(c, f.getRequestId(), tr == Geofence.GEOFENCE_TRANSITION_ENTER, t); // same state as GeoWatch: never twice
    }
}
