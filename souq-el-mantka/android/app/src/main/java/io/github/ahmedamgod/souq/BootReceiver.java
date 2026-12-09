package io.github.ahmedamgod.souq;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Phone restarted / app updated: start the order alarm again if it was on. */
public class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        if (Store.alarmOn(c)) AlarmService.start(c);
    }
}
