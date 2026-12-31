/* oVision UnPro: the floor tag, which people know as the landing pad. Lay the printed page (AprilTag 20: floor-tag.pdf) on the floor or a table, or the small one (AprilTag 26, beside the answer cards) on a table, open a
   game that stands in the room, and it stands on the tag, at the floor's real height.

   Your head's turning comes from the phone, as always. The tag adds what the phone can't feel: where your head is. While the
   camera sees it, every look says how far away and which way the tag is, so head.pos follows as you walk, lean or crouch and
   the game stays on the paper. Out of sight, the last place is kept. Windows keep hanging around you the way they always do:
   they're carried along with your head. With no tag in view, nothing here changes anything.

   The camera picture is only read, by the same reader as the story cards (tag-worker.js), beside the page. */
import { PADS, isPad, lieFlat } from './cards.js';       // the pads' numbers, and how wide the black square of each is, metres
// The games are made for a floor, a good step away. A table is much nearer, so on the small pad everything is this much smaller. It's done by counting your
// distances that much longer: half as far away and half the size looks just the same, so no game has to know
const SMALL = { 26: 2.5 };
const NECK = [0, .05, -.12];                             // from where your head turns to the camera: turning your head swings the camera a little
const MOST = 5, FARS = [1.6, 2, 2.4, 3, 3.8];

