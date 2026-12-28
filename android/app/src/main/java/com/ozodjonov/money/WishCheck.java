package com.ozodjonov.money;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Asks the website every 15 minutes (as often as Android allows) whether a New Year wish is waiting.
 * It only learns how many there are: the wishes are read in the app, behind its lock.
 */
public final class WishCheck extends JobService {
    private static final int JOB = 2;
    static final int NOTE = 2;

    /** Starts the check, or stops it when it's off. */
    static void plan(Context c) {
        JobScheduler jobs = c.getSystemService(JobScheduler.class);
        String pass = Prefs.wishes(c);
        if (pass.isEmpty() || "off".equals(pass)) { jobs.cancel(JOB); return; }
        if (jobs.getPendingJob(JOB) != null) return; // planning again would start the wait over
        jobs.schedule(new JobInfo.Builder(JOB, new ComponentName(c, WishCheck.class))
            .setPeriodic(JobInfo.getMinPeriodMillis()).setPersisted(true).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
    }

    @Override public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            try { check(); } catch (IOException | JSONException e) { /* the next check tries again */ }
            jobFinished(params, false);
        }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters params) { return false; }

    private void check() throws IOException, JSONException {
        String pass = Prefs.wishes(this);
        if (pass.isEmpty() || "off".equals(pass)) return;
        HttpURLConnection site = (HttpURLConnection) new URL(BuildConfig.SITE + "/api/app/wishes").openConnection();
        try {
            site.setConnectTimeout(15_000);
            site.setReadTimeout(15_000);
            site.setInstanceFollowRedirects(false);
            site.setRequestProperty("Authorization", "Bearer " + pass);
            int status = site.getResponseCode();
            if (status == 401) { // the pass no longer works: the app gets a new one when it's next opened
                Prefs.of(this).edit().putString(Prefs.WISHES, "").apply();
                getSystemService(JobScheduler.class).cancel(JOB);
                return;
            }
            if (status != 200) return;
            byte[] some = new byte[200];
            int length = 0;
            for (int n; length < some.length && (n = site.getInputStream().read(some, length, some.length - length)) > 0; ) length += n;
            JSONObject answer = new JSONObject(new String(some, 0, length, StandardCharsets.UTF_8));
            long newest = answer.getLong("newest");
            if (newest <= Prefs.of(this).getLong(Prefs.WISH_SEEN, 0)) return;
            Prefs.of(this).edit().putLong(Prefs.WISH_SEEN, newest).apply();
            show(answer.getInt("waiting"));
        } finally {
            site.disconnect();
        }
    }

    private void show(int waiting) {
        NotificationManager notes = getSystemService(NotificationManager.class);
        notes.createNotificationChannel(new NotificationChannel("wishes", getString(R.string.wish_channel), NotificationManager.IMPORTANCE_DEFAULT));
        Intent open = new Intent(this, MainActivity.class).setAction(MainActivity.WISHES);
        notes.notify(NOTE, new Notification.Builder(this, "wishes").setSmallIcon(R.drawable.plus)
            .setContentTitle(getResources().getQuantityString(R.plurals.wish_title, waiting, waiting)).setContentText(getString(R.string.wish_text))
            .setColor(getColor(R.color.accent)).setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(this, 3, open, PendingIntent.FLAG_IMMUTABLE)).build());
    }
}
