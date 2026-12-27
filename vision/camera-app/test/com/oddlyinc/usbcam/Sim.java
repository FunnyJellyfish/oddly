package com.oddlyinc.usbcam;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;

/** Runs the app's real camera and server code on a computer, against the pretend camera in sim.c. Type: unplug, plug, stats, quit */
final class Sim implements Server.Source, Cam.Log {
    static native void plug(boolean in); static native int sent(); static native int held(); static native int setting(int unit, int sel);
    private final List<Cam> cams = new ArrayList<Cam>(); private int version;

    private static void d(ByteArrayOutputStream o, int... b) { for (int x : b) o.write(x); }
    private static void frame(ByteArrayOutputStream o, int id, int w, int h, int... fps) {
        d(o, 26 + 4*fps.length, 0x24, 7, id, 0, w & 255, w >> 8, h & 255, h >> 8); for (int i = 0; i < 8; i++) o.write(0); int m = w*h*2; d(o, m & 255, m >> 8 & 255, m >> 16 & 255, m >> 24);
        int t = 10000000/fps[0]; d(o, t & 255, t >> 8 & 255, t >> 16 & 255, 0, fps.length); for (int f : fps) { t = 10000000/f; d(o, t & 255, t >> 8 & 255, t >> 16 & 255, 0); }
    }
    /** shaped like the board camera's: a control part, a picture part with one raw and one MJPEG format, and pipes of growing size */
    static byte[] descriptors(boolean bulk) {
        String real = System.getenv("SIM_DESCRIPTORS"); if (real != null) { byte[] b = new byte[real.length()/2]; for (int i = 0; i < b.length; i++) b[i] = (byte) Integer.parseInt(real.substring(2*i, 2*i + 2), 16); return b; }
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        d(o, 18, 1, 0, 2, 239, 2, 1, 64, 0xe4, 0x32, 0x01, 0x92, 0, 1, 1, 2, 0, 1); d(o, 9, 2, 0, 3, 2, 1, 0, 0x80, 250); d(o, 8, 11, 0, 2, 14, 3, 0, 0);
        d(o, 9, 4, 0, 0, 1, 14, 1, 0, 0); d(o, 13, 0x24, 1, 0, 1, 60, 0, 0, 0, 0, 0, 1, 1); d(o, 7, 5, 0x83, 3, 16, 0, 6);
        d(o, 9, 4, 1, 0, bulk ? 1 : 0, 14, 2, 0, 0); d(o, 15, 0x24, 1, 2, 0, 0, 0x81, 0, 4, 0, 0, 0, 1, 0, 0);
        d(o, 11, 0x24, 6, 1, 4, 1, 1, 0, 0, 0, 0); frame(o, 1, 1920, 1080, 30); frame(o, 2, 1280, 720, 60, 30); frame(o, 3, 640, 480, 120, 30);
        d(o, 27, 0x24, 4, 2, 1); for (int i = 0; i < 22; i++) o.write(0);
        if (bulk) d(o, 7, 5, 0x81, 2, 0, 2, 0);
        else for (int[] a : new int[][] {{1, 128, 0}, {2, 512, 0}, {3, 1024, 0}, {4, 1024, 8}, {5, 1024, 16}}) { d(o, 9, 4, 1, a[0], 1, 14, 2, 0, 0); d(o, 7, 5, 0x81, 5, a[1] & 255, a[1] >> 8 | a[2], 1); }
        return o.toByteArray();
    }
    private synchronized void add() { cams.add(new Cam("32e4:9201", "HD USB Camera (32e4:9201)", descriptors(System.getenv("SIM_BULK") != null), new Cam.Opener() { @Override public int open() { return 7; } @Override public void close() {} }, this)); version++; notifyAll(); }
    @Override public synchronized List<Cam> cams() { return new ArrayList<Cam>(cams); }
    @Override public synchronized int version() { return version; }
    @Override public synchronized void waitChange(int v, long ms) throws InterruptedException { if (v == version) wait(ms); }
    @Override public void used() {}
    @Override public void add(String s) { System.err.println("  " + s); }

    public static void main(String[] a) throws Exception {
        if (a[0].equals("dht")) { byte[] j = java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(a[1])); java.nio.file.Files.write(java.nio.file.Paths.get(a[2]), Jpeg.fix(j, j.length)); return; }
        Sim s = new Sim(); Class.forName("com.oddlyinc.usbcam.Usb"); Usb.why(0); try { Usb.close(0); } catch (Throwable t) { throw new Exception(t); }
        Server v = new Server(new HashSet<String>(Arrays.asList(a[0].split(","))), "0123456789abcdef0123456789abcdef", s, s); v.start(Integer.parseInt(a[1])); s.add(); System.out.println("ready " + v.port());
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in)); String l;
        while ((l = in.readLine()) != null) {
            if (l.equals("unplug")) { plug(false); Cam c; synchronized (s) { c = s.cams.remove(0); s.version++; s.notifyAll(); } c.shut(); System.out.println("unplugged"); }
            else if (l.equals("plug")) { plug(true); s.add(); System.out.println("plugged"); }
            else if (l.equals("stats")) { Cam c = s.cams().isEmpty() ? null : s.cams().get(0); System.out.println(c == null ? "none" : c.state + " | " + c.mode + " | fps " + Math.round(c.fps) + " | good " + c.good + " | damaged " + c.damaged + " | lost " + c.lost + " | sent " + sent() + " | held " + held() + " | watching " + c.watching() + " | threads " + Thread.activeCount()); }
            else if (l.equals("settings")) System.out.println("aemode " + setting(1, 2) + ", exposure " + setting(1, 4) + ", plf " + setting(2, 5) + ", wbauto " + setting(2, 11) + ", wb " + setting(2, 10) + ", bright " + setting(2, 2) + ", sat " + setting(2, 7) + ", gain " + setting(2, 4));
            else if (l.equals("quit")) System.exit(0);
        }
        System.exit(0);
    }
}
