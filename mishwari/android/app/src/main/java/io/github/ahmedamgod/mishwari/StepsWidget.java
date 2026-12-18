package io.github.ahmedamgod.mishwari;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Home-screen widget: 4 buttons ركبت / الموقع / طلعت / البيت. A tap records the step in the background (StepService:
 * time + silent photo), like the lock-screen bar; the page imports it when opened.
 * The page sends what's done and what's next through MainActivity's window.MishwariWidget.state(json) → prefs "widget":
 * done steps show ✓ + the time, the next step is in full colour, the rest are dim.
 */
public class StepsWidget extends AppWidgetProvider {
    static final String[] KEYS = {"ride", "in", "out", "home"};
    static final String[] LABELS = {"ركبت", "الموقع", "طلعت", "البيت"};
    static final int[] CELL = {R.id.c_ride, R.id.c_in, R.id.c_out, R.id.c_home};
    static final int[] LBL = {R.id.l_ride, R.id.l_in, R.id.l_out, R.id.l_home};
    static final int[] ICON = {R.id.i_ride, R.id.i_in, R.id.i_out, R.id.i_home};
    static final int[] COLOR = {R.drawable.w_ride, R.drawable.w_in, R.drawable.w_out, R.drawable.w_home};

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { for (int id : ids) m.updateAppWidget(id, views(c)); }

    /** Called by MainActivity when the page's state changes. */
    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, StepsWidget.class));
        if (ids.length > 0) m.updateAppWidget(ids, views(c));
    }

    static RemoteViews views(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        JSONObject st;
        try { st = new JSONObject(c.getSharedPreferences("widget", Context.MODE_PRIVATE).getString("state", "{}")); }
        catch (Exception e) { st = new JSONObject(); }
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        boolean old = st.optBoolean("done") && !today.equals(st.optString("day")); // yesterday's finished day: start fresh
        String next = old ? "ride" : st.optString("next", "ride");
        JSONObject times = old ? new JSONObject() : st.optJSONObject("times");
        if (times == null) times = new JSONObject();
        for (int i = 0; i < 4; i++) {
            String t = times.optString(KEYS[i], "");
            boolean done = t.length() > 0, isNext = KEYS[i].equals(next);
            v.setInt(CELL[i], "setBackgroundResource", done ? R.drawable.w_done : isNext ? COLOR[i] : R.drawable.w_off);
            v.setTextViewText(LBL[i], done ? "✓ " + t : LABELS[i]);
            v.setTextColor(LBL[i], done ? 0xFF4ADE80 : isNext && i == 0 ? 0xFF1A1200 : isNext ? 0xFFFFFFFF : 0xFF8C99B5);
            v.setOnClickPendingIntent(CELL[i], Steps.press(c, KEYS[i])); // records in the background (StepService), no screen
        }
        String rec = VoiceService.recKind;
        v.setInt(R.id.c_mout, "setBackgroundResource", "out".equals(rec) ? R.drawable.w_rec : R.drawable.w_money);
        v.setInt(R.id.c_min, "setBackgroundResource", "in".equals(rec) ? R.drawable.w_rec : R.drawable.w_money);
        v.setTextViewText(R.id.i_mout, "out".equals(rec) ? "⏹" : "💸");
        v.setTextViewText(R.id.i_min, "in".equals(rec) ? "⏹" : "💰");
        v.setTextViewText(R.id.l_mout, "out".equals(rec) ? "وقّف" : "خرجت");
        v.setTextViewText(R.id.l_min, "in".equals(rec) ? "وقّف" : "دخلت");
        v.setOnClickPendingIntent(R.id.c_mout, Voice.pressIntent(c, "out"));
        v.setOnClickPendingIntent(R.id.c_min, Voice.pressIntent(c, "in"));
        return v;
    }

    static void save(Context c, String json) {
        SharedPreferences p = c.getSharedPreferences("widget", Context.MODE_PRIVATE);
        p.edit().putString("state", json).apply();
        refresh(c);
        LockBar.refresh(c);
        if (Voice.list(c, "money_p").length() > 0) Voice.kick(c); // a key may have just been added
    }
}
