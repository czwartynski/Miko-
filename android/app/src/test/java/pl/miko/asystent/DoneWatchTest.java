package pl.miko.asystent;

import static org.junit.Assert.*;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.Shadows;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowAlarmManager;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34, application = android.app.Application.class)
public class DoneWatchTest {
    private static final long MIN = 60000;
    private Context c; private NotificationManager nm; private AlarmManager am; private long now;

    @Before public void start() {
        c = RuntimeEnvironment.getApplication(); nm = c.getSystemService(NotificationManager.class); am = c.getSystemService(AlarmManager.class); now = System.currentTimeMillis();
        nm.createNotificationChannel(new NotificationChannel("k", "k", NotificationManager.IMPORTANCE_DEFAULT));
    }
    private void show(int id) { nm.notify(id, new Notification.Builder(c, "k").setSmallIcon(android.R.drawable.ic_dialog_info).build()); }
    private void nag(int id, long at) { am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, PendingIntent.getBroadcast(c, id, new Intent().setClassName(c, "com.capacitorjs.plugins.localnotifications.TimedNotificationPublisher"), PendingIntent.FLAG_CANCEL_CURRENT | PendingIntent.FLAG_MUTABLE)); }
    private void watch(String json) { MikoWidget.save(c, "{\"watch\":" + json + "}"); }
    private void run(String shared) throws Exception { DoneWatch.apply(c, DoneWatch.due(c, now), new JSONObject(shared), now); }
    private int tray() { return nm.getActiveNotifications().length; }
    private long alarmAt(int id) { for (ShadowAlarmManager.ScheduledAlarm a : Shadows.shadowOf(am).getScheduledAlarms()) if (a.operation != null && Shadows.shadowOf(a.operation).getRequestCode() == id && !own(a)) return a.triggerAtTime; return 0; }
    private boolean own(ShadowAlarmManager.ScheduledAlarm a) { return Shadows.shadowOf(a.operation).getSavedIntent().getComponent().getClassName().endsWith("DoneWatch"); }
    private long check() { for (ShadowAlarmManager.ScheduledAlarm a : Shadows.shadowOf(am).getScheduledAlarms()) if (a.operation != null && own(a)) return a.triggerAtTime; return 0; }
    private void once() { show(5); nag(6, now + 29 * MIN); nag(7, now + 59 * MIN); watch("[{\"id\":5,\"nids\":[5,6,7],\"repeat\":false,\"times\":[" + (now - MIN) + "]}]"); }
    private void daily() { show(9); nag(9, now + 1439 * MIN); watch("[{\"id\":9,\"nids\":[9],\"repeat\":true,\"times\":[" + (now - MIN) + "," + (now + 1439 * MIN) + "]}]"); }

    @Test public void zrobioneGasiJednorazowe() throws Exception { once(); assertTrue(check() > now && check() <= now + 40000); run("{\"R:5\":{\"t\":1,\"g\":1}}"); assertEquals(0, tray()); assertEquals(0, alarmAt(6)); assertEquals(0, alarmAt(7)); DoneWatch.plan(c); assertEquals(0, check()); }
    @Test public void bezPotwierdzeniaZostaje() throws Exception { once(); run("{\"R:5\":{\"t\":1,\"v\":{\"text\":\"x\",\"at\":" + (now - MIN) + "}}}"); run("{}"); assertEquals(1, tray()); assertEquals(now + 29 * MIN, alarmAt(6)); assertTrue(check() > now); }
    @Test public void odlozoneDzwoniPozniej() throws Exception {
        once(); long later = now + 60 * MIN; run("{\"R:5\":{\"t\":1,\"v\":{\"text\":\"x\",\"at\":" + later + "}}}");
        assertEquals(0, tray()); assertEquals(later, alarmAt(6)); assertEquals(0, alarmAt(7)); DoneWatch.plan(c); assertEquals(later + 20000, check()); assertEquals(0, DoneWatch.due(c, now).length());
    }
    @Test public void cykliczneZostajeNaJutro() throws Exception { daily(); run("{\"R:9\":{\"t\":1,\"v\":{\"last\":" + (now - 5000) + "}}}"); assertEquals(0, tray()); assertEquals(now + 1439 * MIN, alarmAt(9)); DoneWatch.plan(c); assertEquals(now + 1439 * MIN + 20000, check()); }
    @Test public void wczorajszePotwierdzenieNieGasi() throws Exception { daily(); run("{\"R:9\":{\"t\":1,\"v\":{\"last\":" + (now - 1440 * MIN) + "}}}"); assertEquals(1, tray()); }
    @Test public void innychPowiadomienNieRuszam() throws Exception { show(77); once(); run("{\"R:5\":{\"t\":1,\"g\":1}}"); assertEquals(1, tray()); assertEquals(77, nm.getActiveNotifications()[0].getId()); }
    @Test public void ciszaPrzesuwaIWraca() throws Exception {
        nag(5, now + 30 * MIN); nag(6, now + 40 * MIN); nag(8, now + 50 * MIN); long end = now + 120 * MIN;
        DoneWatch.move(c, new JSONArray("[{\"id\":5,\"at\":" + end + "},{\"id\":6,\"at\":0},{\"id\":99,\"at\":" + end + "}]"));
        assertEquals(end, alarmAt(5)); assertEquals(0, alarmAt(6)); assertEquals(now + 50 * MIN, alarmAt(8)); assertEquals(0, alarmAt(99));
        DoneWatch.move(c, new JSONArray("[{\"id\":5,\"at\":" + (now + 30 * MIN) + "}]")); assertEquals(now + 30 * MIN, alarmAt(5));
        DoneWatch.move(c, new JSONArray("[{\"id\":6,\"at\":" + (now + 40 * MIN) + "}]")); assertEquals(now + 40 * MIN, alarmAt(6));
    }
    @Test public void koniecCiszyMowiRaz() {
        QuietEnd.set(c, now + 60 * MIN, "W tym czasie w kalendarzu: Dentysta, 13:00."); assertTrue(QuietEnd.on(c)); QuietEnd q = new QuietEnd(); q.onReceive(c, new Intent()); q.onReceive(c, new Intent());
        assertEquals(1, tray()); assertEquals("Koniec ciszy", nm.getActiveNotifications()[0].getNotification().extras.getString("android.title")); QuietEnd.set(c, 0, ""); assertFalse(QuietEnd.on(c));
    }
    @Test public void budzikPodajeDniZegarowi() throws Exception {
        Intent i = AssistantPlugin.alarm(6, 30, "Praca", new JSONArray("[1,5,0]"));
        assertEquals(java.util.Arrays.asList(java.util.Calendar.MONDAY, java.util.Calendar.FRIDAY, java.util.Calendar.SUNDAY), i.getIntegerArrayListExtra("android.intent.extra.alarm.DAYS"));
        assertEquals(6, i.getIntExtra("android.intent.extra.alarm.HOUR", 0)); assertFalse(AssistantPlugin.alarm(7, 0, "", new JSONArray()).hasExtra("android.intent.extra.alarm.DAYS"));
    }
    @Test public void bezKontaNicNieRobi() { watch("[]"); assertEquals(0, check()); MikoWidget.save(c, "{}"); assertEquals(0, check()); }
}
