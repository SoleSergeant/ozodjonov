package com.ozodjonov.money;

import android.annotation.SuppressLint;
import android.app.PendingIntent;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/** "Add payment" in Quick Settings. On a locked phone it asks to unlock first. */
public final class AddTile extends TileService {
    @Override public void onStartListening() {
        Tile tile = getQsTile();
        if (tile == null) return;
        tile.setState(Tile.STATE_INACTIVE);
        tile.updateTile();
    }
    @Override public void onClick() { if (isLocked()) unlockAndRun(this::open); else open(); }

    @SuppressLint("StartActivityAndCollapseDeprecated")
    @SuppressWarnings("deprecation")
    private void open() {
        if (Build.VERSION.SDK_INT >= 34) startActivityAndCollapse(PendingIntent.getActivity(this, 1, QuickActivity.intent(this), PendingIntent.FLAG_IMMUTABLE));
        else startActivityAndCollapse(QuickActivity.intent(this));
    }
}
