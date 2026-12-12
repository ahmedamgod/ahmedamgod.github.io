package io.github.ahmedamgod.shared;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

/**
 * «عن المطوّر» — the same "who made this app + contact" card in every app (ONE copy, in /shared).
 * Name, phone and texts come from gate.json "dev" (cached by Gate), with the defaults below when never read.
 *
 *   col.addView(About.card(this, "Touch Lock", true));      // a card at the end of a screen (dark = app has a dark background)
 *   About.show(this, "Studio");                              // the same card in a dialog (for a menu item / ⓘ button)
 *
 * Buttons: واتساب (chat), اتصال (dialer, no permission needed), اقترح ميزة, بلّغ عن مشكلة (WhatsApp with a ready message
 * that names the app, its version and the phone model). Java 8, works from Android 4.4.
 */
public final class About {
    private About() { }

    // Defaults (used until gate.json is read once). Change them in gate.json "dev", not here.
    private static final String NAME = "أحمد أمجد";
    private static final String ROLE = "صاحب ومطوّر التطبيقات";
    private static final String PHONE = "+201098924433";
    private static final String PHONE_TEXT = "0109 892 4433";
    private static final String WHATSAPP = "201098924433";
    private static final String MSG = "لو قابلتك أي مشكلة، أو عندك فكرة ميزة جديدة عايزها تتضاف، كلّمني على طول وأنا هرد عليك 💬";

    private static final int GREEN = 0xFF25D366, AMBER = 0xFFFFB020;

    private static JSONObject dev(Context c) {
        try {
            String s = Gate.prefs(c).getString("dev", "");
            if (s.length() > 0) return new JSONObject(s);
        } catch (Exception ignored) { }
        return new JSONObject();
    }

    private static String get(JSONObject d, String k, String def) {
        String v = d.optString(k, "");
        return v.length() > 0 ? v : def;
    }

    /** The card. dark = the screen behind it is dark. */
    public static View card(final Activity a, final String app, boolean dark) {
        JSONObject d = dev(a);
        final String name = get(d, "name", NAME), phone = get(d, "phone", PHONE), wa = get(d, "whatsapp", WHATSAPP);
        int fg = dark ? 0xFFF3F4F6 : 0xFF1F2937, mut = dark ? 0xFFA0A8B8 : 0xFF6B7280;

        LinearLayout box = new LinearLayout(a);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        int p = dp(a, 16);
        box.setPadding(p, p, p, p);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(a, 18));
        bg.setColor(dark ? 0x14FFFFFF : 0xFFFFFFFF);
        bg.setStroke(dp(a, 1), dark ? 0x40FFB020 : 0x33FFB020);
        box.setBackground(bg);
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(-1, -2);
        blp.setMargins(0, dp(a, 16), 0, dp(a, 8));
        box.setLayoutParams(blp);

        // header: 👨‍💻  made by / name / role
        LinearLayout head = new LinearLayout(a);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        TextView ic = text(a, Build.VERSION.SDK_INT >= 24 ? "👨‍💻" : "💻", 34, fg, false); // KitKat has no 👨‍💻 (ZWJ emoji)
        head.addView(ic);
        LinearLayout t = new LinearLayout(a);
        t.setOrientation(LinearLayout.VERTICAL);
        t.setPadding(dp(a, 12), 0, dp(a, 12), 0);
        t.addView(text(a, "عمل التطبيق", 12, mut, false));
        t.addView(text(a, name, 20, AMBER, true));
        t.addView(text(a, get(d, "role", ROLE), 12, mut, false));
        head.addView(t);
        box.addView(head);

        TextView msg = text(a, get(d, "msg", MSG), 14, fg, false);
        msg.setPadding(0, dp(a, 10), 0, dp(a, 10));
        msg.setLineSpacing(0, 1.25f);
        box.addView(msg);

