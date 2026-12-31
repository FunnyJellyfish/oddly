package com.oddlyinc.ocall;

import java.io.BufferedInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** The line to oVision: a WebSocket that exists only inside this phone (127.0.0.1), with short messages both ways.
    The same three locks as USB Cam: nothing outside the phone can connect; the browser must say the page is
    oddly-inc.com (pages can't fake that); and the page must know the secret that this app gave it. */
final class Server implements Runnable {
    interface Handler { /** a page that knows the secret is here */ void joined(Page p); void heard(Page p, String text); void left(Page p); void log(String s); }

    static final int PORT = 47814, MOST = 16384;
    private final Set<String> origins; private final byte[] secret; private final Handler handler;
    private final Set<Socket> open = new HashSet<Socket>(); private final Set<Page> pages = new HashSet<Page>();
    private ServerSocket listener; private volatile boolean stopped;

    /** one connected page */
    static final class Page {
        private final Socket s; private final OutputStream out;
        Page(Socket s, OutputStream out) { this.s = s; this.out = out; }
        void say(String text) { try { send(out, 1, text.getBytes("UTF-8")); } catch (IOException e) { try { s.close(); } catch (IOException ignored) {} } }
    }

    Server(Set<String> origins, String secret, Handler handler) throws IOException { this.origins = origins; this.secret = secret.getBytes("UTF-8"); this.handler = handler; }

    void start(int port) throws IOException {
        listener = new ServerSocket(); listener.setReuseAddress(true);
        listener.bind(new InetSocketAddress(InetAddress.getByAddress(new byte[] {127, 0, 0, 1}), port), 16);
        new Thread(this, "server").start();
        Thread t = new Thread("pings") { @Override public void run() { while (!stopped) { try { Thread.sleep(15000); } catch (InterruptedException e) { return; } for (Page p : all()) try { send(p.out, 9, new byte[0]); } catch (IOException e) { try { p.s.close(); } catch (IOException ignored) {} } } } };    // a vanished page is noticed
        t.setDaemon(true); t.start();
    }
    int port() { return listener.getLocalPort(); }
    void stop() {
        stopped = true; try { listener.close(); } catch (IOException ignored) {}
        synchronized (open) { for (Socket s : open) try { s.close(); } catch (IOException ignored) {} }
    }
    private List<Page> all() { synchronized (pages) { return new ArrayList<Page>(pages); } }
    boolean anyone() { synchronized (pages) { return !pages.isEmpty(); } }
    void tell(String text) { for (Page p : all()) p.say(text); }

    @Override public void run() {
        while (!stopped) {
            final Socket s; try { s = listener.accept(); } catch (IOException e) { if (!stopped) handler.log("server: " + e); return; }
            synchronized (open) { if (open.size() >= 8) { try { s.close(); } catch (IOException ignored) {} continue; } open.add(s); }
            new Thread(new Runnable() { @Override public void run() {
                try { serve(s); } catch (IOException ignored) {} catch (RuntimeException e) { handler.log("server: " + e); }
                finally { synchronized (open) { open.remove(s); } try { s.close(); } catch (IOException ignored) {} }
            } }, "page").start();
        }
    }

    private static String line(InputStream in) throws IOException {
        StringBuilder b = new StringBuilder(); int c;
        while ((c = in.read()) >= 0 && c != '\n') { if (c != '\r') b.append((char) c); if (b.length() > 4096) throw new IOException("too long"); }
        if (c < 0) throw new IOException("closed"); return b.toString();
    }
    private static void refuse(OutputStream out, String code) throws IOException { out.write(("HTTP/1.1 " + code + "\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").getBytes("US-ASCII")); out.flush(); }

    private void serve(Socket s) throws IOException {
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
        if (!req[1].equals("/phone")) { close(out, 4404); return; }
        s.setSoTimeout(0); Page p = new Page(s, out);
        synchronized (pages) { pages.add(p); }
        try { handler.joined(p); byte[] m; while ((m = read(in, out)) != null) handler.heard(p, new String(m, "UTF-8")); }
        finally { synchronized (pages) { pages.remove(p); } handler.left(p); }
    }

    /* ---- the WebSocket format ---- */
    private static byte[] read(InputStream in, OutputStream out) throws IOException {
        for (;;) {
            int a = in.read(), b = in.read(); if (a < 0 || b < 0) return null;
            int op = a & 15, n = b & 127; if ((b & 128) == 0 || (a & 128) == 0 || n == 127) return null;       // pages always mask, and never have this much to say
            if (n == 126) { byte[] w = new byte[2]; full(in, w); n = (w[0] & 255) << 8 | w[1] & 255; } if (n > MOST) return null;
            byte[] m = new byte[4], d = new byte[n]; full(in, m); full(in, d);
            for (int i = 0; i < n; i++) d[i] ^= m[i & 3];
            if (op == 8) return null; if (op == 9) { send(out, 10, d); continue; } if (op == 10) continue; if (op != 1) return null;
            return d;
        }
    }
    private static void full(InputStream in, byte[] b) throws IOException { for (int i = 0; i < b.length; ) { int n = in.read(b, i, b.length - i); if (n < 0) throw new IOException("closed"); i += n; } }
    /** browsers insist on the shortest way to write a size */
    private static void send(OutputStream out, int op, byte[] d) throws IOException {
        int n = d.length, w = n < 126 ? 0 : n < 65536 ? 2 : 8; byte[] h = new byte[2 + w]; h[0] = (byte) (128 | op); h[1] = (byte) (w == 0 ? n : w == 2 ? 126 : 127);
        for (int i = 0; i < w; i++) h[2 + i] = (byte) ((long) n >> 8*(w - 1 - i));
        synchronized (out) { out.write(h); out.write(d); out.flush(); }
    }
    private static void close(OutputStream out, int code) throws IOException { send(out, 8, new byte[] {(byte) (code >> 8), (byte) code}); }
    private static String base64(byte[] b) { return java.util.Base64.getEncoder().encodeToString(b); }
}
