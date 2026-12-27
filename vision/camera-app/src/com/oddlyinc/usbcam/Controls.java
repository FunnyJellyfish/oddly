package com.oddlyinc.usbcam;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** The camera's own settings: how it copes with flickering lamps, how long it lets light in, its white balance and so on.
    Left alone, a webcam keeps whatever it woke up with, or what the last app left behind: often set for the other kind of
    mains, which puts stripes across the picture under lamps. So each time it starts, it's put on automatic light and white
    balance, told the mains here, and everything else goes back to its maker's choice. What oVision asks for comes on top.
    Everything runs on the camera's own thread, at most one request between two pictures, and a camera that says no to
    something simply keeps it as it was. */
final class Controls {
    static final class Ctl {
        final String key; final int unit, sel, len; int min, max, res = 1, def, cur; boolean read, no, moved; Integer want;
        Ctl(String key, int unit, int sel, int len) { this.key = key; this.unit = unit; this.sel = sel; this.len = len; }
    }
    interface Port { /** a request to the camera, see Usb.control */ int ask(int type, int request, int value, int index, byte[] data, int timeoutMs); }

    private static final int SET = 1, CUR = 0x81, MIN = 0x82, MAX = 0x83, RES = 0x84, DEF = 0x87, ETIMEDOUT = 110;
    // bit in the camera's list, number in requests, bytes
    private static final Object[][] LENS = {{"aemode", 1, 2, 1}, {"aeprio", 2, 3, 1}, {"exposure", 3, 4, 4}};
    private static final Object[][] PICTURE = {{"plf", 10, 5, 1}, {"wbauto", 12, 11, 1}, {"wb", 6, 10, 2}, {"bright", 0, 2, 2}, {"contrast", 1, 3, 2}, {"sat", 3, 7, 2}, {"sharp", 4, 8, 2}, {"gamma", 5, 9, 2}, {"backlight", 8, 1, 2}, {"gain", 9, 4, 2}};

    private final Map<String, Ctl> all = new LinkedHashMap<String, Ctl>();           // modes come first: some values only take once their mode is set
    private final Map<String, Integer> asked = new LinkedHashMap<String, Integer>(); // what oVision wants, on top of the automatic choices
    private final List<Ctl> todo = new ArrayList<Ctl>();
    private final int iface; private int silent; private boolean known;
    volatile int hz, version;

    Controls(byte[] d, int iface, int hz) { this.iface = iface; this.hz = hz; parse(d); }

    private void parse(byte[] d) {
        int cls = 0, sub = 0, lens = -1, pic = -1, lb = 0, pb = 0;
        for (int i = 0; i + 2 <= d.length; ) {
            int len = d[i] & 255, type = d[i + 1] & 255; if (len < 2 || i + len > d.length) break;
            if (type == 4 && len >= 9) { cls = d[i + 5] & 255; sub = d[i + 6] & 255; }
            else if (type == 0x24 && cls == 14 && sub == 1 && len >= 8) {
                int kind = d[i + 2] & 255;
                if (kind == 2 && len >= 15 && lens < 0 && ((d[i + 4] & 255) | (d[i + 5] & 255) << 8) == 0x0201) { lens = d[i + 3] & 255; lb = bits(d, i + 15, Math.min(d[i + 14] & 255, len - 15)); }
                if (kind == 5 && pic < 0) { pic = d[i + 3] & 255; pb = bits(d, i + 8, Math.min(d[i + 7] & 255, len - 8)); }
            }
            i += len;
        }
        if (lens >= 0) for (Object[] c : LENS) if ((lb >> (Integer) c[1] & 1) == 1) add(c, lens);
        if (pic >= 0) for (Object[] c : PICTURE) if ((pb >> (Integer) c[1] & 1) == 1) add(c, pic);
    }
    private void add(Object[] c, int unit) { all.put((String) c[0], new Ctl((String) c[0], unit, (Integer) c[2], (Integer) c[3])); }
    private static int bits(byte[] d, int at, int n) { int v = 0; for (int k = 0; k < n && k < 4; k++) v |= (d[at + k] & 255) << 8*k; return v; }

