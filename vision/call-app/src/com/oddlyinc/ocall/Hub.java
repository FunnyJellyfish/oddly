package com.oddlyinc.ocall;

import android.Manifest;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.ContactsContract.CommonDataKinds.Phone;
import android.provider.Settings;
import android.telecom.TelecomManager;
import android.telephony.SmsManager;
import android.telephony.SubscriptionManager;
import android.telephony.TelephonyCallback;
import android.telephony.TelephonyManager;
import android.util.Log;
import java.io.IOException;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** What oVision can ask for, and what it hears back. Everything here runs on the app's main thread except the contacts,
    which are read on the asking page's own thread. Names, numbers and texts are only ever in memory and on the line to
    oVision; the log below holds neither. */
final class Hub implements Server.Handler {
    static final String SITE = "https://www.oddly-inc.com", PAGE = SITE + "/vision/ovision.html", CHROME = "com.android.chrome";
    static volatile Hub on;
    private static final List<String> LOG = new ArrayList<String>();

    final Context c; private final Handler main = new Handler(Looper.getMainLooper()); private Server server; volatile String trouble = "";
    private final TelephonyManager tm; private final TelecomManager telecom; private Listener listening;
    private final Map<String, JSONObject> recent = new LinkedHashMap<String, JSONObject>();      // the last texts, for a page that comes back
    private final Map<Integer, Sending> sending = new HashMap<Integer, Sending>(); private int nextSend = 1;
    private final LinkedList<Long> sentAt = new LinkedList<Long>(); private long calledAt = -60000;
    private String state = "idle", who = "", noteKey = ""; private long since; private PendingIntent speaker; private boolean outgoing, loud, wantBack, pwa; private int trips; private long backUntil;

