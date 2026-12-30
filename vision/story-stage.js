/* =====================================================================
   STORY STAGE — a small pop-up theatre for oStory (story.js). Everything on it is cut out of paper: pictures drawn here
   with code, put on flat cards that stand up in real depth, plus a few solid things (coins, a clock, a lasagna).

   A thing on the stage is a node: { p: [x, y, z], r: [turn round x, y, z], s: size, geo, tex, a: how solid, kids }.
   The stage is 1 wide, y is up, z comes towards you, and its floor is at y = 0. story.js says where it stands in the room.
   ===================================================================== */
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c*4 + r] = a[r]*b[c*4] + a[4 + r]*b[c*4 + 1] + a[8 + r]*b[c*4 + 2] + a[12 + r]*b[c*4 + 3]; return o; };
export function matrix(p, r, s) {                          // turn round z, then x, then y, then move
  const [sx, sy, sz] = typeof s === 'number' ? [s, s, s] : s, cx = Math.cos(r[0]), kx = Math.sin(r[0]), cy = Math.cos(r[1]), ky = Math.sin(r[1]), cz = Math.cos(r[2]), kz = Math.sin(r[2]);
  return new Float32Array([(cy*cz + ky*kx*kz)*sx, cx*kz*sx, (-ky*cz + cy*kx*kz)*sx, 0, (-cy*kz + ky*kx*cz)*sy, cx*cz*sy, (ky*kz + cy*kx*cz)*sy, 0, ky*cx*sz, -kx*sz, cy*cx*sz, 0, p[0], p[1], p[2], 1]);
}
export const node = (o = {}) => Object.assign({ p: [0, 0, 0], r: [0, 0, 0], s: 1, a: 1, glow: 0, lit: 1, order: 0, vis: true, kids: [] }, o);
export const ease = { out: x => 1 - (1 - x)**3, io: x => x*x*(3 - 2*x), back: x => { const c = 1.5; return 1 + (c + 1)*(x - 1)**3 + c*(x - 1)**2; } };

/* ---------- shapes ---------- */
// flat [x, y, z, normal, u, v] triangles, all made once
const quadV = (a, b, c, d, n) => { const T = [[a, 0, 1], [b, 1, 1], [c, 1, 0], [a, 0, 1], [c, 1, 0], [d, 0, 0]], o = []; for (const [p, u, v] of T) o.push(...p, ...n, u, v); return o; };
const SHAPES = {
  // stands on its bottom edge
  card: () => quadV([-.5, 0, 0], [.5, 0, 0], [.5, 1, 0], [-.5, 1, 0], [0, 0, 1]),
  // held by its middle
  face: () => quadV([-.5, -.5, 0], [.5, -.5, 0], [.5, .5, 0], [-.5, .5, 0], [0, 0, 1]),
  // lies on the floor, its top edge away from you
  mat: () => quadV([-.5, 0, .5], [.5, 0, .5], [.5, 0, -.5], [-.5, 0, -.5], [0, 1, 0]),
  // hangs from its top edge, for arms
  arm: () => quadV([-.5, -1, 0], [.5, -1, 0], [.5, 0, 0], [-.5, 0, 0], [0, 0, 1]),
  // the four sides of a box, standing on the floor. The top is a mat of its own
  sides: () => [...quadV([-.5, 0, .5], [.5, 0, .5], [.5, 1, .5], [-.5, 1, .5], [0, 0, 1]), ...quadV([.5, 0, .5], [.5, 0, -.5], [.5, 1, -.5], [.5, 1, .5], [1, 0, 0]), ...quadV([-.5, 0, -.5], [-.5, 0, .5], [-.5, 1, .5], [-.5, 1, -.5], [-1, 0, 0]), ...quadV([.5, 0, -.5], [-.5, 0, -.5], [-.5, 1, -.5], [.5, 1, -.5], [0, 0, -1])],
  // a coin facing you: radius .5, thickness 1 (from z = 0 back to -1)
  coin: () => { const o = [], N = 40, P = i => [Math.cos(i/N*6.28319)*.5, Math.sin(i/N*6.28319)*.5]; for (let i = 0; i < N; i++) { const [x0, y0] = P(i), [x1, y1] = P(i + 1);
    o.push(0, 0, 0, 0, 0, 1, .5, .5, x0, y0, 0, 0, 0, 1, x0 + .5, .5 - y0, x1, y1, 0, 0, 0, 1, x1 + .5, .5 - y1);
    for (const [x, y, z] of [[x0, y0, -1], [x1, y1, -1], [x1, y1, 0], [x0, y0, -1], [x1, y1, 0], [x0, y0, 0]]) o.push(x, y, z, x*2, y*2, 0, .02, .5); } return o; },
  // a quarter of a disc of radius 1, from the top round to the right
  wedge: () => { const o = [], N = 16; for (let i = 0; i < N; i++) { const a = i/N*Math.PI/2, b = (i + 1)/N*Math.PI/2; o.push(0, 0, 0, 0, 0, 1, .5, .5, Math.sin(b), Math.cos(b), 0, 0, 0, 1, .5, .5, Math.sin(a), Math.cos(a), 0, 0, 0, 1, .5, .5); } return o; },
};

