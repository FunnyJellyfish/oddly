package com.oddlyinc.usbcam;

import java.nio.ByteBuffer;
import java.util.Collections;
import java.util.List;

/** One plugged-in camera. It only runs while somebody is watching, and starts again by itself after a hiccup. */
final class Cam implements Runnable {
    static final class Shot { byte[] data; long seq, at; }

    interface Opener { /** opens the camera and gives its file descriptor, or -1 */ int open(); void close(); }
    interface Log { void add(String s); }

    final String id, name; final Uvc uvc; final Controls controls;
    private final Opener opener; private final Log log;
    private final Object lock = new Object();
    private Shot latest; private long seq;
    private int viewers, wantW = 1280, wantH = 720, wantFps = 60, order;
    private int blanks;                                          // tries in a row that got the camera but no picture
    private boolean closed; private Thread thread; private long idleAt;
    volatile String state = "ready"; volatile Uvc.Mode mode; volatile double fps; volatile long good, damaged, lost;

    Cam(String id, String name, byte[] descriptors, Opener opener, Log log) { this.id = id; this.name = name; this.uvc = Uvc.parse(descriptors); this.controls = new Controls(descriptors, Math.max(0, uvc.control), Controls.mains(java.util.TimeZone.getDefault().getID())); this.opener = opener; this.log = log; }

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

    private boolean idle(long ms) { synchronized (lock) { return closed || viewers <= 0 && System.nanoTime() - idleAt > ms*1000000L; } }   // a short wait, so going from setup into the headset doesn't restart it

    @Override public void run() {
        int fails = 0;
        for (;;) {
            synchronized (lock) { if (closed || viewers <= 0 && System.nanoTime() - idleAt > 3000000000L) { thread = null; state = closed ? "unplugged" : "ready"; fps = 0; latest = null; return; } }
            String err; long before = good;
            try { err = session(); } catch (Throwable t) { err = String.valueOf(t); }
            if (err == null) { fails = 0; continue; }                // nobody is watching any more
            fails = good > before ? 0 : fails + 1; fps = 0; state = err; log.add(name + ": " + err);
            synchronized (lock) { if (!closed) try { lock.wait(Math.min(2000, 250L*(fails + 1))); } catch (InterruptedException e) { return; } }
        }
    }

    private static void put16(byte[] b, int i, int v) { b[i] = (byte) v; b[i + 1] = (byte) (v >> 8); }
    private static void put32(byte[] b, int i, int v) { put16(b, i, v); put16(b, i + 2, v >> 16); }
    private static int get32(byte[] b, int i) { return (b[i] & 255) | (b[i + 1] & 255) << 8 | (b[i + 2] & 255) << 16 | (b[i + 3] & 255) << 24; }

    /** Takes the camera and keeps it for as long as somebody is watching, whatever sizes they ask for. Handing it back to
        the phone in between would let the phone's own webcam driver get in the way. */
    private String session() {
        if (uvc.modes.isEmpty()) return uvc.otherFormats ? "this camera has no compressed (MJPEG) picture, which oVision needs" : "this doesn't look like a webcam";
        state = "starting"; int iface = uvc.modes.get(0).iface, fd = opener.open(); if (fd < 0) return "Android didn't open the camera";
        boolean ctl = false, str = false;
        try {
            if (blanks > 0 && blanks%6 == 0) { log.add(name + ": restarting the camera, " + Usb.reset(fd)); blanks++; }      // nothing else helped: like unplugging it for a moment
            int r;
            if (uvc.control >= 0) { r = Usb.claim(fd, uvc.control); ctl = r >= 0; if (!ctl) return "couldn't take the camera: " + Usb.why(r); }
            r = Usb.claim(fd, iface); str = r >= 0; if (!str) return "couldn't take the picture stream: " + Usb.why(r);
            final int f = fd; Controls.Port port = new Controls.Port() { @Override public int ask(int type, int request, int value, int index, byte[] data, int ms) { return Usb.control(f, type, request, value, index, data, ms); } };
            if (ctl && blanks < 3) try { controls.start(port, log, name); } catch (RuntimeException e) { log.add(name + ": settings: " + e); }        // three starts without a picture: maybe it can't stand being set
            for (;;) {
                long before = good; String err = play(fd, ctl && blanks < 3 ? port : null); if (good > before) blanks = 0; else if (err != null) blanks++; if (err != null) return err;
                if (!idle(3000)) continue;                                                                   // another size was asked for
                state = "ready"; fps = 0; synchronized (lock) { latest = null; }
                while (idle(3000) && !idle(25000)) synchronized (lock) { try { lock.wait(200); } catch (InterruptedException e) { return null; } }
                if (idle(3000)) return null;
            }
        } finally {
            if (str) { Usb.setAlt(fd, iface, 0); Usb.release(fd, iface); }
            if (ctl) { Usb.release(fd, uvc.control); Usb.giveBack(fd, uvc.control); }
            opener.close();
        }
    }

