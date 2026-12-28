package com.ozodjonov.money;

import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;

/** What the page can ask the phone for (src/app/phone.ts). Called from the web view's own thread. */
class Phone {
    protected final Context context;
    protected final Handler main = new Handler(Looper.getMainLooper());

    Phone(Context context) { this.context = context; }

    @JavascriptInterface public final boolean secure() { return isSecure(context); }
    @JavascriptInterface public void opened() {}
    @JavascriptInterface public String shared() { return ""; }
    @JavascriptInterface public void checked(int count) {}
    @JavascriptInterface public void close() {}

    @JavascriptInterface public final void logged(String day) {
        if (day != null && day.matches("|\\d{4}-\\d{2}-\\d{2}")) Prefs.of(context).edit().putString(Prefs.LOGGED, day).apply();
    }
    @JavascriptInterface public final String reminder() { return Prefs.reminder(context); }
    @JavascriptInterface public final void setReminder(String time) {
        if (time == null || !time.matches("|([01]\\d|2[0-3]):[0-5]\\d")) return;
        Prefs.of(context).edit().putString(Prefs.REMINDER, time).commit();
        Reminder.plan(context);
        if (!time.isEmpty()) main.post(this::askForNotifications);
    }
    @JavascriptInterface public final String wishes() {
        String pass = Prefs.wishes(context);
        return pass.isEmpty() || "off".equals(pass) ? pass : "on";
    }
    @JavascriptInterface public final void setWishes(String pass) {
        if (pass == null || !pass.matches("off|[0-9a-f]{64}")) return;
        Prefs.of(context).edit().putString(Prefs.WISHES, pass).commit();
        WishCheck.plan(context);
        if (!"off".equals(pass)) main.post(this::askForNotifications);
    }
    /** The owner is looking at the wishes, up to one that came at this moment. */
    @JavascriptInterface public final void wishesSeen(double newest) {
        Prefs.of(context).edit().putLong(Prefs.WISH_SEEN, Math.max((long) newest, Prefs.of(context).getLong(Prefs.WISH_SEEN, 0))).apply();
        context.getSystemService(NotificationManager.class).cancel(WishCheck.NOTE);
    }
    @JavascriptInterface public final boolean canNotify() {
        return context.getSystemService(NotificationManager.class).areNotificationsEnabled();
    }
    @JavascriptInterface public final boolean addButton() {
        AppWidgetManager widgets = context.getSystemService(AppWidgetManager.class);
        return widgets != null && widgets.isRequestPinAppWidgetSupported()
            && widgets.requestPinAppWidget(new ComponentName(context, AddButton.class), null, null);
    }

    protected void askForNotifications() {}

    static boolean isSecure(Context context) {
        return context.getSystemService(KeyguardManager.class).isDeviceSecure();
    }
}
