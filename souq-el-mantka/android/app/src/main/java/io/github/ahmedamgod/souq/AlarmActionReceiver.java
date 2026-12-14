package io.github.ahmedamgod.souq;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** "إسكات" on the ringing notification. */
public class AlarmActionReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        AlarmService.stopRinging(c);
    }
}
