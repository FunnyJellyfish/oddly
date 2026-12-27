package com.oddlyinc.usbcam;

import java.io.BufferedInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Hands the pictures to oVision over a WebSocket that exists only inside this phone (127.0.0.1).
    Three locks: nothing outside the phone can connect; the browser must say the page is oddly-inc.com (pages can't fake
    that); and the page must know the secret that this app gave it, so other apps on the phone can't look either. */
final class Server implements Runnable {
    interface Source { List<Cam> cams(); /** counts up when a camera comes or goes */ int version(); void waitChange(int version, long ms) throws InterruptedException; void used(); }

    static final int PORT = 47813;
    private final Set<String> origins; private final byte[] secret; private final Source source; private final Cam.Log log;
    private final Set<Socket> open = new HashSet<Socket>();
    private ServerSocket listener; private volatile boolean stopped;

    Server(Set<String> origins, String secret, Source source, Cam.Log log) throws IOException { this.origins = origins; this.secret = secret.getBytes("UTF-8"); this.source = source; this.log = log; }

    void start(int port) throws IOException {
        listener = new ServerSocket(); listener.setReuseAddress(true);
        listener.bind(new InetSocketAddress(InetAddress.getByAddress(new byte[] {127, 0, 0, 1}), port), 16);
        new Thread(this, "server").start();
    }
    int port() { return listener.getLocalPort(); }
    void stop() {
        stopped = true; try { listener.close(); } catch (IOException ignored) {}
        synchronized (open) { for (Socket s : open) try { s.close(); } catch (IOException ignored) {} }
    }

    @Override public void run() {
        while (!stopped) {
            final Socket s; try { s = listener.accept(); } catch (IOException e) { if (!stopped) log.add("server: " + e); return; }
            synchronized (open) { if (open.size() >= 12) { try { s.close(); } catch (IOException ignored) {} continue; } open.add(s); }
            new Thread(new Runnable() { @Override public void run() {
                try { serve(s); } catch (IOException ignored) {} catch (InterruptedException ignored) {} catch (RuntimeException e) { log.add("server: " + e); }
                finally { synchronized (open) { open.remove(s); } try { s.close(); } catch (IOException ignored) {} }
            } }, "page").start();
        }
    }

    private static String line(InputStream in) throws IOException {
        StringBuilder b = new StringBuilder(); int c;
        while ((c = in.read()) >= 0 && c != '\n') { if (c != '\r') b.append((char) c); if (b.length() > 4096) throw new IOException("too long"); }
        if (c < 0) throw new IOException("closed"); return b.toString();
    }
    private void refuse(OutputStream out, String code) throws IOException { out.write(("HTTP/1.1 " + code + "\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").getBytes("US-ASCII")); out.flush(); }

    private void serve(Socket s) throws IOException, InterruptedException {
        s.setTcpNoDelay(true); s.setSoTimeout(5000);
        InputStream in = new BufferedInputStream(s.getInputStream(), 4096); OutputStream out = s.getOutputStream();
        String[] req = line(in).split(" "); Map<String, String> h = new HashMap<String, String>();
        for (int i = 0; ; i++) { String l = line(in); if (l.isEmpty()) break; if (i > 60) { refuse(out, "431 Too Many Headers"); return; } int c = l.indexOf(':'); if (c > 0) h.put(l.substring(0, c).trim().toLowerCase(Locale.ROOT), l.substring(c + 1).trim()); }
        String origin = h.get("origin"), host = h.get("host"), key = h.get("sec-websocket-key");
        if (req.length < 3 || !req[0].equals("GET")) { refuse(out, "405 Method Not Allowed"); return; }
        if (origin == null || !origins.contains(origin)) { refuse(out, "403 Forbidden"); return; }
        if (!("127.0.0.1:" + s.getLocalPort()).equals(host)) { refuse(out, "403 Forbidden"); return; }
        if (key == null || !"websocket".equalsIgnoreCase(h.get("upgrade"))) { refuse(out, "426 Upgrade Required"); return; }
        String accept; try { accept = base64(MessageDigest.getInstance("SHA-1").digest((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes("US-ASCII"))); } catch (java.security.NoSuchAlgorithmException e) { throw new IOException(e.toString()); }
        out.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n").getBytes("US-ASCII")); out.flush();

        // the first message must be the secret
        byte[] first = read(in, out);
        if (first == null || !MessageDigest.isEqual(first, secret)) { close(out, 4401); return; }
        s.setSoTimeout(0); source.used();
        String path = req[1]; int q = path.indexOf('?'); Map<String, String> a = new HashMap<String, String>();
        if (q >= 0) { for (String kv : path.substring(q + 1).split("&")) { int e = kv.indexOf('='); if (e > 0) try { a.put(kv.substring(0, e), URLDecoder.decode(kv.substring(e + 1), "UTF-8")); } catch (IllegalArgumentException ignored) {} } path = path.substring(0, q); }
        if (path.equals("/cameras")) list(s, in, out); else if (path.equals("/stream")) stream(s, in, out, a); else close(out, 4404);
    }

    static String quote(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) { char c = s.charAt(i); if (c == '"' || c == '\\') b.append('\\').append(c); else if (c < 32 || c > 126) b.append(String.format(Locale.ROOT, "\\u%04x", (int) c)); else b.append(c); }
        return b.append('"').toString();
    }

