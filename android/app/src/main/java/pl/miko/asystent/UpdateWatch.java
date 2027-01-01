package pl.miko.asystent;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONArray;
import org.json.JSONObject;

// Raz dziennie pyta GitHuba o najnowsze wydanie, także przy zamkniętym Miku, i raz na wersję pokazuje powiadomienie. Nic o użytkowniku nie wysyła.
public class UpdateWatch extends BroadcastReceiver {
    private static final String API = "https://api.github.com/repos/czwartynski/Miko-/releases/latest", OURS = "https://github.com/czwartynski/Miko-/", CHANNEL = "miko-wersje";
    static final int NOTE = 1899999997; // 1899999998 to skrót dnia

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("update", Context.MODE_PRIVATE); }

    static void set(Context c, boolean on) {
        prefs(c).edit().putBoolean("on", on).apply(); AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent me = PendingIntent.getBroadcast(c, 0, new Intent(c, UpdateWatch.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        long now = System.currentTimeMillis(), last = prefs(c).getLong("last", 0); if (last == 0 || last > now) prefs(c).edit().putLong("last", last = now).apply();
        long first = Math.max(now + 15 * 60000, last + AlarmManager.INTERVAL_DAY); // ponowne uruchomienie Mika nie odsuwa sprawdzenia
        if (on) am.setInexactRepeating(AlarmManager.RTC, first, AlarmManager.INTERVAL_DAY, me); else am.cancel(me); // RTC: bez wybudzania telefonu
    }

    @Override
    public void onReceive(Context context, Intent i) {
        Context c = context.getApplicationContext(); if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction())) updated(c);
        if (!prefs(c).getBoolean("on", false)) return;
        if (i.getAction() != null) { set(c, true); return; } // po restarcie telefonu i po aktualizacji
        prefs(c).edit().putLong("last", System.currentTimeMillis()).apply(); PendingResult result = goAsync();
        new Thread(() -> { try { read(c, download()); } catch (Exception e) { android.util.Log.w("Miko", "sprawdzanie wersji: " + e.getClass().getSimpleName()); } finally { result.finish(); } }).start();
    }

    private static JSONObject download() throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(API).openConnection();
        try {
            h.setConnectTimeout(4000); h.setReadTimeout(4000); h.setRequestProperty("Accept", "application/vnd.github+json"); h.setRequestProperty("User-Agent", "Miko");
            if (h.getResponseCode() != 200) return new JSONObject();
            try (InputStream in = h.getInputStream()) { ByteArrayOutputStream out = new ByteArrayOutputStream(); byte[] b = new byte[8192]; for (int n; (n = in.read(b)) > 0;) out.write(b, 0, n); return new JSONObject(out.toString("UTF-8")); }
        } finally { h.disconnect(); }
    }

    static void read(Context c, JSONObject d) throws Exception {
        String version = d.optString("tag_name").replaceFirst("^v", ""), url = d.optString("html_url"); JSONArray files = d.optJSONArray("assets");
        for (int i = 0; files != null && i < files.length(); i++) if (files.getJSONObject(i).optString("name").endsWith(".apk")) url = files.getJSONObject(i).optString("browser_download_url");
        found(c, version, url);
    }

    static boolean newer(String a, String b) {
        String[] x = a.split("\\."), y = b.split("\\.");
        try { for (int i = 0; i < 3; i++) { int m = i < x.length ? Integer.parseInt(x[i]) : 0, n = i < y.length ? Integer.parseInt(y[i]) : 0; if (m != n) return m > n; } } catch (NumberFormatException e) { /* nieznany zapis wersji */ }
        return false;
    }

    // Co znalazło sprawdzanie w tle, żeby Miko pokazał znak w menu.
    static JSONObject known(Context c) { try { return new JSONObject(prefs(c).getString("known", "{}")); } catch (org.json.JSONException e) { return new JSONObject(); } }

    private static void channel(NotificationManager m) { if (Build.VERSION.SDK_INT >= 26) m.createNotificationChannel(new NotificationChannel(CHANNEL, "Nowe wersje Mika", NotificationManager.IMPORTANCE_DEFAULT)); }
    private static Intent openMiko(Context c) { return new Intent(c, MainActivity.class).setAction("miko.update").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP); }

    // Instalacja zamyka Mika, a Android nie pozwala mu otworzyć się samemu. Zostawiam więc powiadomienie.
    static void updated(Context c) {
        NotificationManager m = c.getSystemService(NotificationManager.class); m.cancel(NOTE);
        if (!prefs(c).getBoolean("installing", false)) return; prefs(c).edit().remove("installing").apply();
        String mine = ""; try { mine = c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (android.content.pm.PackageManager.NameNotFoundException e) { /* to my, więc zawsze jest */ }
        channel(m); m.notify(NOTE, new NotificationCompat.Builder(c, CHANNEL).setSmallIcon(android.R.drawable.stat_sys_download_done).setContentTitle("Miko jest zaktualizowany").setContentText("Masz wersję " + mine + ". Dotknij, aby otworzyć.")
            .setContentIntent(PendingIntent.getActivity(c, NOTE + 1, openMiko(c), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).setAutoCancel(true).build());
    }

    static synchronized void found(Context c, String version, String url) throws Exception {
        String mine = c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; NotificationManager m = c.getSystemService(NotificationManager.class);
        if (!url.startsWith(OURS) || !newer(version, mine == null ? "0" : mine)) return;
        prefs(c).edit().putString("known", new JSONObject().put("version", version).put("url", url).toString()).apply();
        if (version.equals(prefs(c).getString("told", ""))) return;
        if (QuietEnd.on(c)) return; // powiem po ciszy
        if (Build.VERSION.SDK_INT >= 33 && !m.areNotificationsEnabled()) return; // bez zgody nie zapisuję, że powiedziałem
        channel(m);
        PendingIntent open = PendingIntent.getActivity(c, NOTE, Updater.ours(url) ? openMiko(c).putExtra(MikoWidget.COMMAND, "update") : new Intent(Intent.ACTION_VIEW, Uri.parse(url)), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        m.notify(NOTE, new NotificationCompat.Builder(c, CHANNEL).setSmallIcon(android.R.drawable.stat_sys_download_done).setContentTitle("Jest nowa wersja: Miko " + version).setContentText(Updater.ours(url) ? "Dotknij, aby pobrać i zaktualizować." : "Dotknij, aby ją pobrać.").setContentIntent(open).setAutoCancel(true).build());
        prefs(c).edit().putString("told", version).apply();
    }
}
