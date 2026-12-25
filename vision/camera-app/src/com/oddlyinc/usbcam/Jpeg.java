package com.oddlyinc.usbcam;

/** Webcam pictures are JPEGs that often leave out the standard decoding table to save room. This puts it back. */
final class Jpeg {
    private Jpeg() {}
    private static final byte[] DHT = hex(
        "ffc401a2" + "0000010501010101010100000000000000000102030405060708090a0b"
        + "0100030101010101010101010000000000000102030405060708090a0b"
        + "100002010303020403050504040000017d" + "01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9fa"
        + "1100020102040403040705040400010277" + "000102031104052131061241510761711322328108144291a1b1c109233352f0156272d10a162434e125f11718191a262728292a35363738393a434445464748494a535455565758595a636465666768696a737475767778797a82838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae2e3e4e5e6e7e8e9eaf2f3f4f5f6f7f8f9fa");
    private static byte[] hex(String s) { byte[] b = new byte[s.length()/2]; for (int i = 0; i < b.length; i++) b[i] = (byte) Integer.parseInt(s.substring(2*i, 2*i + 2), 16); return b; }

    private static int at(byte[] d, int from, int to, int marker) { for (int i = from; i + 1 < to; i++) if ((d[i] & 255) == 0xff && (d[i + 1] & 255) == marker) return i; return -1; }

    /** The finished picture, or null if there's no picture in these bytes. Forgiving, because webcams are sloppy: some put
        a few bytes in front, pad the end, forget the end mark, or give a wrong length for a part nobody needs. */
    static byte[] fix(byte[] d, int len) {
        int start = at(d, 0, Math.min(len, 1024), 0xd8), end = len;
        if (start < 0) return null;
        while (end > start && d[end - 1] == 0) end--;
        boolean ends = end - start > 4 && (d[end - 2] & 255) == 0xff && (d[end - 1] & 255) == 0xd9;
        boolean table = false; int scan = -1;
        for (int i = start + 2; i + 4 <= end; ) {
            int m = d[i + 1] & 255;
            if ((d[i] & 255) != 0xff) break;
            if (m == 0xff) { i++; continue; }
            if (m == 0xc4) table = true;
            if (m == 0xda) { scan = i; break; }
            i += 2 + ((d[i + 2] & 255) << 8 | (d[i + 3] & 255));
        }
        if (scan < 0) { scan = at(d, start + 2, Math.min(end, start + 8192), 0xda); if (scan < 0) return null; int t = at(d, start + 2, scan, 0xc4); table = t >= 0; }
        if (end - scan < 64) return null;
        int extra = table ? 0 : DHT.length, tail = ends ? 0 : 2;
        byte[] out = new byte[end - start + extra + tail];
        System.arraycopy(d, start, out, 0, scan - start);
        if (extra > 0) System.arraycopy(DHT, 0, out, scan - start, extra);
        System.arraycopy(d, scan, out, scan - start + extra, end - scan);
        if (tail > 0) { out[out.length - 2] = (byte) 0xff; out[out.length - 1] = (byte) 0xd9; }
        return out;
    }
}
