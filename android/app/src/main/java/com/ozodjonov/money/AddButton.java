package com.ozodjonov.money;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Build;
import android.util.SizeF;
import android.widget.RemoteViews;
import java.util.Map;

/** The home-screen button. It opens the number pad and shows nothing private. */
public final class AddButton extends AppWidgetProvider {
    @Override public void onUpdate(Context c, AppWidgetManager widgets, int[] ids) {
        RemoteViews wide = button(c, R.layout.add_button);
        widgets.updateAppWidget(ids, Build.VERSION.SDK_INT < 31 ? wide
            : new RemoteViews(Map.of(new SizeF(40, 40), button(c, R.layout.add_button_small), new SizeF(150, 40), wide)));
    }
    private static RemoteViews button(Context c, int layout) {
        RemoteViews views = new RemoteViews(c.getPackageName(), layout);
        views.setOnClickPendingIntent(android.R.id.background, PendingIntent.getActivity(c, 0, QuickActivity.intent(c), PendingIntent.FLAG_IMMUTABLE));
        return views;
    }
}
