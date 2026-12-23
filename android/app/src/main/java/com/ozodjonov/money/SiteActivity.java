package com.ozodjonov.money;

import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/** The website admin, for signing in with GitHub so the app can publish. It can't reach OzPhone. */
public final class SiteActivity extends Activity {
    private WebView view;
    private long leftAt;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        if (!BuildConfig.DEBUG) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.page));
        view = new WebView(this);
        Page.strict(view);
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                Uri to = request.getUrl();
                boolean gitHub = "https".equals(to.getScheme()) && "github.com".equals(to.getHost());
                if (!request.isForMainFrame() || gitHub || Page.isSite(to)) return false;
                Page.openOutside(SiteActivity.this, to);
                return true;
            }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) { finish(); return true; }
        });
        root.addView(view, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        Page.fit(this, root);
        view.loadUrl(BuildConfig.SITE + "/keystatic");
    }

    @Override public void onBackPressed() { if (view.canGoBack()) view.goBack(); else finish(); }
    // Money is also on a page in here, so this closes after a minute away and the app behind it locks.
    // A minute is enough to fetch a GitHub code from another app.
    @Override protected void onStop() { super.onStop(); leftAt = SystemClock.elapsedRealtime(); }
    @Override protected void onRestart() {
        super.onRestart();
        if (SystemClock.elapsedRealtime() - leftAt >= MainActivity.AWAY_MS) { view.setVisibility(android.view.View.INVISIBLE); finish(); }
    }
    @Override protected void onPause() { super.onPause(); CookieManager.getInstance().flush(); }
    @Override protected void onDestroy() { view.destroy(); super.onDestroy(); }
}
