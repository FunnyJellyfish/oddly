package com.oddlyinc.usbcam;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Outline;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.content.res.ColorStateList;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import java.util.List;

/** One screen: is the camera there, what does it see, and a button that opens oVision with it. */
public class MainActivity extends Activity {
    static volatile boolean showing;
    private static final int INK = 0xFF2A1405, ORANGE = 0xFFFF9A3D, CREAM = 0xFFFFF3E6, DIM = 0xFFC9AE98, BACK = 0xFF1B0F07, CARD = 0xFF2B1A0E;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private ImageView view; private TextView head, more, main, second, empty; private FrameLayout frame; private int tall;
    private Thread eye; private boolean comeBack; private String shown = "";

    private int dp(float v) { return Math.round(v*getResources().getDisplayMetrics().density); }
    private TextView text(float size, int color, boolean bold) { TextView t = new TextView(this); t.setTextSize(size); t.setTextColor(color); t.setTypeface(Typeface.create("sans-serif" + (bold ? "-medium" : ""), Typeface.NORMAL)); t.setLineSpacing(0, 1.15f); return t; }
    private static LinearLayout.LayoutParams lp(int w, int h, int top) { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(w, h); p.topMargin = top; return p; }
    private TextView button(boolean big, View.OnClickListener l) {
        TextView t = text(big ? 18 : 15, big ? INK : DIM, true); t.setGravity(Gravity.CENTER); t.setMinHeight(dp(big ? 58 : 48)); t.setPadding(dp(20), 0, dp(20), 0); t.setClickable(true); t.setFocusable(true); t.setOnClickListener(l);
        GradientDrawable g = new GradientDrawable(); g.setCornerRadius(dp(29)); g.setColor(big ? ORANGE : Color.TRANSPARENT); GradientDrawable m = new GradientDrawable(); m.setCornerRadius(dp(29)); m.setColor(Color.WHITE);
        t.setBackground(new RippleDrawable(ColorStateList.valueOf(big ? 0x33000000 : 0x33FFFFFF), g, m)); return t;
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); comeBack = b == null && fromPage(getIntent());
        final LinearLayout col = new LinearLayout(this); col.setOrientation(LinearLayout.VERTICAL); col.setGravity(Gravity.CENTER_HORIZONTAL);
        final int w = Math.min(getResources().getDisplayMetrics().widthPixels, dp(460)) - dp(48); tall = w*9/16;
        TextView title = text(15, ORANGE, true); title.setText(R.string.title); col.addView(title, lp(w, -2, dp(20)));
        head = text(28, CREAM, true); head.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE); col.addView(head, lp(w, -2, dp(6)));
        more = text(16, DIM, false); col.addView(more, lp(w, -2, dp(8)));
        frame = new FrameLayout(this); frame.setBackgroundColor(CARD); frame.setClipToOutline(true);
        frame.setOutlineProvider(new ViewOutlineProvider() { @Override public void getOutline(View v, Outline o) { o.setRoundRect(0, 0, v.getWidth(), v.getHeight(), dp(22)); } });
        view = new ImageView(this); view.setScaleType(ImageView.ScaleType.CENTER_CROP); view.setContentDescription(getString(R.string.preview)); frame.addView(view, new FrameLayout.LayoutParams(-1, -1));
        empty = text(15, DIM, false); empty.setGravity(Gravity.CENTER); frame.addView(empty, new FrameLayout.LayoutParams(-1, -1));
        col.addView(frame, lp(w, tall, dp(22)));
        main = button(true, new View.OnClickListener() { @Override public void onClick(View v) { press(); } }); col.addView(main, lp(w, -2, dp(22)));
        second = button(false, new View.OnClickListener() { @Override public void onClick(View v) { copy(); } }); second.setText(R.string.copy); col.addView(second, lp(w, -2, dp(8)));
        TextView off = button(false, new View.OnClickListener() { @Override public void onClick(View v) { stopService(new Intent(MainActivity.this, CamService.class)); finishAndRemoveTask(); } }); off.setText(R.string.off); col.addView(off, lp(w, -2, 0));
        final ScrollView s = new ScrollView(this); s.setBackgroundColor(BACK); s.setFillViewport(true); s.setClipToPadding(false); s.addView(col, new ViewGroup.LayoutParams(-1, -2));
        s.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() { @Override public WindowInsets onApplyWindowInsets(View v, WindowInsets i) { v.setPadding(i.getSystemWindowInsetLeft(), i.getSystemWindowInsetTop(), i.getSystemWindowInsetRight(), i.getSystemWindowInsetBottom() + dp(16)); return i; } });
        setContentView(s); refresh();
    }

    private static boolean fromPage(Intent i) { return i != null && i.getData() != null && "ovisioncam".equals(i.getData().getScheme()); }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); comeBack = fromPage(i); }

    private boolean allowed() { return checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED; }
    private boolean askedBefore() { return getPreferences(MODE_PRIVATE).getBoolean("asked", false); }
    private void ask() { getPreferences(MODE_PRIVATE).edit().putBoolean("asked", true).apply(); requestPermissions(new String[] {Manifest.permission.CAMERA}, 1); }

    @Override protected void onResume() {
        super.onResume(); showing = true;
        if (allowed()) begin(false); else if (!askedBefore()) ask();
        ui.removeCallbacks(tick); ui.post(tick);
    }
    private void begin(boolean again) { try { CamService.start(this, true, again); } catch (RuntimeException e) { Toast.makeText(this, String.valueOf(e.getMessage()), Toast.LENGTH_LONG).show(); } }
    @Override public void onRequestPermissionsResult(int c, String[] p, int[] r) { super.onRequestPermissionsResult(c, p, r); if (allowed()) begin(false); refresh(); }
    @Override protected void onPause() { super.onPause(); showing = false; }
    @Override protected void onStart() { super.onStart(); look(); }
    @Override protected void onStop() { super.onStop(); ui.removeCallbacks(tick); Thread t = eye; eye = null; if (t != null) t.interrupt(); }

    private final Runnable tick = new Runnable() { @Override public void run() { refresh(); ui.postDelayed(this, 400); } };

    private static Cam first() { CamService s = CamService.on; if (s == null) return null; List<Cam> l = s.cams(); return l.isEmpty() ? null : l.get(0); }

    private void refresh() {
        CamService s = CamService.on; Cam c = first(); String h, m, b = getString(R.string.open), e = "";
        if (!allowed()) { h = getString(R.string.need); m = getString(R.string.need_more); b = getString(R.string.allow); e = getString(R.string.nothing_yet); }
        else if (s != null && !s.trouble.isEmpty()) { h = getString(R.string.trouble); m = s.trouble; }
        else if (c != null && c.state.equals("on")) { int n = s.cams().size(); h = getString(n > 1 ? R.string.ready_two : R.string.ready); m = getString(R.string.ready_more); }
        else if (c != null) { boolean wait = c.state.equals("ready") || c.state.equals("starting"); h = getString(wait ? R.string.starting : R.string.no_picture); m = wait ? c.name : c.state.substring(0, 1).toUpperCase() + c.state.substring(1) + ". " + getString(R.string.no_picture_more); e = getString(R.string.waiting); }
        else if (s != null && s.blocked()) { h = getString(R.string.say_ok); m = getString(R.string.say_ok_more); b = getString(R.string.ask_again); e = getString(R.string.nothing_yet); }
        else { h = getString(R.string.plug); m = getString(R.string.plug_more); e = getString(R.string.nothing_yet); }
        String all = h + m + b + e;
        if (!all.equals(shown)) { shown = all; head.setText(h); more.setText(m); main.setText(b); empty.setText(e); if (!e.isEmpty()) view.setImageDrawable(null); }
        if (comeBack && c != null) { comeBack = false; moveTaskToBack(true); }       // oVision only wanted this app awake: back to it
    }

    private void press() {
        if (!allowed()) { if (askedBefore() && !shouldShowRequestPermissionRationale(Manifest.permission.CAMERA)) startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null))); else ask(); return; }
        CamService s = CamService.on; if (s == null || first() == null && s.blocked()) { begin(true); return; }
        // the secret rides behind the #, which browsers never send over the internet
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(CamService.PAGE + "#usbcam=" + CamService.secret(this))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { startActivity(new Intent(i).setPackage("com.android.chrome")); }
        catch (ActivityNotFoundException e) { Toast.makeText(this, R.string.no_chrome, Toast.LENGTH_LONG).show(); }
    }
    private void copy() { ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("USB Cam", CamService.details())); Toast.makeText(this, R.string.copied, Toast.LENGTH_SHORT).show(); }

    /** the little live picture, about 15 a second, only while this screen is visible */
    private void look() {
        eye = new Thread("preview") { @Override public void run() {
            Cam c = null; long seq = 0;
            try {
                while (eye == this) {
                    Cam f = allowed() ? first() : null;
                    if (f != c) { if (c != null) c.leave(); c = f; seq = 0; if (c != null) c.join(0, 0, 0); }
                    if (c == null) { Thread.sleep(300); continue; }
                    Cam.Shot s = c.newer(seq, 500); if (s == null) continue; seq = s.seq;
                    BitmapFactory.Options o = new BitmapFactory.Options(); o.inSampleSize = 2; final Bitmap b = BitmapFactory.decodeByteArray(s.data, 0, s.data.length, o);
                    if (b != null) ui.post(new Runnable() { @Override public void run() { if (eye != null) view.setImageBitmap(b); } });
                    Thread.sleep(55);
                }
            } catch (InterruptedException ignored) {} finally { if (c != null) c.leave(); }
        } };
        eye.start();
    }
}
