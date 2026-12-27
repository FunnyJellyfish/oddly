/* A pretend USB webcam, standing in for the Linux kernel. It keeps real time: a high-speed USB bus with 8000 slots a
   second, pictures sliced into packets, and packets lost for good whenever the app hasn't left a buffer ready.
   What it plays comes from a file of JPEGs (SIM_FRAMES), and SIM_* settings make it misbehave the way real ones do. */
#include <errno.h>
#include <linux/ioctl.h>
#include <linux/poll.h>
#include <linux/time_types.h>
#include <linux/usbdevice_fs.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <time.h>
#define N 256
static pthread_mutex_t mu = PTHREAD_MUTEX_INITIALIZER;
static unsigned char *film, *films[2]; static unsigned *at, *len, nfilm, *ats[2], *lens[2], ns[2]; static int ready;
static struct usbdevfs_urb *q[N]; static long long endslot[N]; static int qh, qt; static long long nextslot = -1;
static int claimed[4], alt, interval = 166666, busy, epoch, isbulk; volatile int sim_unplugged;
static long long cur = -1; static int off, fid, sent; static unsigned rnd = 1;
static int env(const char *k, int d) { const char *v = getenv(k); return v ? atoi(v) : d; }
static long long slot(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec*8000ll + t.tv_nsec/125000; }
static int dice(int per100k) { rnd = rnd*1103515245 + 12345; return per100k > 0 && (int)((rnd >> 8)%100000) < per100k; }
static void load(void) {
  if (ready) return; ready = 1; for (int w = 1; w >= 0; w--) { const char *name = getenv(w ? "SIM_FRAMES_60" : "SIM_FRAMES"); if (!name) continue; FILE *f = fopen(name, "rb"); fseek(f, 0, SEEK_END); long n = ftell(f); rewind(f); film = malloc(n); n = fread(film, 1, n, f); fclose(f);
  memcpy(&nfilm, film, 4); at = malloc(4*nfilm); len = malloc(4*nfilm); unsigned o = 4; for (unsigned i = 0; i < nfilm; i++) { memcpy(&len[i], film + o, 4); at[i] = o + 4; o += 4 + len[i]; }
  films[w] = film; ats[w] = at; lens[w] = len; ns[w] = nfilm; }
  busy = env("SIM_BUSY", 0);
}
int sim_setting(int unit, int sel);
static double fps(void) { return 1e7/interval; }
/* the bytes on the wire in one slot */
static int packet(long long t, unsigned char *b, int size) {
  long long want = (long long)(t/8000.0*fps());
  if (cur < 0) { cur = want; off = -1; }
  if (off < 0) { if (want == cur) { b[0] = 2; b[1] = 0x80 | fid; return 2; } cur = want; off = 0; if (!env("SIM_NOFID", 0)) fid ^= 1; }   /* idle: just a header */
  if (off == 0 && films[1]) { int w = sim_setting(2, 5) == 2; film = films[w]; at = ats[w]; len = lens[w]; nfilm = ns[w]; }
  unsigned k = cur%nfilm; int left = len[k] - off, n = size - 12; if (n > left) n = left; memset(b, 0, 12); b[0] = 12; b[1] = 0x80 | fid; memcpy(b + 12, film + at[k] + off, n); off += n;
  if (off >= (int)len[k]) { if (!env("SIM_NOEOF", 0)) b[1] |= 2; off = -1; sent++; }
  if (dice(env("SIM_ERRBIT", 0))) b[1] |= 0x40;
  return n + 12;
}
static int payload(void) { static const int q[] = {0, 192, 384, 512, 640, 800, 944, 1280, 1600, 1984, 2880, 3072}; if (getenv("SIM_DESCRIPTORS")) return q[alt > 11 ? 11 : alt]; static const int p[] = {0, 128, 512, 1024, 2048, 3072}; return p[alt > 5 ? 5 : alt]; }
long sys_clock(int id, struct __kernel_timespec *t) { struct timespec x; clock_gettime(id, &x); t->tv_sec = x.tv_sec; t->tv_nsec = x.tv_nsec; return 0; }
long sys_mmap(unsigned long n) { void *p = mmap(0, n, 3, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0); return p == MAP_FAILED ? -errno : (long)p; }
long sys_munmap(void *p, unsigned long n) { return munmap(p, n); }
static int done(void) { return qh != qt && (sim_unplugged || q[qh%N]->status == -ENOENT || endslot[qh%N] <= slot()); }
long sys_poll(struct pollfd *p, long ms) { long long end = slot() + ms*8; for (;;) { pthread_mutex_lock(&mu); int d = done(); pthread_mutex_unlock(&mu); if (sim_unplugged && !d) { p->revents = POLLERR | POLLHUP; return 1; } if (d) { p->revents = POLLOUT; return 1; } if (slot() >= end) return 0; struct timespec t = {0, 250000}; nanosleep(&t, 0); } }
/* the camera's own settings, as this board might wake up: set for 50 Hz mains, a fixed short exposure, a fixed white balance.
   SIM_CTL: refuse = says no to every change, silent = never answers, forget = drops them when the picture starts */
