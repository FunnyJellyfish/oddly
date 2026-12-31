package com.oddlyinc.ocall;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

/** Keeps this app awake behind oVision until you turn it off. */
public class OnService extends Service {
    static final String STOP = "com.oddlyinc.ocall.STOP";
    static void start(Context c) { Hub.keep(c, true); c.startForegroundService(new Intent(c, OnService.class)); }
    static void off(Context c) { Hub.keep(c, false); c.stopService(new Intent(c, OnService.class)); Hub.stop(); }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new NotificationChannel("on", getString(R.string.channel), NotificationManager.IMPORTANCE_LOW));
        Notification n = new Notification.Builder(this, "on").setSmallIcon(R.drawable.tiny).setContentTitle(getString(R.string.note)).setContentText(getString(R.string.note_more))
            .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE)).setOngoing(true)
            .addAction(new Notification.Action.Builder(null, getString(R.string.off), PendingIntent.getService(this, 1, new Intent(this, OnService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE)).build()).build();
        try { if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE); else startForeground(1, n); }
        catch (RuntimeException e) { Hub h = Hub.on; if (h != null) h.log("staying on: " + e); }
        if (i != null && STOP.equals(i.getAction())) { off(this); return START_NOT_STICKY; }
        Hub.wake(this); return START_STICKY;
    }
    @Override public IBinder onBind(Intent i) { return null; }
}
