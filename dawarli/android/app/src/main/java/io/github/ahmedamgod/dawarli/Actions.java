package io.github.ahmedamgod.dawarli;

import android.content.Context;
import android.content.Intent;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.media.AudioManager;
import android.net.Uri;
import android.provider.AlarmClock;
import android.provider.MediaStore;
import android.provider.Settings;

/** Phone actions that need no special access: settings screens, flashlight, volume, alarm, timer, maps, web. */
final class Actions {

    private Actions() { }

    // key, Arabic name, words, needs a verb (word is ambiguous on its own)
    private static final String[][] SETTINGS = {
            {"wifi", "الواي فاي", "واي فاي|وايفاي|الواي فاي|الوايفاي|wifi|wi fi|واى فاى", "0"},
            {"bluetooth", "البلوتوث", "بلوتوث|البلوتوث|bluetooth", "0"},
            {"hotspot", "نقطة الاتصال (هوت سبوت)", "هوت سبوت|هوتسبوت|الهوت سبوت|نقطه اتصال|نقطه الاتصال|hotspot|تيثرنج|اشير النت|اشارك النت", "0"},
            {"airplane", "وضع الطيران", "وضع الطيران|airplane|flight mode|الطيران", "0"},
            {"nfc", "NFC", "nfc|ان اف سي", "0"},
            {"dnd", "عدم الإزعاج", "عدم الازعاج|ممنوع الازعاج|dnd|do not disturb", "0"},
            {"vpn", "VPN", "vpn|في بي ان", "0"},
            {"data", "الإنترنت والداتا", "الداتا|داتا|بيانات الهاتف|البيانات|النت|الانترنت|mobile data|نت الموبايل", "1"},
            {"display", "الشاشة والسطوع", "السطوع|الاضاءه|سطوع|الشاشه|brightness|display|الوضع الليلي|دارك مود|الوضع المظلم|dark mode|الوضع الداكن|حجم الخط|الخط", "1"},
            {"sound", "الصوت والرنة", "الصوت|الرنه|رنه|نغمه|النغمه|sound|ringtone|الاصوات", "1"},
            {"battery", "البطارية", "البطاريه|بطاريه|توفير الطاقه|battery|موفر البطاريه|توفير البطاريه", "1"},
            {"location", "الموقع (GPS)", "اللوكيشن|الموقع الجغرافي|جي بي اس|gps|location|تحديد الموقع", "1"},
            {"apps", "التطبيقات", "التطبيقات|البرامج|apps|التطبيقات المثبته|ادارة التطبيقات", "1"},
            {"notifications", "الإشعارات", "الاشعارات|اشعارات|notifications|نوتيفيكيشن|النوتيفيكيشن", "1"},
            {"storage", "المساحة", "المساحه|مساحه|الذاكره|التخزين|storage", "1"},
            {"datetime", "التاريخ والوقت", "التاريخ|الوقت والتاريخ|التاريخ والوقت|date", "1"},
            {"language", "اللغة والكيبورد", "اللغه|لغه|language|الكيبورد|لوحه المفاتيح|keyboard", "1"},
            {"security", "قفل الشاشة والبصمة", "قفل الشاشه|الباسورد|كلمه السر|البصمه|بصمه|فتح بالوش|فتح بالوجه|security|lock screen|الباترن|الرقم السري", "1"},
            {"accessibility", "إمكانية الوصول", "امكانيه الوصول|سهوله الاستخدام|accessibility|الوصول", "1"},
            {"developer", "خيارات المطور", "خيارات المطور|المطورين|developer|المطور", "1"},
            {"about", "عن الهاتف", "عن الهاتف|عن التليفون|معلومات الهاتف|about phone|نسخه الاندرويد|اصدار الاندرويد|about", "1"},
            {"wallpaper", "الخلفية", "الخلفيه|خلفيه|wallpaper|الثيم", "1"},
            {"accounts", "الحسابات", "الحسابات|حساب جوجل|accounts", "1"},
            {"update", "تحديث النظام", "تحديث النظام|تحديث السيستم|system update|تحديث الموبايل|تحديث التليفون", "1"},
            {"cast", "عرض الشاشة (كاست)", "عرض الشاشه|كاست|cast|screen cast|اعكس الشاشه", "1"},
            {"settings", "الإعدادات", "الاعدادات|اعدادات|الضبط|settings|سيتنج|سيتنجز", "1"},
    };

    static String settingFor(String text, boolean verb) {
        for (String[] s : SETTINGS) {
            if (s[3].equals("1") && !verb) continue;
            if (Ar.any(text, s[2])) return s[0];
        }
        return null;
    }

    static String settingName(String key) {
        for (String[] s : SETTINGS) if (s[0].equals(key)) return s[1];
        return key;
    }

