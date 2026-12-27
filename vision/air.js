/* =====================================================================
   AIR FINGERS — your hand as a whole mouse, in every window.

     hold up one finger          an arrow appears at its tip. Move it, and whatever it touches lights up
     pinch                       click. Two quick ones: double click (a window's bar: big, and back again; a photo: zoom)
     pinch and move              drag
     two fingers, moving         scroll, with a flick to glide
     lift a second finger, drop  right click: a little menu (on the Mac window, the Mac's own)

   The idea of a pointing finger as the mouse comes from the Manitas library (github.com/nacmartin/manitas). None of its code
   is used: it brings a second hand model, and it tells a pointing finger by its tip being nearer the camera than the
   wrist, which is right for a webcam that faces you and backwards for a camera on your forehead. This reads the same
   21 joints oVision already gets.

   Three things keep it from pressing by accident, which is what the old hand circle did:
     - the arrow only comes for a straight finger with the others folded, held for a moment. Any other hand leaves
       everything as it was: your head aims, a pinch clicks.
     - closing your fingers drags the fingertip along, so from the moment they start to close the arrow rides on your
       palm instead, and stays where you aimed.
     - a hand folding into a fist looks like a pinch to the camera. oVision tells them apart for every hand (realPinch).
   ===================================================================== */

/* What a hand is doing, from its 21 joints (x, y, z as the model gives them; ax = picture width / height).
   The limits come from the real hand model looking at a posed 3D hand from behind, at many angles. */
export function readHand(lm, ax) {
  const P = lm.map(p => [p.x*ax, p.y, (p.z || 0)*ax]), d = (a, b) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1], P[a][2] - P[b][2]);
  const palm = d(0, 9) || 1e-3;
  const line = (a, b, c) => { const u = P[b].map((v, i) => v - P[a][i]), w = P[c].map((v, i) => v - P[b][i]); return (u[0]*w[0] + u[1]*w[1] + u[2]*w[2])/((Math.hypot(...u)*Math.hypot(...w)) || 1e-6); };
  const reach = (tip, mid) => d(0, tip)/(d(0, mid) || 1e-3);
  const is = line(5, 6, 8), ir = reach(8, 6), ms = line(9, 10, 12), mr = reach(12, 10), rr = reach(16, 14), pr = reach(20, 18), long = d(0, 12)/(d(0, 8) || 1e-3);
  const pinch = d(4, 8)/palm, gap = d(8, 12)/palm, tip = d(5, 8)/palm, flat = (a, b) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]);
  // a folded middle finger is hidden behind the hand, and the model likes to guess it's up: it also has to look about as long as the index
  const I = is > .9 && ir > 1.15, M = ms > .9 && mr > 1.19 && long > .93 && flat(9, 12) > flat(5, 8)*.82, R = rr > 1.2, L = pr > 1.17;
  let pose = 'other';
  if (I && M && R && L) pose = 'open';
  else if (I && M && !(R && L)) pose = 'two';
  else if (I && !M && !R && !L) pose = 'point';
  else if (!I && !M && !R && !L && tip < .62) pose = 'fist';
  // a point clear enough to bring the arrow out
  const sure = pose === 'point' ? is > .95 && ir > 1.18 && rr < 1.03 && pr < 1.08 && pinch > .62 : pose === 'two' && gap < .5 && pinch > .55 && is > .95 && rr < 1.1 && pr < 1.1;
  return { pose, sure, pinch, gap, tip, up: is > .8 && ir > 1.08, palm };
}

/* The pose of a hand for the little pictures: 21 points seen from behind, in palm lengths, wrist at 0,0, y down.
   f: how far each finger folds (0 straight, 1 folded away); t: where the thumb goes. */
