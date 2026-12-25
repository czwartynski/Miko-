package pl.miko.asystent;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationCompat;

// Koniec „nie przeszkadzaj” przy zamkniętym Miku: jedno powiadomienie o spotkaniach, które minęły. Przypomnienia dzwonią same.
public class QuietEnd extends BroadcastReceiver {
    private static final int NOTE = 1899999995; private static final String CHANNEL = "miko-cisza";

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("cisza", Context.MODE_PRIVATE); }

    static boolean on(Context c) { return prefs(c).getLong("until", 0) > System.currentTimeMillis(); }

    static void set(Context c, long until, String note) {
        prefs(c).edit().putLong("until", until).putString("note", note).apply(); AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent me = PendingIntent.getBroadcast(c, 0, new Intent(c, QuietEnd.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (until > System.currentTimeMillis() && !note.isEmpty()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, until, me); else am.cancel(me);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        String note = prefs(c).getString("note", ""); if (note.isEmpty()) return; prefs(c).edit().putString("note", "").apply();
        NotificationManager m = c.getSystemService(NotificationManager.class); if (Build.VERSION.SDK_INT >= 33 && !m.areNotificationsEnabled()) return;
        if (Build.VERSION.SDK_INT >= 26) m.createNotificationChannel(new NotificationChannel(CHANNEL, "Koniec ciszy", NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open = PendingIntent.getActivity(c, NOTE, new Intent(c, MainActivity.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        m.notify(NOTE, new NotificationCompat.Builder(c, CHANNEL).setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("Koniec ciszy").setContentText(note).setStyle(new NotificationCompat.BigTextStyle().bigText(note)).setContentIntent(open).setAutoCancel(true).build());
    }
}
