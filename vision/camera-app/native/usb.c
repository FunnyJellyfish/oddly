/* USB Cam for oVision: the part that talks to a USB webcam.
   Android's own Java USB classes can't do "isochronous" transfers, which is how nearly every webcam sends its picture,
   so this file asks the kernel for them directly on the file descriptor that Android handed over.
   It uses no C library: only system calls and the JNI table, so it builds without the Android NDK. */
#include <jni.h>
#include <linux/ioctl.h>
#include <linux/usbdevice_fs.h>
#include <linux/usb/ch9.h>
#include <linux/errno.h>
#include <linux/poll.h>
#include <linux/time_types.h>
#include "sys.h"

#define JFN(ret, name) JNIEXPORT ret JNICALL Java_com_oddlyinc_usbcam_Usb_##name
typedef unsigned char u8; typedef unsigned int u32; typedef unsigned long u64;

/* ---------- plain requests: each gives 0 (or a length), or minus the kernel's error number ---------- */
JFN(jint, claim)(JNIEnv *e, jclass c, jint fd, jint iface) {
  struct usbdevfs_disconnect_claim dc; zero(&dc, sizeof dc); dc.interface = iface;      /* takes it over from the phone's own webcam driver */
  long r = sys_ioctl(fd, USBDEVFS_DISCONNECT_CLAIM, &dc);
  if (r == -ENOTTY || r == -EINVAL) { unsigned i = iface; r = sys_ioctl(fd, USBDEVFS_CLAIMINTERFACE, &i); }
  return (jint)r;
}
JFN(jint, release)(JNIEnv *e, jclass c, jint fd, jint iface) { unsigned i = iface; return (jint)sys_ioctl(fd, USBDEVFS_RELEASEINTERFACE, &i); }
JFN(jint, giveBack)(JNIEnv *e, jclass c, jint fd, jint iface) {                          /* let the phone's own driver have it again */
  struct usbdevfs_ioctl io; zero(&io, sizeof io); io.ifno = iface; io.ioctl_code = USBDEVFS_CONNECT;
  return (jint)sys_ioctl(fd, USBDEVFS_IOCTL, &io);
}
JFN(jint, setAlt)(JNIEnv *e, jclass c, jint fd, jint iface, jint alt) {
  struct usbdevfs_setinterface s; s.interface = iface; s.altsetting = alt; return (jint)sys_ioctl(fd, USBDEVFS_SETINTERFACE, &s);
}
JFN(jint, reset)(JNIEnv *e, jclass c, jint fd) { return (jint)sys_ioctl(fd, USBDEVFS_RESET, 0); }
JFN(jint, clearHalt)(JNIEnv *e, jclass c, jint fd, jint ep) { unsigned i = ep; return (jint)sys_ioctl(fd, USBDEVFS_CLEAR_HALT, &i); }
JFN(jint, control)(JNIEnv *e, jclass c, jint fd, jint type, jint req, jint value, jint index, jbyteArray data, jint timeout) {
  u8 buf[256]; jint n = (*e)->GetArrayLength(e, data); if (n > 256) return -EINVAL;
  (*e)->GetByteArrayRegion(e, data, 0, n, (jbyte *)buf);
  struct usbdevfs_ctrltransfer t; zero(&t, sizeof t);
  t.bRequestType = type; t.bRequest = req; t.wValue = value; t.wIndex = index; t.wLength = n; t.timeout = timeout; t.data = buf;
  long r = sys_ioctl(fd, USBDEVFS_CONTROL, &t);
  if (r > 0 && (type & 0x80)) (*e)->SetByteArrayRegion(e, data, 0, (jint)(r < n ? r : n), (jbyte *)buf);
  return (jint)r;
}

