package io.github.ahmedamgod.mishwari;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** After a restart / app update: put the lock-screen bar (and the side bubble) back. */
public class Boot extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        LockBar.refresh(c); StepsWidget.refresh(c); Bubble.sync(c); Geo.register(c);
        // updated from the «تحديث» button (not the quiet one on leaving): open مشواري again by itself
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction()) && c.getSharedPreferences("upd", 0).getBoolean("reopen", false)) {
            c.getSharedPreferences("upd", 0).edit().putBoolean("reopen", false).apply();
            try { c.startActivity(new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Throwable ignored) { }
        }
    }
}