    /* ---- on and off ---- */
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("ocall", Context.MODE_PRIVATE); }
    static void keep(Context c, boolean v) { prefs(c).edit().putBoolean("on", v).commit(); }
    /** awake, unless it was turned off */
    static synchronized Hub wake(Context c) { if (on == null && prefs(c).getBoolean("on", false)) on = new Hub(c.getApplicationContext()); if (on != null) on.listen(); return on; }
    static synchronized void stop() { if (on != null) on.shut(); on = null; }

    /** the secret that oVision has to know: made once, on this phone, and kept in this app */
    static synchronized String secret(Context c) {
        SharedPreferences p = prefs(c); String s = p.getString("secret", null);
        if (s == null) s = fresh(c); return s;
    }
    /** a new secret: whoever was connected before no longer is */
    static synchronized String fresh(Context c) { byte[] b = new byte[24]; new SecureRandom().nextBytes(b); StringBuilder h = new StringBuilder(); for (byte x : b) h.append(String.format(Locale.ROOT, "%02x", x & 255)); prefs(c).edit().putString("secret", h.toString()).commit(); return h.toString(); }

    private Hub(Context c) {
        this.c = c; lineThread.start(); line = new Handler(lineThread.getLooper()); tm = (TelephonyManager) c.getSystemService(Context.TELEPHONY_SERVICE); telecom = (TelecomManager) c.getSystemService(Context.TELECOM_SERVICE);
        IntentFilter f = new IntentFilter(SENT); if (Build.VERSION.SDK_INT >= 33) c.registerReceiver(sent, f, Context.RECEIVER_NOT_EXPORTED); else c.registerReceiver(sent, f);
        try { server = new Server(new HashSet<String>(Arrays.asList(SITE, "https://oddly-inc.com")), secret(c), this); server.start(Server.PORT); }
        catch (IOException e) { trouble = c.getString(R.string.port_taken); log("server: " + e); server = null; }
    }
    private void shut() { if (server != null) server.stop(); try { c.unregisterReceiver(sent); } catch (RuntimeException ignored) {} if (listening != null) tm.unregisterTelephonyCallback(listening); listening = null; main.removeCallbacksAndMessages(null); lineThread.quitSafely(); }
    boolean linked() { return server != null && server.anyone(); }

    /* ---- what's allowed ---- */
    static boolean has(Context c, String p) { return c.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }
    static boolean canCall(Context c) { return has(c, Manifest.permission.CALL_PHONE) && has(c, Manifest.permission.READ_PHONE_STATE) && has(c, Manifest.permission.ANSWER_PHONE_CALLS); }
    static boolean canName(Context c) { return has(c, Manifest.permission.READ_CONTACTS); }
    static boolean canText(Context c) { return has(c, Manifest.permission.SEND_SMS); }
    static boolean canHear(Context c) { android.app.NotificationManager nm = (android.app.NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); return nm.isNotificationListenerAccessGranted(Ears.name(c)); }
    static boolean canReturn(Context c) { return Settings.canDrawOverlays(c); }

    private JSONObject can() throws JSONException {
        return new JSONObject().put("call", canCall(c)).put("names", canName(c)).put("text", canText(c)).put("hear", canHear(c)).put("back", canReturn(c)).put("sim", tm != null && tm.getSimState() == TelephonyManager.SIM_STATE_READY);
    }
    private String lastCan = "";
    /** something was allowed or taken back */
    void changed() { main.post(new Runnable() { @Override public void run() { listen(); try { String n = can().toString(); if (!n.equals(lastCan)) { lastCan = n; tell(new JSONObject().put("t", "can").put("can", can())); } } catch (JSONException ignored) {} } }); }

    /* ---- the line ---- */
    // one thread writes, so messages arrive in the order they happened
    private final HandlerThread lineThread = new HandlerThread("line"); private final Handler line;
    private void tell(JSONObject o) { final Server s = server; final String t = o.toString(); if (s != null) line.post(new Runnable() { @Override public void run() { s.tell(t); } }); }
    private void done(Server.Page p, String id, String why) { try { say(p, new JSONObject().put("t", "done").put("id", id).put("why", why)); } catch (JSONException ignored) {} }
    private void say(final Server.Page p, JSONObject o) { final String t = o.toString(); line.post(new Runnable() { @Override public void run() { p.say(t); } }); }

    @Override public void joined(final Server.Page p) {
        main.post(new Runnable() { @Override public void run() { try { listen(); JSONArray l = new JSONArray(); for (JSONObject x : recent.values()) l.put(x); say(p, new JSONObject().put("t", "hello").put("app", 1).put("can", can()).put("call", call()).put("texts", l)); } catch (JSONException ignored) {} } });
    }
    @Override public void left(Server.Page p) { }
    @Override public void heard(final Server.Page p, String text) {
        final JSONObject m; try { m = new JSONObject(text); } catch (JSONException e) { log("didn't understand a message"); return; }
        if ("contacts".equals(m.optString("t"))) { contacts(p); return; }
        main.post(new Runnable() { @Override public void run() { try { ask(p, m); } catch (RuntimeException e) { log("asked: " + e.getClass().getSimpleName()); done(p, m.optString("id"), "failed"); } } });
    }
    private void ask(Server.Page p, JSONObject m) {
        String t = m.optString("t"), id = m.optString("id");
        if (t.equals("call")) done(p, id, place(m.optString("to"), m.optString("name"), m.optBoolean("back"), m.optBoolean("pwa")));
        else if (t.equals("text")) send(p, id, m.optString("to"), m.optString("body"));
        else if (t.equals("reply")) { String b = body(m.optString("body")), w = b.isEmpty() ? "empty" : Ears.on == null ? "gone" : room(1) ? Ears.on.answer(m.optString("key"), b) : "slow"; if (w.isEmpty()) count(1); done(p, id, w); }
        else if (t.equals("answer")) done(p, id, answer(m.optBoolean("back"), m.optBoolean("pwa")));
        else if (t.equals("end")) done(p, id, end());
        else if (t.equals("speaker")) done(p, id, press(speaker) ? "" : "gone");
        else if (t.equals("see")) see(m.optBoolean("on"));
        else if (t.equals("can")) { lastCan = ""; changed(); }
    }

    /* ---- calls ---- */
    /** only a plain number: no codes with * or #, which can change settings on the phone line */
    static String number(String s) { if (s == null) return ""; StringBuilder b = new StringBuilder(); for (int i = 0; i < s.length(); i++) { char x = s.charAt(i); if (x >= '0' && x <= '9' || x == '+' && b.length() == 0) b.append(x); else if (" -().\u00a0/".indexOf(x) < 0) return ""; } String n = b.toString(); int d = n.startsWith("+") ? n.length() - 1 : n.length(); return d >= 3 && d <= 15 ? n : ""; }
    private boolean emergency(String n) { try { return tm.isEmergencyNumber(n); } catch (RuntimeException e) { return n.equals("911") || n.equals("112"); } }

    private String place(String to, String name, boolean back, boolean app) {
        String n = number(to); if (n.isEmpty()) return "number"; if (!canCall(c)) return "allow"; if (!state.equals("idle")) return "busy";
        // Android keeps emergency calls for the phone's own call app: bring that up with the number in it, and stay out of the way
        if (emergency(n)) { try { c.startActivity(new Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", n, null)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (RuntimeException ignored) {} return "emergency"; }
        if (SystemClock.elapsedRealtime() - calledAt < 4000) return "slow"; calledAt = SystemClock.elapsedRealtime();
        Bundle x = new Bundle(); boolean own = ears(); if (!own) x.putBoolean(TelecomManager.EXTRA_START_CALL_WITH_SPEAKERPHONE, true);
        outgoing = true; loud = !own; who = name.isEmpty() ? n : name; wantBack = back; pwa = app; trips = 0; backUntil = SystemClock.elapsedRealtime() + 20000;
        try { telecom.placeCall(Uri.fromParts("tel", n, null), x); } catch (SecurityException e) { return "allow"; }
        main.postDelayed(new Runnable() { @Override public void run() { if (outgoing && state.equals("idle")) { outgoing = false; wantBack = false; who = ""; try { tell(new JSONObject().put("t", "nocall")); } catch (JSONException ignored) {} } } }, 9000);
        return "";
    }
    @SuppressWarnings("deprecation") private String answer(boolean back, boolean app) {
        if (!canCall(c)) return "allow"; if (!state.equals("ringing")) return "gone"; wantBack = back; pwa = app; trips = 0; backUntil = SystemClock.elapsedRealtime() + 12000; loud = false;
        tries = 0; telecom.acceptRingingCall(); if (!ears()) main.postDelayed(speakUp, 700); return "";
    }
    @SuppressWarnings("deprecation") private String end() { if (!canCall(c)) return "allow"; if (state.equals("idle")) return "gone"; return telecom.endCall() ? "" : "failed"; }
    private static boolean press(PendingIntent i) { if (i == null) return false; try { i.send(); return true; } catch (PendingIntent.CanceledException e) { return false; } }
    /** you answered with nothing in your ears: Android gives other apps no speaker switch, but the call's own notification may have one */
    private int tries; private final Runnable speakUp = new Runnable() { @Override public void run() {
        if (loud || state.equals("idle")) return; if (state.equals("live") && press(speaker)) { loud = true; say(); } else if (tries++ < 10) main.postDelayed(this, 600);
    } };
    /** earbuds or headphones, so the call doesn't need the loudspeaker */
    private boolean ears() {
        for (AudioDeviceInfo d : ((AudioManager) c.getSystemService(Context.AUDIO_SERVICE)).getDevices(AudioManager.GET_DEVICES_OUTPUTS)) switch (d.getType()) {
            case AudioDeviceInfo.TYPE_WIRED_HEADSET: case AudioDeviceInfo.TYPE_WIRED_HEADPHONES: case AudioDeviceInfo.TYPE_BLUETOOTH_SCO: case AudioDeviceInfo.TYPE_USB_HEADSET: case AudioDeviceInfo.TYPE_BLE_HEADSET: case AudioDeviceInfo.TYPE_HEARING_AID: return true; default: }
        return false;
    }

    private final class Listener extends TelephonyCallback implements TelephonyCallback.CallStateListener { @Override public void onCallStateChanged(int s) { phone(s); } }
    private void listen() {
        if (listening != null || tm == null || !has(c, Manifest.permission.READ_PHONE_STATE)) return;
        listening = new Listener(); try { tm.registerTelephonyCallback(c.getMainExecutor(), listening); } catch (RuntimeException e) { listening = null; log("call state: " + e); }
    }
    private void phone(int s) {
        String n = s == TelephonyManager.CALL_STATE_RINGING ? "ringing" : s == TelephonyManager.CALL_STATE_OFFHOOK ? "live" : "idle"; if (n.equals(state)) return;
        String was = state; state = n; since = System.currentTimeMillis();
        if (n.equals("ringing")) { outgoing = false; loud = false; if (noteKey.isEmpty()) who = ""; }
        if (n.equals("live") && wantBack) main.postDelayed(new Runnable() { @Override public void run() { back(true); } }, outgoing ? 1500 : 900);       // the call screen has come up by now
        if (n.equals("idle")) { who = ""; outgoing = false; loud = false; wantBack = false; noteKey = ""; speaker = null; tries = 0; }
        log("call: " + was + " to " + n); say();
    }
    private JSONObject call() throws JSONException { return new JSONObject().put("state", state).put("who", who).put("out", outgoing).put("since", since).put("loud", loud).put("speaker", speaker != null); }
    private void say() { try { tell(new JSONObject().put("t", "call").put("call", call())); } catch (JSONException ignored) {} }
    /** the call app's own notification says who it is; a name of null means it's gone */
    void callNote(final String key, final String name, final PendingIntent spk, final boolean here) {
        main.post(new Runnable() { @Override public void run() {
            if (!here) { if (key.equals(noteKey)) { noteKey = ""; if (speaker != null) { speaker = null; say(); } } return; }
            boolean ch = (speaker == null) != (spk == null); noteKey = key; speaker = spk; if (name != null && !name.isEmpty() && !outgoing && !name.equals(who)) { who = name; ch = true; } if (ch) say();
        } });
    }

    /* ---- back to oVision after the call screen covered it ---- */
    private void see(boolean there) { if (!there && wantBack && state.equals("live") && SystemClock.elapsedRealtime() < backUntil && trips > 0 && trips < 3) main.postDelayed(new Runnable() { @Override public void run() { back(false); } }, 900); }
    private void back(boolean first) {
        if (!wantBack || !state.equals("live") || !canReturn(c) || trips >= 3) return; trips++;
        Intent i = null; PackageManager pm = c.getPackageManager();
        if (pwa) for (ResolveInfo r : pm.queryIntentActivities(new Intent(Intent.ACTION_VIEW, Uri.parse(PAGE)).addCategory(Intent.CATEGORY_BROWSABLE), 0)) if (r.activityInfo.packageName.startsWith("org.chromium.webapk.")) i = pm.getLaunchIntentForPackage(r.activityInfo.packageName);      // oVision installed on the home screen
        if (i == null) i = pm.getLaunchIntentForPackage(CHROME); if (i == null) return;
        try { c.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (RuntimeException e) { log("coming back: " + e); }
    }

    /* ---- texts ---- */
    static final String SENT = "com.oddlyinc.ocall.SENT";
    private static final class Sending { Server.Page p; String id; int left; }
    private static String body(String s) { s = s == null ? "" : s.trim(); return s.length() > 1000 ? s.substring(0, 1000) : s; }
    /** a brake, in case something goes wrong on the page: 8 texts a minute, 60 an hour */
    private boolean room(int n) { long t = SystemClock.elapsedRealtime(); while (!sentAt.isEmpty() && t - sentAt.getFirst() > 3600000) sentAt.removeFirst(); int m = 0; for (long x : sentAt) if (t - x < 60000) m++; return m + n <= 8 && sentAt.size() + n <= 60; }
    private void count(int n) { for (int i = 0; i < n; i++) sentAt.add(SystemClock.elapsedRealtime()); }

    private void send(Server.Page p, final String id, String to, String text) {
        String n = number(to), b = body(text); if (n.isEmpty()) { done(p, id, "number"); return; } if (b.isEmpty()) { done(p, id, "empty"); return; } if (!canText(c)) { done(p, id, "allow"); return; } if (!room(1)) { done(p, id, "slow"); return; }
        SmsManager sm = c.getSystemService(SmsManager.class); int sub = SubscriptionManager.getDefaultSmsSubscriptionId(); if (sub != SubscriptionManager.INVALID_SUBSCRIPTION_ID) sm = sm.createForSubscriptionId(sub);
        ArrayList<String> parts = sm.divideMessage(b); final int k = nextSend++; Sending s = new Sending(); s.p = p; s.id = id; s.left = parts.size(); sending.put(k, s); count(1);
        ArrayList<PendingIntent> back = new ArrayList<PendingIntent>(); for (int i = 0; i < parts.size(); i++) back.add(PendingIntent.getBroadcast(c, k*100 + i, new Intent(SENT).setPackage(c.getPackageName()).putExtra("k", k), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_ONE_SHOT));
        try { sm.sendMultipartTextMessage(n, null, parts, back, null); } catch (SecurityException e) { finish(k, "allow"); return; }
        main.postDelayed(new Runnable() { @Override public void run() { finish(k, "waiting"); } }, 45000);
    }
    private void finish(int k, String why) { Sending s = sending.remove(k); if (s != null) done(s.p, s.id, why); }
    private final BroadcastReceiver sent = new BroadcastReceiver() { @Override public void onReceive(Context x, Intent i) {
        int k = i.getIntExtra("k", 0), r = getResultCode(); Sending s = sending.get(k); if (s == null) return;
        if (r != Activity.RESULT_OK) { log("text not sent, code " + r); finish(k, r == SmsManager.RESULT_ERROR_NO_SERVICE || r == SmsManager.RESULT_ERROR_RADIO_OFF ? "signal" : "failed"); } else if (--s.left <= 0) finish(k, "");
    } };

    /** a new text, from its notification */
    void text(final String key, final String chat, final String from, final String number, final String text, final long at, final boolean group, final boolean reply) {
        main.post(new Runnable() { @Override public void run() { try {
            JSONObject o = new JSONObject().put("key", key).put("chat", chat).put("from", from).put("number", number(number)).put("text", text).put("at", at).put("group", group).put("reply", reply);
            recent.put(key + "|" + at + "|" + text.hashCode(), o); while (recent.size() > 40) recent.remove(recent.keySet().iterator().next());
            tell(new JSONObject().put("t", "text").put("text", o));
        } catch (JSONException ignored) {} } });
    }

    /* ---- contacts ---- */
    private void contacts(Server.Page p) {
        Map<String, JSONObject> l = new LinkedHashMap<String, JSONObject>();
        try {
            if (canName(c)) { Cursor q = c.getContentResolver().query(Phone.CONTENT_URI, new String[] {Phone.CONTACT_ID, Phone.DISPLAY_NAME_PRIMARY, Phone.NUMBER, Phone.TYPE, Phone.LABEL, Phone.STARRED, Phone.IS_SUPER_PRIMARY}, null, null, Phone.DISPLAY_NAME_PRIMARY + " COLLATE LOCALIZED ASC");
                if (q != null) try { Map<String, Set<String>> seen = new HashMap<String, Set<String>>();
                    while (q.moveToNext() && l.size() < 4000) {
                        String id = q.getString(0), name = q.getString(1), num = number(q.getString(2)); if (name == null || num.isEmpty()) continue;
                        JSONObject o = l.get(id); if (o == null) { o = new JSONObject().put("name", name.length() > 80 ? name.substring(0, 80) : name).put("star", q.getInt(5) != 0).put("n", new JSONArray()); l.put(id, o); seen.put(id, new HashSet<String>()); }
                        if (!seen.get(id).add(num.length() > 10 ? num.substring(num.length() - 10) : num)) continue;
                        o.getJSONArray("n").put(new JSONArray().put(num).put(String.valueOf(Phone.getTypeLabel(c.getResources(), q.getInt(3), q.getString(4)))).put(q.getInt(3) == Phone.TYPE_MOBILE ? 1 : 0).put(q.getInt(6) != 0 ? 1 : 0));
                    } } finally { q.close(); } }
            List<JSONObject> all = new ArrayList<JSONObject>(l.values()); int size = 200, of = Math.max(1, (all.size() + size - 1)/size);
            for (int i = 0; i < of; i++) p.say(new JSONObject().put("t", "contacts").put("part", i).put("of", of).put("list", new JSONArray(all.subList(i*size, Math.min(all.size(), (i + 1)*size)))).toString());
        } catch (JSONException e) { log("contacts: " + e.getClass().getSimpleName()); } catch (RuntimeException e) { log("contacts: " + e.getClass().getSimpleName()); }
    }

    /* ---- for troubleshooting: what happened, never who or what was said ---- */
    @Override public void log(String s) { Log.i("ocall", s); synchronized (LOG) { LOG.add(String.format(Locale.ROOT, "%tT ", System.currentTimeMillis()) + s); while (LOG.size() > 60) LOG.remove(0); } }
    static String details(Context c) {
        StringBuilder b = new StringBuilder("oCall Helper ").append(BuildInfo.VERSION).append(", ").append(Build.MODEL).append(", Android ").append(Build.VERSION.RELEASE).append("\ncalls ").append(canCall(c)).append(", contacts ").append(canName(c)).append(", texts ").append(canText(c)).append(", hears ").append(canHear(c)).append(Ears.on != null ? " (listening)" : "").append(", comes back ").append(canReturn(c)).append(", oVision connected ").append(on != null && on.linked()).append('\n');
        synchronized (LOG) { for (String l : LOG) b.append(l).append('\n'); } return b.toString();
    }
}