/* ---------- the picture stream ---------- */
#define MAXURB 32
struct stream {
  u64 mapped; int fd, bulk, npkt, pktsize, nurb, urbsize, inflight, dead;
  struct usbdevfs_urb *urb[MAXURB];
  struct usbdevfs_urb *cur; int pkt; u8 *data;     /* where reading stopped, so one transfer can finish two pictures */
  u8 *frame; int max, len, fid, bad, done; u64 t0;      /* the picture being put together */
  int inpay, eof; long payleft, paymax;                 /* bulk cameras: inside one long payload */
  int lost, filled, headers, badstat, reaped; u64 bytes; u8 peek[8];     /* what came in, for troubleshooting */
};
static u64 now_ns(void) { struct __kernel_timespec t; sys_clock(1, &t); return (u64)t.tv_sec*1000000000ul + (u64)t.tv_nsec; }   /* CLOCK_MONOTONIC, the same clock as System.nanoTime */
static long submit(struct stream *s, struct usbdevfs_urb *u) {
  u->status = 0; u->actual_length = 0; u->error_count = 0;
  if (!s->bulk) for (int i = 0; i < s->npkt; i++) { u->iso_frame_desc[i].length = s->pktsize; u->iso_frame_desc[i].actual_length = 0; u->iso_frame_desc[i].status = 0; }
  long r = sys_ioctl(s->fd, USBDEVFS_SUBMITURB, u); if (!r) s->inflight++; return r;
}
static void teardown(struct stream *s) {
  for (int i = 0; i < s->nurb; i++) sys_ioctl(s->fd, USBDEVFS_DISCARDURB, s->urb[i]);
  /* the kernel still owns these buffers until each one has come back */
  for (int tries = 0; s->inflight > 0 && tries < 50;) {
    void *p = 0; long r = sys_ioctl(s->fd, USBDEVFS_REAPURBNDELAY, &p);
    if (!r) { s->inflight--; continue; }
    if (r != -EAGAIN) break;
    struct pollfd pf; pf.fd = s->fd; pf.events = POLLOUT; pf.revents = 0; sys_poll(&pf, 20); tries++;
  }
  if (s->inflight == 0) sys_munmap(s, s->mapped);     /* else leak it on purpose: freeing memory the kernel may write to would be worse */
}
JFN(jlong, open)(JNIEnv *e, jclass c, jint fd, jint ep, jint pktsize, jint npkt, jint nurb, jboolean bulk, jint paymax, jint maxframe) {
  if (nurb < 1 || nurb > MAXURB || npkt < 1 || npkt > 128 || pktsize < 1 || pktsize > 65536 || maxframe < 1024 || maxframe > (16 << 20)) return -EINVAL;
  int urbsize = bulk ? pktsize : pktsize*npkt;
  u64 head = (sizeof(struct stream) + 63) & ~63ul, ul = (sizeof(struct usbdevfs_urb) + (bulk ? 0 : npkt*sizeof(struct usbdevfs_iso_packet_desc)) + 63) & ~63ul;
  u64 total = head + nurb*(ul + ((urbsize + 63) & ~63ul)) + maxframe;
  long m = sys_mmap(total); if (m < 0 && m > -4096) return m;
  struct stream *s = (struct stream *)m;
  s->mapped = total; s->fd = fd; s->bulk = bulk; s->npkt = npkt; s->pktsize = pktsize; s->nurb = nurb; s->urbsize = urbsize; s->max = maxframe; s->paymax = paymax; s->fid = -1;
  u8 *p = (u8 *)m + head;
  for (int i = 0; i < nurb; i++) {
    struct usbdevfs_urb *u = (struct usbdevfs_urb *)p; p += ul; u->buffer = p; p += (urbsize + 63) & ~63ul; s->urb[i] = u;
    u->endpoint = ep; u->buffer_length = urbsize; u->usercontext = u;
    if (bulk) u->type = USBDEVFS_URB_TYPE_BULK; else { u->type = USBDEVFS_URB_TYPE_ISO; u->flags = USBDEVFS_URB_ISO_ASAP; u->number_of_packets = npkt; }
  }
  s->frame = p;
  for (int i = 0; i < nurb; i++) { long r = submit(s, s->urb[i]); if (r) { teardown(s); return r; } }
  return m;
}
/* one webcam payload header. Returns 1 when a picture is finished and must be handed over BEFORE this packet is used */
static int header(struct stream *s, const u8 *d, int n, int *skip) {
  int h = d[0], b = d[1];
  if (h < 2 || h > n) { *skip = n; s->bad = 1; return 0; }
  *skip = h; int fid = b & 1;
  if (s->len && s->fid >= 0 && fid != s->fid && !s->done) return 1;          /* the camera moved on without saying "end of picture" */
  if (fid != s->fid) { s->fid = fid; s->len = 0; s->bad = 0; s->done = 0; }
  else if (s->done && n - h > 2 && d[h] == 0xff && d[h + 1] == 0xd8) { s->len = 0; s->bad = 0; s->done = 0; }   /* cameras that never flip the marker bit */
  if (b & 0x40) s->bad = 1;
  return 0;
}
static void add(struct stream *s, const u8 *d, int n) {
  if (n <= 0 || s->done) return;
  if (!s->len) { s->t0 = now_ns(); for (int i = 0; i < 8; i++) s->peek[i] = i < n ? d[i] : 0; }
  if (s->len + n > s->max) { s->bad = 1; n = s->max - s->len; }
  copy(s->frame + s->len, d, n); s->len += n; s->filled++; s->bytes += n;
}
static void tell(JNIEnv *e, struct stream *s, jlongArray a, jlong *i) {
  u64 p = 0; for (int k = 0; k < 8; k++) p = p << 8 | s->peek[k];
  i[2] = s->lost; i[3] = s->reaped; i[4] = s->filled; i[5] = s->headers; i[6] = s->badstat; i[7] = (jlong)s->bytes; i[8] = (jlong)p; (*e)->SetLongArrayRegion(e, a, 0, 9, i);
}
static int handover(struct stream *s, u8 *out, int cap, jlong *info) {
  int n = s->len; if (n > cap) n = cap;
  copy(out, s->frame, n); info[0] = (jlong)s->t0; info[1] = s->bad; s->len = 0; s->bad = 0; return n;
}
/* the next whole picture: its length, 0 if none came in time, or minus the kernel's error number */
JFN(jint, next)(JNIEnv *e, jclass c, jlong handle, jobject outbuf, jint timeout, jlongArray jinfo) {
  struct stream *s = (struct stream *)handle; u8 *out = (*e)->GetDirectBufferAddress(e, outbuf); int cap = (int)(*e)->GetDirectBufferCapacity(e, outbuf);
  jlong info[9] = {0}; u64 until = now_ns() + (u64)timeout*1000000ul;
  if (!out) return -EINVAL;
  for (;;) {
    while (s->cur) {
      struct usbdevfs_urb *u = s->cur; int fin = 0;
      if (s->bulk) {
        u8 *d = u->buffer; int n = u->actual_length, skip = 0;
        if (n > 0 && !s->inpay) { if (header(s, d, n, &skip)) { int r = handover(s, out, cap, info); tell(e, s, jinfo, info); return r; } s->inpay = 1; s->payleft = s->paymax; s->eof = n >= 2 && (d[1] & 2); }
        add(s, d + skip, n - skip); s->payleft -= n;
        if (n < s->urbsize || s->payleft <= 0) { s->inpay = 0; if (s->eof && !s->done && s->len) { fin = 1; s->done = 1; } }
        s->pkt = s->npkt;
      } else {
        struct usbdevfs_iso_packet_desc *q = &u->iso_frame_desc[s->pkt]; u8 *d = (u8 *)u->buffer + (u64)s->pkt*s->pktsize; int n = q->actual_length, skip = 0;
        if (q->status) { s->lost++; s->badstat = q->status; if (s->len && !s->done) s->bad = 1; }
        else if (n >= 2) {
          if (n <= d[0]) s->headers++;
          if (header(s, d, n, &skip)) { int r = handover(s, out, cap, info); tell(e, s, jinfo, info); return r; }
          add(s, d + skip, n - skip);
          if ((d[1] & 2) && skip == d[0] && s->len && !s->done) { fin = 1; s->done = 1; }
        }
        s->pkt++;
      }
      if (s->pkt >= s->npkt) { s->cur = 0; long r = submit(s, u); if (r) { s->dead++; if (s->inflight <= 0 || r == -ENODEV) return (jint)r; } }
      if (fin) { int r = handover(s, out, cap, info); tell(e, s, jinfo, info); return r; }
    }
    void *p = 0; long r = sys_ioctl(s->fd, USBDEVFS_REAPURBNDELAY, &p);
    if (!r) {
      struct usbdevfs_urb *u = p; s->inflight--; s->reaped++; if (u->status) s->badstat = u->status;
      if (u->status == -ENODEV || u->status == -ESHUTDOWN) return -ENODEV;
      if (u->status && s->bulk) { s->lost++; s->inpay = 0; s->bad = 1; if (u->status == -EPIPE) return -EPIPE; u->actual_length = 0; }
      s->cur = u; s->pkt = 0; continue;
    }
    if (r != -EAGAIN) return (jint)r;
    u64 t = now_ns(); if (t >= until) { tell(e, s, jinfo, info); return 0; }
    struct pollfd pf; pf.fd = s->fd; pf.events = POLLOUT; pf.revents = 0;
    long w = (long)((until - t)/1000000ul) + 1; r = sys_poll(&pf, w > 100 ? 100 : w);
    if (r > 0 && (pf.revents & (POLLERR | POLLHUP)) && !(pf.revents & POLLOUT)) return -ENODEV;
  }
}
JFN(void, close)(JNIEnv *e, jclass c, jlong handle) { if (handle) teardown((struct stream *)handle); }