/* ---------- drawing on paper ---------- */
const made = new Map();
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
// a picture made once: draw(c, w, h) in its own pixels. edge: cut out with a white paper border that wide
export function paper(key, w, h, draw, { edge = 0, shade = .22 } = {}) {
  let t = made.get(key); if (t) return t;
  let cv = canvas(w, h); const c = cv.getContext('2d'); c.lineJoin = c.lineCap = 'round'; draw(c, w, h);
  if (edge) { const o = canvas(w, h), x = o.getContext('2d'); for (let i = 0; i < 28; i++) { const a = i/28*6.2832; x.drawImage(cv, Math.cos(a)*edge, Math.sin(a)*edge); }
    x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fbf8f1'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-over';
    x.shadowColor = `rgba(40,20,60,${shade*1.6})`; x.shadowBlur = edge*.9; x.shadowOffsetY = edge*.25; x.drawImage(cv, 0, 0); x.shadowColor = 'transparent'; cv = o; }
  t = { key, cv, w, h, gl: null }; made.set(key, t); return t;
}
// a picture that moves: a video, drawn onto something in the theatre. fresh says that there's a new one to show
export function moving(video, w, h) { const t = { key: 'film', moves: true, cv: video, w, h, gl: null, fresh: false }, next = () => { t.fresh = true; if (!t.over) video.requestVideoFrameCallback ? video.requestVideoFrameCallback(next) : setTimeout(next, 33); }; next(); return t; }
export const forget = re => { for (const [k, t] of made) if (re.test(k)) { if (t.gl && t.drop) t.drop(); made.delete(k); } };
export const FONT = (px, w = 800) => `${w} ${px}px "Space Grotesk", "Trebuchet MS", sans-serif`;
export const SERIF = (px, w = 650) => `${w} ${px}px "Fraunces", Georgia, serif`;
export function round(c, x, y, w, h, r, fill, line, lw) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); if (fill) { c.fillStyle = fill; c.fill(); } if (line) { c.strokeStyle = line; c.lineWidth = lw || 4; c.stroke(); } }
export function oval(c, x, y, rx, ry, fill, line, lw, turn = 0) { c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), turn, 0, 6.2832); if (fill) { c.fillStyle = fill; c.fill(); } if (line) { c.strokeStyle = line; c.lineWidth = lw || 4; c.stroke(); } }
export function path(c, pts, fill, line, lw) { c.beginPath(); for (const p of pts) c[p.length === 2 ? (p === pts[0] ? 'moveTo' : 'lineTo') : p.length === 4 ? 'quadraticCurveTo' : 'bezierCurveTo'](...p); if (fill) { c.closePath(); c.fillStyle = fill; c.fill(); } if (line) { c.strokeStyle = line; c.lineWidth = lw || 4; c.stroke(); } }
export function words(c, s, x, y, font, col, { align = 'center', line, lw = 6, max } = {}) { c.font = font; c.textAlign = align; c.textBaseline = 'middle'; if (line) { c.strokeStyle = line; c.lineWidth = lw; c.strokeText(s, x, y, max); } c.fillStyle = col; c.fillText(s, x, y, max); }
export const fade = (c, x0, y0, x1, y1, ...stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => g.addColorStop(Array.isArray(s) ? s[0] : i/(stops.length - 1), Array.isArray(s) ? s[1] : s)); return g; };
export const glowAt = (c, x, y, r, col, a = 1) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r*2, r*2); };

