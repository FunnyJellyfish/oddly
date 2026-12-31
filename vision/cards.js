/* oVision UnPro: the printed story cards (AprilTags), read from the camera picture by tag-worker.js.
   Every card in view gets a box around it and a small window above it, and you choose one by looking at it. oStory says what the
   windows do while it's open. Outside oStory it only looks now and then, and a story card's window starts that story. It never touches the camera or its picture, and the reading runs beside the page.

   A new card needs its number in PHOTO (the photo cards, an inch and a half wide) and a story behind it. */
export const CARD = { STORY: 0, A: 1, B: 2, C: 3, D: 4, HELP: 5, DONE: 6, STAGE: 7, FLOOR: 20, PAD: 26 };
export const PHOTO = { 0: 'The Missing Quarter', 10: 'Wanted', 11: 'Stephen Stubborn', 12: 'Stephen Stupid', 13: 'Vincenzo', 14: 'The Business Dinner', 15: 'Oddly Terafab', 16: 'Oddly Roadster', 17: 'Katana AI', 18: 'The Elevator’s Day Off', 19: 'Oddly TV Pro', 21: 'Stephen Stupid’s Store', 22: 'oAction Park', 23: 'Lost oTag', 24: 'Pool Patrol', 25: 'oFountain' };
const READY = new Set([CARD.STORY, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 24, 25]);      // the photo cards whose story is there. The others say that theirs is on its way
// The landing pad is for everything that stands in the room: the 3D games (floor.js) and oStory's theatre. With nothing open its window lists them all.
// There are two, and both do the same. 20 is a full page, for the floor. 26 is the one beside the answer cards, for a table: it has to be about twice as near.
// A picture doesn't tell how big a printed tag is, so each size needs its own number. PADS: how wide the black square is, metres
export const PADS = { [CARD.FLOOR]: .1905, [CARD.PAD]: .0889 }, isPad = id => id in PADS;
// Number 7 was a theatre card of its own, once printed. It isn't any more, but one that lies about still works
export const isStage = id => isPad(id) || id === CARD.STAGE;
// A tag that's far away and only a few dozen dots wide fits the picture nearly as well tipped the other way in depth, and now and then the reader takes that one.
// A pad lies flat, so when its tag seems to stand up and the other way would lie flat, it's the other way. y: straight up, v: from the camera to the tag
export function lieFlat(o, y, v) {
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2]; if (dot(o.out, y) > .8) return o; const l = dot(v, v) || 1, a = 2*dot(o.out, v)/l, out = o.out.map((x, i) => a*v[i] - x); if (dot(out, y) < .94) return o;
  const b = 2*dot(o.up, v)/l; return { out, up: o.up.map((x, i) => x - b*v[i]), other: true };
}