    static Intent settingIntent(Context c, String key) {
        String a;
        switch (key) {
            case "wifi": a = Settings.Panel.ACTION_WIFI; break;
            case "data": a = Settings.Panel.ACTION_INTERNET_CONNECTIVITY; break;
            case "bluetooth": a = Settings.ACTION_BLUETOOTH_SETTINGS; break;
            case "hotspot": a = "android.settings.TETHER_SETTINGS"; break;
            case "airplane": a = Settings.ACTION_AIRPLANE_MODE_SETTINGS; break;
            case "nfc": a = Settings.Panel.ACTION_NFC; break;
            case "dnd": a = "android.settings.ZEN_MODE_SETTINGS"; break;
            case "vpn": a = Settings.ACTION_VPN_SETTINGS; break;
            case "display": a = Settings.ACTION_DISPLAY_SETTINGS; break;
            case "sound": a = Settings.ACTION_SOUND_SETTINGS; break;
            case "battery": a = Intent.ACTION_POWER_USAGE_SUMMARY; break;
            case "location": a = Settings.ACTION_LOCATION_SOURCE_SETTINGS; break;
            case "apps": a = Settings.ACTION_MANAGE_APPLICATIONS_SETTINGS; break;
            case "notifications": a = "android.settings.NOTIFICATION_SETTINGS"; break;
            case "storage": a = Settings.ACTION_INTERNAL_STORAGE_SETTINGS; break;
            case "datetime": a = Settings.ACTION_DATE_SETTINGS; break;
            case "language": a = Settings.ACTION_LOCALE_SETTINGS; break;
            case "security": a = Settings.ACTION_SECURITY_SETTINGS; break;
            case "accessibility": a = Settings.ACTION_ACCESSIBILITY_SETTINGS; break;
            case "developer": a = Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS; break;
            case "about": a = Settings.ACTION_DEVICE_INFO_SETTINGS; break;
            case "wallpaper": a = Intent.ACTION_SET_WALLPAPER; break;
            case "accounts": a = Settings.ACTION_SYNC_SETTINGS; break;
            case "update": a = "android.settings.SYSTEM_UPDATE_SETTINGS"; break;
            case "cast": a = Settings.ACTION_CAST_SETTINGS; break;
            default: a = Settings.ACTION_SETTINGS;
        }
        Intent i = new Intent(a).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (i.resolveActivity(c.getPackageManager()) == null) {
            if (key.equals("hotspot") || key.equals("data")) i = new Intent(Settings.ACTION_WIRELESS_SETTINGS);
            else if (key.equals("battery")) i = new Intent(Settings.ACTION_BATTERY_SAVER_SETTINGS);
            else if (key.equals("update")) i = new Intent(Settings.ACTION_DEVICE_INFO_SETTINGS);
            else i = new Intent(Settings.ACTION_SETTINGS);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        }
        return i;
    }

    // ───────────────────────── flashlight ─────────────────────────

    private static boolean torchOn;

    /** @return the new state, or null if there is no flash */
    static Boolean torch(Context c, int want) {
        try {
            CameraManager cm = (CameraManager) c.getSystemService(Context.CAMERA_SERVICE);
            for (String id : cm.getCameraIdList()) {
                CameraCharacteristics ch = cm.getCameraCharacteristics(id);
                Boolean f = ch.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                Integer facing = ch.get(CameraCharacteristics.LENS_FACING);
                if (f != null && f && facing != null && facing == CameraCharacteristics.LENS_FACING_BACK) {
                    boolean on = want == -1 ? !torchOn : want == 1;
                    cm.setTorchMode(id, on);
                    torchOn = on;
                    return on;
                }
            }
        } catch (Throwable ignored) { }
        return null;
    }

    // ───────────────────────── volume ─────────────────────────

    static String volume(Context c, int op) {
        AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        try {
            switch (op) {
                case 1:
                    for (int k = 0; k < 3; k++) am.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_RAISE, k == 2 ? AudioManager.FLAG_SHOW_UI : 0);
                    am.adjustStreamVolume(AudioManager.STREAM_RING, AudioManager.ADJUST_RAISE, 0);
                    return "علّيت الصوت 🔊";
                case -1:
                    for (int k = 0; k < 3; k++) am.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_LOWER, k == 2 ? AudioManager.FLAG_SHOW_UI : 0);
                    am.adjustStreamVolume(AudioManager.STREAM_RING, AudioManager.ADJUST_LOWER, 0);
                    return "وطّيت الصوت 🔉";
                case 2:
                    am.setRingerMode(AudioManager.RINGER_MODE_VIBRATE);
                    return "خليت التليفون هزاز 📳";
                default:
                    am.setRingerMode(AudioManager.RINGER_MODE_NORMAL);
                    return "رجّعت الصوت عادي 🔔";
            }
        } catch (SecurityException e) {
            c.startActivity(new Intent(Settings.ACTION_SOUND_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return "فتحتلك إعدادات الصوت";
        }
    }

    // ───────────────────────── alarm / timer ─────────────────────────

    static Intent alarm(int hour, int minute) {
        if (hour < 0) return new Intent(AlarmClock.ACTION_SHOW_ALARMS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return new Intent(AlarmClock.ACTION_SET_ALARM)
                .putExtra(AlarmClock.EXTRA_HOUR, hour)
                .putExtra(AlarmClock.EXTRA_MINUTES, minute)
                .putExtra(AlarmClock.EXTRA_MESSAGE, "دوّرلي")
                .putExtra(AlarmClock.EXTRA_SKIP_UI, true)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    static Intent timer(int seconds) {
        if (seconds <= 0) return new Intent(AlarmClock.ACTION_SHOW_TIMERS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return new Intent(AlarmClock.ACTION_SET_TIMER)
                .putExtra(AlarmClock.EXTRA_LENGTH, seconds)
                .putExtra(AlarmClock.EXTRA_MESSAGE, "دوّرلي")
                .putExtra(AlarmClock.EXTRA_SKIP_UI, true)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    // ───────────────────────── web ─────────────────────────

    static Intent web(String q) {
        return new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/search?q=" + Uri.encode(q))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    static Intent maps(String q) {
        return new Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=" + Uri.encode(q))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    static Intent youtube(String q) {
        return new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/results?search_query=" + Uri.encode(q))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    static Intent camera() {
        return new Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    /** Egyptian mobile 01xxxxxxxxx → 201xxxxxxxxx for wa.me */
    static String intl(String number) {
        String d = number.replaceAll("[^0-9+]", "");
        if (d.startsWith("+")) return d.substring(1);
        if (d.startsWith("00")) return d.substring(2);
        if (d.startsWith("0") && d.length() == 11) return "2" + d;
        return d;
    }
}