/* ---------- ready-made things ---------- */
export const card = (tex, w, x = 0, y = 0, z = 0, o = {}) => node({ geo: 'card', tex, s: [w, w*tex.h/tex.w, 1], p: [x, y, z], ...o });
export const mat = (tex, w, d, x = 0, y = 0, z = 0, o = {}) => node({ geo: 'mat', tex, s: [w, 1, d], p: [x, y, z], ...o });
export const shadow = (w, d, x = 0, z = 0, a = .34) => mat(paper('shadow', 128, 128, c => glowAt(c, 64, 64, 64, '20,10,40', 1)), w, d, x, .0025, z, { a, lit: 0, order: -5 });
export const plain = col => paper('plain:' + col, 8, 8, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); });
// a box standing on the floor; side and top are pictures. Its kids stand on top of it
export function box(w, h, d, side, top, o = {}) { const n = node({ ...o }); n.kids.push(node({ geo: 'sides', tex: side, s: [w, h, d] }), mat(top || side, w, d, 0, h, 0)); return n; }
// words on their own, as big as they need to be: h is the letters' height on the stage
export function label(s, h, col = '#fff', { bg = '', font = FONT, line = '' } = {}) {
  const px = 72, m = canvas(4, 4).getContext('2d'); m.font = font(px); const w = Math.ceil(m.measureText(s).width) + (bg ? 72 : 28), H = 112;
  const t = paper(`label:${s}|${col}|${bg}|${line}|${font === SERIF}`, w, H, c => { if (bg) round(c, 3, 3, w - 6, H - 6, 36, bg); words(c, s, w/2, H/2 + 4, font(px), col, { line, lw: 14 }); });
  return node({ geo: 'face', tex: t, s: [h*w/px, h*H/px, 1], lit: 0 });
}
export const COINS = { 1: { r: .031, c: ['#f0a878', '#b5623a', '#7d3c20'], name: 'penny' }, 5: { r: .036, c: ['#eef1f5', '#a9b0bb', '#6d7480'], name: 'nickel' }, 10: { r: .029, c: ['#f6f8fb', '#b9c0ca', '#7a818d'], name: 'dime' }, 25: { r: .044, c: ['#ffffff', '#bcc4d0', '#747c8a'], name: 'quarter' } };
export function coin(v, o = {}) {
  const K = COINS[v], t = paper('coin' + v, 256, 256, c => { oval(c, 128, 128, 127, 127, K.c[2]); oval(c, 128, 128, 120, 120, fade(c, 30, 20, 220, 240, K.c[0], K.c[1])); oval(c, 128, 128, 104, 104, null, K.c[2], 4);
    for (let i = 0; i < 28; i++) { const a = i/28*6.2832; oval(c, 128 + Math.cos(a)*112, 128 + Math.sin(a)*112, 3, 3, K.c[2]); } words(c, v + '¢', 128, 136, FONT(v > 9 ? 88 : 104, 900), '#2a2d3a', { line: 'rgba(255,255,255,.55)', lw: 8 }); });
  return node({ kids: [node({ geo: 'coin', tex: t, s: [K.r*2, K.r*2, .008] })], ...o });
}

