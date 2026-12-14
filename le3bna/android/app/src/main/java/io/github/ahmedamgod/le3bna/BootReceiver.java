package io.github.ahmedamgod.le3bna;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Reconnects to the game room after a reboot or when the network comes back. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        if (MainActivity.prefs(c).getString("room", null) != null) GameService.start(c);
    }
}
