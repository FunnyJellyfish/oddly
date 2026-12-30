/* oVision UnPro hand tracking worker.
   Runs MediaPipe Hand Landmarker (Apache-2.0) off the main thread, so drawing the headset view
   never has to wait for the hand model. One landmarker per camera: 'main' (front) and 'lap'.
   In:  { type: 'init', mpUrl, wasm, model }   { type: 'frame', slot, bmp, t, light, turn, far }
   Out: { type: 'ready', delegate }   { type: 'fail', error }   { type: 'hands', slot, t, ms, landmarks, turn, grain }
   landmarks is null while that camera's landmarker is still starting.
   light (only for a dim picture): how much to brighten it first, the same curve as LIGHT in ovision.html.
   far (only for the front camera): how small your own hand can look, in picture heights.
   turn (only for the lap camera): quarter turns to the right that the picture gets first; the landmarks belong to the turned picture. */

import { makeLapLook } from './lap-look.js';
import { sortHands } from './tap.js';

// MediaPipe loads its wasm glue with importScripts, which module workers don't have,
// so load it with a plain synchronous request instead (allowed in workers).
self.importScripts = (...urls) => {
  for (const u of urls) {
    const x = new XMLHttpRequest(); x.open('GET', String(u), false); x.send();
    if (x.status !== 200) throw new Error('could not load ' + u);
    (0, eval)(x.responseText);
  }
};

let V = null, files = null, cfg = null, delegate = 'GPU';
const markers = {}, making = {};

async function make1(n, slow) {
  const opts = d => ({ baseOptions: { modelAssetPath: cfg.model, delegate: d }, runningMode: 'VIDEO', numHands: n,
    minHandDetectionConfidence: .5, minHandPresenceConfidence: .5, minTrackingConfidence: .5 });
  if (delegate === 'GPU' && !slow) {
    try { return await V.HandLandmarker.createFromOptions(files, opts('GPU')); }
    catch (e) { console.warn('hand worker: GPU delegate failed, using CPU', e); delegate = 'CPU'; }
  }
  return await V.HandLandmarker.createFromOptions(files, opts('CPU'));
}
/* Faster tracking. Asked for two hands while only one is in view, the model runs its slow "find a hand" step on every
   frame, looking for the second. So one hand is followed by a one-hand tracker (which skips that step), and every
   tenth frame a two-hand tracker looks for a second hand; once both are in view, it follows them.
   Someone else's hands used to take those places, and then yours weren't followed at all. So as long as hands are in view that can't be yours (tap.js),
   a tracker for four hands does the looking. It costs more, so it's only made and used then. */
async function make() {
  const T = { one: await make1(1), two: null, many: null }, N = { one: 1, two: 2, many: 4 }, falls = { one: 0, two: 0, many: 0 }; let cur = 'one', n = 0, crowd = -1e9, asked = false, met = 0;
  try { T.two = await make1(2); } catch (e) { console.warn('hand worker: second tracker failed', e); N.one = 2; const o = T.one; T.one = await make1(2); o.close && o.close(); }
  // now and then the model's own code gives up inside the graphics chip, and that tracker never answers again. Hands used to be gone from
  // then on, until oVision was opened again. So a tracker that fell over is made anew while the other one carries on
  function fell(k, e) {
    console.warn('hand worker: tracker fell over', k, e); crashes++; const o = T[k]; T[k] = null; try { o.close && o.close(); } catch {}
    const cpu = ++falls[k] > 2; setTimeout(() => make1(N[k], cpu).then(x => { T[k] = x; }).catch(e => { console.warn('hand worker', e); if (falls[k] < 9) { falls[k]++; setTimeout(() => make1(N[k], true).then(x => { T[k] = x; }).catch(() => {}), 3000); } }), falls[k] > 1 ? 1500 : 0);      // the graphics chip gets two more tries, then the slow and sure way
  }
  return {
    detectForVideo(img, t, far) {
      const k = T.many && t - crowd < 2500 ? 'many' : T.two && (cur === 'two' || !T.one || ++n % 10 === 0) ? 'two' : 'one', m = T[k]; if (!m) return { landmarks: [] };
      let r; try { r = m.detectForVideo(img, t); } catch (e) { fell(k, e); if (k !== 'one') cur = 'one'; return { landmarks: [], fell: true }; }
      if (k === 'two') cur = (r.landmarks || []).length >= 2 ? 'two' : 'one';
      if (far && r.landmarks && r.landmarks.length && sortHands(r.landmarks, img.width/img.height, far).others) { met = t - crowd < 3000 ? met + 1 : 1; crowd = t; if (!asked && met > 5) { asked = true; make1(4).then(x => { T.many = x; }).catch(e => console.warn('hand worker: tracker for more hands failed', e)); } }
      return r;
    },
    close() { for (const x of [T.one, T.two, T.many]) x && x.close && x.close(); }
  };
}
let crashes = 0, lap = null;

