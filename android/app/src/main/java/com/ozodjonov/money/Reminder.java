package com.ozodjonov.money;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import java.time.LocalTime;
import java.time.ZonedDateTime;

/** The evening reminder: only when nothing was added that day. It never shows an amount. */
public final class Reminder extends BroadcastReceiver {
    static final String TIME = "com.ozodjonov.money.REMIND";

    @Override public void onReceive(Context c, Intent intent) {
        if (TIME.equals(intent.getAction()) && !Prefs.loggedToday(c)) {
            JobInfo.Builder job = new JobInfo.Builder(1, new ComponentName(c, ReminderCheck.class));
            if (Build.VERSION.SDK_INT >= 31) job.setExpedited(true); else job.setOverrideDeadline(0);
            c.getSystemService(JobScheduler.class).schedule(job.build());
        }
        plan(c);
    }

    /** Sets the next reminder, or none when it's off. */
    static void plan(Context c) {
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        PendingIntent remind = PendingIntent.getBroadcast(c, 0, new Intent(c, Reminder.class).setAction(TIME), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        String time = Prefs.reminder(c);
        if (time.isEmpty()) { alarms.cancel(remind); return; }
        long at = next(ZonedDateTime.now(), LocalTime.parse(time)).toInstant().toEpochMilli();
        // Without an exact alarm Android may be up to an hour late.
        if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, remind);
        else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, remind);
    }
    static ZonedDateTime next(ZonedDateTime now, LocalTime time) {
        ZonedDateTime today = now.with(time);
        return today.isAfter(now) ? today : now.toLocalDate().plusDays(1).atTime(time).atZone(now.getZone());
    }

    static void show(Context c) {
        NotificationManager notes = c.getSystemService(NotificationManager.class);
        notes.createNotificationChannel(new NotificationChannel("reminder", c.getString(R.string.reminder_channel), NotificationManager.IMPORTANCE_DEFAULT));
        notes.notify(1, new Notification.Builder(c, "reminder").setSmallIcon(R.drawable.plus)
            .setContentTitle(c.getString(R.string.reminder_title)).setContentText(c.getString(R.string.reminder_text))
            .setColor(c.getColor(R.color.accent)).setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c, 2, QuickActivity.intent(c), PendingIntent.FLAG_IMMUTABLE)).build());
    }
}
