package com.oddlyinc.usbcam;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/** Reads what a USB webcam says about itself: which picture sizes and speeds it has, and which "pipes" can carry them. */
final class Uvc {
    static final class Mode {
        int format, frame, w, h, interval, maxFrame, iface;      // interval: 100 ns units between pictures
        double fps() { return 1e7/interval; }
        @Override public String toString() { return w + "x" + h + " @ " + Math.round(fps()); }
    }
    static final class Alt { int iface, alt, endpoint, payload; boolean bulk; }

    int control = -1, uvc = 0x0100;
    final List<Mode> modes = new ArrayList<Mode>();              // MJPEG only: it's the one format that fits 720p60 through USB 2
    final List<Alt> alts = new ArrayList<Alt>();
    boolean otherFormats;

    private static int u16(byte[] d, int i) { return (d[i] & 255) | (d[i + 1] & 255) << 8; }
    private static int u32(byte[] d, int i) { return u16(d, i) | u16(d, i + 2) << 16; }

    static Uvc parse(byte[] d) {
        Uvc u = new Uvc();
        int iface = -1, alt = 0, cls = 0, sub = 0, fmt = 0, config = 0; boolean mjpeg = false; Alt last = null;
        for (int i = 0; i + 2 <= d.length; ) {
            int len = d[i] & 255, type = d[i + 1] & 255;
            if (len < 2 || i + len > d.length) break;
            if (type == 2 && ++config > 1) break;                // only the first configuration is ever used
            if (type == 4 && len >= 9) {
                iface = d[i + 2] & 255; alt = d[i + 3] & 255; cls = d[i + 5] & 255; sub = d[i + 6] & 255; last = null;
                if (cls == 14 && sub == 1 && u.control < 0) u.control = iface;
            } else if (type == 5 && len >= 7 && cls == 14 && sub == 2 && (d[i + 2] & 0x80) != 0) {
                int xfer = d[i + 3] & 3, max = u16(d, i + 4);
                if (xfer == 1 || xfer == 2) {
                    last = new Alt(); last.iface = iface; last.alt = alt; last.endpoint = d[i + 2] & 255; last.bulk = xfer == 2;
                    // bits 11 and 12 say how many packets fit in each 1/8000 s
                    last.payload = last.bulk ? max : (max & 0x7ff)*(1 + (max >> 11 & 3));
                    u.alts.add(last);
                }
            } else if (type == 0x30 && len >= 6 && last != null && !last.bulk) {
                int bytes = u16(d, i + 4); if (bytes > 0) last.payload = bytes;      // USB 3 cameras say it outright
            } else if (type == 0x24 && cls == 14 && len >= 3) {
                int kind = d[i + 2] & 255;
                if (sub == 1 && kind == 1 && len >= 5) u.uvc = u16(d, i + 3);
                if (sub == 2) {
                    if (kind == 6 && len >= 4) { mjpeg = true; fmt = d[i + 3] & 255; }
                    else if (kind == 4 || kind == 0x10 || kind == 0x13) { mjpeg = false; u.otherFormats = true; }
                    else if (kind == 7 && mjpeg && len >= 26) {
                        int n = d[i + 25] & 255, w = u16(d, i + 5), h = u16(d, i + 7), max = u32(d, i + 17);
                        if (n == 0 && len >= 38) add(u, iface, fmt, d[i + 3] & 255, w, h, max, u32(d, i + 26));
                        for (int k = 0; k < n && 26 + 4*k + 4 <= len; k++) add(u, iface, fmt, d[i + 3] & 255, w, h, max, u32(d, i + 26 + 4*k));
                    }
                }
            }
            i += len;
        }
        return u;
    }
    private static void add(Uvc u, int iface, int fmt, int frame, int w, int h, int max, int interval) {
        if (w <= 0 || h <= 0 || interval <= 0) return;
        Mode m = new Mode(); m.iface = iface; m.format = fmt; m.frame = frame; m.w = w; m.h = h; m.maxFrame = max; m.interval = interval; u.modes.add(m);
    }

    /** The mode nearest to what oVision asked for. Shape and size matter most, then speed. */
    Mode pick(int w, int h, int fps) {
        Mode best = null; double bs = 1e18;
        for (Mode m : modes) {
            double size = Math.abs(Math.log((double) m.w*m.h/((double) w*h))), shape = Math.abs(Math.log((double) m.w/m.h*h/w)), f = m.fps();
            double slow = f < fps ? Math.log(fps/f) : Math.log(f/fps)*.25;
            double s = size*2 + shape*2.5 + slow*1.2;
            if (s < bs - 1e-9) { bs = s; best = m; }
        }
        return best;
    }

    /** The pipes that can carry this much, smallest first, then smaller ones, biggest first, as a last resort. */
    List<Alt> pipes(int iface, final int need) {
        List<Alt> a = new ArrayList<Alt>();
        for (Alt x : alts) if (x.iface == iface && x.payload > 0) a.add(x);
        Collections.sort(a, new Comparator<Alt>() { @Override public int compare(Alt p, Alt q) {
            boolean pf = p.payload >= need, qf = q.payload >= need;
            if (pf != qf) return pf ? -1 : 1;
            return pf ? p.payload - q.payload : q.payload - p.payload; } });
        return a;
    }
}
