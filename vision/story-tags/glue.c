/* The small part of AprilTag that oVision's page can call. Everything else is the AprilTag library, unchanged. */
#include <stdlib.h>
#include <string.h>
#include "apriltag.h"
#include "tag36h11.h"
#include "apriltag_pose.h"
#define OUT 26
#define MOST 24
static apriltag_detector_t *td; static apriltag_family_t *tf;
static uint8_t *buf; static int cap; static double out[MOST*OUT];
#define API(n) __attribute__((export_name(#n))) n
void API(start)(void) { td = apriltag_detector_create(); tf = tag36h11_create(); apriltag_detector_add_family_bits(td, tf, 1); td->nthreads = 1; }
uint8_t *API(room)(int n) { if (n > cap) { free(buf); buf = malloc(n); cap = n; } return buf; }
double *API(results)(void) { return out; }
/* one look at a grey picture already in room(): decimate looks at a smaller copy first, sharpen helps reading a soft tag. Returns how many.
   fx, fy, cx, cy: the camera in this picture's pixels. size: the tag's black square in metres; sizes can differ by id, so positions are for a tag 1 wide. */
int API(look)(int w, int h, double decimate, double sharpen, double blur, double fx, double fy, double cx, double cy) {
  image_u8_t im = (image_u8_t){ .width = w, .height = h, .stride = w, .buf = buf };
  image_u8_t *p = &im;
  td->quad_decimate = decimate; td->quad_sigma = blur; td->decode_sharpening = sharpen; td->refine_edges = 1;
  zarray_t *d = apriltag_detector_detect(td, p); int n = zarray_size(d); if (n > MOST) n = MOST;
  for (int i = 0; i < n; i++) { apriltag_detection_t *t; zarray_get(d, i, &t); double *o = out + i*OUT; memset(o, 0, OUT*sizeof(double));
    o[0] = t->id; o[1] = t->hamming; o[2] = t->decision_margin; o[3] = t->c[0]; o[4] = t->c[1]; for (int k = 0; k < 4; k++) { o[5 + k*2] = t->p[k][0]; o[6 + k*2] = t->p[k][1]; }
    apriltag_detection_info_t q = { .det = t, .tagsize = 1, .fx = fx, .fy = fy, .cx = cx, .cy = cy }; apriltag_pose_t s; o[25] = estimate_tag_pose(&q, &s);
    for (int k = 0; k < 9; k++) o[13 + k] = s.R->data[k]; for (int k = 0; k < 3; k++) o[22 + k] = s.t->data[k]; matd_destroy(s.R); matd_destroy(s.t); }
  apriltag_detections_destroy(d); return n;
}
/* the picture of one tag, for drawing or printing it: writes 10*10 bytes into room() (a white edge, the black square, the tag's own pattern) */
int API(picture)(int id) { int w = tf->total_width, b = (w - tf->width_at_border)/2; uint8_t *p = room(w*w);
  for (int y = 0; y < w; y++) for (int x = 0; x < w; x++) p[y*w + x] = x < b || y < b || x >= w - b || y >= w - b ? 255 : 0;
  for (uint32_t i = 0; i < tf->nbits; i++) if (tf->codes[id] & ((uint64_t)1 << (tf->nbits - i - 1))) p[(tf->bit_y[i] + b)*w + tf->bit_x[i] + b] = 255;
  return w; }