    /** a line that stays open and says which cameras are plugged in, again each time that changes */
    private void list(final Socket s, final InputStream in, final OutputStream out) throws IOException, InterruptedException {
        watchClose(s, in, out, null, null);
        for (int v = -1; !s.isClosed() && !stopped; ) {
            int now = source.version();
            if (now != v) {
                v = now; StringBuilder b = new StringBuilder("{\"app\":2,\"cameras\":["); boolean c = false;
                for (Cam x : source.cams()) { if (c) b.append(','); c = true; b.append("{\"id\":").append(quote(x.id)).append(",\"name\":").append(quote(x.name)).append('}'); }
                send(out, 1, b.append("]}").toString().getBytes("UTF-8"));
            } else send(out, 9, new byte[0]);                 // a ping now and then, so a vanished page is noticed
            source.waitChange(v, 5000);
        }
    }

    private static final class Credit { int n = 2; }
    private static int num(String s, int d) { try { return s == null ? d : Math.max(1, Math.min(8000, Integer.parseInt(s))); } catch (NumberFormatException e) { return d; } }

    /** Pictures. The page asks for each one, so a busy page always gets the newest picture next and never a queue of old ones. */
    private void stream(Socket s, InputStream in, OutputStream out, Map<String, String> a) throws IOException, InterruptedException {
        Cam cam = null; for (Cam c : source.cams()) if (c.id.equals(a.get("cam"))) cam = c;
        if (cam == null) { close(out, 4404); return; }
        Credit credit = new Credit(); watchClose(s, in, out, credit, cam); int told = -1;
        int fps = num(a.get("fps"), 60); cam.join(num(a.get("w"), 1280), num(a.get("h"), 720), fps);
        long gap = 1000000000L/fps*9/10, next = 0;               // some cameras only run at 120 or 260 a second: the page gets as many as it asked for, always the newest
        long seq = 0; String said = "";
        try {
            while (!s.isClosed() && !stopped) {
                synchronized (credit) { if (credit.n <= 0) { credit.wait(1000); if (credit.n <= 0) { source.used(); continue; } } }
                int cv = cam.controls.version; if (cv != told) { told = cv; send(out, 1, cam.controls.json().getBytes("UTF-8")); }
                long early = next - System.nanoTime(); if (early > 0) Thread.sleep(early/1000000L, (int) (early%1000000L));
                Cam.Shot shot = cam.newer(seq, 500); source.used();
                if (shot == null) {
                    if (!cam.state.equals(said)) { said = cam.state; send(out, 1, ("{\"state\":" + quote(said) + "}").getBytes("UTF-8")); }
                    if (cam.state.equals("unplugged")) { close(out, 4410); return; }
                    continue;
                }
                said = ""; seq = shot.seq; byte[] d = shot.data;
                byte[] head = new byte[8]; int age = (int) Math.min(1 << 30, Math.max(0, (System.nanoTime() - shot.at)/1000)), n = (int) seq;
                for (int i = 0; i < 4; i++) { head[i] = (byte) (age >> 8*i); head[4 + i] = (byte) (n >> 8*i); }
                synchronized (credit) { credit.n--; }
                next = System.nanoTime() + gap; picture(out, head, d);
            }
        } finally { cam.leave(); }
    }

