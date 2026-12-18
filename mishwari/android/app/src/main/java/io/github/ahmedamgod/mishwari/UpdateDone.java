package io.github.ahmedamgod.mishwari;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.widget.Toast;

/** Result of Updater's install session: shows the phone's "Update" confirm screen, or says why it failed. */
public class UpdateDone extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        int silent = i.getIntExtra("silent", 0);
        if (silent > 0) { // background update: never pop a screen; if Android wants a tap, the next open asks normally
            if (st != PackageInstaller.STATUS_SUCCESS)
                c.getSharedPreferences("upd", 0).edit().putInt("silentFail", silent).putLong("last", 0).apply();
            else Updater.file(c).delete();
            return;
        }
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) { confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); c.startActivity(confirm); }
        } else if (st != PackageInstaller.STATUS_SUCCESS) c.getSharedPreferences("upd", 0).edit().putBoolean("reopen", false).apply();
        if (st != PackageInstaller.STATUS_PENDING_USER_ACTION && st != PackageInstaller.STATUS_SUCCESS && st != PackageInstaller.STATUS_FAILURE_ABORTED) {
            String msg = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            Toast.makeText(c, "التحديث ماتمّش" + (msg != null ? ": " + msg : ""), Toast.LENGTH_LONG).show();
        }
    }
}
