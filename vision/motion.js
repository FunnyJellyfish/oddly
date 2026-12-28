/* How the picture moved since the one before, for calming grain while your head moves.
   Holding still isn't really still: a head always sways a little, so the same spot lands on other pixels each time, and mixing a picture with
   the one before only helps when you know where things went. The gyroscope is late and knows nothing of the lens, so the picture itself tells:
   it's cut in 3 × 3 parts, each part is summed up into one line across and one down (that evens out the grain), and the lines are slid
   over those of the picture before until they fit. Where a part has nothing to go by, it moves like the others. */
const MOTION = (() => {
  const N = 3, FAR = 44; let was = null, key = ''; const sum = new Float32Array(N*N*2);
  function lines(Y, w, h) {
    const bw = Math.floor(w/N), bh = Math.floor(h/N), step = w > 1300 ? 5 : 3, X = [], V = []; for (let i = 0; i < N*N; i++) { X.push(new Float32Array(bw)); V.push(new Float32Array(bh)); }
    for (let y = step >> 1; y < bh*N; y += step) { const r = Math.floor(y/bh)*N; for (let j = 0; j < N; j++) { const a = X[r + j], o = y*w + j*bw; for (let x = 0; x < bw; x++) a[x] += Y[o + x]; } }
    for (let y = 0; y < bh*N; y++) { const r = Math.floor(y/bh)*N, q = y%bh; for (let j = 0; j < N; j++) { let s = 0; const o = y*w + j*bw; for (let x = (y*2)%step; x < bw; x += step) s += Y[o + x]; V[r + j][q] = s; } }
    const kx = step/bh, ky = step/bw; return { bw, bh, X: X.map(a => sharp(a, kx)), V: V.map(a => sharp(a, ky)) };
  }
  // without the slow changes (a darker corner, a lamp's glow), which would hold the match in place
  function sharp(a, k) { const n = a.length, o = new Float32Array(n), R = 20; let s = 0, c = 0; for (let i = 0; i < Math.min(R, n); i++) { s += a[i]; c++; } for (let i = 0; i < n; i++) { if (i + R < n) { s += a[i + R]; c++; } if (i - R - 1 >= 0) { s -= a[i - R - 1]; c--; } o[i] = (a[i] - s/c)*k; } return o; }
  const off = (a, b, s, st) => { const n = a.length, lo = Math.max(0, s), hi = Math.min(n, n + s); let e = 0, k = 0; for (let i = lo; i < hi; i += st) { const d = a[i] - b[i - s]; e += d*d; k++; } return e/k; };      // a is now, b was: a[i] = b[i - s]
  const S = FAR + 1, NEAR = 8, rough = new Float32Array(S), fine = new Float32Array(NEAR*2 + 1);
  // where a curve of misfits is lowest, between its points too; null at either end
  function low(E) { let c = 0; for (let i = 1; i < E.length; i++) if (E[i] < E[c]) c = i; if (!c || c === E.length - 1) return null; const d = E[c - 1] + E[c + 1] - 2*E[c]; return { c, at: c + (d > 0 ? Math.max(-.5, Math.min(.5, (E[c - 1] - E[c + 1])/(2*d))) : 0) }; }
  /** one direction: a rough look over the whole range with all parts together, which is the surest, then closely, then each part by itself */
  function slide(A, B) {
    rough.fill(0); A.forEach((a, i) => { for (let s = 0; s < S; s++) rough[s] += off(a, B[i], s*2 - FAR, 2); }); const r = low(rough); if (!r) return null;
    // the second best fit has to be worse by more than grain alone can make it
    let next = 1e9; for (let s = 0; s < S; s++) if (Math.abs(s - r.c) > 2 && rough[s] < next) next = rough[s]; if (next/rough[r.c] - 1 < 3*Math.sqrt(4/(A.length*A[0].length))) return null;
    const from = r.c*2 - FAR - NEAR, E = A.map((a, i) => { const e = new Float32Array(NEAR*2 + 1); for (let s = 0; s < e.length; s++) e[s] = off(a, B[i], from + s, 1); return e; }); fine.fill(0); for (const e of E) for (let s = 0; s < e.length; s++) fine[s] += e[s];
    const g = low(fine); if (!g) return null; return E.map(e => { const p = low(e); return from + (p && e[g.c] > e[p.c]*1.25 ? p.at : g.at); });      // a part goes its own way only when that clearly fits better: grain alone makes small differences
  }
  /** Y: the picture's light, row by row. Gives where each part is by now, counted from the first picture on, or null when it can't tell */
  function add(Y, w, h) {
    const now = lines(Y, w, h), id = w + 'x' + h, old = was; was = now; if (!old || key !== id) { key = id; return null; }
    const x = slide(now.X, old.X), y = slide(now.V, old.V); if (!x || !y) return null; for (let i = 0; i < N*N; i++) { sum[i*2] += x[i]; sum[i*2 + 1] += y[i]; } return Float32Array.from(sum);
  }
  return { add, reset() { was = null; } };
})();
