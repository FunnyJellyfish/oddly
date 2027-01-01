package com.oddlyinc.ocall;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

/** One screen: four things to allow, one at a time and each of them optional, and a button that opens oVision, there as soon
    as calls or texts are allowed: oVision only knows this app once it's opened from here. */
public class MainActivity extends Activity {
    private static final int INK = 0xFF04231A, GREEN = 0xFF2EE9A5, CREAM = 0xFFEBFFF7, DIM = 0xFF9DBFB2, BACK = 0xFF071A14, CARD = 0xFF10291F;
    private static final String[] PHONE = {Manifest.permission.CALL_PHONE, Manifest.permission.READ_PHONE_STATE, Manifest.permission.ANSWER_PHONE_CALLS, Manifest.permission.READ_CONTACTS}, TEXT = {Manifest.permission.SEND_SMS};
    private static final int[] NAMES = {R.string.s_phone, R.string.s_text, R.string.s_hear, R.string.s_back};

    private final Handler ui = new Handler(Looper.getMainLooper());
    private TextView head, more, main, go, skip, forget; private final TextView[] rows = new TextView[4]; private String shown = ""; private String from = "";

    private int dp(float v) { return Math.round(v*getResources().getDisplayMetrics().density); }
    private TextView text(float size, int color, boolean bold) { TextView t = new TextView(this); t.setTextSize(size); t.setTextColor(color); t.setTypeface(Typeface.create("sans-serif" + (bold ? "-medium" : ""), Typeface.NORMAL)); t.setLineSpacing(0, 1.15f); return t; }
    private static LinearLayout.LayoutParams lp(int w, int h, int top) { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(w, h); p.topMargin = top; return p; }
    private TextView button(boolean big, View.OnClickListener l) {
        TextView t = text(big ? 18 : 15, big ? INK : DIM, true); t.setGravity(Gravity.CENTER); t.setMinHeight(dp(big ? 58 : 48)); t.setPadding(dp(20), 0, dp(20), 0); t.setClickable(true); t.setFocusable(true); t.setOnClickListener(l);
        GradientDrawable g = new GradientDrawable(); g.setCornerRadius(dp(29)); g.setColor(big ? GREEN : Color.TRANSPARENT); GradientDrawable m = new GradientDrawable(); m.setCornerRadius(dp(29)); m.setColor(Color.WHITE);
        t.setBackground(new RippleDrawable(ColorStateList.valueOf(big ? 0x33000000 : 0x33FFFFFF), g, m)); return t;
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); from = b == null ? fromPage(getIntent()) : "";
        final LinearLayout col = new LinearLayout(this); col.setOrientation(LinearLayout.VERTICAL); col.setGravity(Gravity.CENTER_HORIZONTAL);
        int w = Math.min(getResources().getDisplayMetrics().widthPixels, dp(460)) - dp(48);
        TextView title = text(15, GREEN, true); title.setText(R.string.title); col.addView(title, lp(w, -2, dp(20)));
        head = text(28, CREAM, true); head.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE); col.addView(head, lp(w, -2, dp(6)));
        more = text(16, DIM, false); col.addView(more, lp(w, -2, dp(8)));
        main = button(true, new View.OnClickListener() { @Override public void onClick(View v) { press(); } }); col.addView(main, lp(w, -2, dp(22)));
        go = button(false, new View.OnClickListener() { @Override public void onClick(View v) { open(); } }); go.setText(R.string.open_now); go.setTextColor(GREEN); go.setTextSize(17); go.setMinHeight(dp(56)); ((GradientDrawable) ((RippleDrawable) go.getBackground()).getDrawable(0)).setStroke(dp(2), GREEN); col.addView(go, lp(w, -2, dp(12)));
        skip = button(false, new View.OnClickListener() { @Override public void onClick(View v) { int s = step(); if (s >= 0) { prefs().edit().putBoolean("skip" + s, true).apply(); refresh(); } } }); skip.setText(R.string.skip); col.addView(skip, lp(w, -2, dp(4)));
        LinearLayout list = new LinearLayout(this); list.setOrientation(LinearLayout.VERTICAL); GradientDrawable bg = new GradientDrawable(); bg.setCornerRadius(dp(22)); bg.setColor(CARD); list.setBackground(bg); list.setPadding(dp(8), dp(8), dp(8), dp(8));
        for (int i = 0; i < 4; i++) { final int k = i; rows[i] = text(16, CREAM, false); rows[i].setMinHeight(dp(48)); rows[i].setGravity(Gravity.CENTER_VERTICAL); rows[i].setPadding(dp(12), 0, dp(12), 0); rows[i].setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { if (!ok(k)) { prefs().edit().putBoolean("skip" + k, false).apply(); allow(k); } } }); list.addView(rows[i], lp(-1, -2, 0)); }
        col.addView(list, lp(w, -2, dp(18)));
        TextView promise = text(14, DIM, false); promise.setText(R.string.promise); col.addView(promise, lp(w, -2, dp(16)));
        forget = button(false, new View.OnClickListener() { @Override public void onClick(View v) { Hub.fresh(MainActivity.this); Hub.stop(); Hub.wake(MainActivity.this); Toast.makeText(MainActivity.this, R.string.forgot, Toast.LENGTH_LONG).show(); } }); forget.setText(R.string.forget); col.addView(forget, lp(w, -2, dp(12)));
        TextView copy = button(false, new View.OnClickListener() { @Override public void onClick(View v) { ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("oCall Helper", Hub.details(MainActivity.this))); Toast.makeText(MainActivity.this, R.string.copied, Toast.LENGTH_SHORT).show(); } }); copy.setText(R.string.copy); col.addView(copy, lp(w, -2, 0));
        TextView off = button(false, new View.OnClickListener() { @Override public void onClick(View v) { OnService.off(MainActivity.this); finishAndRemoveTask(); } }); off.setText(R.string.off); col.addView(off, lp(w, -2, 0));
        final ScrollView s = new ScrollView(this); s.setFillViewport(true); s.setBackgroundColor(BACK); s.addView(col);
        s.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() { @Override public WindowInsets onApplyWindowInsets(View v, WindowInsets i) { android.graphics.Insets n = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()); col.setPadding(n.left, n.top, n.right, n.bottom + dp(16)); return i; } });
        setContentView(s);
    }
    /** what oVision's page wants: link (open oVision with the secret), open (only wake up), allow (stay here, to allow more) */
    private static String fromPage(Intent i) { return i != null && i.getData() != null && "ovisioncall".equals(i.getData().getScheme()) ? String.valueOf(i.getData().getHost()) : ""; }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); from = fromPage(i); }

    private SharedPreferences prefs() { return getPreferences(MODE_PRIVATE); }
    private boolean ok(int s) { return s == 0 ? Hub.canCall(this) && Hub.canName(this) : s == 1 ? Hub.canText(this) : s == 2 ? Hub.canHear(this) : Hub.canReturn(this); }
    private boolean useful() { return Hub.canCall(this) || Hub.canText(this); }
    /** the first thing still to allow, or -1 */
    private int step() { for (int i = 0; i < 4; i++) if (!ok(i) && !prefs().getBoolean("skip" + i, false)) return i; return -1; }
    private boolean tried(int s) { return prefs().getBoolean("tried" + s, false); }

    @Override protected void onResume() { super.onResume(); if (useful()) begin(); Hub h = Hub.on; if (h != null) h.changed(); ui.removeCallbacks(tick); ui.post(tick); }
    @Override protected void onStop() { super.onStop(); ui.removeCallbacks(tick); }
    private void begin() { try { OnService.start(this); } catch (RuntimeException e) { Toast.makeText(this, String.valueOf(e.getMessage()), Toast.LENGTH_LONG).show(); } }
    @Override public void onRequestPermissionsResult(int c, String[] p, int[] r) { super.onRequestPermissionsResult(c, p, r); prefs().edit().putBoolean("tried" + c, true).apply(); if (ok(c)) begin(); Hub h = Hub.on; if (h != null) h.changed(); refresh(); }
    private final Runnable tick = new Runnable() { @Override public void run() { refresh(); ui.postDelayed(this, 500); } };

    private void refresh() {
        int s = step(); Hub hub = Hub.on; String h, m, b; boolean t = s >= 0 && tried(s);
        if (hub != null && !hub.trouble.isEmpty()) { h = getString(R.string.trouble); m = hub.trouble; b = getString(R.string.open); }
        else if (s == 0) { h = getString(R.string.h_phone); m = getString(t ? R.string.m_settings : R.string.m_phone); b = getString(t ? R.string.settings : R.string.b_phone); }
        else if (s == 1) { h = getString(t ? R.string.h_careful : R.string.h_text); m = getString(t ? R.string.m_careful : R.string.m_text); b = getString(t ? R.string.settings : R.string.b_text); }
        else if (s == 2) { h = getString(R.string.h_hear); m = getString(t ? R.string.m_hear_again : R.string.m_hear); b = getString(R.string.b_hear); }
        else if (s == 3) { h = getString(R.string.h_back); m = getString(t ? R.string.m_back_again : R.string.m_back); b = getString(R.string.b_back); }
        else if (!ok(0) && !ok(1)) { h = getString(R.string.h_none); m = getString(R.string.m_none); b = getString(R.string.b_none); }
        else { boolean l = hub != null && hub.linked(); h = getString(l ? R.string.h_linked : R.string.h_ready); m = getString(l ? R.string.m_linked : R.string.m_ready); b = getString(R.string.open); }
        StringBuilder all = new StringBuilder(h + m + b); for (int i = 0; i < 4; i++) all.append(ok(i)); all.append(s).append(useful());
        if (!all.toString().equals(shown)) {
            shown = all.toString(); head.setText(h); more.setText(m); main.setText(b); skip.setVisibility(s >= 0 ? View.VISIBLE : View.GONE); go.setVisibility(s >= 0 && useful() ? View.VISIBLE : View.GONE);
            for (int i = 0; i < 4; i++) { rows[i].setText((ok(i) ? "✓  " : i == s ? "●  " : "○  ") + getString(NAMES[i])); rows[i].setTextColor(ok(i) ? GREEN : i == s ? CREAM : DIM); }
        }
        if (!useful()) from = "";       // nothing to open yet: on with the steps
        if (hub == null || !hub.trouble.isEmpty()) return;
        String f = from; from = ""; if (f.equals("open")) moveTaskToBack(true); else if (f.equals("link")) open();       // the page that sent you here gets what it asked for
    }

    private void press() {
        int s = step(); if (s >= 0) { allow(s); return; }
        if (!ok(0) && !ok(1)) { prefs().edit().clear().apply(); refresh(); return; }
        open();
    }
    private void open() {
        begin(); // the secret rides behind the #, which browsers never send over the internet
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(Hub.PAGE + "#ocall=" + Hub.secret(this))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).setPackage(Hub.CHROME);
        try { startActivity(i); } catch (ActivityNotFoundException e) { Toast.makeText(this, R.string.no_chrome, Toast.LENGTH_LONG).show(); }
    }
    private void allow(int s) {
        Uri me = Uri.fromParts("package", getPackageName(), null);
        try {
            if (s < 2) { String[] p = s == 0 ? PHONE : TEXT; boolean again = false; for (String x : p) again |= shouldShowRequestPermissionRationale(x); if (!tried(s) || again) requestPermissions(p, s); else startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, me)); return; }
            prefs().edit().putBoolean("tried" + s, true).apply();
            if (s == 3) { startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, me)); return; }
            try { startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, Ears.name(this).flattenToString())); }
            catch (ActivityNotFoundException e) { startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)); }
        } catch (ActivityNotFoundException e) { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, me)); }
    }
}