export function makeCards(D) {
  const { S, D2R, clamp, qRot, eyes, esc, k } = D, E0 = eyes[0], now = () => performance.now(), head = () => D.head;
  const tags = { w: null, ready: false, busy: false, next: 0, seen: false, at: {}, fail: false, ms: 0, looks: 0, every: 200, lastT: 0 };
  // how wide a card's black square is, metres: the landing pads as in PADS, the old theatre card 12 cm, the photo cards an inch and a half, the answer cards 2.1 inches
  const sizeOf = i => PADS[i] ? PADS[i] : i === CARD.STAGE ? .12 : PHOTO[i] ? .0381 : .0533;
  const camOn = () => S.env === 'reality' && D.hasCam();      // only ever the front camera's picture, E0.video. hasCam says no while the lap camera stands in for it: the lap camera never reads tags
  let on = null;                                              // who wants to know right now: the story, or nobody
  function start() {
    if (tags.w || tags.fail || !camOn()) return;
    try {
      const w = tags.w = new Worker('tag-worker.js'); tags.born = now(); w.onerror = e => { e.preventDefault && e.preventDefault(); console.warn('cards', e.message); tags.fail = true; tags.busy = false; };
      w.onmessage = ({ data: m }) => {
        if (tags.w !== w) return; if (m.type === 'ready') { tags.ready = true; return; } if (m.type === 'fail') { console.warn('cards', m.error); tags.fail = true; return; } if (m.type !== 'tags') return;
        const q = now(); tags.busy = false; tags.ms = tags.looks ? tags.ms*.7 + m.ms*.3 : m.ms; tags.looks++; tags.every += (clamp(q - (tags.lastT || q), 50, 1500) - tags.every)*.3; tags.lastT = q;
        if (m.list.length) tags.nearT = q;
        // in a story: as often as it likes. Outside: a glance now and then, at most a tenth of one core, and closer looks while a card is there
        tags.next = q + (on ? Math.max(45, m.ms*.8) : q - (tags.nearT || -1e9) < 2500 ? Math.max(160, m.ms*2) : Math.max(700, m.ms*9));
        const f = tags.frame; if (f) for (const x of m.list) { const c = place(x, f); if (on) on(x, c, f); if (on || D.free()) spotted(x.id, c); }
      };
    } catch (e) { console.warn('cards', e); tags.fail = true; }
  }
  function stop() { if (tags.w) tags.w.terminate(); Object.assign(tags, { w: null, ready: false, busy: false, seen: false, at: {}, looks: 0, lastT: 0 }); }
  async function look(small) {
    if (!tags.ready || tags.busy || tags.fail || now() < tags.next || !camOn()) return; const m = D.viewMap(); if (!m) return; tags.busy = true; const w = tags.w;
    try { const vw = Math.min(m.vw, m.e.w/m.sc), vh = Math.min(m.vh, m.e.h/m.sc), s = Math.min(1, (tags.looks % 4 === 3 && (!small || now() - (tags.nearT || -1e9) < 2500) ? 960 : 640)/Math.max(vw, vh)), W = Math.round(vw*s), H = Math.round(vh*s), q = head().q.slice(), pos = head().pos.slice();
      const bmp = await createImageBitmap(E0.video, (m.vw - vw)/2, (m.vh - vh)/2, vw, vh, { resizeWidth: W, resizeHeight: H, resizeQuality: 'low' }); if (tags.w !== w) { bmp.close(); return; } tags.frame = { q, pos, mir: m.mir, t: now() }; w.postMessage({ type: 'look', bmp, f: m.persp/m.sc*s }, [bmp]); } catch (e) { tags.busy = false; tags.next = now() + 500; }
  }
  // one card in one look: x = { id, sure, t: [x, y, z] in card widths from the camera, up: the card's own up, out: which way it faces }
  function place(x, f) {
    const n = now(), c = tags.at[x.id] || (tags.at[x.id] = { first: n, last: 0, looks: 0 }); if (n - c.last > Math.max(650, tags.every*3.4)) { c.first = n; c.looks = 0; if (n - c.last > 2500) c.away = false; } c.last = n; const was = c.looks++ ? { ...c } : null, mm = f.mir ? -1 : 1, z = sizeOf(x.id), turn = v => qRot(f.q, [v[0]*mm, -v[1], -v[2]]);
    c.p = turn(x.t).map((v, i) => v*z + f.pos[i]); c.up = turn(x.up); c.out = turn(x.out); if (!isPad(x.id)) return c;
    const v = c.p.map((x, i) => x - f.pos[i]), o = lieFlat(c, [0, 1, 0], v); c.up = o.up; c.out = o.out;
    // the small pad is only some dozens of dots wide, so each look is a little off, mostly in how far away it is. While it lies still the looks are averaged, and what stands on it stays calm
    if (x.id === CARD.PAD && was) { const d = Math.hypot(...v), e = c.p.map((x, i) => x - was.p[i]), a = e.reduce((s, x, i) => s + x*v[i], 0)/d, q = Math.min(1, .12 + Math.max(Math.abs(a)/(.03*d), Math.hypot(...e.map((x, i) => x - v[i]/d*a))/(.012*d))**2); for (const k of ['p', 'up', 'out']) c[k] = c[k].map((x, i) => was[k][i] + (x - was[k][i])*q); }
    return c;
  }

  /* ---------- a box around every card in view, and a small window above each ---------- */
  // Nothing happens because a card is there: you look at the one you mean and pinch, tap it, or in oStory look until the ring closes.
  // In the headset the boxes hang as far away as the theatre, in the card's own direction: at the card itself they'd be too close for your two eyes to join.
  const FAR = 2000, MANY = 10, PX = 900, stereo = () => S.mode === 'stereo', marks = new Map(), slots = Array(MANY).fill(null);
  const wanted = () => { try { return ((JSON.parse(localStorage.getItem('ostory')) || {}).opt || {}).cards !== false; } catch { return true; } };      // "Read printed cards" in oStory's options turns this off too
  const LETTER = { [CARD.A]: 'A', [CARD.B]: 'B', [CARD.C]: 'C', [CARD.D]: 'D' }, NAME = { [CARD.HELP]: 'Help', [CARD.DONE]: 'Done', [CARD.STAGE]: 'oStory', [CARD.FLOOR]: 'Landing pad', [CARD.PAD]: 'Landing pad' };
  // what a card's window says: { name, act, go, letter, cross }. Without act it's only a name. null: no box at all
  const outside = id => PHOTO[id] ? READY.has(id) ? { name: PHOTO[id], go: '▶ Play', act: `tcard:${id}`, cross: true } : { name: PHOTO[id], cross: true } : id === CARD.STAGE ? { name: 'oStory', go: 'Choose a story', act: `tcard:${id}`, cross: true } : isPad(id) ? { name: 'Landing pad', go: 'Choose what lands', act: `tcard:${id}`, cross: true } : { letter: LETTER[id], name: LETTER[id] ? '' : NAME[id], cross: true };
  let what = outside, depth = () => FAR;
  const known = id => PHOTO[id] || LETTER[id] || NAME[id];
  function spotted(id, c) {
    if (isPad(id) && D.floorTaken()) return;      // a game stands on it: no box
    if (!known(id) || c.looks < 2 || now() - c.first < 180 || c.away || covered(c)) return; const d = Math.hypot(...c.p.map((x, i) => x - head().pos[i])); if (!(d > .08 && d < (id === CARD.FLOOR ? 3.4 : 2.5))) return;
    let m = marks.get(id); if (!m) { const n = slots.indexOf(null); if (n < 0) return; slots[n] = id; marks.set(id, m = { id, n, w: D.WIN['talec' + n], c, up: 0, html: '', fresh: true }); } m.c = c;
  }
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), each = (m, q, f) => { for (const el of m.w.els) for (const x of el.querySelectorAll(q)) f(x); };
  // Cards low on a table lie all around you, so windows that are each upright by themselves would lean apart. They all use the up of the middle one
  let level = null; const axes = (yaw, pitch) => { const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch); return [[cy, 0, -sy], [sy*sp, cp, cy*sp], [-sy*cp, sp, -cy*cp]]; }, dot3 = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  function setLevel(dt) {
    let v = [0, 0, 0]; const h = head().pos; for (const m of marks.values()) { const d = m.c.p.map((x, i) => x - h[i]), l = Math.hypot(...d) || 1; v = v.map((x, i) => x + d[i]/l); } const yaw = Math.atan2(-v[0], -v[2]), pitch = Math.atan2(v[1], Math.hypot(v[0], v[2]));
    if (!level) { level = { yaw, pitch, go: false }; return; } const e = Math.hypot(wrap(yaw - level.yaw), pitch - level.pitch); if (e > 5*D2R) level.go = true; else if (e < .4*D2R) level.go = false; if (level.go) { const q = 1 - Math.exp(-dt*5); level.yaw += wrap(yaw - level.yaw)*q; level.pitch += (pitch - level.pitch)*q; }
  }
  // where a card is from here: the way to its middle, and its corners around that, in the window's own pixels
  function aimOf(m) {
    const h = head().pos, c = m.c, v = c.p.map((x, i) => x - h[i]), yaw = Math.atan2(-v[0], -v[2]), pitch = Math.atan2(v[1], Math.hypot(v[0], v[2])), dot = dot3, [R0, U0, F] = axes(yaw, pitch), up = axes(level.yaw, level.pitch)[1], roll = Math.atan2(-dot(up, R0), dot(up, U0)), cr = Math.cos(roll), sr = Math.sin(roll);
    const R = R0.map((x, i) => x*cr + U0[i]*sr), U = U0.map((x, i) => x*cr - R0[i]*sr), u = c.up, o = c.out, side = [u[1]*o[2] - u[2]*o[1], u[2]*o[0] - u[0]*o[2], u[0]*o[1] - u[1]*o[0]], half = sizeOf(m.id)*.62, q = [];
    for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { const p = v.map((x, i) => x + side[i]*half*a + u[i]*half*b), z = Math.max(.02, dot(p, F)); q.push(dot(p, R)/z*PX, -dot(p, U)/z*PX); }
    return { yaw, pitch, roll, q };
  }
  // a card that lies on the table behind an open window keeps its box to itself: the window stays readable. Hold the card up and it counts again
  const sizes = {}, covered = c => c.out[1] > .45 && behindWindow(c.p); function behindWindow(at) {
    const h = head().pos; for (const w of Object.values(D.WIN)) {
      if (!w.open || w.min || w.zz || w.id === 'talebar' || !w.pos || !w.els[0] || w.els[0].classList.contains('hidden') || D.own(w.id)) continue; const n = now(), z = sizes[w.id] && n - sizes[w.id].t < 1500 ? sizes[w.id] : (sizes[w.id] = { t: n, w: w.els[0].offsetWidth, h: w.els[0].offsetHeight });
      const v = w.pos.map((x, i) => x/1000 - h[i]), [R, U, F] = axes(w.yaw, w.pitch), far = dot3(v, F), p = at.map((x, i) => x - h[i]), d = dot3(p, F); if (far < .05 || d < .02) continue; if (Math.abs(dot3(p, R)*far/d - dot3(v, R)) < z.w/2*w.s/1000 + .03 && Math.abs(dot3(p, U)*far/d - dot3(v, U)) < z.h/2*w.s/1000 + .03) return true;
    } return false;
  }
  function draw(m, i) {
    const act = i.act ? `data-act="${i.act}" data-card="${m.id}"` : '', inner = `<svg class="tcq"><polygon/></svg><div class="tcp${i.go ? '' : ' plain'}">${i.letter ? `<i>${i.letter}</i>` : ''}${i.name ? `<span>${esc(i.name)}</span>` : ''}${i.go ? `<b>${esc(i.go)}</b>` : ''}</div>`;
    const h = `<div class="tcmk${i.act ? ' hit' : ' quiet'}${i.off ? ' off' : ''}" ${i.act ? k(i.key || i.act, act) : ''}>${inner}</div>${i.cross ? `<div class="macx tcx hit" ${k('tcard:x' + m.id, 'data-act="tcard:x"')}>✕</div>` : ''}`; if (h === m.html) return; m.html = h; D.bindHTML('talec' + m.n, h); m.shown = null; m.size = null;
  }
  function drop(m) { marks.delete(m.id); each(m, '.tcm', x => x.classList.remove('near')); slots[m.n] = null; m.w.open = false; D.unfocus(m.w); }
  function hide() { for (const m of [...marks.values()]) drop(m); dot(false); }
  let lastOn = null, dotted = false; const dot = v => { if (dotted !== v) { dotted = v; D.dotAt(v ? FAR : 0); } };
  const cardOf = () => { const el = D.aimed(); return el && el.closest && el.closest('[data-card]') ? +el.closest('[data-card]').dataset.card : null; };
  // every frame. A card that lies still keeps its box perfectly still, one that moves takes it along
  function show(dt) {
    if (!marks.size) { level = null; dot(false); return; } const n = now(), on = cardOf(), D0 = stereo() ? depth() : PX; setLevel(dt);
    for (const m of [...marks.values()]) {
      const old = n - m.c.last; if (m.id === on) { m.up = n; lastOn = m.id; } const i = m.c.away || isPad(m.id) && D.floorTaken() || old > (n - m.up < 400 ? 3000 : Math.max(900, tags.every*4)) || covered(m.c) ? null : what(m.id, m.c); if (!i) { drop(m); continue; }
      const w = m.w, a = aimOf(m); if (a.pitch > 80*D2R || a.pitch < -80*D2R) { w.open = false; continue; } draw(m, i);
      if (m.fresh) { m.fresh = false; w.yaw = a.yaw; w.pitch = a.pitch; w.roll = a.roll; m.q = a.q; m.go = false; w.open = true; each(m, '.tcm', x => { x.classList.remove('in'); void x.offsetWidth; x.classList.add('in'); }); if (!on && what === outside) D.click(); }
      const e = Math.max(Math.hypot(wrap(a.yaw - w.yaw)*Math.cos(a.pitch), a.pitch - w.pitch), Math.max(...a.q.map((x, j) => Math.abs(x - m.q[j])))/PX*.6); if (e > .3*D2R) m.go = true; else if (e < .05*D2R) m.go = false;
      if (m.go) { const q = 1 - Math.exp(-dt*(4 + Math.min(20, e*900))); w.yaw += wrap(a.yaw - w.yaw)*q; w.pitch += (a.pitch - w.pitch)*q; w.roll += wrap(a.roll - w.roll)*q; m.q = m.q.map((x, j) => x + (a.q[j] - x)*q); }
      const near = !stereo() || m.id === lastOn && n - m.up < 2500; if (m.near !== near) { m.near = near; w.zz = near ? 83 : 82; each(m, '.tcm', x => x.classList.toggle('near', near)); } w.o = head().pos.slice(); w.dist = D0; w.s = D0/PX; w.open = true;
    }
    // the windows make room for each other: narrower where cards lie side by side, and on the card itself where another card lies right above it
    const G = axes(level.yaw, level.pitch), L = [...marks.values()].filter(m => m.w.open).map(m => { const xs = m.q.filter((_, j) => j % 2 === 0), ys = m.q.filter((_, j) => j % 2), F = axes(m.w.yaw, m.w.pitch)[2], z = Math.max(.1, dot3(F, G[2])), x = dot3(F, G[0])/z*PX, y = -dot3(F, G[1])/z*PX; return { m, x, y, x0: x + Math.min(...xs), x1: x + Math.max(...xs), y0: y + Math.min(...ys), y1: y + Math.max(...ys) }; });
    for (const a of L) {
      const m = a.m; let gap = 300; for (const b of L) if (b !== a && Math.abs(b.y - a.y) < Math.max(60, a.y1 - a.y0)) gap = Math.min(gap, Math.abs(b.x - a.x) - 10); const wide = clamp(Math.round(gap/30)*30, 130, 300); if (m.wide !== wide && !(m.wide && Math.abs(m.wide - gap) < 24)) { m.wide = wide; m.shown = null; m.size = null; }
      if (!m.size) { each(m, '.tcp', x => { x.style.maxWidth = m.wide + 'px'; }); const el = m.w.els[0].querySelector('.tcp'); m.size = el ? [el.offsetWidth, el.offsetHeight] : [100, 50]; }
      const [sw, sh] = m.size, slack = m.inside ? 14 : 0, hit = L.some(b => b !== a && b.x1 > a.x - sw/2 - slack && b.x0 < a.x + sw/2 + slack && b.y0 < a.y0 - 6 + slack && b.y1 > a.y0 - sh - 10 - slack) || m.c.out[1] > .45 && [-.4, 0, .4].some(k => { const x = (a.x + sw*k)/PX, y = (a.y0 - sh*(m.inside ? .9 : .6))/PX; return behindWindow(head().pos.map((v, i) => v + G[2][i] + G[0][i]*x - G[1][i]*y)); }); m.inside = hit;
      const top = hit ? (a.y0 + a.y1)/2 - a.y - sh/2 : a.y0 - a.y - sh - 9, pts = m.q.map(v => v.toFixed(1)).join(' '), sig = pts + '|' + top.toFixed(1); if (sig === m.shown) continue; m.shown = sig;
      each(m, 'polygon', x => x.setAttribute('points', pts)); each(m, '.tcp', x => { x.style.transform = `translate(-50%,${top.toFixed(1)}px)`; }); each(m, '.tcx', x => { x.style.transform = `translate(${(sw/2 - 40).toFixed(1)}px,${(top - 50).toFixed(1)}px)`; });
    }
    if (what === outside) dot(on != null && stereo());
  }
  let freeAt = 0, wantT = 0, want = true;
  function frame(dt, busy) {
    if (on) return; const n = now(), free = D.free() && camOn(); if (n > wantT) { wantT = n + 2000; want = wanted(); }
    if (!free || !want) { freeAt = 0; if (marks.size) hide(); if (tags.w && (!want || !camOn())) stop(); return; }
    if (!freeAt) freeAt = n; if (!tags.w) { if (n - freeAt > 3000) start(); return; } if (!busy) look(true); show(dt);                // the reader starts once oVision has been up for a few seconds, and waits while you press something
  }
  // the cross puts the windows of all the cards away. One comes back once its card has been gone for a moment
  function act(v) { if (v === 'x') { for (const m of marks.values()) m.c.away = true; hide(); D.toast('Card windows put away. Take a card away and show it again to bring its window back.', 3200); return; } hide(); D.play(+v); }
  // a story takes the reader over with its own function, and gives it back with none. say: what each card's window says there, deep: how far away, mm
  function use(f, say, deep) { on = f || null; what = say || outside; depth = deep || (() => FAR); tags.seen = false; hide(); if (on) start(); }
  return { tags, start, stop, place, look, camOn, sizeOf, use, frame, act, spotted, show, hide, marks, get on() { return on; } };
}
