package com.oddlyinc.usbcam;

import java.nio.ByteBuffer;
import java.util.List;

/** One plugged-in camera. It only runs while somebody is watching, and starts again by itself after a hiccup. */
final class Cam implements Runnable {
    static final class Shot { byte[] data; long seq, at; }

    interface Opener { /** opens the camera and gives its file descriptor, or -1 */ int open(); void close(); }
    interface Log { void add(String s); }

    final String id, name; final Uvc uvc;
    private final Opener opener; private final Log log;
    private final Object lock = new Object();
    private Shot latest; private long seq;
    private int viewers, wantW = 1280, wantH = 720, wantFps = 60, order;
    private boolean closed; private Thread thread; private long idleAt;
    volatile String state = "ready"; volatile Uvc.Mode mode; volatile double fps; volatile long good, damaged, lost;

    Cam(String id, String name, byte[] descriptors, Opener opener, Log log) { this.id = id; this.name = name; this.uvc = Uvc.parse(descriptors); this.opener = opener; this.log = log; }

    /** someone starts watching; w = 0 means "whatever is on already" */
    void join(int w, int h, int fps) {
        synchronized (lock) {
            viewers++;
            if (w > 0 && (w != wantW || h != wantH || fps != wantFps)) { wantW = w; wantH = h; wantFps = fps; order++; }
            if (thread == null && !closed) { thread = new Thread(this, "camera " + id); thread.start(); }
            lock.notifyAll();
        }
    }
    void leave() { synchronized (lock) { viewers--; idleAt = System.nanoTime(); lock.notifyAll(); } }
    int watching() { synchronized (lock) { return viewers; } }
    void shut() { Thread t; synchronized (lock) { closed = true; t = thread; lock.notifyAll(); } if (t != null && t != Thread.currentThread()) try { t.join(2000); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } }

    /** the newest picture after number `after`; waits up to ms, then gives null */
    Shot newer(long after, long ms) throws InterruptedException {
        long until = System.nanoTime() + ms*1000000L;
        synchronized (lock) {
            while (latest == null || latest.seq <= after) { long left = (until - System.nanoTime())/1000000L; if (left <= 0 || closed) return null; lock.wait(left); }
            return latest;
        }
    }

    private boolean over() { synchronized (lock) { return closed || viewers <= 0 && System.nanoTime() - idleAt > 3000000000L; } }   // a short wait, so going from setup into the headset doesn't restart it

    @Override public void run() {
        int fails = 0;
        for (;;) {
            synchronized (lock) { if (closed || viewers <= 0 && System.nanoTime() - idleAt > 3000000000L) { thread = null; state = closed ? "unplugged" : "ready"; fps = 0; latest = null; return; } }
            String err; long before = good;
            try { err = session(); } catch (Throwable t) { err = String.valueOf(t); }
            if (err == null) { fails = 0; continue; }                // a new size was asked for, or nobody is watching any more
            fails = good > before ? 1 : fails + 1; fps = 0; state = err; log.add(name + ": " + err);
            synchronized (lock) { if (!closed) try { lock.wait(Math.min(3000, 250L*fails)); } catch (InterruptedException e) { return; } }
        }
    }

    private static void put16(byte[] b, int i, int v) { b[i] = (byte) v; b[i + 1] = (byte) (v >> 8); }
    private static void put32(byte[] b, int i, int v) { put16(b, i, v); put16(b, i + 2, v >> 16); }
    private static int get32(byte[] b, int i) { return (b[i] & 255) | (b[i + 1] & 255) << 8 | (b[i + 2] & 255) << 16 | (b[i + 3] & 255) << 24; }

