package com.ozodjonov.money;

import android.Manifest;
import android.app.KeyguardManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.SystemClock;
import android.webkit.JavascriptInterface;

/** The whole app, behind the phone's fingerprint or screen lock. */
public final class MainActivity extends PageActivity {
    static final String WISHES = "com.ozodjonov.money.WISHES";
    private static final int CONFIRM = 8;
    static final long AWAY_MS = 60_000;
    private static long leftAt = -1; // -1: never unlocked since the app started
    private boolean locked, asking, failed;

    @Override protected Phone phone() {
        return new Phone(this) {
            @Override @JavascriptInterface public void opened() {
                main.post(() -> {
                    Reminder.plan(MainActivity.this);
                    WishCheck.plan(MainActivity.this);
                    SharedPreferences prefs = Prefs.of(MainActivity.this);
                    if (prefs.getBoolean(Prefs.ASKED, false) || Prefs.reminder(MainActivity.this).isEmpty()) return;
                    prefs.edit().putBoolean(Prefs.ASKED, true).apply();
                    askForNotifications();
                });
            }
            @Override protected void askForNotifications() {
                if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 0);
            }
        };
    }
    @Override protected String query() { return WISHES.equals(getIntent().getAction()) ? "#wishes" : ""; }
    /** A tapped notification while the app was already running. The page stays covered until it's unlocked. */
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (WISHES.equals(intent.getAction())) page.evaluateJavascript("location.hash = 'wishes'", null);
    }

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        locked = true;
    }

    @Override protected void onStart() {
        super.onStart();
        if (!Phone.isSecure(this)) { locked = false; if (!failed) hideCover(); return; }
        if (leftAt < 0 || SystemClock.elapsedRealtime() - leftAt >= AWAY_MS) locked = true;
        else if (!asking) unlocked();
        if (locked) cover();
    }
    @Override protected void onResume() {
        super.onResume();
        if (locked && !asking && Phone.isSecure(this)) ask();
    }
    @Override protected void onStop() {
        super.onStop();
        if (!locked) leftAt = SystemClock.elapsedRealtime();
    }

    private void cover() { showCover(R.string.app_name, R.string.unlock, this::ask); }
    @Override protected void hideCover() { if (!locked) super.hideCover(); }
    @Override public void failed() { failed = true; if (!locked) super.failed(); }

    private void unlocked() {
        locked = asking = false;
        leftAt = SystemClock.elapsedRealtime();
        if (failed) retry(); else hideCover();
    }
    private void retry() { failed = false; load(); }
    @Override public void gone() { failed = false; super.gone(); if (locked) cover(); }

    @SuppressWarnings("deprecation")
    private void ask() {
        if (asking) return;
        asking = true;
        if (Build.VERSION.SDK_INT < 29) {
            Intent confirm = getSystemService(KeyguardManager.class).createConfirmDeviceCredentialIntent(getString(R.string.unlock_title), null);
            if (confirm == null) unlocked(); else startActivityForResult(confirm, CONFIRM);
            return;
        }
        BiometricPrompt.Builder prompt = new BiometricPrompt.Builder(this).setTitle(getString(R.string.unlock_title)).setConfirmationRequired(false);
        if (Build.VERSION.SDK_INT >= 30) prompt.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
        else prompt.setDeviceCredentialAllowed(true);
        prompt.build().authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) { unlocked(); }
            @Override public void onAuthenticationError(int code, CharSequence message) { waitForTap(); }
        });
    }
    /** Stays covered. `asking` ends a moment later, so returning from the prompt doesn't ask again by itself. */
    private void waitForTap() { getWindow().getDecorView().postDelayed(() -> asking = false, 400); }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        if (request != CONFIRM) super.onActivityResult(request, result, data);
        else if (result == RESULT_OK) unlocked();
        else waitForTap();
    }

    @Override public void onBackPressed() { if (locked) leave(); else super.onBackPressed(); }
    @Override protected void leave() { moveTaskToBack(true); }
}