static struct { int unit, sel, len, min, max, res, def, cur; } set[] = {{1, 2, 1, 0, 0, 9, 8, 1}, {1, 4, 4, 1, 5000, 1, 156, 40}, {2, 5, 1, 0, 2, 1, 1, 1}, {2, 11, 1, 0, 1, 1, 1, 0}, {2, 10, 2, 2800, 6500, 1, 4600, 2800}, {2, 2, 2, -64, 64, 1, 0, -30}, {2, 3, 2, 0, 64, 1, 32, 32}, {2, 7, 2, 0, 128, 1, 64, 110}, {2, 8, 2, 0, 6, 1, 3, 3}, {2, 9, 2, 72, 500, 1, 100, 100}, {2, 1, 2, 0, 2, 1, 1, 1}, {2, 4, 2, 0, 100, 1, 0, 0}};
int sim_setting(int unit, int sel) { for (unsigned i = 0; i < sizeof set/sizeof *set; i++) if (set[i].unit == unit && set[i].sel == sel) return set[i].cur; return -999; }
static long setting(struct usbdevfs_ctrltransfer *c) {
  const char *how = getenv("SIM_CTL"); if (!how) how = ""; unsigned char *d = c->data; int unit = c->wIndex >> 8, sel = c->wValue >> 8; if (!claimed[0]) return -EPERM;
  if (!strcmp(how, "silent")) { pthread_mutex_unlock(&mu); struct timespec t = {c->timeout/1000, c->timeout%1000*1000000l}; nanosleep(&t, 0); pthread_mutex_lock(&mu); return -ETIMEDOUT; }
  for (unsigned i = 0; i < sizeof set/sizeof *set; i++) if (set[i].unit == unit && set[i].sel == sel) {
    if (c->wLength != set[i].len) return -EPIPE; int v = 0;
    if (c->bRequestType == 0x21) { if (!strcmp(how, "refuse") || (sel == 4 && unit == 1 && set[0].cur == 8) || (sel == 10 && unit == 2 && set[3].cur == 1)) return -EPIPE; for (int k = 0; k < set[i].len; k++) v |= d[k] << 8*k; if (set[i].min < 0) v = (short)v; if (!(unit == 1 && sel == 2) && (v < set[i].min || v > set[i].max)) return -EPIPE; set[i].cur = v; return set[i].len; }
    switch (c->bRequest) { case 0x81: v = set[i].cur; break; case 0x82: v = set[i].min; break; case 0x83: v = set[i].max; break; case 0x84: v = set[i].res; break; case 0x87: v = set[i].def; break; default: return -EPIPE; }
    if (set[i].len == 1 && (c->bRequest == 0x82 || c->bRequest == 0x83)) return -EPIPE;       /* real ones have no range for a switch */
    for (int k = 0; k < set[i].len; k++) d[k] = v >> 8*k; return set[i].len; }
  return -EPIPE;
}
static long ctl(struct usbdevfs_ctrltransfer *c) {
  if ((c->wIndex & 255) == 0 && c->wIndex >> 8) return setting(c);
  static unsigned char probe[48]; unsigned char *d = c->data; int n = c->wLength;
  if (!claimed[1]) return -EPERM;
  if (n > 26 && env("SIM_SHORTPROBE", 0)) return -EPIPE;
  if (c->bRequestType == 0x21 && c->bRequest == 1) { memcpy(probe, d, n); unsigned maxf = 1843200, pay = env("SIM_PAYLOAD", 3072); memcpy(probe + 18, &maxf, 4); memcpy(probe + 22, &pay, 4); if (c->wValue == 0x200) memcpy(&interval, probe + 4, 4); return n; }
  if (c->bRequestType == 0xa1 && c->bRequest == 0x81) { memcpy(d, probe, n); return n; }
  return -EPIPE;
}
long sys_ioctl(int fd, unsigned long req, void *a) {
  long r = 0; pthread_mutex_lock(&mu); load();
  if (sim_unplugged && req != USBDEVFS_REAPURBNDELAY && req != USBDEVFS_DISCARDURB) { pthread_mutex_unlock(&mu); return -ENODEV; }
  switch (req) {
    case USBDEVFS_DISCONNECT_CLAIM: { int i = ((struct usbdevfs_disconnect_claim *)a)->interface; if (busy > 0) { busy--; r = -EBUSY; } else claimed[i & 3] = 1; break; }
    case USBDEVFS_RELEASEINTERFACE: claimed[*(unsigned *)a & 3] = 0; break;
    case USBDEVFS_IOCTL: r = claimed[0] || claimed[1] ? -EBUSY : 1; break;
    case USBDEVFS_SETINTERFACE: { int x = ((struct usbdevfs_setinterface *)a)->altsetting; if (!claimed[1]) r = -EINVAL; else if (x > env("SIM_MAXALT", 11)) r = -ENOSPC; else { alt = x; cur = -1; nextslot = -1; if (x && getenv("SIM_CTL") && !strcmp(getenv("SIM_CTL"), "forget")) { static int once; if (!once++) { set[2].cur = 1; set[0].cur = 1; } } } break; }
    case USBDEVFS_CLEAR_HALT: case USBDEVFS_RESET: break;
    case USBDEVFS_CONTROL: r = ctl(a); break;
    case USBDEVFS_SUBMITURB: { struct usbdevfs_urb *u = a; isbulk = u->type == USBDEVFS_URB_TYPE_BULK;
      if (!isbulk) { if (!alt) { r = -EINVAL; break; } int sum = 0; for (int i = 0; i < u->number_of_packets; i++) { if ((int)u->iso_frame_desc[i].length > payload()) r = -EMSGSIZE; sum += u->iso_frame_desc[i].length; } if (sum > u->buffer_length) r = -EINVAL; if (r) break; }
      if (env("SIM_DEADALT", 0) == alt && !isbulk) { endslot[qt%N] = slot() + 16; q[qt++%N] = u; u->status = 0; break; }
      long long now = slot(), n = isbulk ? 16 : u->number_of_packets; if (nextslot < now) { if (nextslot >= 0 && !isbulk) for (long long t = nextslot; t < now; t++) { static unsigned char trash[4096]; packet(t, trash, payload()); } nextslot = now; }   /* no buffer was ready: those packets are gone */
      nextslot += n; endslot[qt%N] = nextslot; q[qt++%N] = u; break; }
    case USBDEVFS_DISCARDURB: { r = -EINVAL; for (int i = qh; i != qt; i++) if (q[i%N] == a) { q[i%N]->status = -ENOENT; r = 0; } break; }
    case USBDEVFS_REAPURBNDELAY: {
      if (qh == qt) { r = sim_unplugged ? -ENODEV : -EAGAIN; break; } if (!done()) { r = -EAGAIN; break; }
      struct usbdevfs_urb *u = q[qh%N]; long long e = endslot[qh%N]; qh++; *(void **)a = u;
      if (sim_unplugged) { u->status = -ENODEV; break; } if (u->status == -ENOENT) break;
      if (isbulk) { static unsigned char big[1 << 22]; static int bl, bo; if (bo >= bl) { bo = bl = 0; for (long long t = e - 16; t < e && !bl; t++) { unsigned char h[12]; int c0 = cur; (void)c0; int m = packet(t, big, 1 << 22); if (m > 2) bl = m; (void)h; } }
        int n = bl - bo; if (n > u->buffer_length) n = u->buffer_length; memcpy(u->buffer, big + bo, n); bo += n; u->actual_length = n; if (bo >= bl && n == u->buffer_length) { /* a real one ends with an empty packet */ } }
      else if (env("SIM_DEADALT", 0) == alt) { for (int i = 0; i < u->number_of_packets; i++) { u->iso_frame_desc[i].actual_length = 0; u->iso_frame_desc[i].status = 0; } }
      else for (int i = 0; i < u->number_of_packets; i++) { struct usbdevfs_iso_packet_desc *p = &u->iso_frame_desc[i]; p->actual_length = packet(e - u->number_of_packets + i, (unsigned char *)u->buffer + i*p->length, p->length); p->status = 0; if (dice(env("SIM_LOSS", 0))) { p->status = -EXDEV; p->actual_length = 0; } }
      break; }
    default: r = -ENOTTY;
  }
  pthread_mutex_unlock(&mu); return r;
}
#ifndef FUZZ
#include <jni.h>
JNIEXPORT void JNICALL Java_com_oddlyinc_usbcam_Sim_plug(JNIEnv *e, jclass c, jboolean in) { pthread_mutex_lock(&mu); sim_unplugged = !in; if (in) { qh = qt = 0; claimed[0] = claimed[1] = 0; alt = 0; cur = -1; nextslot = -1; } pthread_mutex_unlock(&mu); }
JNIEXPORT jint JNICALL Java_com_oddlyinc_usbcam_Sim_sent(JNIEnv *e, jclass c) { return sent; }
JNIEXPORT jint JNICALL Java_com_oddlyinc_usbcam_Sim_setting(JNIEnv *e, jclass c, jint unit, jint sel) { return sim_setting(unit, sel); }
JNIEXPORT jint JNICALL Java_com_oddlyinc_usbcam_Sim_held(JNIEnv *e, jclass c) { return claimed[0] + claimed[1]; }
#endif