    private String session() {
        int w, h, f, my; synchronized (lock) { w = wantW; h = wantH; f = wantFps; my = order; }
        Uvc.Mode m = uvc.pick(w, h, f);
        if (m == null) return uvc.otherFormats ? "this camera has no compressed (MJPEG) picture, which oVision needs" : "this doesn't look like a webcam";
        mode = m; state = "starting";
        int fd = opener.open(); if (fd < 0) return "Android didn't open the camera";
        boolean ctl = false, str = false; long s = 0; String err = null;
        try {
            int r = 0;
            if (uvc.control >= 0) { r = Usb.claim(fd, uvc.control); ctl = r >= 0; if (!ctl) return "couldn't take the camera: " + Usb.why(r); }
            r = Usb.claim(fd, m.iface); str = r >= 0; if (!str) return "couldn't take the picture stream: " + Usb.why(r);
            Usb.setAlt(fd, m.iface, 0);

            // ask for the size and speed, see what the camera makes of it, then say yes
            byte[] p = new byte[uvc.uvc >= 0x0150 ? 48 : uvc.uvc >= 0x0110 ? 34 : 26];
            p[0] = 1; p[2] = (byte) m.format; p[3] = (byte) m.frame; put32(p, 4, m.interval);
            r = Usb.control(fd, 0x21, 1, 0x100, m.iface, p, 1000);
            if (r == -Usb.EPIPE && p.length > 26) { byte[] q = new byte[26]; System.arraycopy(p, 0, q, 0, 26); p = q; r = Usb.control(fd, 0x21, 1, 0x100, m.iface, p, 1000); }   // some cameras claim a newer standard than they follow
            if (r < 0) return "couldn't ask for " + m + ": " + Usb.why(r);
            byte[] a = p.clone(); r = Usb.control(fd, 0xa1, 0x81, 0x100, m.iface, a, 1000);
            if (r >= 26) p = a;
            int got = get32(p, 4), payload = get32(p, 22), max = get32(p, 18);
            r = Usb.control(fd, 0x21, 1, 0x200, m.iface, p, 1000);
            if (r < 0) return "the camera didn't accept " + m + ": " + Usb.why(r);
            if (payload <= 0 || payload > 1 << 24) payload = 1 << 16;
            max = Math.max(max > 0 && max < 16 << 20 ? max : 0, m.w*m.h*2) + 65536; if (max > 16 << 20) max = 16 << 20;

            List<Uvc.Alt> pipes = uvc.pipes(m.iface, payload); Uvc.Alt pipe = null; int last = -Usb.ENODEV;
            for (Uvc.Alt x : pipes) {
                if (!x.bulk) { last = Usb.setAlt(fd, m.iface, x.alt); if (last < 0) { if (last == -Usb.ENODEV) break; continue; } } else Usb.clearHalt(fd, x.endpoint);
                s = x.bulk ? Usb.open(fd, x.endpoint, 16384, 1, 16, true, payload, max) : Usb.open(fd, x.endpoint, x.payload, 16, 24, false, payload, max);   // 24 transfers of 2 ms each: enough to ride out a busy moment
                if (s < 0 && s > -4096) { last = (int) s; s = 0; if (last == -Usb.ENODEV) break; continue; }
                pipe = x; break;
            }
            if (pipe == null) return "couldn't start the picture: " + Usb.why(last);
            log.add(name + ": " + m + " (camera says " + (got > 0 ? Math.round(1e7/got) : 0) + " a second), pipe " + pipe.alt + (pipe.bulk ? " bulk " : " iso ") + pipe.payload + " of " + payload);

            ByteBuffer buf = ByteBuffer.allocateDirect(max); byte[] flat = new byte[max]; long[] info = new long[4];
            long lastGood = System.nanoTime(), mark = lastGood, first = 0; int count = 0;
            for (;;) {
                synchronized (lock) { if (order != my) return null; }
                if (over()) return null;
                int n = Usb.next(s, buf, 200, info); long now = System.nanoTime();
                if (n < 0) return Usb.why(n);
                lost = info[2] > 0 ? info[2] : lost;
                if (n > 0) {
                    buf.clear(); buf.get(flat, 0, n);
                    // a damaged picture is skipped, unless damaged ones are all there is
                    byte[] j = info[1] == 0 || now - lastGood > 1500000000L ? Jpeg.fix(flat, n) : null;
                    if (j == null) damaged++;
                    else {
                        if (info[1] == 0) lastGood = now; good++; count++; state = "on"; if (first == 0) first = now;
                        Shot shot = new Shot(); shot.data = j; shot.at = info[0];
                        synchronized (lock) { shot.seq = ++seq; latest = shot; lock.notifyAll(); }
                    }
                }
                if (now - mark >= 1000000000L) { fps = count*1e9/(now - mark); count = 0; mark = now; }
                if (now - lastGood > 4000000000L && state.equals("on") == false) return "connected, but no picture is coming through";
                if (now - lastGood > 6000000000L) return "the picture stopped";
            }
        } finally {
            if (s != 0) Usb.close(s);
            if (str) { Usb.setAlt(fd, m.iface, 0); Usb.release(fd, m.iface); }
            if (ctl) { Usb.release(fd, uvc.control); Usb.giveBack(fd, uvc.control); }
            opener.close();
        }
    }
}
