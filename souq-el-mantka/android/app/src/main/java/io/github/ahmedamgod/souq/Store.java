package io.github.ahmedamgod.souq;

import android.content.Context;
import android.content.SharedPreferences;

/** Small persistent settings of the app (alarm key, owner, last seen notification). */
final class Store {
    static final String SITE = "https://ahmedamgod.github.io/souq/";
    static final String SUPABASE = "https://icwdjjnhmjcmurbudyml.supabase.co";
    // public "publishable" key, the same one the website uses (safe to ship)
    static final String API_KEY = "sb_publishable_zNo20P8oCKacRuuWvAfIrw_ZtAr4LJw";
    static final String APK_URL = "https://github.com/ahmedamgod/ahmedamgod.github.io/releases/download/souq-latest/SouqElMantka.apk";

    private Store() {}
    static SharedPreferences p(Context c) { return c.getSharedPreferences("souq", Context.MODE_PRIVATE); }
    static String key(Context c) { return p(c).getString("alarmKey", ""); }
    static String uid(Context c) { return p(c).getString("alarmUid", ""); }
    static boolean alarmOn(Context c) { return !key(c).isEmpty(); }
    static long last(Context c) { return p(c).getLong("lastId", -1); }
    static void setLast(Context c, long v) { p(c).edit().putLong("lastId", v).apply(); }
    static void setAlarm(Context c, String key, String uid) {
        p(c).edit().putString("alarmKey", key).putString("alarmUid", uid).putLong("lastId", -1).apply();
    }
    static String clearAlarm(Context c) {
        String old = key(c);
        p(c).edit().remove("alarmKey").remove("alarmUid").remove("lastId").apply();
        return old;
    }
}
