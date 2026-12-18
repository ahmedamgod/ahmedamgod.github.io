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
        String msg = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
        int silent = i.getIntExtra("silent", 0);
        boolean quiet = silent > 0 || i.getBooleanExtra("quiet", false);
        Updater.log(c, (silent > 0 ? "لوحده: " : quiet ? "من الزرار (من غير شاشة): " : "من الزرار: ") + st + (msg != null ? " " + msg : ""));
        // Android/Xiaomi refused the update with no screen: never try that way again, use the normal "Update" screen
        if (quiet && st != PackageInstaller.STATUS_SUCCESS && st != PackageInstaller.STATUS_PENDING_USER_ACTION)
            c.getSharedPreferences("upd", 0).edit().putInt("silentFail", 1 << 30).putLong("last", 0).apply();
        if (silent > 0) { // background update: never pop a screen; if Android wants a tap, the next open asks normally
            if (st == PackageInstaller.STATUS_SUCCESS) Updater.file(c).delete();
            else c.getSharedPreferences("upd", 0).edit().putInt("silentFail", 1 << 30).putLong("last", 0).apply();
            return;
        }
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) { confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); try { c.startActivity(confirm); } catch (Throwable ignored) { } }
            return;
        }
        if (st != PackageInstaller.STATUS_SUCCESS) c.getSharedPreferences("upd", 0).edit().putBoolean("reopen", false).apply();
        if (st != PackageInstaller.STATUS_SUCCESS && st != PackageInstaller.STATUS_FAILURE_ABORTED)
            Toast.makeText(c, quiet ? "التحديث من غير شاشة مانفعش، دوس «دوّر على تحديث» تاني" : "التحديث ماتمّش" + (msg != null ? ": " + msg : ""), Toast.LENGTH_LONG).show();
    }
}