    /** reads what the page sends: "n" = ready for another picture, "set plf=2" = a setting of the camera's; closing ends everything */
    private void watchClose(final Socket s, final InputStream in, final OutputStream out, final Credit credit, final Cam cam) {
        new Thread(new Runnable() { @Override public void run() {
            try { byte[] m; while ((m = read(in, out)) != null) if (credit != null && m.length == 1 && m[0] == 'n') synchronized (credit) { if (credit.n < 3) credit.n++; credit.notifyAll(); } else if (cam != null && m.length > 4 && m[0] == 's') { String t = new String(m, "US-ASCII"); if (t.startsWith("set ")) cam.controls.ask(t.substring(4)); } }
            catch (IOException ignored) {} finally { try { s.close(); } catch (IOException ignored) {} if (credit != null) synchronized (credit) { credit.notifyAll(); } }
        } }, "page ears").start();
    }

    /* ---- the WebSocket format ---- */
    private static byte[] read(InputStream in, OutputStream out) throws IOException {
        for (;;) {
            int a = in.read(), b = in.read(); if (a < 0 || b < 0) return null;
            int op = a & 15, n = b & 127; if ((b & 128) == 0 || (a & 128) == 0 || n > 125) return null;       // pages always mask, and never need to send more than this
            byte[] m = new byte[4], d = new byte[n]; full(in, m); full(in, d);
            for (int i = 0; i < n; i++) d[i] ^= m[i & 3];
            if (op == 8) return null; if (op == 9) { send(out, 10, d); continue; } if (op == 10) continue;
            return d;
        }
    }
    private static void full(InputStream in, byte[] b) throws IOException { for (int i = 0; i < b.length; ) { int n = in.read(b, i, b.length - i); if (n < 0) throw new IOException("closed"); i += n; } }
    private static void send(OutputStream out, int op, byte[] d) throws IOException {
        int n = d.length; if (n > 65535) throw new IOException("too long"); byte[] h = n < 126 ? new byte[] {(byte) (128 | op), (byte) n} : new byte[] {(byte) (128 | op), 126, (byte) (n >> 8), (byte) n};
        synchronized (out) { out.write(h); out.write(d); out.flush(); }
    }
    private static void close(OutputStream out, int code) throws IOException { send(out, 8, new byte[] {(byte) (code >> 8), (byte) code}); }
    /** Browsers insist on the shortest way to write a size, and hang up on anything else: 16 bits up to 65535, then 64. */
    private static void picture(OutputStream out, byte[] head, byte[] d) throws IOException {
        int n = 8 + d.length, w = n < 126 ? 0 : n < 65536 ? 2 : 8; byte[] h = new byte[2 + w + 8]; h[0] = (byte) 130; h[1] = (byte) (w == 0 ? n : w == 2 ? 126 : 127);
        for (int i = 0; i < w; i++) h[2 + i] = (byte) ((long) n >> 8*(w - 1 - i));
        System.arraycopy(head, 0, h, 2 + w, 8);
        synchronized (out) { out.write(h); out.write(d); out.flush(); }
    }
    private static String base64(byte[] b) {
        String t = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"; StringBuilder s = new StringBuilder();
        for (int i = 0; i < b.length; i += 3) { int v = (b[i] & 255) << 16 | (i + 1 < b.length ? (b[i + 1] & 255) << 8 : 0) | (i + 2 < b.length ? b[i + 2] & 255 : 0);
            s.append(t.charAt(v >> 18)).append(t.charAt(v >> 12 & 63)).append(i + 1 < b.length ? t.charAt(v >> 6 & 63) : '=').append(i + 2 < b.length ? t.charAt(v & 63) : '='); }
        return s.toString();
    }
}
