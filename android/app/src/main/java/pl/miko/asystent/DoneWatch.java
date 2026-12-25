package pl.miko.asystent;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.service.notification.StatusBarNotification;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.Scope;
import com.google.android.gms.tasks.Tasks;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

// „Zrobione” na innym urządzeniu gasi powiadomienie także przy zamkniętym Miku. Po dzwonku zaglądam kilka razy do wspólnego pliku na Dysku.
// Tylko czytam plik. Zmiany w danych Miko wprowadzi sam, gdy zostanie otwarty.
public class DoneWatch extends BroadcastReceiver {
    private static final long MIN = 60000, SPAN = 95 * MIN; // ponowienia przychodzą po 30 i 60 minutach
    private static final long[] AFTER = { 20000, 40000, 65000, 95000, 130000, 3 * MIN, 4 * MIN, 6 * MIN, 9 * MIN, 13 * MIN, 18 * MIN, 24 * MIN, 29 * MIN, 31 * MIN, 35 * MIN, 45 * MIN, 59 * MIN, 61 * MIN, 65 * MIN, 75 * MIN, 90 * MIN };
    private static final String PUBLISHER = "com.capacitorjs.plugins.localnotifications.TimedNotificationPublisher";
    private static final String FIND = "appProperties has { key='miko' and value='wspolne' } and trashed = false";

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("widget", Context.MODE_PRIVATE); }

    // [{ id, nids, repeat, times }], pusta lista bez konta Google
    private static JSONArray items(Context c) {
        try { JSONArray a = new JSONObject(prefs(c).getString("data", "{}")).optJSONArray("watch"); return a == null ? new JSONArray() : a; } catch (JSONException e) { return new JSONArray(); }
    }

    // Termin odłożony na innym urządzeniu pamiętam tu, dopóki Miko nie zapisze go u siebie.
    private static long moved(Context c, JSONObject o) { return o.optBoolean("repeat") ? 0 : prefs(c).getLong("moved-" + o.optInt("id") + "-" + o.optJSONArray("times"), 0); }

    // Ostatni dzwonek, który minął najwyżej SPAN temu, albo 0.
    private static long rang(Context c, JSONObject o, long now) {
        long best = 0, m = moved(c, o); JSONArray t = o.optJSONArray("times");
        if (m > 0) return m <= now && m > now - SPAN ? m : 0;
        for (int i = 0; t != null && i < t.length(); i++) if (t.optLong(i) <= now && t.optLong(i) > now - SPAN) best = Math.max(best, t.optLong(i));
        return best;
    }

    private static PendingIntent alarm(Context c, int id) { // to samo zlecenie, które ustawiła wtyczka powiadomień
        int flags = PendingIntent.FLAG_NO_CREATE | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
        return PendingIntent.getBroadcast(c, id, new Intent().setClassName(c, PUBLISHER), flags);
    }

    private static Set<Integer> visible(Context c) {
        Set<Integer> out = new HashSet<>();
        for (StatusBarNotification n : c.getSystemService(NotificationManager.class).getActiveNotifications()) out.add(n.getId());
        return out;
    }

    // Jest co gasić: powiadomienie widać albo czeka ponowienie.
    private static boolean live(Context c, JSONObject o, Set<Integer> seen) {
        JSONArray n = o.optJSONArray("nids");
        for (int i = 0; n != null && i < n.length(); i++) if (seen.contains(n.optInt(i)) || (!o.optBoolean("repeat") && alarm(c, n.optInt(i)) != null)) return true;
        return false;
    }

    static synchronized void plan(Context c) {
        try {
            AlarmManager am = c.getSystemService(AlarmManager.class); long now = System.currentTimeMillis(), next = Long.MAX_VALUE; JSONArray list = items(c); Set<Integer> seen = visible(c);
            for (int i = 0; i < list.length(); i++) {
                JSONObject o = list.optJSONObject(i); if (o == null) continue;
                long past = rang(c, o, now), m = moved(c, o); JSONArray t = o.optJSONArray("times");
                if (past > 0 && (now - past < AFTER[0] || live(c, o, seen))) for (long a : AFTER) if (past + a > now) { next = Math.min(next, past + a); break; }
                if (m > now) next = Math.min(next, m + AFTER[0]);
                for (int k = 0; t != null && k < t.length(); k++) if (t.optLong(k) > now) next = Math.min(next, t.optLong(k) + AFTER[0]);
            }
            PendingIntent me = PendingIntent.getBroadcast(c, 0, new Intent(c, DoneWatch.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            if (next == Long.MAX_VALUE) am.cancel(me);
            else set(am, next, me);
        } catch (RuntimeException e) { android.util.Log.w("Miko", "pilnowanie potwierdzeń", e); }
    }

    // Cisza: przestawiam już zaplanowane powiadomienia na podane godziny; at = 0 oznacza „nie pokazuj”. Cykliczne po dzwonku samo ustawia się na następny termin.
    static void move(Context c, JSONArray items) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        for (int i = 0; i < items.length(); i++) { JSONObject o = items.optJSONObject(i); PendingIntent p = o == null ? null : alarm(c, o.optInt("id")); if (p == null) continue; long at = o.optLong("at"); if (at > 0) set(am, at, p); else am.cancel(p); }
    }

    private static void set(AlarmManager am, long at, PendingIntent p) {
        if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p); else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
    }

    @Override
    public void onReceive(Context context, Intent i) {
        PendingResult result = goAsync(); Context c = context.getApplicationContext();
        new Thread(() -> {
            try { check(c); } catch (Exception e) { android.util.Log.w("Miko", "potwierdzenia z innych urządzeń: " + e.getClass().getSimpleName()); }
            try { plan(c); } finally { result.finish(); }
        }).start();
    }

    private static void check(Context c) throws Exception {
        JSONArray due = due(c, System.currentTimeMillis()); if (due.length() == 0) return;
        JSONObject shared = download(c); if (shared != null) apply(c, due, shared, System.currentTimeMillis());
    }

    static JSONArray due(Context c, long now) {
        JSONArray list = items(c), due = new JSONArray(); Set<Integer> seen = visible(c);
        for (int i = 0; i < list.length(); i++) { JSONObject o = list.optJSONObject(i); if (o != null && rang(c, o, now) > 0 && live(c, o, seen)) due.put(o); }
        return due;
    }

    static void apply(Context c, JSONArray due, JSONObject shared, long now) throws JSONException {
        for (int i = 0; i < due.length(); i++) {
            JSONObject o = due.getJSONObject(i), r = shared.optJSONObject("R:" + o.optInt("id")); if (r == null) continue;
            long rang = rang(c, o, now); JSONObject v = r.optJSONObject("v"); boolean gone = r.has("g"), repeat = o.optBoolean("repeat");
            if (!gone && v == null) continue;
            if (repeat) { if (gone || Math.max(v.optLong("last"), v.optLong("handled")) >= rang - MIN) settle(c, o, 0); }
            else if (gone) settle(c, o, 0);
            else if (v.optLong("at") > now && v.optLong("at") != rang) settle(c, o, v.optLong("at"));
        }
    }

    // Gaszę powiadomienie i ponowienia. Odłożone: jedno z ponowień przestawiam na nowy termin, więc telefon zadzwoni bez otwierania Mika.
    private static void settle(Context c, JSONObject o, long later) {
        NotificationManager nm = c.getSystemService(NotificationManager.class); AlarmManager am = c.getSystemService(AlarmManager.class); JSONArray n = o.optJSONArray("nids"); boolean kept = later == 0;
        for (int i = 0; i < n.length(); i++) {
            int id = n.optInt(i); nm.cancel(id); if (o.optBoolean("repeat")) continue; // cykliczne dzwoni dalej w następnym terminie
            PendingIntent p = alarm(c, id); if (p == null) continue;
            if (!kept && i > 0) { set(am, later, p); kept = true; prefs(c).edit().putLong("moved-" + o.optInt("id") + "-" + o.optJSONArray("times"), later).commit(); } else { am.cancel(p); p.cancel(); }
        }
    }

    static void forgetMoved(Context c) {
        SharedPreferences.Editor e = prefs(c).edit(); for (String k : prefs(c).getAll().keySet()) if (k.startsWith("moved-")) e.remove(k); e.apply();
    }

    private static JSONObject download(Context c) throws Exception {
        AuthorizationRequest q = AuthorizationRequest.builder().setRequestedScopes(Collections.singletonList(new Scope("https://www.googleapis.com/auth/drive.file"))).build();
        AuthorizationResult a = Tasks.await(Identity.getAuthorizationClient(c).authorize(q), 10, TimeUnit.SECONDS);
        String token = a.hasResolution() ? null : a.getAccessToken(); if (token == null) return null;
        try {
            JSONArray files = new JSONObject(get("https://www.googleapis.com/drive/v3/files?orderBy=createdTime&fields=files(id)&pageSize=10&q=" + URLEncoder.encode(FIND, "UTF-8"), token)).optJSONArray("files");
            if (files == null || files.length() == 0) return null;
            return new JSONObject(get("https://www.googleapis.com/drive/v3/files/" + files.getJSONObject(0).getString("id") + "?alt=media", token)).optJSONObject("items");
        } catch (SecurityException e) { // token wygasł, następnym razem dostanę nowy
            Tasks.await(Identity.getAuthorizationClient(c).clearToken(ClearTokenRequest.builder().setToken(token).build()), 5, TimeUnit.SECONDS); return null;
        }
    }

    private static String get(String url, String token) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        try {
            h.setConnectTimeout(8000); h.setReadTimeout(8000); h.setRequestProperty("Authorization", "Bearer " + token); int code = h.getResponseCode();
            if (code == 401) throw new SecurityException(); if (code != 200) throw new IOException("HTTP " + code);
            try (InputStream in = h.getInputStream()) { ByteArrayOutputStream out = new ByteArrayOutputStream(); byte[] b = new byte[16384]; for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n); return out.toString("UTF-8"); }
        } finally { h.disconnect(); }
    }
}
