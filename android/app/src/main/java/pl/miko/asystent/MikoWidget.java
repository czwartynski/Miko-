package pl.miko.asystent;

import android.Manifest;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract.Attendees;
import android.provider.CalendarContract.Instances;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

// Widżet z planem dnia. Kalendarz czyta sam, przypomnienia i zadania dostaje z aplikacji.
public class MikoWidget extends AppWidgetProvider {
    static final String COMMAND = "miko-command";
    private static final String WORK = "pl.miko.asystent.WORK";
    private static final Locale PL = new Locale("pl");
    private static final int[] LINES = { R.id.widget_line1, R.id.widget_line2, R.id.widget_line3, R.id.widget_line4, R.id.widget_line5, R.id.widget_line6, R.id.widget_line7 };

    static void save(Context c, String json) {
        c.getSharedPreferences("widget", Context.MODE_PRIVATE).edit().putString("data", json).commit();
        DoneWatch.forgetMoved(c); DoneWatch.plan(c.getApplicationContext());
        refreshSoon(c);
    }

    static void refreshSoon(Context c) {
        Context app = c.getApplicationContext();
        new Thread(() -> refresh(app)).start();
    }

    // ---- licznik pracy: Start i Stop bez otwierania aplikacji. Naciśnięcia czekają w telefonie, aż Miko je zapisze.
    private static android.content.SharedPreferences prefs(Context c) { return c.getSharedPreferences("widget", Context.MODE_PRIVATE); }

    static synchronized JSONArray workEvents(Context c) {
        try { return new JSONArray(prefs(c).getString("work", "[]")); } catch (org.json.JSONException e) { return new JSONArray(); }
    }

    static synchronized void workDone(Context c, int n) {
        JSONArray old = workEvents(c), left = new JSONArray();
        for (int i = n; i < old.length(); i++) left.put(old.opt(i));
        prefs(c).edit().putString("work", left.toString()).commit();
    }

    // Godzina startu albo 0: stan z aplikacji i to, co naciśnięto od tamtej pory.
    private static long workFrom(Context c, JSONObject data) {
        long from = data.optLong("work", 0);
        JSONArray events = workEvents(c);
        for (int i = 0; i < events.length(); i++) {
            JSONObject e = events.optJSONObject(i);
            if (e == null) continue;
            if ("stop".equals(e.optString("go"))) from = 0; else if (from == 0) from = e.optLong("at");
        }
        return from;
    }

    private static JSONObject data(Context c) {
        try { return new JSONObject(prefs(c).getString("data", "{}")); } catch (org.json.JSONException e) { return new JSONObject(); }
    }

    private static synchronized void toggleWork(Context c) {
        JSONArray events = workEvents(c);
        long now = System.currentTimeMillis();
        JSONObject last = events.optJSONObject(events.length() - 1);
        if (last != null && Math.abs(now - last.optLong("at")) < 800) return; // podwójne dotknięcie
        try { events.put(new JSONObject().put("go", workFrom(c, data(c)) == 0 ? "start" : "stop").put("at", now)); } catch (org.json.JSONException e) { return; }
        prefs(c).edit().putString("work", events.toString()).commit();
    }

    @Override
    public void onReceive(Context c, Intent i) {
        if (!WORK.equals(i.getAction())) { super.onReceive(c, i); return; }
        PendingResult result = goAsync();
        Context app = c.getApplicationContext();
        new Thread(() -> { try { toggleWork(app); refresh(app); } finally { result.finish(); } }).start();
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        PendingResult result = goAsync();
        Context app = c.getApplicationContext();
        new Thread(() -> { try { refresh(app); } finally { result.finish(); } }).start();
    }

