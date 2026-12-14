package io.github.ahmedamgod.tawasol;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Starts the chat service after a reboot and when the network comes back. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        if (Store.token(c) != null) ChatService.kick(c);
    }
}
