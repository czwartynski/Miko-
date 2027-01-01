package pl.miko.asystent;

import static org.junit.Assert.*;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import org.json.JSONObject;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.Shadows;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34, application = android.app.Application.class)
public class UpdateWatchTest {
    private Context c; private NotificationManager nm; private AlarmManager am;
    @Before public void start() { c = RuntimeEnvironment.getApplication(); nm = c.getSystemService(NotificationManager.class); am = c.getSystemService(AlarmManager.class); }
    private JSONObject release(String v, String url) throws Exception { return new JSONObject("{\"tag_name\":\"v" + v + "\",\"html_url\":\"https://github.com/czwartynski/Miko-/releases\",\"assets\":[{\"name\":\"Miko.exe\",\"browser_download_url\":\"x\"},{\"name\":\"Miko.apk\",\"browser_download_url\":\"" + url + "\"}]}"); }
    private int tray() { return nm.getActiveNotifications().length; }

    @Test public void porownujeWersje() { assertTrue(UpdateWatch.newer("1.10.0", "1.9.9")); assertFalse(UpdateWatch.newer("1.9.0", "1.9.0")); assertFalse(UpdateWatch.newer("1.8.9", "1.9.0")); assertFalse(UpdateWatch.newer("", "1.9.0")); }

    @Test public void powiadamiaRazNaWersje() throws Exception {
        String ok = "https://github.com/czwartynski/Miko-/releases/download/v99.0.0/Miko.apk";
        UpdateWatch.read(c, release("99.0.0", "https://zly.example/Miko.apk")); assertEquals("obcy adres", 0, tray());
        UpdateWatch.read(c, release("99.0.0", ok)); assertEquals(1, tray());
        Intent open = Shadows.shadowOf(nm.getActiveNotifications()[0].getNotification().contentIntent).getSavedIntent(); assertEquals("update", open.getStringExtra(MikoWidget.COMMAND)); assertEquals(MainActivity.class.getName(), open.getComponent().getClassName());
        nm.cancelAll(); UpdateWatch.read(c, release("99.0.0", ok)); assertEquals("drugi raz cisza", 0, tray());
        UpdateWatch.read(c, release("99.1.0", ok)); assertEquals(1, tray()); UpdateWatch.read(c, new JSONObject()); assertEquals("99.1.0", UpdateWatch.known(c).optString("version")); assertEquals(ok, UpdateWatch.known(c).optString("url"));
    }

    @Test public void poInstalacjiMowiZeGotowe() {
        UpdateWatch.updated(c); assertEquals("instalacja ręczna bez powiadomienia", 0, tray());
        c.getSharedPreferences("update", Context.MODE_PRIVATE).edit().putBoolean("installing", true).commit(); new UpdateWatch().onReceive(c, new Intent(Intent.ACTION_MY_PACKAGE_REPLACED)); assertEquals(1, tray());
        nm.cancelAll(); new UpdateWatch().onReceive(c, new Intent(Intent.ACTION_MY_PACKAGE_REPLACED)); assertEquals("tylko raz", 0, tray());
    }

    @Test public void razDziennieIWylaczenie() {
        UpdateWatch.set(c, true); assertEquals(1, Shadows.shadowOf(am).getScheduledAlarms().size()); assertEquals(AlarmManager.INTERVAL_DAY, Shadows.shadowOf(am).getScheduledAlarms().get(0).interval);
        UpdateWatch.set(c, true); assertEquals(1, Shadows.shadowOf(am).getScheduledAlarms().size()); 
        android.content.SharedPreferences p = c.getSharedPreferences("update", Context.MODE_PRIVATE); long last = System.currentTimeMillis() - 20 * 3600000L; p.edit().putLong("last", last).commit(); UpdateWatch.set(c, true);
        assertEquals("ponowne uruchomienie nie odsuwa terminu", last + AlarmManager.INTERVAL_DAY, Shadows.shadowOf(am).getScheduledAlarms().get(0).triggerAtTime);
        UpdateWatch.set(c, false); assertEquals(0, Shadows.shadowOf(am).getScheduledAlarms().size());
    }
}
