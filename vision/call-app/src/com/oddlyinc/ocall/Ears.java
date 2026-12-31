package com.oddlyinc.ocall;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Person;
import android.app.RemoteInput;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.os.Parcelable;
import android.provider.Telephony;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.telecom.TelecomManager;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Hears about new texts and who's calling, from the notifications of the phone's own texting app and call app.
    Every other app's notifications are dropped on the first line of hear(), unread. This is the way that also covers
    RCS chats, which Android keeps out of the texting permissions. */
public class Ears extends NotificationListenerService {
    static volatile Ears on;
    private final Map<String, Long> told = new HashMap<String, Long>();       // per conversation: how far we've passed on

    static ComponentName name(Context c) { return new ComponentName(c, Ears.class); }

    @Override public void onListenerConnected() {
        on = this; Hub h = Hub.wake(this); if (h != null) h.changed();
        try { StatusBarNotification[] l = getActiveNotifications(); if (l != null) for (StatusBarNotification n : l) hear(n); } catch (RuntimeException e) { note("reading notifications: " + e); }
    }
    @Override public void onListenerDisconnected() { on = null; Hub h = Hub.on; if (h != null) h.changed(); }
    @Override public void onDestroy() { on = null; super.onDestroy(); }
    @Override public void onNotificationPosted(StatusBarNotification n) { try { hear(n); } catch (RuntimeException e) { note("notification: " + e); } }
    @Override public void onNotificationRemoved(StatusBarNotification n) { Hub h = Hub.on; if (h != null && n != null) h.callNote(n.getKey(), null, null, false); }
    private void note(String s) { Hub h = Hub.on; if (h != null) h.log(s); }

    private void hear(StatusBarNotification s) {
        String pkg = s.getPackageName(); boolean text = pkg.equals(Telephony.Sms.getDefaultSmsPackage(this)), call = pkg.equals(((TelecomManager) getSystemService(TELECOM_SERVICE)).getDefaultDialerPackage());
        if (!text && !call) return;
        Hub hub = Hub.on; if (hub == null) return; Notification n = s.getNotification(); Bundle x = n.extras; if (x == null) return;
        if (call && Notification.CATEGORY_CALL.equals(n.category)) { hub.callNote(s.getKey(), str(x.getCharSequence(Notification.EXTRA_TITLE)), speaker(n), true); return; }
        if (!text || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
        String title = str(x.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE)); if (title.isEmpty()) title = str(x.getCharSequence(Notification.EXTRA_TITLE));
        boolean group = x.getBoolean(Notification.EXTRA_IS_GROUP_CONVERSATION), can = reply(n) != null; String key = s.getKey(); long last = told.containsKey(key) ? told.get(key) : 0;
        Parcelable[] raw = x.getParcelableArray(Notification.EXTRA_MESSAGES);
        if (raw == null || raw.length == 0) {                                  // no conversation inside: only a plain one that can be answered is a text
            if (!can || s.getPostTime() <= last) return; String t = str(x.getCharSequence(Notification.EXTRA_BIG_TEXT)); if (t.isEmpty()) t = str(x.getCharSequence(Notification.EXTRA_TEXT)); if (t.isEmpty()) return;
            told.put(key, s.getPostTime()); hub.text(key, title, title, "", t, s.getPostTime(), group, true); return;
        }
        List<Notification.MessagingStyle.Message> l = Notification.MessagingStyle.Message.getMessagesFromBundleArray(raw); long most = last; Person me = x.getParcelable(Notification.EXTRA_MESSAGING_PERSON);
        for (Notification.MessagingStyle.Message m : l) {
            most = Math.max(most, m.getTimestamp()); Person p = m.getSenderPerson(); if (m.getTimestamp() <= last || p == null || me != null && (p.equals(me) || p.getKey() != null && p.getKey().equals(me.getKey()))) continue;    // nobody named, or your own name: you wrote it yourself
            String who = str(p.getName()), t = str(m.getText()), uri = p.getUri() == null ? "" : p.getUri(); if (m.getDataUri() != null && t.isEmpty()) t = "📷 Picture"; if (t.isEmpty()) continue;
            hub.text(key, title.isEmpty() ? who : title, who, uri.startsWith("tel:") ? uri.substring(4) : "", t, m.getTimestamp(), group, can);
        }
        told.put(key, most);
    }
    private static String str(CharSequence c) { if (c == null) return ""; String s = c.toString().trim(); return s.length() > 2000 ? s.substring(0, 2000) : s; }

    private static Notification.Action reply(Notification n) {
        if (n.actions != null) for (Notification.Action a : n.actions) if (a.getRemoteInputs() != null && a.actionIntent != null) for (RemoteInput r : a.getRemoteInputs()) if (r.getAllowFreeFormInput()) return a;
        return null;
    }
    private static PendingIntent speaker(Notification n) {
        if (n.actions != null) for (Notification.Action a : n.actions) if (a.title != null && a.title.toString().trim().toLowerCase(java.util.Locale.ROOT).startsWith("speaker")) return a.actionIntent;
        return null;
    }

    /** answers in the conversation itself, the way a watch does. Empty when it went, or the reason */
    String answer(String key, String body) {
        StatusBarNotification[] l = getActiveNotifications(new String[] {key}); if (l == null || l.length == 0) return "gone";
        Notification.Action a = reply(l[0].getNotification()); if (a == null) return "gone";
        Intent i = new Intent(); Bundle b = new Bundle(); for (RemoteInput r : a.getRemoteInputs()) if (r.getAllowFreeFormInput()) b.putCharSequence(r.getResultKey(), body);
        RemoteInput.addResultsToIntent(a.getRemoteInputs(), i, b); RemoteInput.setResultsSource(i, RemoteInput.SOURCE_FREE_FORM_INPUT);
        try { a.actionIntent.send(this, 0, i); return ""; } catch (PendingIntent.CanceledException e) { return "gone"; }
    }
}
