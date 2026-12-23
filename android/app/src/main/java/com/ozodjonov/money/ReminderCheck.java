package com.ozodjonov.money;

import android.app.job.JobParameters;
import android.app.job.JobService;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;

/**
 * Before reminding, opens the page unseen so it can sync: the owner may have added something on the
 * laptop. The page answers only with a count. Without an answer in time, the reminder shows.
 */
public final class ReminderCheck extends JobService implements Page.Owner {
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable late = () -> end(0);
    private Page page;
    private JobParameters job;

    @Override public boolean onStartJob(JobParameters params) {
        job = params;
        main.postDelayed(late, 40_000);
        page = new Page(this, new Phone(this) {
            @Override @JavascriptInterface public void checked(int count) { main.post(() -> end(count)); }
        }, this);
        page.open("?check=1");
        return true;
    }
    @Override public boolean onStopJob(JobParameters params) { end(0); return false; }
    @Override public void failed() { end(0); }
    @Override public void gone() { end(0); }

    private void end(int count) {
        if (page == null) return;
        main.removeCallbacks(late);
        Page old = page;
        page = null;
        main.post(old::destroy);
        if (count <= 0 && !Prefs.loggedToday(this)) Reminder.show(this);
        jobFinished(job, false);
    }
}
