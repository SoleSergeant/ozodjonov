package com.ozodjonov.money;

import android.content.Context;
import android.content.SharedPreferences;
import java.time.LocalDate;

/** The few things the phone itself remembers. Never an amount or a shop. */
final class Prefs {
    static final String REMINDER = "reminder", LOGGED = "logged", ASKED = "asked",
        WISHES = "wishes", // the pass for asking how many wishes wait; "off", or empty when there is none
        WISH_SEEN = "wishSeen"; // when the newest wish the owner was told about came

    static SharedPreferences of(Context c) { return c.getSharedPreferences("money", Context.MODE_PRIVATE); }
    static String reminder(Context c) { return of(c).getString(REMINDER, "21:00"); }
    static String wishes(Context c) { return of(c).getString(WISHES, ""); }
    static boolean loggedToday(Context c) { return LocalDate.now().toString().equals(of(c).getString(LOGGED, "")); }
}