const KNUCKLES = [[-.3, -.93], [-.05, -1], [.18, -.92], [.38, -.78]], LONG = [.95, 1.05, .97, .76], SPREAD = [-.16, -.02, .12, .28];
export function drawnHand(f, thumb) {
  const J = Array(21); J[0] = [0, 0];
  KNUCKLES.forEach(([x, y], i) => { const b = 5 + i*4, k = f[i], a = SPREAD[i]*(1 - k*.6), L = LONG[i]; J[b] = [x, y];
    // folding turns the finger away from you, so it gets shorter on the picture and then comes back down over the palm
    let px = x, py = y, turn = 0; [.48, .29, .23].forEach((part, j) => { turn += k*[1.25, 1.55, .9][j]; const h = Math.cos(turn)*part*L; px += Math.sin(a)*h; py -= Math.cos(a)*h; J[b + 1 + j] = [px, py]; }); });
  const T = typeof thumb === 'string' ? { out: [-.98, -.86], in: [-.2, -.72], index: [J[8][0] - .02, J[8][1] + .05] }[thumb] : thumb, C = [-.3, -.22], d = Math.hypot(T[0] - C[0], T[1] - C[1]), bend = Math.sqrt(Math.max(0, .62*.62 - d*d/4))*.55;
  const nx = (T[1] - C[1])/(d || 1), ny = -(T[0] - C[0])/(d || 1), on = k => [C[0] + (T[0] - C[0])*k + nx*bend*Math.sin(k*Math.PI), C[1] + (T[1] - C[1])*k + ny*bend*Math.sin(k*Math.PI)];
  J[1] = C; J[2] = on(.4); J[3] = on(.74); J[4] = T; return J;
}
const LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20]];
const FOLD = .98, SHOW = { rest: [[.28, .32, .36, .4], 'out'], point: [[.02, FOLD, FOLD, FOLD], 'in'], pinch: [[.5, FOLD, FOLD, FOLD], 'index'], two: [[.02, .03, FOLD, FOLD], [-.12, -.62]] };
// what each picture acts out: [ms, pose, x, y] steps, over and over
const ACTS = {
  point: [[500, 'point', -.35, .1], [250, 'point', -.35, .1], [800, 'point', .4, -.12], [350, 'point', .4, -.12], [700, 'point', -.35, .1]],
  click: [[600, 'point', 0, 0], [170, 'pinch', 0, 0], [160, 'pinch', 0, 0], [170, 'point', 0, 0], [700, 'point', 0, 0]],
  double: [[600, 'point', 0, 0], [130, 'pinch', 0, 0], [80, 'pinch', 0, 0], [130, 'point', 0, 0], [70, 'point', 0, 0], [130, 'pinch', 0, 0], [80, 'pinch', 0, 0], [130, 'point', 0, 0], [800, 'point', 0, 0]],
  drag: [[500, 'point', -.4, .08], [170, 'pinch', -.4, .08], [200, 'pinch', -.4, .08], [850, 'pinch', .4, -.08], [200, 'pinch', .4, -.08], [170, 'point', .4, -.08], [500, 'point', .4, -.08], [600, 'point', -.4, .08]],
  scroll: [[450, 'point', 0, .2], [170, 'two', 0, .2], [150, 'two', 0, .2], [420, 'two', 0, -.3], [250, 'two', 0, -.3], [170, 'point', 0, -.3], [500, 'point', 0, .2]],
  right: [[650, 'point', 0, 0], [150, 'two', 0, 0], [190, 'two', 0, 0], [150, 'point', 0, 0], [900, 'point', 0, 0]],
};

