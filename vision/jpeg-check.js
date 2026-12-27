/* Is this webcam picture whole? When the phone gets busy, a piece of a picture can go missing on its way through the USB
   port, or the start of one picture gets the end of another. The decoder doesn't mind: it shows grey or garbled blocks for
   one instant, which looks like a flash. This reads the picture's code without unpacking it and says whether every block
   is there. It's quick, but not free, so usbcam-worker.js only asks about pictures that look odd.
   Used as a plain script (importScripts), so it works in any worker. */
self.JPEGCHECK = (() => {
  // one decoding table, 9 bits at a time: value << 8 | (code length), or 0 for the rare longer codes
  const tables = new Map();
  function table(d, at, n) {
    let key = ''; for (let i = 0; i < 16 + n; i++) key += String.fromCharCode(d[at + i]);
    let t = tables.get(key); if (t) return t;
    const fast = new Uint16Array(512), max = new Int32Array(18).fill(-1), off = new Int32Array(17), vals = d.slice(at + 16, at + 16 + n); let code = 0, k = 0;
    for (let l = 1; l <= 16; l++) { const c = d[at + l - 1]; off[l] = k - code;
      for (let i = 0; i < c; i++, k++, code++) if (l <= 9) { const s = code << (9 - l), e = s + (1 << (9 - l)); if (e <= 512) fast.fill(vals[k] << 8 | l, s, e); }
      if (c) max[l] = code - 1; code <<= 1; }
    t = { fast, max, off, vals }; if (tables.size > 40) tables.clear(); tables.set(key, t); return t;
  }
  /** what the picture says about itself: { w, h, comps, dri, scan } or null */
  function head(d) {
    if (d[0] !== 255 || d[1] !== 0xd8) return null; const H = { w: 0, h: 0, comps: [], dri: 0, scan: 0, dc: [], ac: [], prog: false };
    for (let i = 2; i + 4 <= d.length; ) {
      if (d[i] !== 255) return null; const m = d[i + 1]; if (m === 255) { i++; continue; } if (m === 0xd9) return null;
      const len = d[i + 2] << 8 | d[i + 3], e = i + 2 + len; if (len < 2 || e > d.length) return null;
      if (m >= 0xc0 && m <= 0xc2) { H.prog = m === 0xc2; H.h = d[i + 5] << 8 | d[i + 6]; H.w = d[i + 7] << 8 | d[i + 8]; for (let k = 0; k < d[i + 9]; k++) { const p = i + 10 + 3*k; H.comps.push({ id: d[p], hs: d[p + 1] >> 4, vs: d[p + 1] & 15, dc: null, ac: null }); } }
      else if (m === 0xc4) for (let p = i + 4; p < e; ) { const cls = d[p] >> 4, id = d[p] & 15; let n = 0; for (let k = 1; k <= 16; k++) n += d[p + k]; if (p + 17 + n > e) return null; (cls ? H.ac : H.dc)[id] = table(d, p + 1, n); p += 17 + n; }
      else if (m === 0xdd) H.dri = d[i + 4] << 8 | d[i + 5];
      else if (m === 0xda) { for (let k = 0; k < d[i + 4]; k++) { const c = H.comps.find(c => c.id === d[i + 5 + 2*k]); if (c) { c.dc = H.dc[d[i + 6 + 2*k] >> 4]; c.ac = H.ac[d[i + 6 + 2*k] & 15]; } } H.scan = e; return H; }
      i = e;
    }
    return null;
  }
  /** '' when it's whole, or what's wrong with it. Pictures of a kind this can't read count as whole. */
  function check(d, H = head(d)) {
    if (!H || !H.w || !H.h) return 'no picture'; if (H.prog || !H.comps.length || H.comps.some(c => !c.dc || !c.ac || !c.hs || !c.vs)) return '';
    const hm = Math.max(...H.comps.map(c => c.hs)), vm = Math.max(...H.comps.map(c => c.vs)), one = H.comps.length === 1;
    const total = one ? Math.ceil(H.w/8)*Math.ceil(H.h/8) : Math.ceil(H.w/(8*hm))*Math.ceil(H.h/(8*vm)), n = d.length;
    const B = []; for (const c of H.comps) for (let k = one ? 1 : c.hs*c.vs; k > 0; k--) B.push(c); const nb = B.length;
    const DF = B.map(c => c.dc.fast), AF = B.map(c => c.ac.fast);
    let i = H.scan, acc = 0, bits = 0, past = 0, rst = 0, left = H.dri || 1e9;       // acc holds the newest bits at its bottom; `bits` of them are unused; past: made-up bytes after the end
    const fill = () => { while (bits <= 16) { let v = 0;
      if (i < n) { v = d[i]; if (v !== 255) i++; else { const x = d[i + 1]; if (x === 0) i += 2; else if (x === 255) { i++; continue; } else { v = 0; past++; } } } else past++;       // a marker ends the group: zeros from here on
      acc = acc << 8 | v; bits += 8; } };
    const long = t => { for (let l = 10; l <= 16; l++) { const code = acc >>> (bits - l) & (1 << l) - 1; if (code <= t.max[l]) return t.vals[t.off[l] + code] << 8 | l; } return 0; };
    for (let m = 0; m < total; m++) {
      if (left === 0) {                                 // a numbered marker between groups of blocks: each must follow the one before
        if (past*8 > bits) return 'cut short'; while (i < n && !(d[i] === 255 && d[i + 1] !== 0 && d[i + 1] !== 255)) i++;
        if (i >= n || d[i + 1] !== 0xd0 + (rst & 7)) return 'pieces out of order'; rst++; i += 2; acc = 0; bits = 0; past = 0; left = H.dri; }
      left--;
      for (let b = 0; b < nb; b++) {
        fill(); let e = DF[b][acc >>> (bits - 9) & 511]; if (!e && !(e = long(B[b].dc))) return 'garbled';
        bits -= e & 255; let z = e >> 8; if (z > 11) return 'garbled'; if (bits < z) fill(); bits -= z;
        const F = AF[b];
        for (let k = 1; k < 64; k++) {
          if (bits <= 16) fill(); e = F[acc >>> (bits - 9) & 511]; if (!e && !(e = long(B[b].ac))) return 'garbled';
          bits -= e & 255; z = e >> 8 & 15; k += e >> 12;
          if (!z) { if (e >> 12 < 15) break; continue; }
          if (k > 63) return 'garbled'; if (bits < z) fill(); bits -= z;
        }
      }
      if (past*8 > bits) return 'cut short';
    }
    if (n - i > 260) { const s = new Set(d.subarray(i + 4, i + 260)); if (s.size > 16) return 'too long'; }        // the end of another picture is stuck on
    return '';
  }
  return { head, check };
})();
