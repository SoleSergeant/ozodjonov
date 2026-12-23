package com.ozodjonov.money;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import org.json.JSONException;
import org.json.JSONObject;

/** Adds one payment, then closes. From the home-screen button, the Quick Settings tile or the Share menu. */
public final class QuickActivity extends PageActivity {
    private static final int MOST = 20 * 1024 * 1024;
    private volatile Intent given;

    static Intent intent(Context c) {
        return new Intent(c, QuickActivity.class).setAction(Intent.ACTION_VIEW).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
    }

    @Override protected void onCreate(Bundle saved) {
        given = Intent.ACTION_SEND.equals(getIntent().getAction()) ? getIntent() : null;
        super.onCreate(saved);
    }

    @Override protected String query() { return "?quick=1"; }
    @Override protected Phone phone() {
        return new Phone(this) {
            @Override @JavascriptInterface public String shared() { return read(); }
            @Override @JavascriptInterface public void close() { main.post(QuickActivity.this::finishAndRemoveTask); }
        };
    }
    @Override protected void leave() { finishAndRemoveTask(); }

    /** What another app shared, as JSON for the page. It is never saved. */
    @SuppressWarnings("deprecation")
    private String read() {
        Intent from = given;
        if (from == null) return "";
        try {
            Uri file = from.getParcelableExtra(Intent.EXTRA_STREAM);
            String type = from.getType();
            // Only other apps' files, through their own provider: never a path to one of ours.
            if (file != null && "content".equals(file.getScheme()) && type != null && type.startsWith("image/")) {
                try (InputStream in = getContentResolver().openInputStream(file)) {
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    byte[] part = new byte[65536];
                    for (int n; in != null && (n = in.read(part)) > 0; ) {
                        out.write(part, 0, n);
                        if (out.size() > MOST) return "";
                    }
                    return new JSONObject().put("type", "image/*".equals(type) ? "image/png" : type)
                        .put("data", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)).toString();
                }
            }
            CharSequence text = from.getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (text == null || text.length() == 0) return "";
            return new JSONObject().put("text", text.toString().substring(0, Math.min(text.length(), 5000))).toString();
        } catch (IOException | JSONException | RuntimeException e) {
            return ""; // the page then opens the number pad
        }
    }
}
