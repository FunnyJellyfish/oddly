/* Throws nonsense at the picture reader, with the compiler's memory checks on: gcc -fsanitize=address,undefined -DSIM -DFUZZ ... fuzz.c && ./a.out */
#include "../native/usb.c"
#include <stdio.h>
#include <stdlib.h>
static struct usbdevfs_urb *Q[64]; static int h, t; static unsigned seed;
static unsigned R(void) { seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5; return seed; }
long sys_clock(int id, struct __kernel_timespec *x) { static long n; n += 50000; x->tv_sec = n/1000000000; x->tv_nsec = n%1000000000; return 0; }
long sys_mmap(unsigned long n) { return (long)calloc(1, n); } long sys_munmap(void *p, unsigned long n) { free(p); return 0; }
long sys_poll(struct pollfd *p, long ms) { p->revents = POLLOUT; return 1; }
long sys_ioctl(int fd, unsigned long req, void *a) {
  if (req == USBDEVFS_SUBMITURB) { if (R()%5000 == 0) return -ENOMEM; Q[t++&63] = a; return 0; }
  if (req == USBDEVFS_DISCARDURB) return 0;
  if (req == USBDEVFS_REAPURBNDELAY) { if (h == t) return -EAGAIN; struct usbdevfs_urb *u = Q[h++&63]; *(void **)a = u; u8 *b = u->buffer;
    for (int i = 0; i < u->buffer_length; i += 1 + R()%97) b[i] = R();
    if (u->type == USBDEVFS_URB_TYPE_BULK) { u->actual_length = R()%4 ? u->buffer_length : R()%(u->buffer_length + 1); if (R()%2) { b[0] = 12; b[1] = R(); } if (R()%50 == 0) u->status = -EPROTO; }
    else for (int i = 0, o = 0; i < u->number_of_packets; i++) { int L = u->iso_frame_desc[i].length; u->iso_frame_desc[i].actual_length = R()%3 ? L : R()%(L + 1); u->iso_frame_desc[i].status = R()%40 ? 0 : -EXDEV; if (R()%8) { b[o] = R()%5 ? 12 : R(); b[o + 1] = R()%6 ? 0x80 | (i/9 & 1) : R(); if (R()%4 == 0) { b[o + 12] = 0xff; b[o + 13] = 0xd8; } } o += L; }
    return 0; }
  return 0; }
static u8 *OUT; static long CAP; static void *ga(JNIEnv *e, jobject o) { return OUT; } static jlong gc(JNIEnv *e, jobject o) { return CAP; } static void sl(JNIEnv *e, jlongArray a, jsize s, jsize n, const jlong *v) {}
int main(int c, char **v) { struct JNINativeInterface_ f = {0}; f.GetDirectBufferAddress = ga; f.GetDirectBufferCapacity = gc; f.SetLongArrayRegion = sl; JNIEnv e = &f; long pics = 0;
  for (int r = 1; r <= atoi(v[1]); r++) { seed = r*2654435761u | 1; h = t = 0; int bulk = R()%3 == 0; CAP = 1024 + R()%60000; OUT = malloc(CAP); int max = 1024 + R()%60000;
    jlong s = Java_com_oddlyinc_usbcam_Usb_open(&e, 0, 1, 0x81, bulk ? 512*(1 + R()%8) : 14 + R()%3059, bulk ? 1 : 1 + R()%16, 1 + R()%24, bulk, R()%70000, max); if (s < 0 && s > -4096) { free(OUT); h = t; continue; }
    for (int i = 0; i < 300; i++) { int n = Java_com_oddlyinc_usbcam_Usb_next(&e, 0, s, 0, 5, 0); if (n > CAP || n > max) { puts("too long"); return 1; } if (n > 0) pics++; if (n < 0 && n != -EPIPE) break; }
    Java_com_oddlyinc_usbcam_Usb_close(&e, 0, s); free(OUT); }
  printf("fuzz fine, %ld pictures\n", pics); }