// The model misses hands in a dim picture, so it gets a brighter copy. Drawn on the graphics chip; if that can't be done, it looks at the picture as it is.
let BR = null, brokeAt = -1e9, broke = 0;
function brighten(bmp, L) {
  if (BR === false && broke < 30 && performance.now() - brokeAt > 1000) BR = null;                 // the graphics chip can be taken back for a moment: that's no reason to look at dark pictures from then on
  if (BR === false) return bmp;
  try {
    if (!BR) {
      const c = new OffscreenCanvas(bmp.width, bmp.height), gl = c.getContext('webgl2', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true }), p = gl.createProgram();
      const add = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); };
      add(gl.VERTEX_SHADER, `#version 300 es
        out vec2 t; void main(){ vec2 a = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); t = vec2(a.x, 1.0 - a.y); gl_Position = vec4(a*2.0 - 1.0, 0.0, 1.0); }`);
      add(gl.FRAGMENT_SHADER, `#version 300 es
        precision highp float; in vec2 t; uniform sampler2D T; uniform vec3 L; out vec4 o;
        uniform vec2 D; void main(){ vec3 c = D.x > 0.0 ? 0.25*(texture(T, t + D).rgb + texture(T, t - D).rgb + texture(T, t + vec2(D.x, -D.y)).rgb + texture(T, t + vec2(-D.x, D.y)).rgb) : texture(T, t).rgb; c = max(c - L.z, 0.0)/(1.0 - L.z); float m = max(c.r, max(c.g, c.b)); o = vec4(c*sqrt(L.x/(1.0 + L.y*m*m)), 1.0); }`);
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'no program');
      gl.useProgram(p); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      BR = { c, gl, u: gl.getUniformLocation(p, 'L'), d: gl.getUniformLocation(p, 'D') };
    }
    const { c, gl, u, d } = BR, big = bmp.width > 700, w = big ? bmp.width >> 1 : bmp.width, h = big ? bmp.height >> 1 : bmp.height; if (gl.isContextLost()) throw new Error('graphics context lost');
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    gl.viewport(0, 0, c.width, c.height); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp); gl.uniform3f(u, L[0], L[1], L[2]); gl.uniform2f(d, big ? .5/bmp.width : 0, big ? .5/bmp.height : 0); gl.drawArrays(gl.TRIANGLES, 0, 3); return c.transferToImageBitmap();
  } catch (e) { console.warn('hand worker: brightening failed', e); BR = false; broke++; brokeAt = performance.now(); return bmp; }
}

onmessage = async ({ data: m }) => {
  if (m.type === 'init') {
    try {
      cfg = m; V = await import(m.mpUrl);
      files = await V.FilesetResolver.forVisionTasks(m.wasm);
      markers.main = await make();
      postMessage({ type: 'ready', delegate });
    } catch (e) { postMessage({ type: 'fail', error: String((e && e.message) || e) }); }
    return;
  }
  if (m.type !== 'frame') return;
  if (m.slot === 'lap') {                                    // small hands in a wide picture: looked at in pieces (lap-look.js)
    const t0 = performance.now(); let r = { landmarks: [], ready: false }; try { if (V) { lap = lap || makeLapLook(slow => make1(1, slow)); r = lap.look(m.bmp, m.bmp.width, m.bmp.height, m.turn, m.t); } } catch (e) { console.warn('hand worker', e); }
    m.bmp.close(); postMessage({ type: 'hands', slot: 'lap', t: m.t, ms: performance.now() - t0, landmarks: r.ready ? r.landmarks : null, turn: m.turn, grain: r.grain }); return;
  }
  const mk = markers[m.slot];
  if (!mk) {
    if (V && !making[m.slot]) making[m.slot] = make().then(x => { markers[m.slot] = x; }).catch(e => console.warn('hand worker', e));
    m.bmp.close(); postMessage({ type: 'hands', slot: m.slot, t: m.t, ms: 0, landmarks: null });
    return;
  }
  const t0 = performance.now(); let landmarks = [], skip = false;
  try { const pic = m.light ? brighten(m.bmp, m.light) : m.bmp, r = mk.detectForVideo(pic, m.t, m.far); landmarks = r.landmarks || []; skip = !!r.fell; if (pic !== m.bmp) pic.close(); } catch (e) { console.warn('hand worker', e); }
  m.bmp.close();
  postMessage({ type: 'hands', slot: m.slot, t: m.t, ms: performance.now() - t0, landmarks, skip, crashes });
};