/* ---------- putting it on screen ---------- */
export function makeStage() {
  let cv = null, gl = null, prog, U, buf = {}, ok = false, lost = false; const LIGHT = [.32, .74, .6];
  const VS = `#version 300 es
in vec3 p; in vec3 n; in vec2 t; uniform mat4 M, V; uniform vec4 P; out vec3 vn; out vec2 vt;
void main() { vec4 v = V*(M*vec4(p, 1.)); float z = -v.z; vn = mat3(M)*n; vt = t; gl_Position = vec4(P.x*v.x, P.y*v.y, (z*(P.w + P.z) - 2.*P.w*P.z)/(P.w - P.z), z); }`;
  const FS = `#version 300 es
precision mediump float; in vec3 vn; in vec2 vt; uniform sampler2D T; uniform vec4 C; uniform vec3 L; uniform float lit, glow; uniform vec4 Q; out vec4 o;
void main() { vec4 c = texture(T, Q.xy + vt*Q.zw); float a = c.a*C.a; if (a < .02) discard; vec3 n = normalize(gl_FrontFacing ? vn : -vn); float l = mix(1., .74 + .43*max(dot(n, L), 0.), lit);
  vec3 q = c.rgb*C.rgb*l; q = mix(q, vec3(c.a), glow); o = vec4(q*C.a, a); }`;
  function start() {
    if (cv) return ok; cv = canvas(16, 16);
    try { gl = cv.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, depth: true }); } catch {}
    if (!gl) return false;
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; ok = false; }); cv.addEventListener('webglcontextrestored', () => { lost = false; build(); });
    return build();
  }
  function build() {
    const sh = (k, s) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    try {
      prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); ['p', 'n', 't'].forEach((a, i) => gl.bindAttribLocation(prog, i, a)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      U = Object.fromEntries(['M', 'V', 'P', 'T', 'C', 'L', 'lit', 'glow', 'Q'].map(u => [u, gl.getUniformLocation(prog, u)]));
      buf = {}; for (const [k, f] of Object.entries(SHAPES)) { const d = new Float32Array(f()), vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
        [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, o); }); buf[k] = { vao, n: d.length/8 }; }
      for (const t of made.values()) t.gl = null;
      ok = true;
    } catch (e) { console.warn('story stage', e); ok = false; }
    return ok;
  }
  function upload(t) {
    const x = t.gl = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t.cv);
    if (!t.moves) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, t.moves ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    t.drop = () => { gl.deleteTexture(x); t.gl = null; };
  }
  // where everything is this frame: once, for both eyes
  let list = [];
  function pose(root, M) {
    list = []; const go = (n, m, a) => { if (!n.vis || n.a <= .004) return; const w = mul(m, matrix(n.p, n.r, n.k == null || n.k === 1 ? n.s : typeof n.s === 'number' ? n.s*n.k : n.s.map(v => v*n.k))); n.M = w; const al = a*n.a; if (n.geo) list.push({ n, w, a: al }); for (const k of n.kids) go(k, w, al); };
    go(root, M, 1); return list;
  }
  /* one eye. view: its 4x4, metres. w, h: the eye in page pixels; persp: how many pixels one metre is at one metre.
     Only the part of the view that the stage covers is drawn, then handed over as [picture, where it goes]. */
  function draw(view, w, h, persp, dpr, rect) {
    if (!ok || lost || !list.length) return null;
    const x0 = Math.max(0, Math.floor(rect[0])), y0 = Math.max(0, Math.floor(rect[1])), x1 = Math.min(w, Math.ceil(rect[2])), y1 = Math.min(h, Math.ceil(rect[3])); if (x1 - x0 < 2 || y1 - y0 < 2) return null;
    const W = Math.round(w*dpr), H = Math.round(h*dpr); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    gl.viewport(0, 0, W, H); gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor(x0*dpr), Math.floor((h - y1)*dpr), Math.ceil((x1 - x0)*dpr), Math.ceil((y1 - y0)*dpr));
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(prog); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniformMatrix4fv(U.V, false, view); gl.uniform4f(U.P, 2*persp/w, 2*persp/h, .05, 12); gl.uniform3fv(U.L, LIGHT); gl.uniform1i(U.T, 0); gl.activeTexture(gl.TEXTURE0);
    for (const o of list) { const m = o.w; o.z = -(view[2]*m[12] + view[6]*m[13] + view[10]*m[14] + view[14]); }
    list.sort((a, b) => a.n.order - b.n.order || b.z - a.z);
    let vao = null, tex = null;
    for (const { n, w: m, a } of list) { const g = buf[n.geo]; if (!g) continue; if (!n.tex.gl) { upload(n.tex); tex = n.tex.gl; n.tex.fresh = false; }
      if (n.tex.fresh) { n.tex.fresh = false; gl.bindTexture(gl.TEXTURE_2D, tex = n.tex.gl); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, n.tex.cv); }
      if (vao !== g.vao) gl.bindVertexArray(vao = g.vao); if (tex !== n.tex.gl) gl.bindTexture(gl.TEXTURE_2D, tex = n.tex.gl);
      gl.uniformMatrix4fv(U.M, false, m); const c = n.col || WHITE; gl.uniform4f(U.C, c[0], c[1], c[2], a); gl.uniform1f(U.lit, n.lit); gl.uniform1f(U.glow, n.glow); gl.uniform4fv(U.Q, n.uv || FULL); gl.depthMask(a > .9 && n.order >= 0); gl.drawArrays(gl.TRIANGLES, 0, g.n); }
    gl.depthMask(true); return { cv, sx: x0*dpr, sy: y0*dpr, sw: (x1 - x0)*dpr, sh: (y1 - y0)*dpr, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  const WHITE = [1, 1, 1], FULL = [0, 0, 1, 1];
  // load every picture under a node onto the graphics chip now, so the first time it shows there's no stutter
  const warm = n => { if (!ok) return; if (n.tex && !n.tex.gl) upload(n.tex); n.kids.forEach(warm); };
  function stop() { if (gl) for (const t of made.values()) if (t.gl && t.drop) t.drop(); }
  return { start, pose, draw, warm, stop, get ok() { return ok && !lost; }, get list() { return list; } };
}