    /** the number, or null when the camera doesn't say */
    private Integer get(Port p, Ctl c, int request) {
        if (silent >= 3) return null; byte[] b = new byte[c.len]; int r = p.ask(0xa1, request, c.sel << 8, c.unit << 8 | iface, b, 250);
        if (r == -ETIMEDOUT) silent++; if (r < c.len) return null; silent = 0;
        int v = 0; for (int i = 0; i < c.len; i++) v |= (b[i] & 255) << 8*i; return c.key.equals("bright") ? (int) (short) v : v;
    }
    private int put(Port p, Ctl c, int v) { byte[] b = new byte[c.len]; for (int i = 0; i < c.len; i++) b[i] = (byte) (v >> 8*i); int r = p.ask(0x21, SET, c.sel << 8, c.unit << 8 | iface, b, 250); if (r == -ETIMEDOUT) silent++; return r; }

    /** before the first picture: what the camera can do, what it's set to now, and everything it should be set to */
    synchronized void start(Port p, Cam.Log log, String name) {
        StringBuilder was = new StringBuilder(); silent = 0;
        for (Ctl c : all.values()) {
            Integer v = get(p, c, CUR); c.read = v != null; if (v == null) { was.append(' ').append(c.key).append("=?"); continue; } c.cur = v; c.no = false;
            if (!known) { Integer a = get(p, c, MIN), b = get(p, c, MAX), s = get(p, c, RES), d = get(p, c, DEF); c.min = a == null ? 0 : a; c.max = b == null ? 255 : b; c.res = s == null || s < 1 ? 1 : s; c.def = d == null ? v : d; }
            was.append(' ').append(c.key).append('=').append(v).append(c.len == 1 ? c.key.equals("aemode") ? " of " + c.res : "" : " (" + c.min + " to " + c.max + ", usual " + c.def + ")");
        }
        known = silent < 3; plan(); log.add(name + ": was" + was + (hz > 0 ? ", mains " + hz : ", mains unknown") + (silent >= 3 ? ", then stopped answering" : ""));
        while (step(p, log, name)) { }
    }
    private void want(Ctl c, int v) { c.want = v; if (c.read && !c.no && c.cur != v && !todo.contains(c)) todo.add(c); }
    private boolean auto(int mode) { return mode == 2 || mode == 8; }
    private synchronized void plan() {
        todo.clear();
        for (Ctl c : all.values()) c.want = null;
        for (Ctl c : all.values()) {
            Integer a = asked.get(c.key); Ctl m = all.get("aemode"), w = all.get("wbauto");
            if (c.key.equals("exposure") && (m == null || a == null || m.want == null || auto(m.want))) continue;       // while it's automatic, the camera has the say
            if (c.key.equals("wb") && (a == null || w != null && w.want != null && w.want == 1)) continue;
            if (a != null) { c.moved = true; want(c, c.len == 1 ? a : Math.max(c.min, Math.min(c.max, a))); continue; }
            if (c.key.equals("aemode")) want(c, auto(c.cur) ? c.cur : (c.res & 10) == 2 ? 2 : 8);
            else if (c.key.equals("aeprio")) want(c, 0);                              // keep the speed up, even in the dark
            else if (c.key.equals("wbauto")) want(c, 1);
            else if (c.key.equals("plf")) { if (hz > 0) want(c, hz == 50 ? 1 : 2); }
            else if (!c.key.equals("gain") || c.moved) { c.moved = false; want(c, c.def); }      // gain belongs to the automatic light
        }
        version++;
    }
    /** one request, if there's one to make. True when there may be more */
    synchronized boolean step(Port p, Cam.Log log, String name) {
        if (todo.isEmpty() || silent >= 3) return false; Ctl c = todo.remove(0); if (c.want == null || c.want == c.cur) return !todo.isEmpty();
        int from = c.cur, r = put(p, c, c.want); Integer now = r < 0 ? null : get(p, c, CUR); if (now != null) c.cur = now; else if (r >= 0) c.cur = c.want;
        c.no = r < 0 || now != null && now != (int) c.want && now == from; version++;
        log.add(name + ": " + c.key + " " + from + " to " + c.want + (r < 0 ? ", refused: " + Usb.why(r) : c.cur != c.want ? ", but it says " + c.cur : "")); return !todo.isEmpty();
    }
    /** some cameras forget their settings when the picture starts: look once more */
    synchronized void again(Port p) { for (Ctl c : all.values()) if (c.read && !c.no && c.want != null) { Integer v = get(p, c, CUR); if (v != null) { c.cur = v; if (v != (int) c.want && !todo.contains(c)) todo.add(c); } } else if (c.read && c.want == null) { Integer v = get(p, c, CUR); if (v != null) c.cur = v; } version++; }

