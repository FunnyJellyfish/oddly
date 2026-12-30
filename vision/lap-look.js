/* Finding hands in the lap camera's picture.
   That camera is a wide one and looks at your lap from up at your head, so a hand is only about a seventh of its picture. The hand model shrinks what
   it's given to 192 pixels before it searches, and a hand that small is gone by then. So the picture is searched in square pieces half as wide as the
   picture, one piece each time, the last place first. Once a hand is found, its piece stays put and the hand is followed there, until it nears an edge.
   Each of your two hands gets a follower of its own, so a pinch counts with either.
   Used by hand-worker.js, and by the page itself when it has to track hands without the worker.
   make(slow) gives a one-hand tracker (MediaPipe, VIDEO mode). look() answers like the tracker does, in parts of the whole, turned picture. */
export function makeLapLook(make) {
  const canvas = (w, h) => typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const F = [0, 1].map(() => ({ m: null, making: false, falls: 0, piece: null, lm: null, i: 0, t: 0 })), IN = 320;
  let pad = null, g = null, eye = null, gain = 1, lookedAt = -1e9, last = null, n = 0, size = '', closed = false;

  function start(f) {
    if (f.m || f.making || closed || f.falls > 8) return; f.making = true;
    make(f.falls > 2).then(m => { if (closed) return m.close && m.close(); f.m = m; }, e => { console.warn('lap tracker', e); f.falls++; }).then(() => { f.making = 'wait'; setTimeout(() => { f.making = false; }, f.m ? 0 : 2500); });
  }
  // the pieces that cover the whole picture, each overlapping its neighbours by half, so a hand is always whole in one of them; nearest to where a hand was last comes first
  function pieces(w, h) {
    const s = Math.min(Math.max(w, h)/2, w, h), row = L => { const k = Math.ceil((L - s)/(s/2) - .01); return Array.from({ length: k + 1 }, (_, i) => k ? i*(L - s)/k : 0); }, o = [];
    for (const y of row(h)) for (const x of row(w)) o.push({ x, y, s });
    const c = last || [w/2, h/2], far = p => Math.hypot(p.x + p.s/2 - c[0], p.y + p.s/2 - c[1]); o.sort((a, b) => far(a) - far(b));
    o.push({ x: (w - Math.max(w, h))/2, y: (h - Math.max(w, h))/2, s: Math.max(w, h) });        // and all of it at once, for a hand held up close
    return o;
  }
  // a dim lap: brighter for the model's eyes only
  function light(src) {
    if (!eye) eye = canvas(24, 18).getContext('2d', { willReadFrequently: true }); eye.drawImage(src, 0, 0, 24, 18); const d = eye.getImageData(0, 0, 24, 18).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i]*.3 + d[i + 1]*.59 + d[i + 2]*.11;
    const want = Math.min(6, Math.max(1, 95/Math.max(4, s/432))); gain = want < 1.25 ? 1 : Math.abs(want/gain - 1) > .15 ? want : gain;
  }
  function run(f, p, src, W, H, turn, w, h, t) {
    if (!pad) { pad = canvas(IN, IN); g = pad.getContext('2d', { alpha: false }); }
    const k = IN/p.s; g.setTransform(1, 0, 0, 1, 0, 0); g.filter = 'none'; g.fillStyle = '#000'; g.fillRect(0, 0, IN, IN); if (gain > 1) g.filter = `brightness(${gain.toFixed(2)})`;
    g.setTransform(k, 0, 0, k, -p.x*k, -p.y*k); g.translate(w/2, h/2); g.rotate(turn*Math.PI/2); g.drawImage(src, -W/2, -H/2, W, H);
    f.t = Math.max(f.t + 1, t); let r; try { r = f.m.detectForVideo(pad, f.t); } catch (e) { console.warn('lap tracker fell over', e); try { f.m.close(); } catch {} f.m = null; f.falls++; return null; }
    const a = r.landmarks && r.landmarks[0]; return a ? a.map(q => ({ x: (p.x + q.x*p.s)/w, y: (p.y + q.y*p.s)/h, z: q.z*p.s/w })) : null;
  }
  const box = (lm, w, h) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of lm) { a = Math.min(a, q.x*w); b = Math.max(b, q.x*w); c = Math.min(c, q.y*h); d = Math.max(d, q.y*h); } return { x: (a + b)/2, y: (c + d)/2, r: Math.max(b - a, d - c)/2, a, b, c, d }; };
  const same = (p, q, w, h) => { const A = box(p, w, h), B = box(q, w, h); return Math.hypot(A.x - B.x, A.y - B.y) < Math.max(A.r, B.r)*.8; };
  const near = (B, p) => { const e = p.s*.07; return B.a < p.x + e || B.b > p.x + p.s - e || B.c < p.y + e || B.d > p.y + p.s - e; };
  const round = (B, w, h) => { const s = Math.min(Math.max(w, h), Math.max(Math.max(w, h)*.4, B.r*5)); return { x: B.x - s/2, y: B.y - s/2, s }; };

  /** src: the camera's picture (W × H), turn: quarter turns to the right it needs first */
  function look(src, W, H, turn, t) {
    const w = turn & 1 ? H : W, h = turn & 1 ? W : H, sig = w + 'x' + h + turn; n++;
    if (sig !== size) { size = sig; last = null; for (const f of F) { f.lm = f.piece = null; f.i = 0; } }
    if (t - lookedAt > 700) { lookedAt = t; try { light(src); } catch {} }
    start(F[0]); if (F[0].m) start(F[1]);
    for (const f of F) {
      if (!f.lm || !f.m) { f.lm = null; continue; }
      let lm = run(f, f.piece, src, W, H, turn, w, h, t), B = lm && box(lm, w, h);
      if (!lm || near(B, f.piece) && B.r*2 < f.piece.s*.86) {                                  // slipped away or near the edge: look again right there, the hand in the middle
        const C = B || box(f.lm, w, h), p = round(C, w, h); let x = f.m && run(f, p, src, W, H, turn, w, h, t); if (!x && f.m) x = run(f, p, src, W, H, turn, w, h, t);
        if (x) { lm = x; f.piece = p; }
      }
      f.lm = lm; if (lm) { const D = box(lm, w, h); last = [D.x, D.y]; } else f.i = 0;
    }
    if (F[0].lm && F[1].lm && same(F[0].lm, F[1].lm, w, h)) F[1].lm = null;                        // both on the same hand
    const idle = F.find(f => f.m && !f.lm), busy = F.some(f => f.lm);
    if (idle && (!busy || n % 8 === 0)) {                                                        // one more piece; less often while a hand is already followed
      const P = pieces(w, h), p = P[idle.i++ % P.length], lm = run(idle, p, src, W, H, turn, w, h, t), other = F.find(f => f !== idle && f.lm);
      if (lm && !(other && same(other.lm, lm, w, h))) { idle.lm = lm; idle.piece = p; idle.i = 0; const B = box(lm, w, h); last = [B.x, B.y]; }
    }
    return { landmarks: F.filter(f => f.lm).map(f => f.lm), ready: !!F[0].m };
  }
  return { look, close() { closed = true; for (const f of F) if (f.m) { try { f.m.close(); } catch {} f.m = null; } }, get G() { return { gain, F, last }; } };
}
