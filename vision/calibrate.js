/* =====================================================================
   AUTO-CALIBRATE — finds why the camera view has streaks and picks the fix by itself.
   There are three places a streak can come from, and each leaves its own trace:
   1. on the way to the screen: what's on the graphics chip differs from the picture the camera sent. Fix: another way in.
   2. on the way out of the camera: pictures with a piece missing. Fix: a smaller picture, which is easier to carry.
   3. in front of the camera: lamps that flicker, seen as stripes that move while your head doesn't. Fix: the camera's
      own lamp setting (USB Cam 1.2 and later), or the picture size whose timing hides them.
   Each fix is tried and measured on this phone, and kept only if it really helped and the picture stayed as bright.
   It sets the light time only for a camera whose own automatic leaves the picture nearly black, only as long as it can be, and only when
   that measures brighter. The gain then follows the room, and a view that goes black gets the automatic back.
   ===================================================================== */
export function makeCalibration(o) {
  const { S, save, KEEPUP, LIGHT, GL, USBCAM, FACTS, video, head, busy, toast, sync } = o;
  const BANDS = 36, G = { running: '', lines: [], path: null, last: null, ctl: {}, hz: 0, app: 0, stripes: null, chose: '' };
  const wait = ms => new Promise(r => setTimeout(r, ms)), pct = x => (x*100).toFixed(x < .1 ? 1 : 0) + '%';

  /* ---- the camera's own settings, kept for each camera ---- */
  const id = () => S.camId, mine = () => (S.camSet && S.camSet[id()]) || {};
  const wishes = cam => ['reset', ...Object.entries((S.camSet && S.camSet[cam]) || {}).map(([k, v]) => `${k}=${v}`)];
  function set(k, v) {                                       // v = null: back to automatic
    const all = S.camSet = { ...(S.camSet || {}) }, me = all[id()] = { ...(all[id()] || {}) }; if (v == null) delete me[k]; else me[k] = v; save();
    const m = USBCAM.main(); if (m) m.w.postMessage({ type: 'set', set: wishes(id()), now: [`${k}=${v == null ? '' : v}`] });
  }
  /** back to how the camera and the view choose by themselves. It also stops the quiet lamp check from trying again, until you ask for it */
  function reset() { S.calibOff = true; S.calib = null; G.stripes = null; G.tried = null; if (S.camSet) delete S.camSet[id()]; if (S.camHand) delete S.camHand[id()]; save(); sync(); const m = USBCAM.main(); if (m) m.w.postMessage({ type: 'set', set: wishes(id()), now: ['reset'] }); }
  function controls(m) { G.app = 2; G.hz = m.hz || 0; G.ctl = Object.fromEntries(m.controls.map(c => [c.k, c])); }

  /* ---- 1. is the picture on the graphics chip the one the camera sent? ---- */
  let probe = null;
  function ref(m) { if (!probe) return; probe.refs.set(m.ts, m.ref); if (probe.refs.size > 48) probe.refs.delete(probe.refs.keys().next().value); }
  /** err: how far off on average; streak: how much of the picture's height or width sits in a stripe that's off. Color edges are always a little soft in a video, so a stripe has to be 4 lines thick. */
  function compare(got, want) {
    if (!got || !want || got.w !== want.w || got.h !== want.h) return null; let sum = 0, n = 0, dark = 0, lines = 0, bad = 0;
    for (const side of ['cols', 'rows']) { const A = got[side], B = want[side], len = B[0].length/4, K = B.length, D = new Float32Array(len*3);
      for (let i = 0; i < len; i++) for (let c = 0; c < 3; c++) { let d = 0; for (let k = 0; k < K; k++) { const x = A[k][i*4 + c] - B[k][i*4 + c]; d += x; sum += Math.abs(x); } dark += d; n += K; D[i*3 + c] = d/K; }
      for (let i = 0; i + 4 <= len; i += 4) { let far = 0; for (let c = 0; c < 3; c++) far = Math.max(far, Math.abs(D[i*3 + c] + D[i*3 + 3 + c] + D[i*3 + 6 + c] + D[i*3 + 9 + c])/4); lines++; if (far > 14) bad++; } }
    return { err: sum/n, streak: bad/lines, shift: dark/n };
  }
  const high = a => a.sort((x, y) => y - x)[a.length > 3 ? 1 : 0];          // the second worst: one odd picture isn't a fault
  const worst = l => l.length ? { err: high(l.map(x => x.err)), streak: high(l.map(x => x.streak)), shift: l.reduce((a, x) => a + x.shift, 0)/l.length, n: l.length } : null;
  async function path(ms = 3500) {
    const m = USBCAM.main(), v = video(); if (!m || !GL.ok || !v.requestVideoFrameCallback) return null; probe = { refs: new Map() }; const P = probe, end = performance.now() + ms, out = { straight: [], video: [] }; let on = true, own = [], seen = [], cbs = 0;
    let took = 0; GL.onStraight = (ts, s) => { own = [...own, [ts, s]].slice(-8); if (++took >= 10) GL.onStraight = null; };
    const cb = () => { if (!on) return; v.requestVideoFrameCallback(cb); if (P.refs.size < 12 || cbs++%4) return; try { seen = [...seen, GL.videoStrips(v)].slice(-6); } catch (e) { console.warn('path check', e); } };
    v.requestVideoFrameCallback(cb); m.w.postMessage({ type: 'proof', n: 400 });
    // what the camera sent and what the chip got can arrive in either order, so they wait for each other
    while (performance.now() < end && (seen.length < 6 || (out.straight.length < 5 && m.on))) { await wait(60); own = own.filter(([ts, s]) => { const r = P.refs.get(ts), c = r && compare(s, r); if (c) out.straight.push(c); return !r; }); }
    on = false; await wait(250); m.w.postMessage({ type: 'proof', n: 0 }); GL.onStraight = null; probe = null;
    // a video doesn't say which picture it's showing, so each one is held against the last few and goes with the closest
    const refs = [...P.refs.values()]; for (const s of seen) { let best = null; for (const r of refs) { const c = compare(s, r); if (c && (!best || c.err < best.err)) best = c; } if (best) out.video.push(best); await wait(0); }
    return { straight: worst(out.straight), video: worst(out.video) };
  }
  const wrong = x => !!x && (x.err > 9 || x.streak > .012);
  async function checkPath() {
    const r = G.path = await path(); if (!r) return ''; const m = USBCAM.main();
    if (m && m.on && wrong(r.straight) && r.video && !wrong(r.video)) { USBCAM.straight(false); return 'The picture got streaks on the short way in, so it takes the longer one now.'; }
    if (m && !m.on && wrong(r.video)) { USBCAM.straight(true); return 'The picture got streaks on its way in, so it takes the short way now.'; }
    return '';
  }
  /* ---- 2. do whole pictures leave the camera? ---- */
  async function checkWhole() {
    const m = USBCAM.main(); if (!m) return ''; const T = KEEPUP.F.tot, a = { ...T }; m.w.postMessage({ type: 'careful', n: 90 }); await wait(3200);
    const looked = T.checked - a.checked, torn = T.torn - a.torn; G.torn = looked ? torn/looked : 0;
    if (looked > 20 && torn/looked > .03 && m.want.w > 1300 && S.camSize === 'auto') { KEEPUP.small(); return 'Full HD pictures arrived with pieces missing, so the camera is on 720p for today.'; }
    return '';
  }
  /* ---- 3. stripes from lamps ---- */
  /** rows of the picture over time, while the head should be still */
  let onRow = null; const row = m => { if (onRow) onRow(m); };
  async function watch(ms) {
    const m = USBCAM.main(), q0 = head.q.slice(); let far = 0; const turn = () => { const q = head.q; far = Math.max(far, 2*Math.acos(Math.min(1, Math.abs(q[0]*q0[0] + q[1]*q0[1] + q[2]*q0[2] + q[3]*q0[3])))); };
    // straight from the worker, which sees every picture. The video track skips many when the phone is busy, and a beat can't be told from those that are left
    if (m && m.on && KEEPUP.F.last && /as it is/.test(KEEPUP.F.last.way)) {
      let rows = [], w = 0; onRow = x => { if (w !== x.w) { w = x.w; rows = []; } const a = new Float64Array(BANDS + 1); a.set(x.a); a[BANDS] = x.at; rows.push(a); turn(); };          // another size halfway: start over, they can't be compared
      m.w.postMessage({ type: 'rows', on: true }); await wait(ms); m.w.postMessage({ type: 'rows', on: false }); onRow = null; if (rows.length >= 20) return { ...judge(rows, BANDS), moved: far > .05 };
    }
    const v = video(), R = BANDS, c = document.createElement('canvas'); c.width = 24; c.height = R; const x = c.getContext('2d', { willReadFrequently: true }), rows = [], t0 = performance.now(); far = 0;
    if (!v.videoWidth || !v.requestVideoFrameCallback) return null;
    await new Promise(done => { const stop = setTimeout(done, ms + 1500), cb = now => { try { x.drawImage(v, 0, 0, 24, R); const d = x.getImageData(0, 0, 24, R).data, a = new Float64Array(R + 1); a[R] = now;
        for (let y = 0; y < R; y++) { let s = 0; for (let i = 0; i < 24; i++) { const j = (y*24 + i)*4, l = (.3*d[j] + .59*d[j + 1] + .11*d[j + 2])/255; s += l*l; } a[y] = s/24 + 1e-4; } rows.push(a);
        turn(); } catch (e) { console.warn('watching the picture', e); }
      if (performance.now() - t0 < ms) v.requestVideoFrameCallback(cb); else { clearTimeout(stop); done(); } }; v.requestVideoFrameCallback(cb); });
    return { ...judge(rows, R), moved: far > .05 };
  }
  /** bands: how strongly rows swing against each other; whole: how strongly the whole picture swings; tone: how much of it is one steady beat, as a lamp's is */
  function judge(rows, R) {
    const n = rows.length; if (n < 20) return { whole: 0, bands: 0, hz: 0, tone: 0, light: 0, n };
    const all = rows.map(a => { let s = 0; for (let y = 0; y < R; y++) s += a[y]; return s/R; }), mean = all.reduce((a, b) => a + b)/n, sd = a => { const m = a.reduce((x, y) => x + y)/a.length; return Math.sqrt(a.reduce((s, x) => s + (x - m)**2, 0)/a.length)/m; };
    const per = []; for (let y = 0; y < R; y++) per.push([sd(rows.map((a, i) => a[y]/all[i])), y]); per.sort((a, b) => a[0] - b[0]);
    const [mid, y0] = per[R >> 1], bands = mid*Math.SQRT2, whole = sd(all)*Math.SQRT2;                     // half the way from darkest to brightest
    const sig = rows.map((a, i) => bands > whole ? a[y0]/all[i] : all[i]/mean), t = rows.map(a => (a[R] - rows[0][R])/1000), m = sig.reduce((a, b) => a + b)/n, tt = sig.reduce((s, x) => s + (x - m)**2, 0) || 1, top = Math.min(30, Math.max(1, .45*(n - 1)/(t[n - 1] || 1))); let hz = 0, best = 0;                 // no faster than this many pictures can tell
    // one slow change isn't a beat: a small turn of the head or a cloud does that too. It has to come round at least twice while we look
    for (let f = Math.max(.2, 2/(t[n - 1] || 1)); f <= top; f += .1) { let c = 0, s = 0; for (let i = 0; i < n; i++) { const w = 2*Math.PI*f*t[i]; c += (sig[i] - m)*Math.cos(w); s += (sig[i] - m)*Math.sin(w); } const p = c*c + s*s; if (p > best) { best = p; hz = f; } }
    return { whole, bands, hz, tone: Math.min(1, 2*best/(n*tt)), light: mean, n };
  }
  const score = q => q ? Math.max(q.bands, q.whole*.8) : 1, lamp = (q, at) => q && !q.moved && score(q) > at && q.tone > .5;
  async function still(ms) { for (let i = 0; i < 3; i++) { const q = await watch(ms); if (!q || !q.moved) return q; if (i < 2) toast('Hold your head still for a moment', 1800); } return { bands: 0, whole: 0, hz: 0, tone: 0, light: 0, n: 0, moved: true }; }
  // stripes are also gone from a picture that's black, so a fix has to leave the light as it was
  const bright = (q, was) => q.n >= 20 && q.light >= was.light*.85, better = (q, was) => !q.moved && bright(q, was) && score(q) < score(was)*.6;
  async function checkLamps(first) {
    const base = first || await still(2600); G.stripes = base; if (!base) return ''; if (base.moved) return 'moved'; if (!lamp(base, .04)) return '';
    const tries = [];
    if (G.ctl.plf && !G.ctl.plf.no) tries.push(['the camera’s other lamp setting', () => set('plf', G.ctl.plf.cur === 2 ? 1 : 2), () => set('plf', null)]);
    if (S.camSize === 'auto') { const hd = USBCAM.main().want.w > 1300; tries.push([hd ? '720p, whose timing hides the stripes' : 'full HD, whose timing hides the stripes', () => hd ? KEEPUP.small() : KEEPUP.large(), () => hd ? KEEPUP.large() : KEEPUP.small()]); }
    let best = null; G.tried = [];
    for (const [name, on, off] of tries) { on(); await wait(1900); const q = await still(2200); G.tried.push([name, q]); if (better(q, base) && (!best || score(q) < score(best.q)*.7)) { if (best) best.off(); best = { name, off, q }; if (score(q) < .03) break; } else off(); await wait(300); }
    if (best) { await wait(1500); const q = await still(1800); if (!q.moved && !bright(q, base)) { best.off(); G.tried.push(['a last look', q]); best = null; } }          // the camera may take a moment to settle
    if (best) { G.stripes = best.q; return `Your lamps made stripes. I picked ${best.name}: ${pct(score(base))} down to ${pct(score(best.q))}.`; }
    return `Your lamps make stripes (${pct(score(base))}) and nothing here got rid of them without making the picture darker. ${G.app >= 2 ? 'Another lamp or daylight will.' : 'USB Cam 1.2 can set the camera for your lamps.'}`;
  }

  /* ---- 4. a camera that sends a nearly black picture: can it do better by itself? ----
     Brightening here multiplies the grain too. The camera can lift the light before it squeezes the picture, but which of its settings does
     that is different for each camera. So each one is turned up in steps and measured, and kept only when the picture gets
     clearly brighter and the grain you'd see doesn't grow. */
  const AIM = .2, UP = [['contrast', 'contrast'], ['backlight', 'light target'], ['gain', 'gain'], ['gamma', 'gamma']];
  /** mid: how bright the picture is (linear); grain: how much single pixels jump, once it's brightened to where the view needs it; hot: how much of it is pure white */
  async function sample() {
    if (!GL.ok) return null; const q0 = head.q.slice(), end = performance.now() + 2600; let last = null, p = GL.pics, n = 0, l = 0, hot = 0, px = 0, jumps = 0, pairs = 0, far = 0; const bars = new Uint32Array(256), at = f => { let c = 0; for (let v = 0; v < 256; v++) if ((c += bars[v]) >= f*n) return v; return 255; };
    while (pairs < 20 && performance.now() < end) {
      await new Promise(r => requestAnimationFrame(r)); if (GL.pics === p) continue; p = GL.pics; const s = GL.rawStrips(), now = [...s.cols, ...s.rows];
      for (const a of now) for (let i = 0; i < a.length; i += 16) { const y = (.3*a[i] + .59*a[i + 1] + .11*a[i + 2])/255; l += Math.log(Math.max(2e-4, y*y)); bars[Math.min(255, y*255 | 0)]++; if (y > .98) hot++; n++; }
      if (last && last[0].length === now[0].length) { pairs++; now.forEach((a, k) => { const b = last[k], d = []; for (let i = 0; i < a.length; i += 8) d.push(Math.abs(.3*(a[i] - b[i]) + .59*(a[i + 1] - b[i + 1]) + .11*(a[i + 2] - b[i + 2]))); d.sort((x, y) => x - y); const m = d.length*.8 | 0; for (let i = 0; i < m; i++) jumps += d[i]; px += m; }); }        // the fifth that changes most is left out: that's where something moves
      last = now; const q = head.q; far = Math.max(far, 2*Math.acos(Math.min(1, Math.abs(q[0]*q0[0] + q[1]*q0[1] + q[2]*q0[2] + q[3]*q0[3]))));
    }
    if (pairs < 5) return null; const mid = Math.exp(l/n); return { mid, hot: hot/n, low: at(.02), half: at(.5), top: at(.98), fps: KEEPUP.F.last ? KEEPUP.F.last.fps : 0, grain: jumps/px*Math.sqrt(Math.max(1, AIM/mid)), moved: far > .05 };
  }
  async function steady() { for (let i = 0; i < 3; i++) { const q = await sample(); if (!q || !q.moved) return q; if (i < 2) toast('Hold your head still for a moment', 1800); } return null; }
  async function checkLight() {
    G.light = null; if (G.app < 2 || LIGHT.G.slope < 2.5 || !UP.some(([k]) => G.ctl[k])) return ''; const first = await steady(); if (!first) return 'moved'; if (first.mid > AIM/2.5) return '';
    let now = first; const tried = [], kept = [], better = q => q.mid > now.mid*1.2 && q.grain < Math.max(.4, now.grain*(q.mid > now.mid*2 ? 1.3 : 1.12)) && q.hot < now.hot + .03, no = k => G.ctl[k] && G.ctl[k].no; G.light = { first, tried, kept }; G.testing = true;
    const look = async (key, v) => { if (no(key)) { tried.push([key, v, 'refused']); return null; } const q = await steady(); tried.push([key, v, q]); return q; };
    try {
      // while the camera sets its own light. All the way up first: a setting that does nothing there does nothing halfway either
      for (const [key, name] of UP) {
        const c = G.ctl[key]; if (!c || c.no || !(c.max > c.def) || now.mid > AIM*.6) continue; const had = key in mine() ? mine()[key] : null, from = had == null ? c.def : had; let good = null;
        for (const f of [1, .66, .33]) {
          const v = Math.round(from + (c.max - from)*f); if (v <= from) break; set(key, v); await wait(1700); const q = await look(key, v); if (!q) break;
          if (better(q)) { now = q; good = v; break; } if (q.mid < now.mid*1.1) break;
        }
        if (good == null) set(key, had); else { set(key, good); kept.push(name); } await wait(900);
      }
      // still very dark: some cameras only listen to their gain when they don't set their own light. The light time stays as long as it can be, and from then on the gain follows the room (see follow)
      const g = G.ctl.gain; if (now.mid < AIM*.4 && G.ctl.aemode && G.ctl.exposure && !no('aemode') && g && !('exposure' in mine())) {
        const had = 'gain' in mine() ? mine().gain : null, e = G.ctl.exposure; let good = null; set('aemode', 1);
        // cameras don't agree on what a step of light time is: the usual one can be far shorter than the time between two pictures. So from the most down, and what makes the pictures come slower doesn't count
        for (const [T, v] of [[e.max, g.max], [e.max, g.def], [1000, g.max], [333, g.max], [166, g.max]]) {
          if (T > e.max) continue; set('exposure', T); set('gain', v); await wait(1900); if (no('aemode') || no('exposure')) { tried.push(['light time', T, 'refused']); break; }
          const q = await look(`light time ${T} gain`, v); if (!q) break; if (better(q) && q.fps > first.fps*.8) { now = q; good = v; break; }
        }
        if (good == null) { set('aemode', null); set('exposure', null); set('gain', had); } else { set('gain', good); kept.push('gain by hand'); hand(true); } await wait(900);
      }
      if (kept.length) { await wait(900); const q = await steady(); if (q && q.mid < first.mid*1.15) { for (const k of ['aemode', 'exposure', ...UP.map(u => u[0])]) if (k in mine()) set(k, null); hand(false); kept.length = 0; } else if (q) now = q; }                  // a last look at all of it together
    } finally { G.testing = false; }
    G.light.now = now; return kept.length ? `The camera’s picture was very dark. I turned up its ${kept.map(x => x === 'gain by hand' ? 'gain' : x).join(' and ')}: ${(now.mid/first.mid).toFixed(1)} times brighter, without more grain.` : 'The camera’s picture is very dark, and none of its own settings made it brighter without more grain. More light in the room helps most.';
  }
  /* A camera whose light is set from here doesn't make up for a brighter or darker room anymore. So its gain follows the room, in small steps,
     and when even the lowest gain is too bright the camera gets its own automatic back. */
  const hand = on => { S.camHand = { ...(S.camHand || {}) }; if (on) S.camHand[id()] = 1; else delete S.camHand[id()]; save(); }, byHand = () => !!(S.camHand && S.camHand[id()] && 'exposure' in mine());
  let nudged = 0;
  function follow(now) {
    const c = G.ctl.gain, L = LIGHT.G; if (!byHand() || !c || G.testing || now - nudged < 1500 || !(now - L.midAt < 1000)) return; nudged = now;
    const g = mine().gain ?? c.cur; if (L.mid > .25) { if (g <= c.min + 2) { hand(false); for (const k of ['aemode', 'exposure', 'gain']) set(k, null); } else set('gain', Math.max(c.min, Math.round(g*.75))); } else if (L.mid < .12 && g < c.max) set('gain', Math.min(c.max, Math.ceil(g*1.25)));
  }

  async function run() {
    S.calibOff = false;
    if (!USBCAM.main()) return toast('This is for a camera that comes in through USB Cam.'); if (G.running && G.running !== 'quiet') return;
    for (let i = 0; i < 100 && G.running; i++) await wait(100); if (G.running) return;                       // its own quiet check first gets to finish
    for (let i = 0; i < 120 && KEEPUP.busy; i++) await wait(100);                                            // and so does a try at another picture size
    if (G.running) return;
    G.running = 'Checking the picture…'; G.lines = []; toast('Checking the picture. Face a plain wall and hold still.', 3000);
    try {
      const a = await checkPath(); if (a) { G.lines.push(a); await wait(600); } G.running = 'Looking for missing pieces…';
      const b = await checkWhole(); if (b) { G.lines.push(b); await wait(2500); } G.running = 'Looking for stripes. Hold still…';
      const c = await checkLamps(); if (c === 'moved') G.lines.push('I couldn’t check for lamp stripes because your head moved. Try again facing a plain wall.'); else if (c) G.lines.push(c);
      G.running = 'Looking for more light. Hold still…'; const d = await checkLight(); if (d) G.lines.push(d === 'moved' ? 'I couldn’t measure the light, because your head moved or the pictures came too slowly.' : d);
      if (!G.lines.length) { const q = G.stripes; G.lines.push(!q || !q.n ? 'The picture reaches the screen whole. I couldn’t look for lamp stripes this time.' : `No streaks: the picture reaches the screen whole, and ${score(q) > .02 ? `its light changes by ${pct(score(q))}, but not in a lamp’s steady beat` : 'your lamps don’t flicker in it'}.`); }
    } catch (e) { console.warn('calibrate', e); G.lines.push('The check stopped early. Try again.'); }
    G.running = ''; keep(); toast(G.lines.join(' '), 6500);
  }
  function keep() { S.calib = { day: new Date().toDateString(), lines: G.lines.slice() }; save(); sync(); }

  // a setting of the camera's that leaves the view nearly black takes your hands away too, and with them the way back: undo it
  let dark = 0; const DIM = ['aemode', 'exposure', 'bright', 'gain', 'contrast', 'gamma', 'backlight'];
  function lift(now) {
    const me = mine(), L = LIGHT.G; if (G.testing || !DIM.some(k => k in me) || !(L.mid < .006) || !(now - L.midAt < 1500)) { dark = 0; return; } if (!dark) dark = now; if (now - dark < 4000) return;
    dark = 0; for (const k of DIM) if (k in me) set(k, null); hand(false); toast('The picture went dark, so the camera sets its own light again.', 5000);
  }
  /* ---- by itself: the first two checks soon after the camera starts, the third the first time your head is still ---- */
  let cam = null, size = 0, since = 0, did = 0, tries = 0, q0 = null, qt = 0;
  function tick(now) {
    const m = USBCAM.main(); if (m !== cam) { cam = m; since = now; did = 0; tries = 0; G.path = null; G.ctl = m ? G.ctl : {}; }
    if (m) { lift(now); follow(now); }
    if (!m || G.running || busy() || KEEPUP.busy || now - since < 6000) return;
    if (did && m.want.w > size) did = 0;                                                                     // the camera moved up to bigger pictures since: look again
    if (did === 0) { did = 1; size = m.want.w; G.running = 'quiet'; (async () => { const a = await checkPath(), b = a ? '' : await checkWhole(); if (a || b) { G.lines = [a || b]; keep(); toast(a || b, 5000); } })().catch(e => console.warn('calibrate', e)).finally(() => { G.running = ''; since = performance.now() - 5000; size = Math.min(size, m.want.w); }); return; }
    if (did > 1 || tries >= 6 || S.calibOff) return; const q = head.q;
    if (!q0 || 2*Math.acos(Math.min(1, Math.abs(q[0]*q0[0] + q[1]*q0[1] + q[2]*q0[2] + q[3]*q0[3]))) > .02) { q0 = q.slice(); qt = now; return; }
    if (now - qt < 1300) return; q0 = null; tries++; G.running = 'quiet';
    (async () => { const w = await watch(2400); if (!w || w.moved) return; did = 2; G.stripes = w; if (!lamp(w, .07)) return; G.running = 'Fixing stripes…'; toast('Your lamps make stripes in the picture. Hold still while I fix that.', 3000); const c = await checkLamps(w); if (c && c !== 'moved') { G.lines = [c]; keep(); toast(c, 6000); } })().catch(e => console.warn('calibrate', e)).finally(() => { G.running = ''; });
  }
  const f = x => x ? `off by ${x.err.toFixed(1)}, streaks ${pct(x.streak)}, ${x.shift < 0 ? 'darker' : 'lighter'} by ${Math.abs(x.shift).toFixed(1)} (${x.n})` : 'not seen';
  const lt = x => x === 'refused' ? 'refused' : x ? `${(x.mid*100).toFixed(1)}/${x.grain.toFixed(1)}${x.hot > .01 ? '/' + pct(x.hot) : ''} (${x.low} ${x.half} ${x.top})` : 'moved';
  function text() {
    const q = G.stripes, c = Object.values(G.ctl);
    return [`way in: ${USBCAM.main() ? USBCAM.main().on ? 'straight' : 'through video' : 'none'}; straight ${f(G.path && G.path.straight)}; video ${f(G.path && G.path.video)}`,
      `lamps: ${q ? q.moved ? 'moved' : `stripes ${pct(q.bands)}, whole ${pct(q.whole)}, ${q.hz.toFixed(1)} a second, beat ${pct(q.tone)}, ${q.n} pictures` : S.calibOff ? 'not looked at, off since the reset' : 'not looked at'}${G.tried ? '; tried ' + G.tried.map(([n, x]) => `${n}: ${x.moved ? 'moved' : pct(score(x))}`).join(', ') : ''}`,
      G.light ? `light: at first ${lt(G.light.first)}; ${G.light.tried.map(([k, v, x]) => `${k} ${v} ${lt(x)}`).join(', ')}; kept ${G.light.kept.join(' and ') || 'nothing'}` : '',
      `camera's settings: ${c.length ? `mains ${G.hz || '?'}, ` + c.map(x => `${x.k} ${x.cur}${x.max > x.min && x.k !== 'plf' && x.k !== 'aemode' && x.k !== 'wbauto' ? ` (${x.min} to ${x.max}, usual ${x.def})` : ''}${x.no ? ' refused' : x.set ? ' set' : ''}`).join(', ') : 'USB Cam 1.2 needed'}`, S.calib ? `last fix: ${S.calib.lines.join(' ')}` : ''].filter(Boolean).join('\n');
  }
  return { run, checkLight, tick, ref, row, hand, controls, wishes, set, reset, watch, judge, path, compare, text, mine, G, get busy() { return !!G.running; } };
}