    /** from oVision: "plf=2", "plf=" for the automatic choice, or "reset" for all of them */
    synchronized boolean ask(String s) {
        if (s.equals("reset")) { asked.clear(); for (Ctl c : all.values()) c.no = false; plan(); return true; }
        int i = s.indexOf('='); if (i < 1) return false; Ctl c = all.get(s.substring(0, i)); if (c == null) return false;
        try { if (i == s.length() - 1) asked.remove(c.key); else asked.put(c.key, Integer.parseInt(s.substring(i + 1))); } catch (NumberFormatException e) { return false; }
        c.no = false; plan(); return true;
    }
    synchronized String json() {
        StringBuilder b = new StringBuilder("{\"controls\":["); boolean f = false;
        for (Ctl c : all.values()) if (c.read) { if (f) b.append(','); f = true; b.append("{\"k\":\"").append(c.key).append("\",\"min\":").append(c.min).append(",\"max\":").append(c.max).append(",\"res\":").append(c.res).append(",\"def\":").append(c.def).append(",\"cur\":").append(c.cur).append(",\"set\":").append(asked.containsKey(c.key)).append(",\"no\":").append(c.no).append('}'); }
        return b.append("],\"hz\":").append(hz).append('}').toString();
    }
    synchronized String text() { StringBuilder b = new StringBuilder("mains " + (hz > 0 ? hz : "unknown")); for (Ctl c : all.values()) if (c.read) b.append(", ").append(c.key).append(' ').append(c.cur).append(c.no ? " (refused)" : asked.containsKey(c.key) ? " (from oVision)" : ""); return b.toString(); }

    /** 50 or 60: how fast mains lamps flicker (twice that) where this phone is, by its time zone; 0 where both are used */
    static int mains(String zone) {
        String z = zone == null ? "" : zone;
        if (z.equals("Asia/Tokyo") || z.equals("Japan")) return 0;
        if (z.startsWith("US/") || z.startsWith("Canada/") || z.startsWith("Mexico/") || z.startsWith("Brazil/")) return 60;
        if (z.startsWith("America/")) {
            for (String s : new String[] {"Argentina", "Buenos_Aires", "Catamarca", "Cordoba", "Jujuy", "Mendoza", "Rosario", "Santiago", "Punta_Arenas", "Coyhaique", "Montevideo", "Asuncion", "La_Paz", "Cayenne", "Martinique", "Guadeloupe", "Marigot", "St_Barthelemy", "Miquelon", "Nuuk", "Godthab", "Danmarkshavn", "Scoresbysund", "Thule", "Jamaica", "Barbados", "Curacao", "Kralendijk", "Dominica", "Grenada", "St_Lucia", "St_Vincent"}) if (z.startsWith("America/" + s)) return 50;
            return 60;
        }
        for (String s : new String[] {"Asia/Seoul", "ROK", "Asia/Taipei", "ROC", "Asia/Manila", "Asia/Riyadh", "Africa/Monrovia", "Atlantic/Bermuda", "Pacific/Honolulu", "Pacific/Guam", "Pacific/Saipan", "Pacific/Pago_Pago", "Pacific/Palau", "Pacific/Majuro", "Pacific/Kwajalein", "Pacific/Pohnpei", "Pacific/Chuuk", "Pacific/Kosrae", "Pacific/Wake", "Pacific/Midway", "EST", "CST", "MST", "PST", "HST"}) if (z.startsWith(s)) return 60;
        return z.indexOf('/') > 0 && !z.startsWith("Etc/") ? 50 : 0;
    }
}
