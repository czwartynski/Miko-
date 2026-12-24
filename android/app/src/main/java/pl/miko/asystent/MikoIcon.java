package pl.miko.asystent;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;

// Mały widżet: sama głowa Mika. Dotknięcie otwiera małe okno rozmowy i od razu włącza mikrofon.
public class MikoIcon extends AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_icon);
        v.setOnClickPendingIntent(R.id.widget_icon_root, MikoWidget.open(c, "listen"));
        m.updateAppWidget(ids, v);
    }
}