    private static synchronized void refresh(Context c) {
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            int[] ids = m.getAppWidgetIds(new ComponentName(c, MikoWidget.class));
            if (ids.length > 0) m.updateAppWidget(ids, build(c));
        } catch (RuntimeException e) { android.util.Log.w("Miko", "widżet", e); }
    }

    private static RemoteViews build(Context c) {
        JSONObject data = data(c);
        List<String> lines = plan(c, data, 0);
        boolean tomorrow = false;
        if (lines.isEmpty()) { lines = plan(c, data, 1); tomorrow = !lines.isEmpty(); }
        JSONArray tasks = data.optJSONArray("tasks");
        if (lines.size() > 5 && tasks != null && tasks.length() > 0) lines = new ArrayList<>(lines.subList(0, 5));
        for (int i = 0; tasks != null && i < tasks.length() && lines.size() < LINES.length; i++) lines.add("○  " + tasks.optString(i));
        if (lines.isEmpty()) lines.add("Nic na dziś. Powiedz mi, co dodać.");
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        v.setTextViewText(R.id.widget_day, (tomorrow ? "Jutro, " : "Dziś, ") + new SimpleDateFormat("EEEE, d MMMM", PL).format(new Date(midnight(tomorrow ? 1 : 0))));
        for (int i = 0; i < LINES.length; i++) {
            v.setViewVisibility(LINES[i], i < lines.size() ? View.VISIBLE : View.GONE);
            if (i < lines.size()) v.setTextViewText(LINES[i], lines.get(i));
        }
        v.setOnClickPendingIntent(R.id.widget_root, open(c, null));
        v.setOnClickPendingIntent(R.id.widget_mic, open(c, "listen"));
        v.setOnClickPendingIntent(R.id.widget_type, open(c, "type"));
        v.setOnClickPendingIntent(R.id.widget_rem, open(c, "rem"));
        long from = workFrom(c, data);
        v.setViewVisibility(R.id.widget_work_start, from == 0 ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.widget_work_clock, from == 0 ? View.GONE : View.VISIBLE);
        v.setChronometer(R.id.widget_work_clock, android.os.SystemClock.elapsedRealtime() - (from == 0 ? 0 : System.currentTimeMillis() - from), "■ %s", from != 0);
        v.setContentDescription(R.id.widget_work, from == 0 ? "Włącz licznik czasu pracy" : "Zatrzymaj licznik czasu pracy");
        v.setOnClickPendingIntent(R.id.widget_work, PendingIntent.getBroadcast(c, 2, new Intent(c, MikoWidget.class).setAction(WORK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }

    static PendingIntent open(Context c, String command) {
        boolean small = "listen".equals(command) || "type".equals(command); // mówienie i pisanie w małym oknie
        Intent i = new Intent(c, small ? TalkActivity.class : MainActivity.class).setAction("pl.miko.asystent.WIDGET_" + command).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (command != null) i.putExtra(COMMAND, command);
        return PendingIntent.getActivity(c, command == null ? 0 : 1, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static long midnight(int days) {
        Calendar k = Calendar.getInstance();
        k.set(Calendar.HOUR_OF_DAY, 0); k.set(Calendar.MINUTE, 0); k.set(Calendar.SECOND, 0); k.set(Calendar.MILLISECOND, 0);
        k.add(Calendar.DAY_OF_MONTH, days);
        return k.getTimeInMillis();
    }

    // Plan jednego dnia: najpierw wydarzenia całodniowe, potem spotkania i przypomnienia według godziny.
    private static List<String> plan(Context c, JSONObject data, int day) {
        long from = day == 0 ? System.currentTimeMillis() : midnight(day), to = midnight(day + 1);
        SimpleDateFormat clock = new SimpleDateFormat("H:mm", PL), date = new SimpleDateFormat("yyyy-MM-dd", Locale.US), utc = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        utc.setTimeZone(TimeZone.getTimeZone("UTC"));
        String today = date.format(new Date(midnight(day)));
        List<String> whole = new ArrayList<>(); List<Object[]> timed = new ArrayList<>();
        if (c.checkSelfPermission(Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED) {
            Uri uri = Instances.CONTENT_URI.buildUpon().appendPath(String.valueOf(from)).appendPath(String.valueOf(to - 1)).build();
            String[] columns = { Instances.TITLE, Instances.BEGIN, Instances.END, Instances.ALL_DAY, Instances.SELF_ATTENDEE_STATUS, Instances.CALENDAR_ACCESS_LEVEL };
            try (Cursor k = c.getContentResolver().query(uri, columns, Instances.VISIBLE + " = 1", null, Instances.BEGIN + " ASC")) {
                while (k != null && k.moveToNext() && timed.size() < 20) {
                    if (k.getInt(4) == Attendees.ATTENDEE_STATUS_DECLINED) continue;
                    String title = k.getInt(5) == Instances.CAL_ACCESS_FREEBUSY ? "zajęte" : k.getString(0) == null || k.getString(0).isEmpty() ? "bez tytułu" : k.getString(0);
                    if (k.getInt(3) == 1) { // dni całe Android zapisuje w UTC
                        if (utc.format(new Date(k.getLong(1))).compareTo(today) <= 0 && utc.format(new Date(k.getLong(2))).compareTo(today) > 0 && whole.size() < 2) whole.add(title);
                    } else if (k.getLong(2) > from) timed.add(new Object[] { k.getLong(1), title });
                }
            } catch (RuntimeException e) { android.util.Log.w("Miko", "kalendarz w widżecie", e); }
        }
        JSONArray items = data.optJSONArray("items");
        for (int i = 0; items != null && i < items.length(); i++) {
            JSONObject o = items.optJSONObject(i);
            if (o != null && o.optLong("at") > from && o.optLong("at") < to) timed.add(new Object[] { o.optLong("at"), o.optString("text") });
        }
        Collections.sort(timed, (a, b) -> Long.compare((Long) a[0], (Long) b[0]));
        List<String> lines = new ArrayList<>(whole);
        for (Object[] t : timed) if (lines.size() < LINES.length) lines.add(clock.format(new Date((Long) t[0])) + "  " + t[1]);
        return lines;
    }
}