export function makeAir(o) {
  const { $, $$, k, WCTL, clamp, D2R, eyes, bind, bindHTML, onFlag, toast, qRot } = o, E0 = eyes[0], S = o.S;
  const now = () => performance.now(), lerp = (a, b, t) => a + (b - a)*t;

  // G.st: the hand the arrow belongs to (oVision's own record of it, so it survives the two hands swapping places)
  const G = { on: false, st: null, src: null, x: 0, y: 0, dx: 0, dy: 0, vx: 0, vy: 0, at: 0, seen: 0, since: 0, used: false, phase: 'free', off: [0, 0], from: 0, p0: null, m0: null, hist: [],
    two: null, glide: null, gone: 0, last: null, rung: 0 };

  /* ---------- the arrow ---------- */
  const SVG = '<svg viewBox="0 0 30 36"><path d="M3 2v24.5l6.2-5.6 4.2 10.2 5-2.1-4.2-9.9h8.6z" fill="#fff" stroke="#131420" stroke-width="2.2" stroke-linejoin="round"/></svg><i></i><b><svg viewBox="0 0 24 40" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l7-8 7 8M5 28l7 8 7-8"/></svg></b>';
  for (const e of eyes) { const a = document.createElement('div'); a.className = 'aptr'; a.innerHTML = SVG; e.vptr.after(a); e.aptr = a; }
  function paintArrow() {
    const sig = !G.on ? '' : 'on' + (G.used ? '' : ' soft') + (G.two && G.two.go ? ' roll' : '') + (G.held ? ' dn' : '');
    for (const e of eyes) { if (e.asig !== sig) { e.asig = sig; e.aptr.className = 'aptr ' + sig; } if (G.on && e.on) e.aptr.style.transform = `translate(${(G.dx + o.retDX(e) - o.retDX(E0)).toFixed(1)}px,${G.dy.toFixed(1)}px)`; }
  }
  function ring(x, y) { for (const e of eyes) { const i = $('i', e.aptr); i.classList.remove('go'); void i.offsetWidth; i.classList.add('go'); } G.rung = now(); }

  // where a joint is on screen (the arrow floats at the windows' distance, so each eye sees it a little to one side of the finger). More reach moves the arrow further than your hand, so your arm can stay lower.
  function spot(p) { let [x, y] = o.toEye(E0, p); x += o.retDX(E0); const g = S.airReach || 1; if (g <= 1.01) return [x, y]; const w = E0.w, h = E0.h, mid = h*(.5 + Math.min(.3, .42*(g - 1))); return [w/2 + (x - w/2)*g, h/2 + (y - mid)*g]; }
  const palmOf = lm => spot([0, 5, 9, 13, 17].reduce((a, j) => ({ x: a.x + lm[j].x/5, y: a.y + lm[j].y/5 }), { x: 0, y: 0 }));
  const allowed = () => S.air !== false && o.free();
  function start(st, src, pt) {
    Object.assign(G, { on: true, st, src, x: pt[0], y: pt[1], dx: pt[0], dy: pt[1], vx: 0, vy: 0, since: now(), used: false, phase: 'free', hist: [], two: null, glide: null, gone: 0, held: false });
    if (!S.airSeen && o.settled()) { S.airSeen = true; o.save(); if (!o.teaching()) toast('That’s your arrow. Pinch to click. Open Air Fingers on Home for the rest.', 5200); }
  }
  function stop() { if (!G.on) return; G.on = false; G.st = null; if (G.src) G.src.air = false; G.src = null; G.two = null; G.held = false; paintArrow(); }

  /* ---------- every answer from the hand model ----------
     list: oVision's hands (joints, pinch, size), srcs: what can press, states: its record per hand, t: when the picture was taken */
  function hands(list, srcs, states, t, ax) {
    for (const s of srcs) s.air = false;
    if (!allowed()) { if (!(G.held && o.busy())) stop(); for (const st of states) if (st) st.airN = 0; if (!G.on) return; }
    const reads = list.map(h => h.air = readHand(h.lm, ax));
    if (!G.on) {
      for (let i = 0; i < list.length && !G.on; i++) { const st = states[i], r = reads[i];
        if (srcs[i].far || !r.sure || srcs[i].was || srcs[i].pinching || o.busy()) { st.airN = Math.max(0, (st.airN || 0) - 2); if (!st.airN) st.airT = 0; continue; }
        if (!st.airT) st.airT = t; st.airN = (st.airN || 0) + 1;
        if (st.airN >= 4 && t - st.airT >= 230) { st.airN = 0; st.airT = 0; st.aT = null; for (const q of ['aTx', 'aTy', 'aKx', 'aKy']) delete st[q]; start(st, srcs[i], spot(list[i].lm[8])); } }
      if (!G.on) return;
    }
    let i = states.indexOf(G.st);
    if (i < 0 && G.hist.length && now() - G.seen < 450) {               // the camera missed the hand for a moment: the one that turns up in the same place is the same hand
      const k0 = G.hist[G.hist.length - 1].k, near = list.map((h, j) => [Math.hypot(...palmOf(h.lm).map((v, a) => v - k0[a])), j]).filter(([d, j]) => d < E0.h*.3 && !srcs[j].far).sort((a, b) => a[0] - b[0])[0];
      if (near) { i = near[1]; G.st = states[i]; if (G.phase === 'held') { if (srcs[i].pinching) { const h = list[i]; G.p0 = [G.x, G.y]; G.m0 = spot({ x: (h.lm[4].x + h.lm[8].x)/2, y: (h.lm[4].y + h.lm[8].y)/2 }); G.moved = [0, 0]; } else { G.phase = 'open'; G.from = t; G.moved = null; } } }
    }
    if (i < 0 || !list[i]) { if (now() - G.seen > 450) stop(); return; }
    const h = list[i], r = reads[i], s = srcs[i], st = G.st, eu = (key, v) => o.euro(st, key, v, t); G.seen = now(); G.src = s; s.air = true;
    const T0 = spot(h.lm[8]), K0 = palmOf(h.lm), M0 = spot({ x: (h.lm[4].x + h.lm[8].x)/2, y: (h.lm[4].y + h.lm[8].y)/2 });
    const T = [eu('aTx', T0[0]), eu('aTy', T0[1])], K = [eu('aKx', K0[0]), eu('aKy', K0[1])], closeAt = S.pinchOn*1.5;

    const ago = ms => { let b = G.hist[0]; for (const q of G.hist) if (q.t <= t - ms) b = q; return b; };
    const ride = ms => { const b = ago(ms) || { x: G.x, y: G.y, k: K }; G.off = [b.x - b.k[0], b.y - b.k[1]]; };       // from here the arrow rides on the palm
    let x = G.x, y = G.y;

    /* two fingers: scroll, or a right click when they only go up and down */
    const isTwo = r.pose === 'two' && !s.pinching, C = spot({ x: (h.lm[8].x + h.lm[12].x)/2, y: (h.lm[8].y + h.lm[12].y)/2 });
    if (isTwo && G.phase !== 'held') {
      if (!G.two) { G.two = { t0: t, n: 0, y0: 0, ly: 0, lx: 0, go: false, v: 0, miss: 0, far: 0 }; G.glide = null; const b = ago(140); if (b) { x = b.x; y = b.y; } ride(140); }
      const w = G.two; w.n++; w.miss = 0; const cy = eu('aCy', C[1]), cx = eu('aCx', C[0]);
      if (w.n === 1) { w.y0 = w.ly = cy; w.x0 = w.lx = cx; w.t = t; }
      else { w.far = Math.max(w.far, Math.hypot(cx - w.x0, cy - w.y0)); if (!w.go && w.n >= 3 && w.far > E0.h*.035) { w.go = true; w.ly = cy; w.lx = cx; w.x = x; w.y = y; }
        if (w.go) { const dy = cy - w.ly, dx = cx - w.lx, dt = Math.max(1, t - w.t); if (o.wheel([w.x, w.y], -dx*GAIN, -dy*GAIN)) w.did = true; w.v += (-dy*GAIN/dt - w.v)*.5; } w.ly = cy; w.lx = cx; w.t = t; }
      G.phase = 'two'; G.used = G.used || w.go;
    } else if (G.two) {
      const w = G.two; if (++w.miss >= 3 || (r.sure && w.miss >= 2) || s.pinching) {
        const quick = w.t - w.t0; G.two = null; for (const q of ['aCx', 'aCy']) delete st[q];
        if (w.go) { if (w.did && Math.abs(w.v) > .25 && t - w.t < 140) G.glide = { p: [w.x, w.y], v: clamp(w.v, -3.2, 3.2) }; }
        else if (w.n >= 3 && quick > 90 && quick < 750 && w.far < E0.h*.035 && r.pose === 'point' && !s.pinching) { ring(); o.right([G.x, G.y]); }
        G.phase = 'open'; G.from = t; ride(0);
      }
    }

    if (G.phase !== 'two') {
      if (s.pinching) {
        if (G.phase !== 'held') {                                                       // the press itself, where you were aiming before your fingers moved
          if (G.phase === 'free') { ride(110); x = K[0] + G.off[0]; y = K[1] + G.off[1]; }
          if (G.last && t - G.last.t < 520 && Math.hypot(x - G.last.x, y - G.last.y) < E0.h*.07) { x = G.last.x; y = G.last.y; }      // the second half of a double click lands on the first
          G.phase = 'held'; G.p0 = [x, y]; G.m0 = M0.slice(); for (const q of ['aMx', 'aMy']) delete st[q]; eu('aMx', M0[0]); eu('aMy', M0[1]); G.last = { t, x, y }; G.glide = null; ring();
        } else if (t - G.last.t < 110) { G.m0 = M0.slice(); for (const q of ['aMx', 'aMy']) delete st[q]; eu('aMx', M0[0]); eu('aMy', M0[1]);      // the fingers are still settling together
        } else { const mx = eu('aMx', M0[0]) - G.m0[0], my = eu('aMy', M0[1]) - G.m0[1], far = Math.hypot(mx, my), dead = E0.h*.012;         // a click has a little stillness in it, a drag follows your hand
          const letting = (st.rv > .0014 && r.pinch > S.pinchOn*.45) || r.pinch > S.pinchOn;                                       // fingers coming apart pull the hand about: hold still for the let go
          if (!letting && (G.moved || far > dead*2)) { G.moved = G.moved || [mx, my]; const q = Math.max(0, 1 - far/(dead*12)); x = G.p0[0] + mx - G.moved[0]*q; y = G.p0[1] + my - G.moved[1]*q; } }
      } else {
        if (G.phase === 'held') { G.phase = 'open'; G.from = t; G.off = [G.x - K[0], G.y - K[1]]; G.moved = null; }
        const closing = (st.rv < -.0022 && r.pinch < 1) || r.pinch < closeAt;
        if (G.phase === 'free' && closing) { G.phase = 'close'; ride(70); }
        else if (G.phase === 'close' && !closing) { G.phase = 'open'; G.from = t - 160; }
        else if (G.phase === 'open' && closing && t - G.from < 160) G.from = t;
        else if (G.phase === 'open' && closing && t - G.from > 420) { G.phase = 'close'; ride(70); }
        const R = [K[0] + G.off[0], K[1] + G.off[1]];
        if (G.phase === 'free') { x = T[0]; y = T[1]; } else if (G.phase === 'close') { x = R[0]; y = R[1]; }
        else { const q = clamp((t - G.from - 160)/260, 0, 1), e = q*q*(3 - 2*q); x = lerp(R[0], T[0], e); y = lerp(R[1], T[1], e); if (q >= 1) G.phase = 'free'; }       // then back to the fingertip, gently
      }
    }
    G.held = s.pinching;
    const dt = t - G.at; if (dt > 0 && dt < 8) { /* two answers on top of each other say nothing about speed */ } else if (dt > 0 && dt < 200 && G.phase === 'free') { G.vx += ((x - G.x)/dt - G.vx)*.6; G.vy += ((y - G.y)/dt - G.vy)*.6; } else { G.vx = 0; G.vy = 0; }
    G.at = t; G.x = clamp(x, -E0.w*.1, E0.w*1.1); G.y = clamp(y, -E0.h*.1, E0.h*1.1);
    G.hist.push({ t, x: G.x, y: G.y, k: K }); while (G.hist.length > 2 && t - G.hist[0].t > 420) G.hist.shift();

    // put away: an open hand, a fist, or fingers that haven't pointed for a while
    const done = s.pinching || G.two || r.pose === 'point' || r.pose === 'two' ? 0 : r.pose === 'open' ? 320 : r.pose === 'fist' ? 420 : r.up ? 2600 : 900;
    if (!done) G.gone = 0; else if (!G.gone) G.gone = t; else if (t - G.gone > done) return stop();

    // everything that asks where this hand is gets the arrow. Your other hand's pinch clicks there too, like a mouse button.
    for (const q of srcs) if (!q.far) { q.x = G.x; q.y = G.y; q.air = true; }
  }

  // the arrow is drawn between answers too, a touch ahead while it moves
  function frame(dt) {
    if (G.on && now() - G.seen > 1600) stop();                       // the hand model went quiet
    if (G.glide) { const g = G.glide; g.v *= Math.exp(-dt*3); if (Math.abs(g.v) < .03 || !o.wheel(g.p, 0, g.v*dt*1000)) G.glide = null; }
    if (G.on) { const a = G.phase === 'free' ? Math.min(70, Math.max(0, now() - G.at)) : 0, q = 1 - Math.exp(-dt*(G.phase === 'free' ? 34 : 60)), most = E0.h*.045, l = Math.hypot(G.vx*a, G.vy*a), m = l > most ? most/l : 1; G.dx += (G.x + G.vx*a*m - G.dx)*q; G.dy += (G.y + G.vy*a*m - G.dy)*q; }
    paintArrow(); menuFrame(); LEARN.frame(dt);
  }
  const GAIN = 2.6;

  /* ---------- presses oVision hands over first ---------- */
  const TAP = { key: '', t: 0, x: 0, y: 0 };
  function down(src, el, pt) {                              // true: dealt with
    if (M.open) { const mine = el && el.closest('[data-win="amenu"]'); if (!mine) { closeMenu(); return true; } }
    if (el && el.dataset.airpull != null) return LEARN.pull(src, el);
    return false;
  }
  // after a press ends: was it the second of two quick ones on the same thing?
  function lifted(src, a) {
    if (!src.air) return; const key = a.key || '', t = now(), quick = t - a.t < 520 && a.moved < E0.h*.05;
    if (quick && key && key === TAP.key && t - TAP.t < 800) { TAP.key = ''; o.dbl(a.el, [src.x, src.y]); } else { TAP.key = quick ? key : ''; TAP.t = t; }
  }

  /* ---------- the right click menu ---------- */
  const M = { open: false, items: [], t: 0, far: 0 };
  const menuHTML = () => '<div class="amenu"><div data-b="amenu"></div></div>';
  function menu(pt, items) {
    M.items = items; M.open = true; M.t = now(); M.far = 0;
    bindHTML('amenu', items.map(([id, label, kind], i) => id === '-' ? '<hr>' : id === '#' ? `<em>${label}</em>` : `<div class="ami hit ${kind || ''}" ${k('ami:' + i, `data-act="air:m:${i}"`)}>${label}</div>`).join(''));
    const w = o.WIN.amenu, d = qRot(o.head.q, [(pt[0] - E0.w/2)/E0.persp, -(pt[1] - E0.h/2)/E0.persp, -1]), n = Math.hypot(...d), el = w.els[0], r = w.dist, hw = Math.atan((el.offsetWidth || 280)*w.s/2/r), hh = Math.atan((el.offsetHeight || 240)*w.s/2/r);
    w.o = o.head.pos.slice(); w.yaw = Math.atan2(-d[0], -d[2]) - hw - .6*D2R; w.pitch = clamp(Math.asin(d[1]/n) - hh - .2*D2R, -60*D2R, 60*D2R);
    // keep it in view: a menu by the bottom or right edge opens the other way, like any other
    const up = Math.atan(E0.h/2/E0.persp), side = Math.atan(E0.w/2/E0.persp); if (o.head.pitch - w.pitch + hh > up*.94) w.pitch = Math.min(w.pitch + 2*hh, o.head.pitch + up*.94 - hh); let dy = o.head.yaw - w.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); if (dy + hw > side*.96) w.yaw += 2*hw + 1.2*D2R;
    w.open = true; o.pop();
  }
  function closeMenu() { if (!M.open) return; M.open = false; o.WIN.amenu.open = false; }
  function menuFrame() { if (!M.open) return; if (!o.free() || o.angleTo(o.WIN.amenu) > 40*D2R || now() - M.t > 20000) closeMenu(); }

  /* ---------- learning it: the Air Fingers window ---------- */
  const LEARN = (() => {
    const STEPS = [
      { id: 'point', h: 'Point', p: 'Hold up one finger where the camera can see it, and fold the others. Touch the three lights with your arrow.' },
      { id: 'click', h: 'Click', p: 'Keep pointing at the button, then tap your thumb and finger together.' },
      { id: 'double', h: 'Double click', p: 'Two quick pinches on the parcel. On the bar under a window, this makes it big, and small again.' },
      { id: 'drag', h: 'Drag', p: 'Pinch the parcel, keep your fingers together, and drop it in the tray.' },
      { id: 'scroll', h: 'Scroll', p: 'Hold up two fingers and slide them up. Fold them to bring your hand back. There’s something at the bottom of the list.' },
      { id: 'right', h: 'Right click', p: 'Point at the parcel, then lift a second finger and drop it again. Pick something from the menu.' }];
    const L = { step: -1, done: false, lit: [0, 0, 0], n: 0, pull: null, note: 0, okT: 0, t: 0, wait: 0 };
    const win = () => o.WIN.air, B = (id, l, c = '') => `<div class="btnp hit ${c}" ${k('air:' + id, `data-act="air:${id}"`)}>${l}</div>`;
    const html = () => `<div class="win airw"><div data-b="airbody"></div></div>${WCTL('air')}`;
    const CARD = [['point', 'One finger', 'moves the arrow'], ['click', 'Pinch', 'click'], ['double', 'Pinch twice', 'double click'], ['drag', 'Pinch and move', 'drag'], ['scroll', 'Slide two fingers', 'scroll'], ['right', 'Lift a second finger', 'right click']];
    const ROWS = ['Tape', 'String', 'Stamps', 'Labels', 'Scissors', 'Bubble wrap', 'A smaller box', 'A box for that box', 'Marker', 'Twine', 'Receipt', 'Return address', 'Somebody else’s mail'];
    const PARCEL = '<svg viewBox="0 0 64 56"><path d="M4 14L32 4l28 10v28L32 52 4 42z" fill="#c9925a"/><path d="M4 14l28 10 28-10L32 4z" fill="#e2b27a"/><path d="M32 24v28" stroke="#8a5d33" stroke-width="2"/><path d="M17 9l28 10v9l-6-2v-5L11 11z" fill="#fff" opacity=".85"/></svg>';
    function task(id) {
      if (id === 'point') return `<div class="airfield">${L.lit.map((v, i) => `<div class="airlight hit ${v >= 1 ? 'lit' : ''}" style="left:${[16, 74, 46][i]}%;top:${[58, 40, 6][i]}%" ${k('air:l' + i)}></div>`).join('')}</div>`;
      if (id === 'click') return `<div class="airfield mid">${B('hit', L.n ? 'Once more' : 'Press me', 'pri airbig')}</div>`;
      if (id === 'double') return `<div class="airfield mid"><div class="airbox hit" ${k('air:box')} data-dbl="air:opened">${PARCEL}</div></div>`;
      if (id === 'drag') return `<div class="airfield"><div class="airtray" data-airtray>Drop it here</div><div class="airbox pullme hit" ${k('air:pull')} data-airpull>${PARCEL}</div></div>`;
      if (id === 'scroll') return `<div class="airlist"><div class="scroller" ${k('air:list', 'data-scroll')}><div class="inner">${ROWS.map(r => `<div class="airrow">${r}</div>`).join('')}<div class="airrow gold hit" ${k('air:gold', 'data-act="air:gold"')}>The packing tape. Click it.</div></div></div></div>`;
      return `<div class="airfield mid"><div class="airbox hit" ${k('air:rbox')} data-rc="air">${PARCEL}</div></div>`;
    }
    function render() {
      const s = STEPS[L.step]; let h;
      if (L.done) h = `<h2>That’s a whole mouse</h2><div class="sub">It works in every window, and on your Mac’s screen too. Fold your finger or relax your hand, and you’re back to looking and pinching.</div>${cards()}<div class="airfoot">${B('again', 'Practice again')}<span class="sp"></span>${B('close', 'Done', 'pri')}</div>`;
      else if (!s) h = `<h2>Air Fingers</h2><div class="sub">Point one finger and you’re holding a mouse. It works in every window. Looking and pinching still works the way it did.</div>${cards()}<div class="airfoot">${o.toggle('air', 'Use Air Fingers')}<span class="sp"></span>${B('start', 'Practice', 'pri')}</div>`;
      else h = `<div class="airstep"><canvas data-airact="${s.id}" width="264" height="264"></canvas><div class="airtext"><div class="lbl">${L.step + 1} OF ${STEPS.length}</div><h2>${s.h}</h2><p>${s.p}</p><div class="airnote" data-b="airnote"></div></div></div>${task(s.id)}<div class="airfoot"><div class="airdots">${STEPS.map((_, i) => `<i class="${i < L.step ? 'was' : i === L.step ? 'is' : ''}"></i>`).join('')}</div><span class="sp"></span>${B('skip', 'Skip this one')}</div>`;
      bindHTML('airbody', h); const w = win(); w.box = null; w.wsize = null; w.layers = []; L.sig = ''; o.sync(); paint(true);
    }
    const cards = () => `<div class="aircards">${CARD.map(([id, a, b]) => `<div class="aircard"><canvas data-airact="${id}" width="150" height="150"></canvas><b>${a}</b><small>${b}</small></div>`).join('')}</div>`;
    /* the little hands */
    function pose(id, t) {
      const A = ACTS[id], all = A.reduce((n, s) => n + s[0], 0); t %= all; let p = A[A.length - 1]; for (const s of A) { if (t < s[0]) { const q = t/s[0], e = q*q*(3 - 2*q), a = SHOW[p[1]], b = SHOW[s[1]], f = a[0].map((v, i) => lerp(v, b[0][i], e)), ta = drawnHand(f, a[1])[4], tb = drawnHand(f, b[1])[4];
        return { J: drawnHand(f, [lerp(ta[0], tb[0], e), lerp(ta[1], tb[1], e)]), x: lerp(p[2], s[2], e), y: lerp(p[3], s[3], e), dn: s[1] === 'pinch' && p[1] === 'pinch', two: s[1] === 'two' && p[1] === 'two', tip: a === b ? null : 0 }; } t -= s[0]; p = s; }
    }
    const still = drawnHand(SHOW.point[0], SHOW.point[1])[8];
    function sketch(c, id, t) {
      const g = c.getContext('2d'), n = c.width, u = n*.3, a = pose(id, t); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, n); g.translate(n*.54 + a.x*n*.42, n*.86 + a.y*n*.42);
      const at = p => [p[0]*u, p[1]*u]; g.lineCap = g.lineJoin = 'round';
      g.fillStyle = 'rgba(255,255,255,.1)'; g.beginPath(); [0, 1, 5, 9, 13, 17].forEach((j, i) => g[i ? 'lineTo' : 'moveTo'](...at(a.J[j]))); g.closePath(); g.fill();
      for (const [w, col] of [[n*.05, 'rgba(255,255,255,.16)'], [n*.017, 'rgba(255,255,255,.95)']]) { g.lineWidth = w; g.strokeStyle = col; g.beginPath(); for (const [i, j] of LINKS) { g.moveTo(...at(a.J[i])); g.lineTo(...at(a.J[j])); } g.stroke(); }
      g.fillStyle = '#2ee9a5'; for (const j of a.two ? [8, 12] : a.dn ? [4, 8] : [8]) { g.beginPath(); g.arc(...at(a.J[j]), n*.028, 0, 7); g.fill(); }
      const [x, y] = at(still); g.translate(x, y); if (a.dn) { g.strokeStyle = '#2ee9a5'; g.lineWidth = n*.014; g.beginPath(); g.arc(0, 0, n*.075, 0, 7); g.stroke(); }
      const z = n*.0052; g.scale(z, z); g.beginPath(); if (a.two && id === 'scroll') { g.strokeStyle = '#fff'; g.lineWidth = 3; g.moveTo(14, 8); g.lineTo(20, 1); g.lineTo(26, 8); g.moveTo(14, 20); g.lineTo(20, 27); g.lineTo(26, 20); g.stroke(); }
      else { g.moveTo(0, 0); for (const q of [[0, 24.5], [6.2, 18.9], [10.4, 29.1], [15.4, 27], [11.2, 17.1], [19.8, 17.1]]) g.lineTo(...q); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#131420'; g.lineWidth = 2; g.stroke(); }
    }
    function paint(force) { const w = win(); if (!w || !w.open || (!force && now() - L.t < 32)) return; L.t = now(); for (const [i, el] of w.els.entries()) if (eyes[i].on) for (const c of $$('[data-airact]', el)) sketch(c, c.dataset.airact, now() - (L.t0 || 0)); }
    const good = () => { if (L.okT) return; L.okT = now(); o.chime(); bind('airnote', 'That’s it!'); onFlag('airok', true); };
    const mouse = () => G.on;                                          // practice counts only with the arrow
    function next() { L.okT = 0; L.n = 0; L.lit = [0, 0, 0]; L.pull = null; L.t0 = now(); L.wait = now(); L.step++; if (L.step >= STEPS.length) { L.step = -1; L.done = true; } render(); }
    function frame(dt) {
      const w = win(); if (!w || !w.open || w.min) return; paint(); if (L.step < 0) return;
      if (L.okT) { if (now() - L.okT > 900 && !o.busy() && !M.open) next(); return; }
      const id = STEPS[L.step].id, a = o.aim();
      if (id === 'point' && mouse()) { const m = /^air:l(\d)$/.exec((a.el && a.el.dataset.k) || ''); if (m) { const i = +m[1]; if (L.lit[i] < 1 && (L.lit[i] += dt*5) >= 1) { o.click(); o.cls('air:l' + i, 'lit', true); if (L.lit.every(v => v >= 1)) good(); } } }
      if (id === 'scroll') { const sc = $('[data-scroll]', w.els[0]); if (sc) { const inner = sc.firstElementChild, max = inner.scrollHeight - sc.clientHeight; if (max > 0 && +(sc.dataset.st || 0) > max*.93 && !L.n) { L.n = 1; o.click(); } } }
      const tip = !o.hands().length ? (o.failed() ? 'Hand tracking isn’t running, so there’s no arrow.' : 'Hold your hand up in front of the camera.') : !mouse() ? 'Straighten one finger and fold the others until the arrow shows up.' : ''; bind('airnote', tip);
    }
    function pull(src, el) {
      const r = el.getBoundingClientRect(); L.pull = { src, sx: src.x, sy: src.y, z: (el.offsetWidth || 96)/(r.width || 96), x: L.at ? L.at[0] : 0, y: L.at ? L.at[1] : 0 }; o.own('airpull'); o.cls('air:pull', 'up', true); return true;
    }
    function dragTo(x, y) { L.at = [x, y]; for (const el of $$('[data-airpull]')) el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`; }
    function move(src) { const p = L.pull; if (p) dragTo(p.x + (src.x - p.sx)*p.z, p.y + (src.y - p.sy)*p.z); }
    function drop() { const p = L.pull; L.pull = null; if (!p) return; o.cls('air:pull', 'up', false); const w = win().els[0], a = $('[data-airpull]', w), b = $('[data-airtray]', w); if (!a || !b) return; const A = a.getBoundingClientRect(), Bx = b.getBoundingClientRect(), cx = A.left + A.width/2, cy = A.top + A.height/2;
      if (cx > Bx.left && cx < Bx.right && cy > Bx.top && cy < Bx.bottom) { L.at = null; $$('[data-airtray]').forEach(e => { e.classList.add('full'); e.textContent = 'Delivered'; }); $$('[data-airpull]').forEach(e => e.classList.add('gone')); good(); } else { dragTo(0, 0); L.at = null; bind('airnote', 'So close. Let go when it’s over the tray.'); } }
    function act(v) {
      if (v === 'start' || v === 'again') { L.done = false; L.step = -1; L.at = null; return next(); }
      if (v === 'skip') return next();
      if (v === 'close') { o.closeWin('air'); return; }
      if (v === 'hit') { if (L.okT) return; if (++L.n > 1) good(); else bindHTML('airnote', 'Good. Once more.'), $$('[data-k="air:hit"]').forEach(e => { e.textContent = 'Once more'; }); return; }
      if (v === 'opened') { if (STEPS[L.step] && STEPS[L.step].id === 'double') { o.cls('air:box', 'open', true); good(); } return; }
      if (v === 'gold') return good();
      if (v === 'picked') { if (STEPS[L.step] && STEPS[L.step].id === 'right') good(); }
    }
    const menuFor = () => [['#', 'Parcel'], ['learn:Shake it', 'Shake it'], ['learn:Weigh it', 'Weigh it'], ['learn:Return to sender', 'Return to sender']];
    function opened() { L.step = -1; L.done = false; L.okT = 0; L.t0 = now(); render(); }
    return { html, frame, act, opened, pull, move, drop, menuFor, render, STEPS, L, sketch, pose };
  })();

  function act(v) {
    if (v.startsWith('m:')) { const it = M.items[+v.slice(2)]; closeMenu(); if (!it) return; if (it[0].startsWith('learn:')) { toast(it[0].slice(6) === 'Shake it' ? 'It rattles. Fragile, then.' : it[0].slice(6) === 'Weigh it' ? 'Heavier than it looks' : 'The sender would rather not'); LEARN.act('picked'); return; } return o.menuPick(it[0]); }
    LEARN.act(v);
  }
  return { hands, frame, down, lifted, menu, closeMenu, menuHTML, act, html: LEARN.html, opened: LEARN.opened, pullMove: LEARN.move, pullUp: LEARN.drop, learnMenu: LEARN.menuFor, G, M, LEARN, stop, get on() { return G.on; }, px: () => [G.x, G.y] };
}
