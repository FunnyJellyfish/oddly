package com.oddlyinc.usbcam;

import java.nio.ByteBuffer;

/** Direct requests to the USB system (native/usb.c). Every int is 0 or a length, or minus a Linux error number. */
final class Usb {
    static { System.loadLibrary("usbcam"); }
    private Usb() {}

    static native int claim(int fd, int iface);
    static native int release(int fd, int iface);
    static native int giveBack(int fd, int iface);
    static native int setAlt(int fd, int iface, int alt);
    static native int reset(int fd);
    static native int clearHalt(int fd, int endpoint);
    static native int control(int fd, int type, int request, int value, int index, byte[] data, int timeoutMs);
    static native long open(int fd, int endpoint, int packetSize, int packets, int transfers, boolean bulk, int maxPayload, int maxFrame);
    /** info[9]: 0 = when its first byte came in (System.nanoTime), 1 = damaged; then, so far: 2 packets lost, 3 transfers, 4 packets with picture, 5 packets with only a header, 6 last USB error, 7 bytes, 8 how the last picture began */
    static native int next(long stream, ByteBuffer out, int timeoutMs, long[] info);
    static native void close(long stream);

    static final int ENODEV = 19, ENOSPC = 28, EMSGSIZE = 90, EPIPE = 32;

    static String why(int r) {
        switch (-r) {
            case 1: case 13: return "Android refused access";
            case 5: return "USB error";
            case 11: case 110: return "no answer from the camera";
            case 12: return "not enough USB memory";
            case 16: return "another app is using the camera";
            case 19: case 108: return "the camera was unplugged";
            case 28: return "not enough USB speed left for this camera";
            case 32: return "the camera turned the request down";
            default: return "USB error " + (-r);
        }
    }
}
