/* oVision UnPro: the printed story cards (AprilTags), read from the camera picture by tag-worker.js.
   oStory uses this while a story runs. Outside oStory it looks now and then, and a small window appears above a card it knows:
   press it and that card's story starts. It never touches the camera or its picture, and the reading runs beside the page.

   A new card needs its number in PHOTO (the photo cards, an inch and a half wide) and a story behind it. */
export const CARD = { STORY: 0, A: 1, B: 2, C: 3, D: 4, HELP: 5, DONE: 6, STAGE: 7 };
export const PHOTO = { 0: 'The Missing Quarter', 10: 'Wanted', 11: 'Stephen Stubborn', 12: 'Stephen Stupid', 13: 'Vincenzo', 14: 'The Business Dinner', 15: 'Oddly Terafab', 16: 'Oddly Roadster' };
const READY = new Set([CARD.STORY, 10, 11, 12, 13, 14, 15, 16]);      // the photo cards whose story is there. The others say that theirs is on its way
const isStory = i => i === CARD.STORY || i === CARD.STAGE;       // the theatre card works with every story: outside oStory it opens the list of stories

export function makeCards(D) {
  const { S, D2R, clamp, qRot, eyes, esc, k } = D, E0 = eyes[0], now = () => performance.now(), head = () => D.head;
  const tags = { w: null, ready: false, busy: false, next: 0, seen: false, at: {}, fail: false, ms: 0, looks: 0, every: 200, lastT: 0 };
  // how wide a card's black square is, metres: the big card 12 cm, the photo cards an inch and a half, the others 6 cm
  const sizeOf = i => i === CARD.STAGE ? .12 : PHOTO[i] ? .0381 : .06;
  const camOn = () => S.env === 'reality' && D.hasCam();
  let on = null;                                              // who wants to know right now: the story, or nobody
  function start() {
    if (tags.w || tags.fail || !camOn()) return;
    try {
      const w = tags.w = new Worker('tag-worker.js'); tags.born = now(); w.onerror = e => { e.preventDefault && e.preventDefault(); console.warn('cards', e.message); tags.fail = true; tags.busy = false; };
      w.onmessage = ({ data: m }) => {
        if (tags.w !== w) return; if (m.type === 'ready') { tags.ready = true; return; } if (m.type === 'fail') { console.warn('cards', m.error); tags.fail = true; return; } if (m.type !== 'tags') return;
        const q = now(); tags.busy = false; tags.ms = tags.looks ? tags.ms*.7 + m.ms*.3 : m.ms; tags.looks++; tags.every += (clamp(q - (tags.lastT || q), 50, 1500) - tags.every)*.3; tags.lastT = q;
        const near = m.list.some(x => PHOTO[x.id] || isStory(x.id)); if (near) tags.nearT = q;
        // in a story: as often as it likes. Outside: a glance now and then, at most a tenth of one core, and closer looks while a card is there
        tags.next = q + (on ? Math.max(45, m.ms*.8) : q - (tags.nearT || -1e9) < 2500 ? Math.max(160, m.ms*2) : Math.max(700, m.ms*9));
        const f = tags.frame; if (f) for (const x of m.list) { const c = place(x, f); if (on) on(x, c, f); else spotted(x.id, c); }
      };
    } catch (e) { console.warn('cards', e); tags.fail = true; }
  }
  function stop() { if (tags.w) tags.w.terminate(); Object.assign(tags, { w: null, ready: false, busy: false, seen: false, at: {}, looks: 0, lastT: 0 }); }
  async function look(small) {
    if (!tags.ready || tags.busy || tags.fail || now() < tags.next || !camOn()) return; const m = D.viewMap(); if (!m) return; tags.busy = true; const w = tags.w;
    try { const vw = Math.min(m.vw, m.e.w/m.sc), vh = Math.min(m.vh, m.e.h/m.sc), s = Math.min(1, (!small && tags.looks % 4 === 3 && !tags.seen ? 960 : 640)/Math.max(vw, vh)), W = Math.round(vw*s), H = Math.round(vh*s), q = head().q.slice(), pos = head().pos.slice();
      const bmp = await createImageBitmap(E0.video, (m.vw - vw)/2, (m.vh - vh)/2, vw, vh, { resizeWidth: W, resizeHeight: H, resizeQuality: 'low' }); if (tags.w !== w) { bmp.close(); return; } tags.frame = { q, pos, mir: m.mir, t: now() }; w.postMessage({ type: 'look', bmp, f: m.persp/m.sc*s }, [bmp]); } catch (e) { tags.busy = false; tags.next = now() + 500; }
  }
  // one card in one look: x = { id, sure, t: [x, y, z] in card widths from the camera, up: the card's own up, out: which way it faces }
  function place(x, f) {
    const n = now(), c = tags.at[x.id] || (tags.at[x.id] = { first: n, last: 0, looks: 0, fired: false }); if (n - c.last > Math.max(650, tags.every*3.4)) { c.first = n; c.looks = 0; c.fired = false; if (n - c.last > 2500) c.began = false; } c.last = n; c.looks++; const mm = f.mir ? -1 : 1, z = sizeOf(x.id);
    c.p = qRot(f.q, [x.t[0]*z*mm, -x.t[1]*z, -x.t[2]*z]).map((v, i) => v + f.pos[i]); c.up = qRot(f.q, [x.up[0]*mm, -x.up[1], -x.up[2]]); c.out = qRot(f.q, [x.out[0]*mm, -x.out[1], -x.out[2]]); return c;
  }

  /* ---------- outside oStory: a small window above a card ---------- */
  // In the headset it hangs two metres away, where the dot goes too while you aim at it: right above the card would be too close for your two eyes
  const FAR = 2000, stereo = () => S.mode === 'stereo';
  const O = { id: null, hid: {}, seen: 0, goal: null, up: 0, dot: false }, win = () => D.WIN.talecard;
  const wanted = () => { try { return ((JSON.parse(localStorage.getItem('ostory')) || {}).opt || {}).cards !== false; } catch { return true; } };      // "Read printed cards" in oStory's options turns this off too
  function spotted(id, c) {
    if (!PHOTO[id] && !isStory(id) || c.looks < 2 || now() - c.first < 180 || !D.free()) return; const n = now(); if (c.began) return;      // you put its window away, or just came from its story: it asks again once the card has been gone for a moment
    if (O.id != null && O.id !== id && n - O.seen < 1200) return;                                     // one at a time: the first one you see
    const v = c.p.map((x, i) => x - head().pos[i]), d = Math.hypot(...v); if (!(d > .08 && d < 2.5)) return; const top = [v[0], v[1] + sizeOf(id)*.9, v[2]], yaw = Math.atan2(-top[0], -top[2]), pitch = clamp(Math.atan2(top[1], Math.hypot(top[0], top[2])) + 4*D2R, -70*D2R, 60*D2R);
    O.seen = n; const w = win(); if (!w) return;
    if (O.id !== id) {
      O.id = id; const ok = READY.has(id) || id === CARD.STAGE, name = id === CARD.STAGE ? 'oStory' : PHOTO[id];
      D.bindHTML('talecard', `<div class="macpill talepill${ok ? ' hit' : ''}" ${ok ? k('tcard:go', `data-act="tcard:${id}"`) : ''}><span class="macpn">${esc(name)}</span><b>${id === CARD.STAGE ? 'Choose a story' : ok ? '▶ Play' : 'Coming soon'}</b></div><div class="macx hit" ${k('tcard:x', 'data-act="tcard:x"')}>✕</div>`);
      w.yaw = yaw; w.pitch = pitch; w.dist = stereo() ? FAR : null; w.s = stereo() ? FAR/900 : 1; w.open = true; for (const el of w.els) { const p = el.querySelector('.macpopw'); if (p) { p.classList.remove('in'); void p.offsetWidth; p.classList.add('in'); } } D.click();
    }
    w.o = head().pos.slice(); const off = Math.hypot(Math.atan2(Math.sin(yaw - w.yaw), Math.cos(yaw - w.yaw)), pitch - w.pitch); if (off > (O.goal ? .6 : 3)*D2R) O.goal = { yaw, pitch }; else O.goal = null;      // it stays put while the card lies still
  }
  const dot = v => { if (O.dot !== v) { O.dot = v; D.dotAt(v ? FAR : 0); } };
  function hide() { dot(false); O.id = null; O.goal = null; const w = win(); if (w && w.open) { w.open = false; D.unfocus(w); } }
  let freeAt = 0, wantT = 0, want = true;
  function frame(dt, busy) {
    if (on) { if (O.id != null) hide(); return; }
    const n = now(), free = D.free() && camOn(); if (n > wantT) { wantT = n + 2000; want = wanted(); }
    if (!free || !want) { freeAt = 0; if (O.id != null) hide(); if (tags.w && (!want || !camOn())) stop(); return; }
    if (!freeAt) freeAt = n; if (!tags.w) { if (n - freeAt > 3000) start(); return; } if (!busy) look(true);                // the reader starts once oVision has been up for a few seconds, and waits while you press something
    if (O.id == null) return; const w = win(), aimed = String(D.hovKey() || '').startsWith('tcard:'); dot(aimed && stereo()); if (aimed) O.up = n; if (n - Math.max(O.seen, O.up) > 4000) return hide();
    if (O.goal && !aimed) { const q = 1 - Math.exp(-dt*7); w.yaw += Math.atan2(Math.sin(O.goal.yaw - w.yaw), Math.cos(O.goal.yaw - w.yaw))*q; w.pitch += (O.goal.pitch - w.pitch)*q; }
  }
  function act(v) { const c = tags.at[O.id]; if (c) c.began = true; const id = +v; hide(); if (v !== 'x') D.play(id); }
  // a story takes the reader over with its own function, and gives it back with none
  function use(f) { on = f || null; tags.seen = false; if (on) { hide(); start(); } for (const i in tags.at) if (!on) tags.at[i].began = true; }
  return { tags, start, stop, place, look, camOn, sizeOf, use, frame, act, spotted, O, get on() { return on; } };
}
