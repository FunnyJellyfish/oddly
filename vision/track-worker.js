/* oVision room tracking worker.
   Runs AlvaAR visual SLAM (GPL-3.0, github.com/alanross/AlvaAR) on frames from the front USB camera,
   off the main thread so the 60 fps view never waits for it.
   In:  { type: 'init', w, h, fov }   { type: 'frame', bmp, t, plane, points }   { type: 'reset' }
   Out: { type: 'ready' }   { type: 'pose', t, status, ms, q, p, plane: { q, p }, pts }
   Poses are converted to three.js style (y up, camera looking down -z), like oVision's own math. */
import { AlvaAR } from './alva_ar.js';

let alva = null, W = 0, H = 0, cv = null, cx = null;

// same as AlvaARConnectorTHREE: three's Matrix4.fromArray + Quaternion.setFromRotationMatrix, then the axis flips
function toThree(m) {
  const m11 = m[0], m12 = m[4], m13 = m[8], m21 = m[1], m22 = m[5], m23 = m[9], m31 = m[2], m32 = m[6], m33 = m[10];
  const tr = m11 + m22 + m33; let x, y, z, w;
  if (tr > 0) { const s = .5/Math.sqrt(tr + 1); w = .25/s; x = (m32 - m23)*s; y = (m13 - m31)*s; z = (m21 - m12)*s; }
  else if (m11 > m22 && m11 > m33) { const s = 2*Math.sqrt(1 + m11 - m22 - m33); w = (m32 - m23)/s; x = .25*s; y = (m12 + m21)/s; z = (m13 + m31)/s; }
  else if (m22 > m33) { const s = 2*Math.sqrt(1 + m22 - m11 - m33); w = (m13 - m31)/s; x = (m12 + m21)/s; y = .25*s; z = (m23 + m32)/s; }
  else { const s = 2*Math.sqrt(1 + m33 - m11 - m22); w = (m21 - m12)/s; x = (m13 + m31)/s; y = (m23 + m32)/s; z = .25*s; }
  const l = Math.hypot(x, y, z, w) || 1;
  return { q: [-x/l, y/l, z/l, w/l], p: [m[12], -m[13], -m[14]] };
}

onmessage = async ({ data: m }) => {
  if (m.type === 'init') {
    W = m.w; H = m.h; cv = new OffscreenCanvas(W, H); cx = cv.getContext('2d', { willReadFrequently: true });
    alva = await AlvaAR.Initialize(W, H, m.fov);
    postMessage({ type: 'ready' });
    return;
  }
  if (m.type === 'reset') { if (alva) alva.reset(); return; }
  if (m.type !== 'frame') return;
  if (!alva) { m.bmp.close(); postMessage({ type: 'pose', t: m.t, status: 0, ms: 0 }); return; }
  cx.drawImage(m.bmp, 0, 0, W, H); m.bmp.close();
  const img = cx.getImageData(0, 0, W, H), t0 = performance.now();
  alva.memImg.write(img.data);
  const status = alva.system.findCameraPose(alva.memImg.heap.byteOffset, alva.memCam.ptr);   // 1 tracking, 2 map was reset, else starting up
  const out = { type: 'pose', t: m.t, status, ms: 0 };
  if (status === 1) {
    Object.assign(out, toThree(alva.memCam.read(16)));
    if (m.plane) { const pl = alva.findPlane(150); if (pl) out.plane = toThree(pl); }
  }
  if (m.points) {
    const pts = alva.getFramePoints(), n = Math.min(pts.length, 400), a = new Float32Array(n*2);
    for (let i = 0; i < n; i++) { a[i*2] = pts[i].x / W; a[i*2 + 1] = pts[i].y / H; }
    out.pts = a;
  }
  out.ms = performance.now() - t0;
  postMessage(out, out.pts ? [out.pts.buffer] : []);
};
