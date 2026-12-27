package com.oddlyinc.usbcam;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.hardware.usb.UsbConstants;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbDeviceConnection;
import android.hardware.usb.UsbManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.util.Log;
import java.io.IOException;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/** Stays on in the background: keeps track of plugged-in cameras and runs the server that oVision listens to. */
public class CamService extends Service implements Server.Source, Cam.Log {
    static final String SITE = "https://www.oddly-inc.com", PAGE = SITE + "/vision/ovision.html";
    static final String STOP = "com.oddlyinc.usbcam.STOP", GRANT = "com.oddlyinc.usbcam.GRANT", ASK = "ask", AGAIN = "again";
    private static final long REST = 10*60*1000L;

    static volatile CamService on;                               // the screen looks here; null when it's off
    private static final List<String> LOG = new ArrayList<String>();

    private UsbManager usb; private Server server; private Handler work; private HandlerThread workThread;
    private final Map<String, Cam> cams = new LinkedHashMap<String, Cam>();     // by where it's plugged in
    private final Set<String> waiting = new HashSet<String>(), asked = new HashSet<String>();
    private int version; private long alone = System.currentTimeMillis();
    volatile String trouble = "";

    private final BroadcastReceiver ears = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { work.removeCallbacks(looker); work.post(looker); }
    };
    private final Runnable looker = new Runnable() { @Override public void run() { try { look(); } catch (RuntimeException e) { add("looking: " + e); } work.removeCallbacks(this); work.postDelayed(this, 2500); } };   // and now and then, in case Android says nothing

    /** ask: show Android's question for a camera it hasn't asked about yet; again: also for one that got a no */
    static void start(Context c, boolean ask, boolean again) { c.startForegroundService(new Intent(c, CamService.class).putExtra(ASK, ask).putExtra(AGAIN, again)); }

    /** the secret that oVision has to know: made once, on this phone, and kept in this app */
    static synchronized String secret(Context c) {
        SharedPreferences p = c.getSharedPreferences("cam", MODE_PRIVATE); String s = p.getString("secret", null);
        if (s == null) { byte[] b = new byte[24]; new SecureRandom().nextBytes(b); StringBuilder h = new StringBuilder(); for (byte x : b) h.append(String.format(Locale.ROOT, "%02x", x & 255)); s = h.toString(); p.edit().putString("secret", s).commit(); }
        return s;
    }

    @Override public void onCreate() {
        super.onCreate();
        usb = (UsbManager) getSystemService(USB_SERVICE);
        workThread = new HandlerThread("usb"); workThread.start(); work = new Handler(workThread.getLooper());
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new NotificationChannel("on", getString(R.string.channel), NotificationManager.IMPORTANCE_LOW));
        IntentFilter f = new IntentFilter(); f.addAction(UsbManager.ACTION_USB_DEVICE_ATTACHED); f.addAction(UsbManager.ACTION_USB_DEVICE_DETACHED); f.addAction(GRANT);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(ears, f, RECEIVER_NOT_EXPORTED); else registerReceiver(ears, f);
        try { server = new Server(new HashSet<String>(Arrays.asList(SITE, "https://oddly-inc.com")), secret(this), this, this); server.start(Server.PORT); }
        catch (IOException e) { trouble = getString(R.string.port_taken); add("server: " + e); }
        on = this;
    }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Notification n = new Notification.Builder(this, "on").setSmallIcon(R.drawable.tiny).setContentTitle(getString(R.string.note)).setContentText(getString(R.string.note_more))
            .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE)).setOngoing(true)
            .addAction(new Notification.Action.Builder(null, getString(R.string.off), PendingIntent.getService(this, 1, new Intent(this, CamService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE)).build()).build();
        int device = ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE;
        // "camera" lets "While using the app" also cover the time that oVision is in front; Android allows it only when this starts from the screen
        try { startForeground(1, n, Build.VERSION.SDK_INT >= 30 ? device | ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA : device); }
        catch (RuntimeException e) { add("staying on without camera: " + e); try { startForeground(1, n, device); } catch (RuntimeException f) { add("staying on: " + f); } }
        if (i != null && STOP.equals(i.getAction())) { stopSelf(); return START_NOT_STICKY; }
        final boolean ask = i != null && i.getBooleanExtra(ASK, false), again = i != null && i.getBooleanExtra(AGAIN, false);
        work.post(new Runnable() { @Override public void run() { if (again) synchronized (cams) { asked.clear(); } looker.run(); if (ask) askNext(); } });
        return START_STICKY;
    }

    static boolean isWebcam(UsbDevice d) { for (int i = 0; i < d.getInterfaceCount(); i++) if (d.getInterface(i).getInterfaceClass() == UsbConstants.USB_CLASS_VIDEO) return true; return false; }

    private UsbDeviceConnection open(UsbDevice d) { try { return usb.openDevice(d); } catch (RuntimeException e) { add("opening: " + e.getMessage()); return null; } }   // Android's own "do I have permission" answer isn't always right, so just try

    /** compares what's plugged in with what we knew (always on the "usb" thread) */
    private void look() {
        Map<String, UsbDevice> now = new TreeMap<String, UsbDevice>();
        try { for (UsbDevice d : usb.getDeviceList().values()) if (isWebcam(d)) now.put(d.getDeviceName(), d); } catch (RuntimeException e) { add("usb: " + e); }
        List<Cam> gone = new ArrayList<Cam>(); boolean changed = false;
        synchronized (cams) {
            for (Iterator<Map.Entry<String, Cam>> it = cams.entrySet().iterator(); it.hasNext(); ) { Map.Entry<String, Cam> e = it.next(); if (!now.containsKey(e.getKey())) { gone.add(e.getValue()); it.remove(); changed = true; } }
            waiting.retainAll(now.keySet()); asked.retainAll(now.keySet());
        }
        for (Cam c : gone) { add(c.name + ": unplugged"); c.shut(); }
        for (final UsbDevice d : now.values()) {
            synchronized (cams) { if (cams.containsKey(d.getDeviceName())) continue; }
            UsbDeviceConnection c = open(d);
            if (c == null) { synchronized (cams) { waiting.add(d.getDeviceName()); } continue; }
            byte[] desc = c.getRawDescriptors(); c.close();
            String kind = String.format(Locale.ROOT, "%04x:%04x", d.getVendorId(), d.getProductId()), name = d.getProductName();
            Cam cam;
            synchronized (cams) {
                Set<String> ids = new HashSet<String>(); for (Cam x : cams.values()) ids.add(x.id);
                String cid = kind; for (int k = 2; ids.contains(cid); k++) cid = kind + "-" + k;                    // two of the same camera
                cam = new Cam(cid, (name == null || name.trim().isEmpty() ? "USB camera" : name.trim()) + " (" + kind + ")", desc == null ? new byte[0] : desc, new Cam.Opener() {
                    private UsbDeviceConnection held;
                    @Override public int open() { held = CamService.this.open(d); return held == null ? -1 : held.getFileDescriptor(); }
                    @Override public void close() { if (held != null) held.close(); held = null; }
                }, this);
                cams.put(d.getDeviceName(), cam); waiting.remove(d.getDeviceName()); changed = true;
            }
            StringBuilder m = new StringBuilder(); for (Uvc.Mode x : cam.uvc.modes) m.append(m.length() > 0 ? ", " : "").append(x); add(cam.name + ": " + (m.length() > 0 ? m : "no MJPEG sizes"));
            StringBuilder h = new StringBuilder(); if (desc != null) for (byte b : desc) h.append(String.format(Locale.ROOT, "%02x", b & 255)); add("descriptors " + h);
        }
        synchronized (cams) {
            if (changed) { version++; cams.notifyAll(); }
            if (!cams.isEmpty() || !waiting.isEmpty()) alone = System.currentTimeMillis(); else if (System.currentTimeMillis() - alone > REST) stopSelf();     // nothing plugged in for ten minutes
        }
        if (changed) askNext();
    }

    /** shows Android's "Allow USB Cam to access this device?" question, one camera at a time, once each */
    private void askNext() {
        synchronized (cams) { if (!MainActivity.showing) return; }
        for (UsbDevice d : usb.getDeviceList().values()) {
            synchronized (cams) { if (!waiting.contains(d.getDeviceName()) || !asked.add(d.getDeviceName())) continue; }
            try { usb.requestPermission(d, PendingIntent.getBroadcast(this, 2, new Intent(GRANT).setPackage(getPackageName()), PendingIntent.FLAG_MUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)); }
            catch (RuntimeException e) { add("asking: " + e); }
            return;
        }
    }

    boolean blocked() { synchronized (cams) { return !waiting.isEmpty(); } }
    @Override public List<Cam> cams() { synchronized (cams) { return new ArrayList<Cam>(cams.values()); } }
    @Override public int version() { synchronized (cams) { return version; } }
    @Override public void waitChange(int v, long ms) throws InterruptedException { synchronized (cams) { if (v == version) cams.wait(ms); } }
    @Override public void used() { }
    @Override public void add(String s) { Log.i("usbcam", s.length() > 200 ? s.substring(0, 200) : s); synchronized (LOG) { if (LOG.isEmpty() || !LOG.get(LOG.size() - 1).endsWith(s)) LOG.add(String.format(Locale.ROOT, "%tT ", System.currentTimeMillis()) + s); while (LOG.size() > 80) LOG.remove(0); } }

    static String details() {
        StringBuilder b = new StringBuilder("USB Cam ").append(BuildInfo.VERSION).append(", ").append(Build.MODEL).append(", Android ").append(Build.VERSION.RELEASE).append('\n');
        CamService s = on; if (s != null) for (Cam c : s.cams()) b.append(c.name).append(": ").append(c.state).append(", ").append(c.mode).append(", ").append(Math.round(c.fps)).append(" a second, good ").append(c.good).append(", damaged ").append(c.damaged).append(", lost packets ").append(c.lost).append("\n  settings: ").append(c.controls.text()).append('\n');
        synchronized (LOG) { for (String l : LOG) b.append(l).append('\n'); }
        return b.toString();
    }

    @Override public void onDestroy() {
        on = null; unregisterReceiver(ears); work.removeCallbacksAndMessages(null); workThread.quitSafely(); if (server != null) server.stop();
        final List<Cam> all = cams(); synchronized (cams) { cams.clear(); version++; cams.notifyAll(); }
        new Thread(new Runnable() { @Override public void run() { for (Cam c : all) c.shut(); } }).start();
        super.onDestroy();
    }
    @Override public IBinder onBind(Intent i) { return null; }
}
