/* system calls with no C library underneath. The test build (-DSIM) swaps the kernel for a pretend camera. */
#ifdef SIM
long sys_ioctl(int fd, unsigned long req, void *arg); long sys_poll(struct pollfd *p, long ms); long sys_mmap(unsigned long n); long sys_munmap(void *p, unsigned long n); long sys_clock(int id, struct __kernel_timespec *t);
#else
#ifndef __aarch64__
#error "the real build is for 64-bit ARM phones"
#endif
static long sc(long n, long a, long b, long c, long d, long e, long f) {
  register long x8 __asm__("x8") = n, x0 __asm__("x0") = a, x1 __asm__("x1") = b, x2 __asm__("x2") = c, x3 __asm__("x3") = d, x4 __asm__("x4") = e, x5 __asm__("x5") = f;
  __asm__ volatile("svc #0" : "+r"(x0) : "r"(x8), "r"(x1), "r"(x2), "r"(x3), "r"(x4), "r"(x5) : "memory", "cc"); return x0;
}
static long sys_ioctl(int fd, unsigned long req, void *arg) { return sc(29, fd, (long)req, (long)arg, 0, 0, 0); }
static long sys_poll(struct pollfd *p, long ms) { struct __kernel_timespec t; t.tv_sec = ms/1000; t.tv_nsec = (ms%1000)*1000000; return sc(73, (long)p, 1, (long)&t, 0, 8, 0); }
static long sys_mmap(unsigned long n) { return sc(222, 0, (long)n, 3, 0x22, -1, 0); }
static long sys_munmap(void *p, unsigned long n) { return sc(215, (long)p, (long)n, 0, 0, 0, 0); }
static long sys_clock(int id, struct __kernel_timespec *t) { return sc(113, id, (long)t, 0, 0, 0, 0); }
#endif
/* the compiler may call these by name on its own */
#ifndef SIM
__attribute__((visibility("hidden"))) void *memcpy(void *d, const void *s, unsigned long n) {
  unsigned char *a = d; const unsigned char *b = s;
  for (; n >= 16; n -= 16, a += 16, b += 16) { unsigned long x, y; __asm__("ldp %0, %1, [%2]" : "=r"(x), "=r"(y) : "r"(b) : "memory"); __asm__("stp %0, %1, [%2]" : : "r"(x), "r"(y), "r"(a) : "memory"); }
  while (n--) { *a++ = *b++; __asm__ volatile("" : : : "memory"); } return d; }
__attribute__((visibility("hidden"))) void *memset(void *d, int c, unsigned long n) { unsigned char *a = d; while (n--) { *a++ = (unsigned char)c; __asm__ volatile("" : : : "memory"); } return d; }
#else
#include <string.h>
#endif
static void copy(void *d, const void *s, long n) { if (n > 0) memcpy(d, s, (unsigned long)n); }
static void zero(void *d, unsigned long n) { memset(d, 0, n); }
