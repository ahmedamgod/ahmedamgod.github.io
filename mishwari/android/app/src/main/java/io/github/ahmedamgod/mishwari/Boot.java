package io.github.ahmedamgod.mishwari;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** After a restart / app update: put the lock-screen bar (and the side bubble) back. */
public class Boot extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) { LockBar.refresh(c); StepsWidget.refresh(c); Bubble.sync(c); }
}