        LinearLayout r1 = row(a);
        r1.addView(button(a, "💬 واتساب", GREEN, Color.WHITE, v -> whatsapp(a, wa, "أهلًا أحمد، بكلمك بخصوص تطبيق " + app + ": ")), weight(a));
        r1.addView(button(a, "📞 اتصال", dark ? 0x26FFFFFF : 0xFFEEF0F3, fg, v -> call(a, phone)), weight(a));
        box.addView(r1);
        LinearLayout r2 = row(a);
        r2.addView(button(a, "💡 اقترح ميزة", dark ? 0x26FFFFFF : 0xFFEEF0F3, fg,
                v -> whatsapp(a, wa, "أهلًا أحمد، عندي فكرة ميزة لتطبيق " + app + ": ")), weight(a));
        r2.addView(button(a, "⚠️ بلّغ عن مشكلة", dark ? 0x26FFFFFF : 0xFFEEF0F3, fg,
                v -> whatsapp(a, wa, "أهلًا أحمد، عندي مشكلة في تطبيق " + app + " (" + info(a) + "):\n")), weight(a));
        box.addView(r2);

        TextView num = text(a, get(d, "phoneText", PHONE_TEXT), 14, mut, false);
        num.setGravity(Gravity.CENTER);
        num.setTextDirection(View.TEXT_DIRECTION_LTR);
        if (Build.VERSION.SDK_INT >= 21) num.setLetterSpacing(0.08f);
        num.setPadding(0, dp(a, 10), 0, 0);
        box.addView(num);
        return box;
    }

    /** The card in a dialog. */
    public static void show(Activity a, String app) {
        boolean dark = (a.getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK)
                == android.content.res.Configuration.UI_MODE_NIGHT_YES;
        ScrollView sv = new ScrollView(a);
        View c = card(a, app, dark);
        LinearLayout wrap = new LinearLayout(a);
        int p = dp(a, 12);
        wrap.setPadding(p, 0, p, p);
        wrap.addView(c);
        sv.addView(wrap);
        try {
            new AlertDialog.Builder(a).setTitle("عن المطوّر").setView(sv).setPositiveButton("تمام", null).show();
        } catch (Throwable ignored) { }
    }

    // ---------- actions ----------

    public static void whatsapp(Context c, String number, String text) {
        open(c, "https://wa.me/" + number + "?text=" + Uri.encode(text));
    }

    public static void call(Context c, String phone) {
        try { c.startActivity(new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + phone)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
        catch (Throwable e) { Toast.makeText(c, phone, Toast.LENGTH_LONG).show(); }
    }

    private static void open(Context c, String url) {
        try { c.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
        catch (Throwable e) { Toast.makeText(c, "مفيش تطبيق يفتح الرابط", Toast.LENGTH_LONG).show(); }
    }

    /** "نسخة 1.2، Xiaomi 25010PN30G، Android 16" — so a problem report says where it happened. */
    static String info(Context c) {
        String v = "";
        try { v = c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception ignored) { }
        return "نسخة " + v + "، " + Build.MANUFACTURER + " " + Build.MODEL + "، Android " + Build.VERSION.RELEASE;
    }

    // ---------- small view helpers ----------

    private static int dp(Context c, int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, c.getResources().getDisplayMetrics());
    }

    private static TextView text(Context c, String s, int sp, int color, boolean bold) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private static LinearLayout row(Context c) {
        LinearLayout r = new LinearLayout(c);
        r.setOrientation(LinearLayout.HORIZONTAL);
        r.setPadding(0, dp(c, 4), 0, dp(c, 4));
        return r;
    }

    private static LinearLayout.LayoutParams weight(Context c) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, dp(c, 46), 1);
        lp.setMargins(dp(c, 4), 0, dp(c, 4), 0);
        return lp;
    }

    private static TextView button(Context c, String s, int bg, int fg, View.OnClickListener l) {
        TextView b = text(c, s, 15, fg, true);
        b.setGravity(Gravity.CENTER);
        GradientDrawable d = new GradientDrawable();
        d.setCornerRadius(dp(c, 12));
        d.setColor(bg);
        b.setBackground(d);
        b.setClickable(true);
        b.setOnClickListener(l);
        return b;
    }
}
