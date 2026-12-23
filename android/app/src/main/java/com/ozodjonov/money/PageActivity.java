package com.ozodjonov.money;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/** A screen that shows the private page, or a message over it. */
abstract class PageActivity extends Activity implements Page.Owner {
    protected Page page;
    private FrameLayout root;
    private LinearLayout cover;
    private TextView words;
    private Button button;
    private long loadedAt;

    protected abstract Phone phone();
    protected abstract String query();

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        // No screenshots, and nothing to see in the list of recent apps.
        if (!BuildConfig.DEBUG) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.page));
        makeCover();
        setContentView(root);
        Page.fit(this, root);
        load();
    }

    protected final void load() { load(query()); }

    private void load(String query) {
        if (page != null) { root.removeView(page); page.destroy(); }
        loadedAt = SystemClock.elapsedRealtime();
        page = new Page(this, phone(), this);
        root.addView(page, 0, new FrameLayout.LayoutParams(-1, -1));
        hideCover();
        if (query != null) page.open(query);
    }

    private void makeCover() {
        float dp = getResources().getDisplayMetrics().density;
        cover = new LinearLayout(this);
        cover.setOrientation(LinearLayout.VERTICAL);
        cover.setGravity(Gravity.CENTER);
        cover.setPadding((int) (32 * dp), 0, (int) (32 * dp), 0);
        cover.setBackgroundColor(getColor(R.color.page));
        cover.setClickable(true);
        words = new TextView(this);
        words.setTextSize(18);
        words.setTextColor(getColor(R.color.ink));
        words.setGravity(Gravity.CENTER);
        button = new Button(this);
        button.setAllCaps(false);
        button.setTextSize(17);
        button.setTextColor(getColor(R.color.on_accent));
        button.setBackgroundResource(R.drawable.button);
        button.setStateListAnimator(null);
        LinearLayout.LayoutParams size = new LinearLayout.LayoutParams((int) (220 * dp), (int) (54 * dp));
        size.topMargin = (int) (24 * dp);
        cover.addView(words);
        cover.addView(button, size);
        cover.setVisibility(View.GONE);
        root.addView(cover, new FrameLayout.LayoutParams(-1, -1));
    }

    /** Hides the page completely, also from screen readers. */
    protected final void showCover(int text, int action, Runnable then) {
        words.setText(text);
        button.setText(action);
        button.setOnClickListener(v -> then.run());
        cover.setVisibility(View.VISIBLE);
        page.setVisibility(View.INVISIBLE);
    }
    protected void hideCover() {
        cover.setVisibility(View.GONE);
        page.setVisibility(View.VISIBLE);
    }

    @Override public void failed() { showCover(R.string.offline, R.string.try_again, this::load); }
    /** Android stopped the web view, usually to free memory: open the page again, but not over and over. */
    @Override public void gone() {
        boolean soon = SystemClock.elapsedRealtime() - loadedAt < 30_000;
        load(soon ? null : query());
        if (soon) failed();
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        if (request == Page.PICK_FILE) page.picked(WebChromeClient.FileChooserParams.parseResult(result, data));
        else super.onActivityResult(request, result, data);
    }

    @Override public void onBackPressed() {
        page.evaluateJavascript("!!(window.ozBack && ozBack())", closed -> {
            if ("true".equals(closed)) return;
            if (page.canGoBack()) page.goBack(); else leave();
        });
    }
    protected void leave() { finish(); }

    @Override protected void onPause() { super.onPause(); CookieManager.getInstance().flush(); }
    @Override protected void onDestroy() { root.removeView(page); page.destroy(); super.onDestroy(); }
}