    /** One picture size, until another one is wanted (null) or something goes wrong (what). After a failure each try does it
        a little differently, because webcams disagree about what they can really do. */
    private String play(int fd, Controls.Port port) {
        int w, h, f, my; synchronized (lock) { w = wantW; h = wantH; f = wantFps; my = order; }
        int way = blanks%6; if (way == 2 || way == 3) f = 30; if (way >= 4) { w = 640; h = 480; f = 30; }
        boolean widest = (way & 1) == 1;
        Uvc.Mode m = uvc.pick(w, h, f); mode = m; state = "starting"; long s = 0;
        Usb.setAlt(fd, m.iface, 0);
        try {
            // ask for the size and speed, see what the camera makes of it, then say yes
            byte[] p = new byte[uvc.uvc >= 0x0150 ? 48 : uvc.uvc >= 0x0110 ? 34 : 26];
            p[0] = 1; p[2] = (byte) m.format; p[3] = (byte) m.frame; put32(p, 4, m.interval);
            int r = Usb.control(fd, 0x21, 1, 0x100, m.iface, p, 1000);
            if (r < 0 && r != -Usb.ENODEV && p.length > 26) { byte[] q = new byte[26]; System.arraycopy(p, 0, q, 0, 26); p = q; r = Usb.control(fd, 0x21, 1, 0x100, m.iface, p, 1000); }   // some cameras claim a newer standard than they follow
            if (r < 0) return "couldn't ask for " + m + ": " + Usb.why(r);
            byte[] a = p.clone(); r = Usb.control(fd, 0xa1, 0x81, 0x100, m.iface, a, 1000);
            if (r >= 26) p = a;
            int got = get32(p, 4), payload = get32(p, 22), max = get32(p, 18);
            r = Usb.control(fd, 0x21, 1, 0x200, m.iface, p, 1000);
            if (r < 0) return "the camera didn't accept " + m + ": " + Usb.why(r);
            if (payload <= 0 || payload > 1 << 24 || widest) payload = 1 << 16;
            max = Math.max(max > 0 && max < 16 << 20 ? max : 0, m.w*m.h*2) + 65536; if (max > 16 << 20) max = 16 << 20;

            List<Uvc.Alt> pipes = uvc.pipes(m.iface, payload); Uvc.Alt pipe = null; int last = -Usb.ENODEV; StringBuilder no = new StringBuilder();
            if (pipes.size() > 1) Collections.rotate(pipes, -(way/2));               // way 2 and on: leave out the pipe that gave nothing
            for (Uvc.Alt x : pipes) {
                if (!x.bulk) { last = Usb.setAlt(fd, m.iface, x.alt); if (last < 0) { no.append(" ").append(x.alt).append(":").append(last); if (last == -Usb.ENODEV) break; continue; } } else Usb.clearHalt(fd, x.endpoint);
                s = x.bulk ? Usb.open(fd, x.endpoint, 16384, 1, 16, true, payload, max) : Usb.open(fd, x.endpoint, x.payload, 16, 24, false, payload, max);   // 24 transfers of 2 ms each: enough to ride out a busy moment
                if (s < 0 && s > -4096) { last = (int) s; s = 0; no.append(" ").append(x.alt).append(":").append(last); if (last == -Usb.ENODEV) break; continue; }
                pipe = x; break;
            }
            log.add(name + ": " + m + " (camera says " + (got > 0 ? Math.round(1e7/got) : 0) + " a second), way " + way + ", pipe " + (pipe == null ? "none" : pipe.alt + (pipe.bulk ? " bulk " : " iso ") + pipe.payload) + " of " + payload + (no.length() > 0 ? ", refused" + no : ""));
            if (pipe == null) return "couldn't start the picture: " + Usb.why(last);

            ByteBuffer buf = ByteBuffer.allocateDirect(max); byte[] flat = new byte[max]; long[] info = new long[9];
            long since = 0; boolean looked = port == null; long lastGood = System.nanoTime(), mark = lastGood; int count = 0, broken = 0; boolean on = false;
            for (;;) {
                synchronized (lock) { if (order != my) return null; }
                if (idle(3000)) return null;
                int n = Usb.next(s, buf, 200, info); long now = System.nanoTime();
                if (n < 0) return Usb.why(n);
                lost = info[2];
                if (n > 0) {
                    buf.clear(); buf.get(flat, 0, n);
                    // a damaged picture is skipped, unless damaged ones are all there is
                    byte[] j = info[1] == 0 || now - lastGood > 1000000000L ? Jpeg.fix(flat, n) : null;
                    if (j == null) { damaged++; broken++; }
                    else {
                        if (info[1] == 0) lastGood = now; good++; count++; state = "on"; on = true;
                        Shot shot = new Shot(); shot.data = j; shot.at = info[0];
                        synchronized (lock) { shot.seq = ++seq; latest = shot; lock.notifyAll(); }
                    }
                    // right after a picture is the quiet moment to talk to the camera
                    if (port != null && !controls.step(port, log, name) && !looked) { if (since == 0) since = now; else if (now - since > 700000000L) { looked = true; controls.again(port); } }
                }
                if (now - mark >= 1000000000L) { fps = count*1e9/(now - mark); if (count > 0 && now - lastGood > 1000000000L) lastGood = now - 1000000001L; count = 0; mark = now; }
                if (now - lastGood > (on ? 5000000000L : 2500000000L)) {
                    log.add(name + ": got " + info[3] + " transfers, " + info[4] + " packets with picture, " + info[5] + " empty, " + info[2] + " lost, last USB error " + info[6] + ", " + info[7]/1024 + " KB, " + broken + " unreadable pictures, last began " + String.format("%016x", info[8]));
                    return on ? "the picture stopped" : info[3] == 0 ? "the camera isn't sending anything" : info[4] == 0 ? "the camera answers but sends no picture" : "the pictures arrive broken";
                }
            }
        } finally { if (s != 0) Usb.close(s); }
    }
}