export function makeFloor(D) {
  const { S, D2R, clamp, qRot, qMul, qConj, eyes } = D, E0 = eyes[0], now = () => performance.now(), head = () => D.head;
  const add = (a, b, k = 1) => [a[0] + b[0]*k, a[1] + b[1]*k, a[2] + b[2]*k], dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2], len = a => Math.hypot(a[0], a[1], a[2]), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const F = { game: null, spot: null, tag: null, off: false, seenT: 0, looks: 0, ms: 0, next: 0, cost: 0, near: 1, tilt: [0, 0, 0], tiltN: 0, told: false, back: null, id: 0, want: 0 };      // id: the pad it stands on, want: the one it was chosen on, when there are two
  const small = () => SMALL[F.id] || 1, wide = () => (PADS[F.id] || .1905)*small();
  let w = null, ready = false, fail = false, busy = false, shot = null, since = 0, step = 0, miss = 0;
  let N = [0, 0, 0], V = [0, 0, 0], at = 0, X = [0, 0, 0], soft = 0, odd = 0, first = [], ease = null, qC = [0, 0, 0, 1];      // N, V: where the neck is and how fast it moves; X: the same, as drawn
  const camOn = () => S.env === 'reality' && D.hasCam();
  const qOf = q => qMul(q, qC);                          // the head's turn as the camera sees it: a camera that isn't mounted quite level would lay the map at a slant

  /* ---------- reading ---------- */
  function start() {
    if (w || fail) return; if (!M.listen && D.toRoom) { M.listen = true; addEventListener('devicemotion', felt); }
    try { const me = w = new Worker('tag-worker.js'); me.onerror = e => { e.preventDefault && e.preventDefault(); console.warn('floor tag', e.message); fail = true; busy = false; };
      me.onmessage = ({ data: m }) => { if (w !== me) return; if (m.type === 'ready') ready = true; else if (m.type === 'fail') { console.warn('floor tag', m.error); fail = true; } else if (m.type === 'tags') { const t = now(), f = shot; busy = false; F.looks++; F.ms = F.looks > 1 ? F.ms*.8 + m.ms*.2 : m.ms; const x = which(m.list, t); miss = x ? 0 : miss + 1; if (x && f && F.game) saw(x, f); F.next = t + pause(m.ms, t); } }; }
    catch (e) { console.warn('floor tag', e); fail = true; }
  }
  // which pad: the one the game stands on, and no other until it leaves that one. Before: the one you chose it on, the one it was about to land on, or else the one nearest to the middle of your view
  function which(list, t) { const L = list.filter(x => isPad(x.id)), one = id => L.filter(x => x.id === id).sort((a, b) => b.sure - a.sure)[0], off = x => Math.hypot(x.t[0], x.t[1])/x.t[2]; if (F.spot) return one(F.id); if (F.want && t - since < 4000) return one(F.want); const x = one(F.want) || t - F.seenT < 1500 && one(F.id) || L.sort((a, b) => off(a) - off(b))[0]; return x; }
  function stop() { if (w) w.terminate(); w = null; ready = busy = false; shot = null; }
  const fresh = t => t - F.seenT < 700;
  // on the tag: about ten looks a second, fewer while everything rests. Searching: now and then, and rarely once it's clear that there's no tag
  function pause(ms, t) { if (fresh(t)) return Math.max(len(V) < .04*small() && F.spot && !ease && spin < .15 ? 130 : 25, ms*1.5); return Math.max(F.spot ? t - F.seenT < 2500 ? 40 : 200 : t - since < 25000 ? 320 : 1100, ms*(F.spot ? t - F.seenT < 2500 ? 1.5 : 4 : 7)); }
  function look() {
    if (!ready || busy || fail || now() < F.next) return; const m = D.viewMap(); if (!m) return; const H = head(); if (H.pitch > 12*D2R && !fresh(now())) return;      // looking up: the floor isn't in the picture
    const f = m.persp/m.sc, q = H.q.slice(), t = now(); let R = null, k = 1;
    if (F.spot && t - F.seenT < 1500 && miss < 2) {                  // it was here a moment ago: a close look at just that part, in full detail
      const v = qRot(qConj(qOf(q)), add(F.tag, H.pos, -1)); if (v[2] < -.1) { const a = toCam(v, m), u = m.vw/2 + f*a[0]/a[2], y = m.vh/2 + f*a[1]/a[2], px = f*wide()/a[2], z = clamp((px*2.4 + 130)*(1 + miss*.5), 240, 900); if (u > -z*.3 && u < m.vw + z*.3 && y > -z*.3 && y < m.vh + z*.3) { const s = Math.min(z, m.vw, m.vh); R = [clamp(u - s/2, 0, m.vw - s), clamp(y - s/2, 0, m.vh - s), s, s]; k = Math.min(1, 420/s); } }
    }
    if (!R) { step++; k = Math.min(1, 960/m.vw); R = [0, 0, m.vw, m.vh]; if (step % 3 === 2 && m.vw > 1000) { const s = Math.min(m.vh*.72, 760); R = [(m.vw - s*1.3)/2, m.vh - s, s*1.3, s].map(Math.round); k = Math.min(1, 1000/(s*1.3)); } }      // the whole picture; every third time the lower middle, sharper
    busy = true; const me = w, W = Math.round(R[2]*k), Hh = Math.round(R[3]*k), t0 = now(); shot = { q, t, at: H.qT || t, m };
    createImageBitmap(E0.video, R[0], R[1], R[2], R[3], { resizeWidth: W, resizeHeight: Hh, resizeQuality: k < .9 ? 'low' : 'pixelated' }).then(b => { if (w !== me) return b.close(); me.postMessage({ type: 'look', bmp: b, f: f*k, cx: (m.vw/2 - R[0])*k, cy: (m.vh/2 - R[1])*k }, [b]); }).catch(() => { busy = false; F.next = now() + 500; });
    F.cost = F.cost*.9 + (now() - t0)*.1;
  }
  // Settings can shift, turn or mirror the camera picture in your view. These go from the camera's own axes (x right, y down, z ahead) to your view's (x right, y up, z back), and the other way
  function toView(t, m) { const c = Math.cos(S.camRoll*D2R || 0), s = Math.sin(S.camRoll*D2R || 0), x = (m.mir ? -t[0] : t[0])/t[2], y = t[1]/t[2], r = [c*x - s*y + (S.camDX || 0)*m.e.w/m.persp, s*x + c*y + (S.camDY || 0)*m.e.h/m.persp, 1], l = len(t)/len(r); return [r[0]*l, -r[1]*l, -l]; }
  function toCam(v, m) { const c = Math.cos(S.camRoll*D2R || 0), s = Math.sin(S.camRoll*D2R || 0), x = v[0]/-v[2] - (S.camDX || 0)*m.e.w/m.persp, y = -v[1]/-v[2] - (S.camDY || 0)*m.e.h/m.persp, r = [c*x + s*y, -s*x + c*y, 1], l = len(v)/len(r); return [(m.mir ? -1 : 1)*r[0]*l, r[1]*l, l]; }
  const turnView = (d, m) => { const c = Math.cos(S.camRoll*D2R || 0), s = Math.sin(S.camRoll*D2R || 0), x = m.mir ? -d[0] : d[0]; return [c*x - s*d[1], -(s*x + c*d[1]), -d[2]]; };

  /* ---------- the phone's own feeling for being pushed ----------
     Between two looks, and for the tenth of a second a look takes, the phone's motion sensor says how you speed up and slow down. Phones don't all count
     the same way round, so it's only believed once what it says matches what the tag showed. Until then a simple neck stands in. */
  // off: what it says at rest, which is never quite nothing
  const M = { off: [0, 0, 0], a: [], n: 0, xy: 0, xx: 0, yy: 0, ok: false, last: [], on: false };
  const felt = e => { const a = e.acceleration; if (!a || a.x == null || !F.game) return; const t = now(), q = D.toRoom(e.timeStamp || t); if (!q) return; const w = qRot(q, [a.x, a.y, a.z]), T = e.timeStamp || t, g = 1 - Math.exp(-clamp((T - (M.t || T))/1000, 0, .1)/3); M.t = T; if (len(w) < 1.2) M.off = add(M.off, add(w, M.off, -1), g); M.a.push({ t: T, a: add(w, M.off, -1) });      while (M.a.length > 2 && M.a[0].t < t - 1500) M.a.shift(); };
  // from t1 to t2: how much faster, and how much further than at a steady speed
  function pushed(t1, t2) { let v = [0, 0, 0], p = [0, 0, 0], t = t1; const A = M.a; for (let i = 0; i < A.length && t < t2; i++) { const e = i + 1 < A.length ? A[i + 1].t : t2; if (e <= t) continue; const h = (Math.min(e, t2) - t)/1000; if (h <= 0) continue; p = add(add(p, v, h), A[i].a, h*h/2); v = add(v, A[i].a, h); t = Math.min(e, t2); } const k = small(); return [v.map(x => x*k), p.map(x => x*k)]; }
  function judge(t, cam) {
    const L = M.last; if (L.length && t - L[L.length - 1].t < 200) return; if (L.length && t - L[L.length - 1].t > 520) L.length = 0; L.push({ t, cam }); if (L.length > 3) L.shift(); if (L.length < 3 || M.a.length < 10) return;
    const [a, b, c] = L, d1 = (b.t - a.t)/1000, d2 = (c.t - b.t)/1000, k = d2/d1, [v0, p0] = pushed(a.t, b.t), p1 = pushed(b.t, c.t)[1], said = p1.map((v, i) => v + (v0[i]*d1 - p0[i])*k), saw = c.cam.map((v, i) => v - b.cam[i] - (b.cam[i] - a.cam[i])*k), e = dot(said, said);
    if (e < 1e-4*small()**2) return; M.xy = M.xy*.96 + dot(said, saw); M.xx = M.xx*.96 + e; M.yy = M.yy*.96 + dot(saw, saw); M.n++; const g = M.xy/M.xx, r = M.xy/Math.sqrt(M.xx*M.yy + 1e-12); M.g = g; M.r = r; M.ok = M.n > 5 && (M.ok ? r > .45 && g > .4 && g < 1.8 : r > .65 && g > .6 && g < 1.5);
  }
  const armOf = q => M.on ? [0, 0, 0] : qRot(q, NECK.map(x => x*small()));

  /* ---------- one look that found it ---------- */
  // place and speed along one direction: returns how much of a surprise goes into each. `push`: how hard you're speeding up or slowing down just now, m/s²
  const kalman = () => { let a = 0, b = 0, c = 0, push = .3; const K = (dt, off, R) => { const Q = push*push; a += dt*(2*b + dt*c) + Q*dt**4/4; b += dt*c + Q*dt**3/2; c += Q*dt*dt; const S = a + R, n = off*off/S; push = clamp(push*(n > 2.5 ? Math.min(2.2, 1 + (n - 2.5)*.25) : Math.exp(-dt*1.6)), .06, 6); const k = a/S, h = b/S; c -= h*b; b -= h*a; a -= k*a; return [k, h]; }; K.reset = () => { a = 4e-4; b = 0; c = .02; push = .3; }; return K; }, KA = kalman(), KB = kalman();
  function saw(x, f) {
    if (!F.spot && F.id !== x.id) { F.id = x.id; first = []; }
    const t = now(), K = small(), W = wide(), rv = toView(x.t.map(v => v*W), f.m), gy = qRot(qConj(f.q), [0, 1, 0]), O = lieFlat({ out: turnView(x.out, f.m), up: turnView(x.up, f.m) }, gy, rv), up = O.out, dist = len(rv), as = dist*.1905/W; if (!(dist > .25*K && dist < MOST*K) || dot(up, gy) < .8) return;      // lying flat, not on a wall or in a hand. as: how far away the big pad would look this small
    // how far the camera is from level, learnt over many looks
    if (as < (K > 1 ? 4 : 3) && !O.other) { const c = [gy[1]*up[2] - gy[2]*up[1], gy[2]*up[0] - gy[0]*up[2], gy[0]*up[1] - gy[1]*up[0]], g = Math.max(1/(++F.tiltN + 1), .02), e = add(c, F.tilt, -1); F.tilt = add(F.tilt, e, g*(F.tiltN > 6 ? Math.min(1, .1/(len(e) + 1e-9)) : 1)); const l = len(F.tilt), a = clamp(Math.asin(Math.min(1, l)) - .15*D2R, 0, 12*D2R); if (F.tiltN > 5 || !F.spot) qC = l < 1e-4 || F.tiltN < 3 ? [0, 0, 0, 1] : [...F.tilt.map(v => -v/l*Math.sin(a/2)), Math.cos(a/2)]; }
    const q = qOf(f.q), rel = qRot(q, rv), H = head(); let arm = armOf(q);
    if (!F.spot) {
      const p = add(H.pos, rel), o = first[first.length - 1]; if (o && (t - o.t > 1500 || len(add(p, o.p, -1)) > .25*K)) first = []; first.push({ t, p }); F.seenT = t; if (first.length < 3 || t - first[0].t < 200) return;
      const r = add(p, H.pos, -1), flat = Math.hypot(r[0], r[2]); first = []; F.seenT = t; F.tag = p; N = add(H.pos, arm, -1); X = N.slice(); V = [0, 0, 0]; at = f.at; odd = 0; KA.reset(); KB.reset(); return land(p, flat > .3*K ? Math.atan2(-r[0], -r[2]) : H.yaw);
    }
    const cam = add(F.tag, rel, -1); judge(f.at, cam);
    if (M.ok !== M.on) { const h = armOf(q), g = armOf(qOf(H.q)); M.on = M.ok; const h2 = armOf(q), g2 = armOf(qOf(H.q)); N = add(add(N, h), h2, -1); X = add(add(X, g), g2, -1); arm = h2; KA.reset(); KB.reset(); }
    const z = add(cam, arm, -1), gap = t - F.seenT, dt = clamp((f.at - at)/1000, .01, .5), mo = M.on ? pushed(at, f.at) : null; if (mo) V = add(V, mo[0]); const guess = mo ? add(add(N, add(V, mo[0], -1), dt), mo[1]) : add(N, V, dt), r = add(z, guess, -1), l = len(r);
    // back in view, or three looks in a row somewhere else: two that agree, and then it settles over
    if (gap > 700 || odd > 1) {
      const o = F.back, h = o ? (f.at - o.at)/1000 : 9; F.back = { z, at: f.at }; if (h > .9 || len(add(z, o.z, -1)) > (.1 + 1.6*h)*K) return;
      N = z; V = len(add(z, o.z, -1)) > .06*K && h > .03 ? add(z, o.z, -1).map(v => v/h*.7) : [0, 0, 0]; at = f.at; F.seenT = t; F.back = null; odd = 0; soft = 1; KA.reset(); KB.reset(); return;
    }
    if (l > (.2 + 1.2*dt)*K) { odd++; return; } odd = 0;
    // Across the view a look is good to a few millimetres, along it only to a centimetre or two, and less while your head turns. Each is weighed for what it's worth
    // (a Kalman filter for either direction). How much you move is learnt from how far the looks land from where they were expected
    const u = rel.map(v => v/dist), a = dot(r, u), al = u.map(v => v*a), ac = add(r, al, -1), ka = KA(dt, len(ac)/1.4, (.0025*dist*.5 + spin*.007*dist)**2 + 4e-6), kb = KB(dt, Math.abs(a), (.011*dist*.5*Math.max(1, as*.5))**2 + (spin*.006)**2);
    N = add(add(guess, ac, ka[0]), al, kb[0]); V = add(add(V, ac, ka[1]), al, kb[1]); const s = len(V); if (s > 1.8*K) V = V.map(v => v*1.8*K/s); at = f.at; F.seenT = t;
  }
  let spin = 0, qWas = null;                             // how fast the head turns, radians a second: a picture taken in a quick turn says less about where you are

  /* ---------- the game on the tag ---------- */
  function land(p, yaw) {
    const from = F.game.at && F.game.at(); F.spot = { p, yaw }; ease = from ? { t: 0, p: from.p, yaw: from.yaw, to: { p, yaw } } : null; if (ease) F.spot = { p: from.p.slice(), yaw: from.yaw }; F.game.place(); F.lost = false; D.changed();
    if (!F.told) { F.told = true; D.toast('It stands on your landing pad now', 2200); }
  }
  function carry(p) { const H = head(), d = add(p, H.pos, -1); H.pos = p; if (d[0] || d[1] || d[2]) for (const x of Object.values(D.WIN)) x.o = add(x.o || [0, 0, 0], d); }      // the windows come along
  function release() { if (F.spot) { carry([0, 0, 0]); F.spot = null; F.tag = null; D.dotAt(0); D.changed(); } first = []; ease = null; F.near = 1; V = [0, 0, 0]; soft = 0; odd = 0; F.seenT = 0; }
  // "Put it here" and the like: the game comes to you and leaves the tag alone, until you ask for the tag again or open the game anew
  function leave() { if (!F.spot && !F.game) return; F.off = true; release(); }
  function back() { F.off = false; F.want = 0; F.told = false; F.next = 0; since = now(); }
  // Recenter turned everything round you by this much: the tag didn't move, so its place in the numbers does
  function turned(a) { if (!F.spot || Math.abs(a) < 1e-4) return; const H = head(), c = Math.cos(a), s = Math.sin(a), rot = p => { const x = p[0] - H.pos[0], z = p[2] - H.pos[2]; return [H.pos[0] + x*c + z*s, p[1], H.pos[2] - x*s + z*c]; }; F.tag = rot(F.tag); if (ease) { ease = null; } const y = F.spot.yaw + a; N = rot(N); X = rot(X); V = [V[0]*c + V[2]*s, V[1], -V[0]*s + V[2]*c]; M.a.length = 0; M.last.length = 0; shot = null; F.spot = { p: F.tag.slice(), yaw: y }; F.game.place(a); }

  function frame(dt) {
    const g = D.games.find(g => g.on()) || null, t = now(), H = head();
    if (g !== F.game) { release(); F.game = g; F.off = false; F.told = false; F.want = D.chosen ? D.chosen() : 0; since = t; F.next = 0; F.tiltN = Math.min(F.tiltN, 8); }
    if (!g || !camOn()) { if (F.spot) release(); if (w && (!g || !camOn())) { if (!F.idle) F.idle = t; else if (t - F.idle > 8000) stop(); } return; } F.idle = 0; if (F.off) return;
    if (qWas) spin += (2*Math.acos(Math.min(1, Math.abs(H.q[0]*qWas[0] + H.q[1]*qWas[1] + H.q[2]*qWas[2] + H.q[3]*qWas[3])))/Math.max(.004, dt) - spin)*Math.min(1, dt*12); qWas = H.q.slice();
    if (!w) start(); look(); if (!F.spot) return;
    const gone = t - F.seenT; if (gone > 260) V = V.map(v => v*Math.exp(-dt*9)); const T = H.qT || t, s = len(V), mo = M.on && gone < 400 && T > at ? pushed(at, T) : null, goal = mo ? add(add(N, V, (T - at)/1000 + .025), mo[1]) : add(N, V, clamp((T - at)/1000 + .055, 0, .24)*clamp((s/small() - .03)/.12, 0, 1));
    soft = Math.max(0, soft - dt/1.1); X = add(X, add(goal, X, -1), 1 - Math.exp(-dt*(mo ? 34 : 16)*(1 - .8*Math.sqrt(soft)))); carry(add(X, armOf(qOf(H.q))));
    if (ease) { ease.t += dt/.7; const e = ease.t >= 1 ? 1 : ease.t*ease.t*(3 - 2*ease.t), a = ease; F.spot = { p: a.p.map((v, i) => v + (a.to.p[i] - v)*e), yaw: a.yaw + wrap(a.to.yaw - a.yaw)*e }; if (e === 1) { ease = null; F.spot = a.to; } g.place(); }
    // The room comes from one camera and looks far off to two eyes. Something drawn a metre and a half away on that same floor wouldn't join with it, and you'd see double:
    // so your two pictures of the game never differ by more than they would at the distance set in oStory (2.4 m)
    if (S.mode === 'stereo') { const f = qRot(qOf(H.q), [0, 0, -1]), c = len(add(F.tag, H.pos, -1)), d = clamp(f[1] < -.08 ? (F.tag[1] - H.pos[1])/f[1] : c, Math.max(.3, c - .9), c + .9), want = Math.min(1, d/far()); F.near += (want - F.near)*(1 - Math.exp(-dt*5)); F.deep = d/F.near; D.dotAt(D.onWindow() ? 0 : F.deep*1000); }
  }
  let farT = 0, farV = 2.4; function far() { const t = now(); if (t - farT > 3000) { farT = t; try { farV = FARS[((JSON.parse(localStorage.getItem('ostory')) || {}).opt || {}).far ?? 2] || 2.4; } catch { farV = 2.4; } } return farV; }
  // runs a game's own drawing or pressing with the two eyes and the camera's level as set above
  function near(f, ...a) {
    if (!F.spot) return f(...a); const H = head(), q = H.q, y = H.yaw, p = H.pitch, fw = H.fwd, o = eyes.map(e => e.off), back = D.dotScale(F.near);
    H.q = qOf(q); H.fwd = qRot(H.q, [0, 0, -1]); H.pitch = Math.asin(clamp(H.fwd[1], -1, 1)); H.yaw = Math.atan2(-H.fwd[0], -H.fwd[2]); eyes.forEach(e => { e.off *= F.near; });
    try { return f(...a); } finally { H.q = q; H.yaw = y; H.pitch = p; H.fwd = fw; eyes.forEach((e, i) => { e.off = o[i]; }); back(); }
  }
  const eye = (f, e, qi) => F.spot ? near(f, e, qConj(qOf(head().q))) : f(e, qi);
  return { F, frame, near, eye, leave, back, turned, stop, get spot() { return F.spot; }, get off() { return F.off; }, get small() { return F.spot ? small() : 1; }, get easing() { return !!ease; }, get seen() { return !!F.spot && fresh(now()); }, _t: { toView, toCam, get N() { return N; }, get V() { return V; }, M, felt, get tilt() { return qC; } } };
}
