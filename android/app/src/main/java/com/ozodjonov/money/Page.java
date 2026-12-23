package com.ozodjonov.money;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** The private page (www.ozodjonov.com/app) in a web view that can go nowhere else. */
@SuppressLint("ViewConstructor")
final class Page extends WebView {
    static final int PICK_FILE = 7;
    static final Uri SITE = Uri.parse(BuildConfig.SITE);

    interface Owner {
        void failed(); // the page couldn't be opened
        void gone(); // Android stopped the web view; this one can't be used again
    }

    private ValueCallback<Uri[]> picking;

    @SuppressLint("SetJavaScriptEnabled")
    Page(Context context, Phone phone, Owner owner) {
        super(context);
        strict(this);
        setBackgroundColor(context.getColor(R.color.page));
        // Only this page sees OzPhone: every other address is opened outside this web view.
        addJavascriptInterface(phone, "OzPhone");
        setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return leave(context, request.getUrl());
            }
            @Override public void onPageStarted(WebView view, String url, Bitmap icon) {
                if (!isApp(Uri.parse(url))) { view.stopLoading(); owner.failed(); }
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) owner.failed();
            }
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                owner.gone();
                return true;
            }
        });
        setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                picked(null);
                if (!(context instanceof Activity)) return false;
                picking = callback;
                try {
                    ((Activity) context).startActivityForResult(params.createIntent(), PICK_FILE);
                } catch (ActivityNotFoundException e) {
                    picked(null);
                }
                return true;
            }
        });
    }

    void picked(Uri[] files) {
        if (picking != null) picking.onReceiveValue(files);
        picking = null;
    }

    void open(String query) { loadUrl(BuildConfig.SITE + "/app" + query); }

    @SuppressLint("SetJavaScriptEnabled")
    static void strict(WebView view) {
        WebSettings s = view.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(view, false);
    }

    static boolean isSite(Uri u) {
        return SITE.getScheme().equals(u.getScheme()) && SITE.getAuthority().equals(u.getAuthority());
    }
    static boolean isApp(Uri u) {
        String path = u.getPath();
        return isSite(u) && ("/app".equals(path) || "/app/".equals(path));
    }

    /** True when the address isn't the app's own page: it was opened somewhere else instead. */
    private static boolean leave(Context context, Uri to) {
        if (isApp(to)) return false;
        String path = to.getPath() == null ? "" : to.getPath();
        if (isSite(to) && path.startsWith("/keystatic")) {
            // The admin has the whole Money page in it, so only the unlocked app may open it.
            if (context instanceof MainActivity) context.startActivity(new Intent(context, SiteActivity.class));
        } else {
            openOutside(context, to);
        }
        return true;
    }

    static void openOutside(Context context, Uri to) {
        if (!"https".equals(to.getScheme())) return;
        try {
            context.startActivity(new Intent(Intent.ACTION_VIEW, to).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException ignored) { /* no browser */ }
    }

    /** Keeps the page clear of the status bar, the camera, the gesture bar and the keyboard. */
    static void fit(Activity activity, View root) {
        if (Build.VERSION.SDK_INT < 30) { root.setFitsSystemWindows(true); return; }
        activity.getWindow().setDecorFitsSystemWindows(false);
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            android.graphics.Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsets.CONSUMED;
        });
    }
}
