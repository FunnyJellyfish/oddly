/* oVision UnPro hand tracking worker.
   Runs MediaPipe Hand Landmarker (Apache-2.0) off the main thread, so drawing the headset view
   never has to wait for the hand model. One landmarker per camera: 'main' (front) and 'lap'.
   In:  { type: 'init', mpUrl, wasm, model }   { type: 'frame', slot, bmp, t, light }
   Out: { type: 'ready', delegate }   { type: 'fail', error }   { type: 'hands', slot, t, ms, landmarks }
   landmarks is null while that camera's landmarker is still starting.
   light (only for a dim picture): how much to brighten it first, the same curve as LIGHT in ovision.html. */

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

async function make1(n) {
  const opts = d => ({ baseOptions: { modelAssetPath: cfg.model, delegate: d }, runningMode: 'VIDEO', numHands: n,
    minHandDetectionConfidence: .5, minHandPresenceConfidence: .5, minTrackingConfidence: .5 });
  if (delegate === 'GPU') {
    try { return await V.HandLandmarker.createFromOptions(files, opts('GPU')); }
    catch (e) { console.warn('hand worker: GPU delegate failed, using CPU', e); delegate = 'CPU'; }
  }
  return await V.HandLandmarker.createFromOptions(files, opts('CPU'));
}
/* Faster tracking. Asked for two hands while only one is in view, the model runs its slow "find a hand" step on every
   frame, looking for the second. So one hand is followed by a one-hand tracker (which skips that step), and every
   tenth frame a two-hand tracker looks for a second hand; once both are in view, it follows them. */
async function make() {
  const one = await make1(1); let two;
  try { two = await make1(2); } catch (e) { console.warn('hand worker: second tracker failed', e); one.close && one.close(); return await make1(2); }
  let cur = 'one', n = 0;
  return {
    detectForVideo(img, t) {
      const useTwo = cur === 'two' || ++n % 10 === 0, r = (useTwo ? two : one).detectForVideo(img, t);
      if (useTwo) cur = (r.landmarks || []).length >= 2 ? 'two' : 'one';
      return r;
    },
    close() { one.close && one.close(); two.close && two.close(); }
  };
}

// The model misses hands in a dim picture, so it gets a brighter copy. Drawn on the graphics chip; if that can't be done, it looks at the picture as it is.
let BR = null;
function brighten(bmp, L) {
  if (BR === false) return bmp;
  try {
    if (!BR) {
      const c = new OffscreenCanvas(bmp.width, bmp.height), gl = c.getContext('webgl2', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true }), p = gl.createProgram();
      const add = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); };
      add(gl.VERTEX_SHADER, `#version 300 es
        out vec2 t; void main(){ vec2 a = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); t = vec2(a.x, 1.0 - a.y); gl_Position = vec4(a*2.0 - 1.0, 0.0, 1.0); }`);
      add(gl.FRAGMENT_SHADER, `#version 300 es
        precision highp float; in vec2 t; uniform sampler2D T; uniform vec3 L; out vec4 o;
        void main(){ vec3 c = texture(T, t).rgb; c = max(c - L.z, 0.0)/(1.0 - L.z); float m = max(c.r, max(c.g, c.b)); o = vec4(c*sqrt(L.x/(1.0 + L.y*m*m)), 1.0); }`);
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'no program');
      gl.useProgram(p); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      BR = { c, gl, u: gl.getUniformLocation(p, 'L') };
    }
    const { c, gl, u } = BR; if (gl.isContextLost()) throw new Error('graphics context lost');
    if (c.width !== bmp.width || c.height !== bmp.height) { c.width = bmp.width; c.height = bmp.height; }
    gl.viewport(0, 0, c.width, c.height); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp); gl.uniform3f(u, L[0], L[1], L[2]); gl.drawArrays(gl.TRIANGLES, 0, 3); return c;
  } catch (e) { console.warn('hand worker: brightening failed', e); BR = false; return bmp; }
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
  const mk = markers[m.slot];
  if (!mk) {
    if (V && !making[m.slot]) making[m.slot] = make().then(x => { markers[m.slot] = x; }).catch(e => console.warn('hand worker', e));
    m.bmp.close(); postMessage({ type: 'hands', slot: m.slot, t: m.t, ms: 0, landmarks: null });
    return;
  }
  const t0 = performance.now(); let landmarks = [];
  try { landmarks = mk.detectForVideo(m.light ? brighten(m.bmp, m.light) : m.bmp, m.t).landmarks || []; } catch (e) { console.warn('hand worker', e); }
  m.bmp.close();
  postMessage({ type: 'hands', slot: m.slot, t: m.t, ms: performance.now() - t0, landmarks });
};
