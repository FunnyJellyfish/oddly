/* =====================================================================
   oSTORY — learning adventures you see, hear and answer, on a paper theatre that stands in your room.

   An adventure is a file of its own (story-quarter.js) with rooms, actors and a script. This file tells it: it speaks and
   shows the lines, asks the questions, takes the answers, counts the stars and keeps your place. The pictures come from
   story-stage.js and story-cast.js, the printed cards are read by tag-worker.js.

   Every question can be answered in five ways, so nothing hangs on one of them: pinch (or tap, click, controller button)
   a button or the thing itself; look at it until the ring closes; say it; or show a card. No answer ends the story: a
   wrong one gets an explanation and another try, and the third try has the answer glowing.

   What a script can do with t, its storyteller:
     await t.scene(name)              the set folds away and the next one pops up       t.add(node), t.drop(node)
     await t.say(who, line, { act })  someone speaks, with a gesture                     t.enter(actor)  on stage
     await t.ask({ q, options, right, hint, wrong, id })     -> { i }                    id: it's worth up to 3 stars
     await t.build({ q, items, ok, status, wrong, id })      pick things until ok(picked) is true, then Done
     await t.wait(ms)   t.sfx(name)   t.cheer()   t.level    t.did(place), t.done(place)  where you were when you stop
   ===================================================================== */
import { makeStage, node, matrix, label, ease, forget, paper, words, FONT, card, mat, plain, coin } from './story-stage.js';
import quarter from './story-quarter.js';
import FUN from './story-fun.js';
import { elevator } from './story-cast.js';

const ADVENTURES = [quarter];
// the numbers on the printed cards: 0 is the photo card of The Missing Quarter, 7 the big one that a theatre stands on. A show's number is in story-fun.js
const CARD = { STORY: 0, A: 1, B: 2, C: 3, D: 4, HELP: 5, DONE: 6, STAGE: 7 }, LETTERS = 'ABCD', isStory = i => i === CARD.STORY || i === CARD.STAGE;
const STOP = Symbol('story stopped');

export function makeStory(D) {
  const { eyes, clamp, D2R, qRot, qConj, dirOf, S, k, esc, WIN } = D, E0 = eyes[0], $ = (s, r = document) => r.querySelector(s);
  const KEY = 'ostory', G = { active: false, phase: 'title', paused: false, page: 'title', adv: ADVENTURES[0], stars: 0, dwell: 0, dwellKey: '', used: '' };
  let P = {}; try { P = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
  P.opt = Object.assign({ level: 1, voice: true, music: true, look: true, hear: null, cards: true }, P.opt); P.ends = P.ends || {}; P.run = P.run || {};
  let BEST = {}; try { BEST = JSON.parse(localStorage.getItem(KEY + '-best') || '{}') || {}; } catch {}      // on its own, so an Oddly ID never lowers a best
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch {} };
  const stage = makeStage(), root = node(); let live = [], t = null, run = 0, talkers = {};
  const now = () => performance.now(), stereo = () => S.mode === 'stereo', bk = () => G.adv.id + P.opt.level, most = () => G.adv.scored.length*3;

  /* ---------- waiting: everything the script waits for is looked at once a frame, so a pause stops it all ---------- */
  let waits = [];
  const until = f => new Promise((res, rej) => waits.push({ f, res, rej, run }));
  const wait = ms => { let left = ms/1000; return until(dt => (left -= dt) <= 0); };
  const letGo = () => { const w = waits; waits = []; for (const x of w) x.rej(STOP); };

  /* ---------- sound, made from scratch ---------- */
  const tone = (f, f2, at, d, g, type = 'sine') => { const a = D.audio(); if (!a) return; const t0 = a.currentTime + at, o = a.createOscillator(), v = a.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0); if (f2 !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + d); v.gain.setValueAtTime(.0001, t0); v.gain.exponentialRampToValueAtTime(g, t0 + .01); v.gain.exponentialRampToValueAtTime(.0001, t0 + d); o.connect(v); v.connect(a.destination); o.start(t0); o.stop(t0 + d + .03); };
  let hiss = null; const noise = (at, d, f, f2, g) => { const a = D.audio(); if (!a) return; if (!hiss) { hiss = a.createBuffer(1, a.sampleRate, a.sampleRate); const b = hiss.getChannelData(0); for (let i = 0; i < b.length; i++) b[i] = Math.random()*2 - 1; } const t0 = a.currentTime + at, s = a.createBufferSource(), q = a.createBiquadFilter(), v = a.createGain(); s.buffer = hiss; q.type = 'bandpass'; q.frequency.setValueAtTime(f, t0); q.frequency.exponentialRampToValueAtTime(f2, t0 + d); v.gain.setValueAtTime(g, t0); v.gain.exponentialRampToValueAtTime(.0001, t0 + d); s.connect(q); q.connect(v); v.connect(a.destination); s.start(t0); s.stop(t0 + d); };
  const SFX = { ding: () => { tone(880, 880, 0, .5, .05); tone(1175, 1175, .16, .7, .045); }, whoosh: () => noise(0, .35, 500, 2600, .09), pop: () => tone(300, 620, 0, .09, .04, 'triangle'), tick: () => tone(1500, 1500, 0, .04, .03, 'square'), coin: () => { tone(1568, 1568, 0, .08, .03, 'triangle'); tone(2093, 2093, .06, .22, .03, 'triangle'); },
    quack: () => { tone(520, 300, 0, .13, .06, 'sawtooth'); tone(540, 290, .17, .16, .06, 'sawtooth'); }, clunk: () => { tone(130, 60, 0, .18, .2); noise(.02, .12, 900, 300, .12); }, munch: () => [0, .16, .32].forEach(a => noise(a, .1, 700, 1500, .13)), piece: () => [523, 659, 784].forEach((f, i) => tone(f, f, i*.09, .22, .045, 'triangle')), good: () => [659, 784, 1047].forEach((f, i) => tone(f, f, i*.08, .25, .05, 'triangle')), oops: () => { tone(330, 311, 0, .16, .045, 'triangle'); tone(262, 247, .15, .26, .045, 'triangle'); }, star: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, f, i*.07, .3, .045, 'triangle')), card: () => { tone(740, 740, 0, .09, .05, 'triangle'); tone(1109, 1109, .09, .16, .05, 'triangle'); } };
  const sfx = n => SFX[n] && SFX[n]();
  // a quiet tune underneath, a few notes ahead of the clock. It steps back while someone speaks
  const MU = { at: 0, n: 0, base: 0 }, SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
  function music() {
    if (!P.opt.music || G.phase !== 'play') { MU.at = 0; return; } const a = D.audio(); if (!a || a.state !== 'running') return; if (!MU.at || MU.at < a.currentTime - 1) { MU.at = a.currentTime + .1; MU.n = 0; }
    while (MU.at < a.currentTime + .25) { const i = MU.n++, bar = (i >> 3) % 4, root = 196*2**((MU.base + [0, -3, 5, -5][bar])/12), g = speech.on ? .0045 : .012, off = MU.at - a.currentTime; if (i % 8 === 0) tone(root/2, root/2, off, .7, g*1.7); if (i % 4 === 2) tone(root, root, off, .16, g*.8, 'triangle'); const m = (i*5 + bar*3 + (i % 3)) % 11; if (m < 6) { const f = root*2*2**(SCALE[(m + bar) % 8]/12); tone(f, f, off, .28, g, 'triangle'); } MU.at += .235; }
  }

  /* ---------- voices ----------
     Every line is a recording. An adventure's recordings are one file: 4 bytes with the length of a list, the list
     { "who|line": [where it begins, how many bytes, seconds] }, then the sounds (mp3) one after the other.
     A line without a recording, or a phone without sound, still gets its words on the screen, one after the other. */
  const speech = { on: false, end: true, word: -1, src: null, id: 0, t: 0, est: 1, at: [] }, pack = { url: '', list: null, buf: null, base: 0, got: 0, state: '' }, loud = { a: null, v: null };
  async function getVoices() {
    const url = G.adv.sound; if (!url || pack.url === url && pack.state !== 'fail') return; Object.assign(pack, { url, state: 'load', list: null, buf: null, got: 0 });
    try {
      const r = await fetch(url); if (!r.ok) throw new Error('voices ' + r.status); const all = +r.headers.get('content-length') || 0, parts = []; let n = 0;
      if (r.body && r.body.getReader) { const q = r.body.getReader(); for (;;) { const { done, value } = await q.read(); if (done) break; parts.push(value); n += value.length; pack.got = all ? Math.min(.99, n/all) : 0; } } else { const b = new Uint8Array(await r.arrayBuffer()); parts.push(b); n = b.length; }
      const b = new Uint8Array(n); let o = 0; for (const p of parts) { b.set(p, o); o += p.length; } const len = new DataView(b.buffer).getUint32(0, true); pack.list = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + len))); pack.buf = b; pack.base = 4 + len; pack.state = 'ok'; pack.got = 1;
    } catch (e) { console.warn('story voices', e); pack.state = 'fail'; }
  }
  const clip = (who, line) => pack.list && pack.list[who + '|' + line];
  // when each word begins, as a share of the line: long words take longer, and there's a breath after a full stop
  function beats(line) { const w = line.split(/\s+/), l = w.map(x => 1.6 + x.replace(/[^\wÀ-ž]/g, '').length + (/\d/.test(x) ? 4 : 0) + (/[.!?:]["”]?$/.test(x) ? 5.5 : /,["”]?$/.test(x) ? 2.5 : 0)), end = l.reduce((a, b) => a + b, 0) - (/[.!?]["”]?$/.test(line) ? 5 : 0); let t = 0; return l.map(x => { const q = t/end; t += x; return q; }); }
  function hush() { speech.on = false; speech.end = true; speech.id++; const s = speech.src; speech.src = null; if (s) try { s.onended = null; s.stop(); } catch {} }
  function speak(who, line) {
    hush(); const id = speech.id, c = P.opt.voice ? clip(who, line) : null, ac = c && D.audio(); Object.assign(speech, { on: true, end: false, word: 0, t: 0, est: c ? c[2] : .7 + line.length*.062, at: beats(line), line, who, clip: false }); if (!c || !ac || !ac.decodeAudioData) return;
    speech.hold = 1.5; const from = pack.base + c[0], bytes = pack.buf.buffer.slice(from, from + c[1]);
    const play = b => { if (speech.id !== id) return; const s = ac.createBufferSource(); s.buffer = b; if (!loud.a) { loud.a = ac.createAnalyser(); loud.a.fftSize = 512; loud.v = new Uint8Array(512); loud.pan = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(); loud.pan.connect(loud.a); loud.a.connect(ac.destination); } s.connect(loud.pan); s.onended = () => { if (speech.id === id) speech.end = true; }; s.start(); speech.src = s; speech.clip = true; speech.t = 0; speech.hold = 0; speech.est = b.duration; };
    try { const p = ac.decodeAudioData(bytes, play, () => { if (speech.id === id) speech.hold = 0; }); if (p && p.catch) p.catch(() => {}); } catch { speech.hold = 0; }
  }
  function speechTick(dt) {
    if (!speech.on) return; const a = talkers[speech.who]; if (speech.hold > 0) { speech.hold -= dt; return; } speech.t += dt; const q = speech.t/speech.est; let w = speech.word; while (w + 1 < speech.at.length && speech.at[w + 1] <= q) w++; if (w !== speech.word) { speech.word = w; lightWord(w); }
    // the mouth follows how loud the voice is right now
    if (a) { if (speech.clip && loud.a) { loud.a.getByteTimeDomainData(loud.v); let m = 0; for (const x of loud.v) m += (x - 128)*(x - 128); a.level = Math.sqrt(m/512)/128; if (loud.pan.pan && a.root) { const H = head(), p = a.root.p, yaw = A.yaw, x = A.o[0] + p[0]*Math.cos(yaw)*A.w - H.pos[0], z = A.o[2] - p[0]*Math.sin(yaw)*A.w - H.pos[2], ang = Math.atan2(-x, -z) - H.yaw; loud.pan.pan.value += (clamp(-Math.sin(ang)*(stereo() ? 1.1 : .5), -.75, .75) - loud.pan.pan.value)*.3; } } else a.level = null; }
    const ac = speech.clip ? D.audio() : null; if (speech.clip ? speech.end || speech.t > speech.est + (ac && ac.state === 'running' ? .6 : 0) : speech.t > speech.est) { hush(); lightWord(1e3); }
  }

  /* ---------- the line and the answers, in a window above or below the stage ---------- */
  const html = (b, h) => D.bindHTML(b, h), all = s => [...document.querySelectorAll(s)]; let capWas = '', optWas = '', topWas = '';
  function caption(who, line) { const v = G.adv.voices[who] || {}, h = `<b class="talewho" style="color:${v.col || '#fff'}">${esc(v.name || '')}</b><p class="taletext${line.length > 92 ? ' long' : ''}">${line.split(/\s+/).map((w, i) => `<span data-tw="${i}">${esc(w)}</span>`).join(' ')}</p>`; if (h !== capWas) { capWas = h; html('talecap', h); } }
  let litW = -1; function lightWord(n) { for (const s of all('[data-tw]')) { const i = +s.dataset.tw; const on = i === n, gone = i < n; if (s.classList.contains('on') !== on) s.classList.toggle('on', on); if (s.classList.contains('was') !== gone) s.classList.toggle('was', gone); } litW = n; }
  function options(h) { if (h !== optWas) { optWas = h; html('taleopts', h); } }
  function top() { const n = t ? t.photo ? t.photo.count : 0 : 0, h = `<span class="talestar">${G.show ? esc(FUN.shows[G.show].name) + (G.stars ? ' ★ ' + G.stars : '') : P.tutoring ? 'Tutorial' : '★ ' + G.stars}</span>${t && t.photo ? `<span class="talepcs">${[0, 1, 2, 3].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>` : ''}${ear.on ? '<span class="taleear">🎙 Listening</span>' : ''}${tags.seen ? '<span class="taleear">🃏 Cards on</span>' : ''}`; if (h !== topWas) { topWas = h; html('taletop', h); } }
  const btn = (id, act, txt, cls = '') => `<div class="btnp hit ${cls}" ${k('tale:' + id, `data-act="tale:${act}"`)}>${txt}</div>`;
  const talkBar = () => options(btn('skip', 'skip', 'Next ▸', 'taleskip'));

  /* ---------- the storyteller ---------- */
  function teller(adv, save) {
    const T = { level: P.opt.level, cast: adv.cast(), photo: null, get hears() { return ear.want(); } };
    T.did = x => !!save.did[x]; T.done = x => { save.did[x] = 1; save.stars = { ...stars }; store(); }; T.keep = (a, v) => { save.kept[a] = v; }; T.kept = a => save.kept[a] || ''; const stars = { ...save.stars }; G.stars = Object.values(stars).reduce((a, b) => a + b, 0);
    const star = (id, n) => { if (!id) return; stars[id] = n; G.stars = Object.values(stars).reduce((a, b) => a + b, 0); burst(8 + n*5); top(); };
    T.wait = wait; T.sfx = sfx; T.add = (...n) => { for (const x of n) { fresh(x); set.kids.push(x); } }; T.drop = (...n) => { for (const x of n) x.leave = 1; };
    const set = node(), actors = Object.values(T.cast); for (const a of actors) a.root.keep = true; root.kids = [set, ...actors.map(a => a.root)]; talkers = { ...T.cast };
    T.guest = (key, g) => { talkers[key] = g; };
    T.enter = (...a) => { for (const x of a) { x.root.vis = true; x.root.pop = 0; x.root.popT = 0; x.act('hop'); sfx('pop'); } };
    T.scene = async name => {
      options(''); if (set.kids.length) { for (const x of [...set.kids, ...actors.map(a => a.root)]) x.leave = .8; sfx('whoosh'); await wait(330); }
      set.kids = []; for (const a of actors) { a.root.vis = false; a.root.leave = 0; a.root.k = 1; } for (const q in talkers) if (!T.cast[q]) delete talkers[q]; MU.base = { lobby: 0, tower: 2, restaurant: -2, cfo: 3, ceo: -4, decide: 5, snack: 0 }[name] || 0;
      if (T.photo && name !== 'tower') T.photo.away(); adv.sets[name]({ add: T.add }); stage.warm(root); sfx('whoosh'); await wait(520);
    };
    T.say = async (who, line, o = {}) => { const a = talkers[who]; caption(who, line); talkBar(); if (o.act && a && a.act) a.act(o.act); else if (a && a.act && Math.random() < .3 && a.who !== 'b') a.act('nod'); await wait(60); speak(who, line); if (a) a.talk(true); G.skip = false; T.last = [who, line];
      try { await until(() => !speech.on || G.skip); } finally { if (a) a.talk(false); } if (G.skip) hush(); G.skip = false; await wait(170); };
    T.cheer = big => { sfx(big ? 'star' : 'good'); burst(big ? 60 : 22); T.cast.e.act('hop'); }; T.show = n => { n.pulse = 2.2; }; T.each = f => until(f);
    T.fly = async (n, to, turn, sec) => { const a = n.p.slice(), r = n.r[2]; let k = 0; await until(dt => { k = Math.min(1, k + dt/sec); const e = ease.io(k); n.p = a.map((v, i) => v + (to[i] - v)*e); n.r[2] = r + (turn - r)*e; return k >= 1; }); }; T.lift = l => l.forEach(n => { n.to = [n.p[0], n.p[1] + .05, n.p[2]]; n.pulse = 1.6; });
    T.turn = async (c, h, m) => { const z = c.min.r[2], q = c.hour.r[2]; c.at(h, m); let z1 = c.min.r[2]; const q1 = c.hour.r[2]; const far = Math.abs(z1 - z); let k = 0; const D = Math.max(.3, far*.42); if (far > .01) await until(dt => { k = Math.min(1, k + dt/D); const e = ease.io(k); c.min.r[2] = z + (z1 - z)*e; c.hour.r[2] = q + (q1 - q)*e; return k >= 1; }); };
    T.roll = (n, to, s, stiff) => { const a = n.p.slice(), r0 = n.s; let k = 0; live.push(n.rolling = { n, tick: dt => { k = Math.min(1, k + dt/s); const e = ease.io(k); n.p = a.map((v, i) => v + (to[i] - v)*e); n.p[1] += Math.abs(Math.sin(k*Math.PI*2))*.05*(1 - k*.6); n.r[2] = stiff ? Math.sin(k*Math.PI*4)*.12*(1 - k) : -(to[0] - a[0])*e*22; if (typeof r0 === 'number' && r0 < 1) n.s = Math.min(1, r0 + k*4); return k >= 1; } }); };
    // the picture you're putting together, small at the top right until it's whole
    T.hang = n => { n.p = [.42, .6, -.27]; n.s = .001; n.order = 5; const deep = x => { x.order = 5; x.kids.forEach(deep); }; deep(n); root.kids.push(n); const F = Object.keys(save.did).filter(x => /^f\d/.test(x)).length; let big = 0; n.parts.forEach((p, i) => { p.a = i < F ? 1 : 0; }); const O = { count: F, show: () => { if (n.s < .01) n.grow = .17; }, away: () => { n.grow = .001; },
      find: async from => { O.show(); const i = O.count, q = n.parts[i], home = q.p.slice(), s = .17; q.a = 1; q.p = [(from[0] - n.p[0])/s, (from[1] - n.p[1])/s, (from[2] - n.p[2])/s + .2]; const a = q.p.slice(); let k = 0; q.s = 1.3; await until(dt => { k = Math.min(1, k + dt/1.1); const e = ease.io(k); q.p = home.map((v, j) => a[j] + (v - a[j])*e); q.p[1] += Math.sin(k*Math.PI)*.6; q.p[2] += Math.sin(k*Math.PI)*1.2; q.s = 1.3 - .3*e; return k >= 1; }); O.count++; top(); burst(14, n.p); },
      big: async () => { n.to = [-.03, .3, .05]; n.grow = .42; await wait(900); } }; return O; };

    /* asking. o.right: the right one, or a list of them; without it every answer is fine */
    const dark = n => { n.glow = 0; n.kids.forEach(dark); }, glowing = l => l.forEach(n => { if (n) n.can = true; }), calm = l => l.forEach(n => { if (n) { n.can = n.hov = n.pickAs = undefined; dark(n); } });
    T.ask = async o => {
      const who = o.by || 'e', right = o.right == null ? null : [].concat(o.right), tried = new Set(), nodes = o.options.map(x => x.node); let tries = 0;
      const paint = () => options(`<div class="taleo n${o.options.length}">${o.options.map((x, i) => btn('o' + i, 'o:' + i, `${o.letters === false && !tags.seen ? '' : `<i>${LETTERS[i]}</i>`}${esc(x.t)}`, (tried.has(i) ? 'gone ' : '') + (tries > 1 && right && right.includes(i) ? 'glow' : ''))).join('')}</div>`);
      const letters = o.letters === false ? [] : nodes.map((n, i) => { if (!n || n.cast) return null; const l = label(LETTERS[i], .045, '#fff', { bg: '#7b4fff' }); l.p = [n.p[0], n.p[1] + .13, n.p[2] + .02]; l.pop = i*.08; l.order = 4; if (actors.some(a => a.root === n)) l.p[1] = .5; T.add(l); return l; });
      try { for (;;) {
        await line(who, o.q, paint, () => !!G.ans, tried);
        const A = G.ask = { kind: 'ask', o, tried, hint: o.hint, t: 0, items: o.options.map((x, i) => ({ i, say: [x.t, ...(x.say || [])], card: x.card })), free: o.free }; nodes.forEach((n, i) => { if (n) { n.can = !tried.has(i); n.pickAs = i; } }); if (!G.ans) ear.start();
        const r = await answer(A); calm(nodes); if (r.help) { await help(T, A); continue; } if (r.i >= 0 && tried.has(r.i)) continue;
        if (r.i < 0) return r;
        if (!right) { sfx('good'); if (nodes[r.i]) nodes[r.i].pulse = 1; return r; }
        if (right.includes(r.i)) { star(o.id, Math.max(1, 3 - tries)); return { ...r, tries }; }
        tried.add(r.i); tries++; sfx('oops'); options(''); if (o.wrong) await o.wrong(r.i, tries);
      } } finally { calm(nodes); G.ask = null; ear.stop(); letters.forEach(l => l && T.drop(l)); }
    };
    /* picking several things. toggle: each is in or out. Otherwise each pick adds one more of it */
    T.build = async o => {
      const sel = [], nodes = o.items.map(x => x.node); let tries = 0, many = o.items.length > 6;
      const paint = () => options(`<div class="taleb ${many ? 'many' : ''}">${o.items.map((x, i) => btn('o' + i, 'o:' + i, `${!many && tags.seen ? `<i>${LETTERS[i]}</i>` : ''}${esc(x.t)}`, o.toggle && sel.includes(i) ? 'on' : '')).join('')}</div><div class="talebd"><span>${esc(o.status ? o.status(sel) : '')}</span>${o.toggle ? '' : btn('undo', 'undo', 'Take one back')}${btn('done', 'done', 'Done', 'pri')}</div>`);
      const flip = i => { if (o.toggle) { const k = sel.indexOf(i); if (k < 0) sel.push(i); else sel.splice(k, 1); sfx('pop'); o.change && o.change(i, k < 0, sel); } else if (sel.length < (o.max || 20)) { sel.push(i); o.change && o.change(i, true, sel); } };
      try { for (;;) {
        await line(o.by || 'e', o.q, paint, () => !!G.ans); ear.start();
        for (;;) { const A = G.ask = { kind: 'build', o, hint: o.hint, t: 0, items: o.items.map((x, i) => ({ i, say: [x.t, ...(x.say || [])] })), build: true }; nodes.forEach((n, i) => { if (n) { n.can = true; n.pickAs = i; } }); paint(); const r = await answer(A);
          if (r.help) { calm(nodes); await help(T, A); break; } if (r.undo) { const i = sel.pop(); if (i != null) { sfx('pop'); o.change && o.change(i, false, sel); } continue; } if (!r.done) { flip(r.i); continue; }
          calm(nodes); if (o.ok(sel)) { star(o.id, Math.max(1, 3 - tries)); return sel; } tries++; sfx('oops'); ear.stop(); options(''); G.ask = null; if (o.wrong) await o.wrong(sel.slice(), tries); if (tries > 1 && o.hint) await T.say('e', o.hint); break; }
      } } finally { calm(nodes); G.ask = null; ear.stop(); }
    };
    // the question itself: the answers are there while it's still being read, and answering early is fine
    async function line(who, q, paint, early, tried) { const a = talkers[who]; caption(who, q); paint(); G.ans = null; G.ask = { kind: 'wait', tried }; T.last = [who, q]; await wait(60); speak(who, q); if (a) { a.talk(true); if (a.act) a.act('nod'); } G.skip = false; try { await until(() => !speech.on || G.skip || early()); } finally { if (a) a.talk(false); } if (early() || G.skip) hush(); lightWord(1e3); G.skip = false; }
    const answer = async A => { for (;;) { await until(() => G.ans || G.aside); if (!G.ans && G.aside) { const [w, l] = G.aside, q = T.last; G.aside = null; ear.stop(); G.ask = { kind: 'wait' }; const o = optWas; await T.say(w, l); caption(...q); options(o); T.last = q; G.ask = A; ear.start(); continue; } const a = G.ans; G.ans = null; G.aside = null; return a; } };
    async function help(T, A) { ear.stop(); options(''); await T.say('e', A.hint || 'Take your time. Every answer is a good way to find out.'); }
    T.actors = actors; return T;
  }
  const fresh = n => { if (n.pop != null) { n.k = 0; n.popT = -n.pop; } n.kids.forEach(fresh); };

  /* ---------- things that move by themselves ---------- */
  function alive(n, dt, up = 0) {
    if (n.pop != null) { n.popT = (n.popT || 0) + dt; const x = clamp(n.popT/.5, 0, 1), e = x <= 0 ? 0 : ease.back(x); if (n.geo === 'card') { n.k = x <= 0 ? .0001 : 1; n.r[0] = -(1 - e)*Math.PI*.5; } else n.k = Math.max(.0001, e); if (x >= 1) { n.pop = null; n.k = 1; if (n.geo === 'card') n.r[0] = 0; } }
    if (n.leave) { n.k = Math.max(0, (n.k ?? 1) - dt/(n.leave*.36)); if (n.k <= 0) { n.gone = !n.keep; n.vis = false; n.leave = 0; } }
    if (n.to) { const q = 1 - Math.exp(-dt*9); let d = 0; n.p = n.p.map((v, i) => { const s = (n.to[i] - v)*q; d += Math.abs(n.to[i] - v); return v + s; }); if (d < .0008) { n.p = n.to.slice(); n.to = null; } }
    if (n.grow) { n.s += (n.grow - n.s)*(1 - Math.exp(-dt*6)); if (Math.abs(n.s - n.grow) < .001) { n.s = n.grow; n.grow = 0; } }
    if (n.pulse > 0) { n.pulse -= dt; n.glow = Math.max(0, Math.sin(n.pulse*9))*.32; if (n.pulse <= 0) n.glow = 0; }
    else if (n.can) n.glow = n.hov ? .2 : .04 + .04*Math.sin(now()/330);
    const g = (n.geo ? n.glow : 0) || up; for (const c of n.kids) { if (n.glow && c.geo && !c.can) c.glow = n.glow; else if (n.can !== undefined || n.pulse !== undefined) { if (c.geo && !n.glow) c.glow = 0; } alive(c, dt, g); if (n.glow && !n.geo) for (const q of c.kids) if (q.geo) q.glow = n.glow; }
    if (n.kids.some(c => c.gone)) n.kids = n.kids.filter(c => !c.gone);
  }

  /* ---------- little stars and confetti ---------- */
  let bits = []; const CONF = ['#ffd54a', '#7b4fff', '#2ee9a5', '#ff5e7e', '#5ad1ff', '#fff'];
  function burst(n, at = [-.02, .3, .15]) { for (let i = 0; i < n; i++) bits.push({ p: at.slice(), v: [(Math.random() - .5)*1.1, Math.random()*.9 + .25, (Math.random() - .5)*.7], t: 0, T: .9 + Math.random()*.8, c: CONF[i % 6], r: Math.random()*6, w: (Math.random() - .5)*10, s: i % 3 ? 0 : 1 }); if (bits.length > 160) bits.splice(0, bits.length - 160); }

  /* ---------- where the stage stands in the room ---------- */
  // o: the middle of its floor, metres; yaw: which way it faces; w: how wide, metres
  const A = { o: [0, 0, -1], yaw: 0, rake: 0, w: .9, by: '', M: null, card: 0, seen: 0, to: null };
  const fitTan = () => E0.w/2/(E0.persp || 600);
  function placeStage() {                                    // in front of you, a bit below your eyes
    const H = head(), yaw = H.yaw, d = 1.2, f = fitTan(), v = Math.atan(E0.h/2/(E0.persp || 600)), q = clamp(v/(27*D2R), .8, 1.3), w = Math.min(.92*q, 2*f*d/(1.06 + .66*f)), look = clamp(H.pitch, -12*D2R, 25*D2R)*.7;
    // tipped towards you a little, like a book on a stand, so that you see the floor and what lies on the tables
    A.big = q; A.rake = 17*D2R; Object.assign(A, { w, yaw, by: 'room', to: null, M: null }); const front = -(d - .33*w*Math.cos(A.rake))*Math.tan(10.5*D2R*q) + .33*w*Math.sin(A.rake); A.o = H.pos.map((x, i) => x + [-Math.sin(yaw)*d, front + Math.tan(look)*d, -Math.cos(yaw)*d][i]); placeBar();
  }
  const head = () => D.head;
  function placeBar(glide) {
    const b = WIN.talebar, H = head(), v = A.o.map((x, i) => x - H.pos[i]), d = Math.hypot(v[0], v[2]) || .5, yaw = Math.atan2(-v[0], -v[2]), low = Math.atan2(v[1] - .02 - .33*A.w*Math.sin(A.rake), d - .33*A.w*Math.cos(A.rake)), high = Math.atan2(v[1] + .72*A.w, d + .2*A.w), s = Math.min(A.by === 'room' ? A.big || 1 : 1, fitTan()*2*.97/.78), half = Math.atan(.125*s);
    const below = low - half*2 > -46*D2R, pitch = below ? low - half - 1.2*D2R : high + half + 1.5*D2R; b.o = H.pos.slice(); b.s = s; b.dist = 1000;
    if (glide) { b.yaw += Math.atan2(Math.sin(yaw - b.yaw), Math.cos(yaw - b.yaw))*glide; b.pitch += (pitch - b.pitch)*glide; } else { b.yaw = yaw; b.pitch = pitch; }
  }
  const model = () => A.M || (A.M = matrix(A.o, [A.rake, A.yaw, 0], A.w));

  /* ---------- printed cards (AprilTags), read by tag-worker.js ---------- */
  const tags = { w: null, ready: false, busy: false, next: 0, seen: false, at: {}, fail: false, ms: 0, looks: 0, every: 200, lastT: 0 };
  // how wide a card's black square is, metres: the big card 12 cm, the photo cards an inch and a half, the others 6 cm
  const sizeOf = i => i === CARD.STAGE ? .12 : i === CARD.STORY || FUN.shows[i] ? .0381 : .06;
  const cardsOn = () => P.opt.cards && S.env === 'reality' && D.hasCam();
  function tagStart() { if (tags.w || tags.fail || !cardsOn()) return; try { const w = tags.w = new Worker('tag-worker.js'); w.onerror = e => { e.preventDefault && e.preventDefault(); console.warn('cards', e.message); tags.fail = true; tags.busy = false; }; w.onmessage = ({ data: m }) => { if (m.type === 'ready') tags.ready = true; else if (m.type === 'fail') { console.warn('cards', m.error); tags.fail = true; } else if (m.type === 'tags') { const q = now(); tags.busy = false; tags.ms = m.ms; tags.looks++; tags.every += (clamp(q - (tags.lastT || q), 50, 1500) - tags.every)*.3; tags.lastT = q; tags.next = now() + Math.max(45, m.ms*.8); const f = tags.frame; if (f && G.active) for (const x of m.list) saw(x, f); } }; } catch (e) { console.warn('cards', e); tags.fail = true; } }
  function tagStop() { if (tags.w) tags.w.terminate(); Object.assign(tags, { w: null, ready: false, busy: false, seen: false, at: {} }); }
  async function tagLook() {
    if (!tags.ready || tags.busy || tags.fail || now() < tags.next || !cardsOn()) return; const m = D.viewMap(); if (!m) return; tags.busy = true;
    try { const vw = Math.min(m.vw, m.e.w/m.sc), vh = Math.min(m.vh, m.e.h/m.sc), s = Math.min(1, (tags.looks % 4 === 3 && !tags.seen ? 960 : 640)/Math.max(vw, vh)), W = Math.round(vw*s), H = Math.round(vh*s), q = head().q.slice(), pos = head().pos.slice();
      const bmp = await createImageBitmap(E0.video, (m.vw - vw)/2, (m.vh - vh)/2, vw, vh, { resizeWidth: W, resizeHeight: H, resizeQuality: 'low' }); tags.frame = { q, pos, mir: m.mir, t: now() }; tags.w.postMessage({ type: 'look', bmp, f: m.persp/m.sc*s }, [bmp]); } catch (e) { tags.busy = false; tags.next = now() + 500; }
  }
  // one card in one look: x = { id, sure, t: [x, y, z] in card widths from the camera, up: the card's own up, out: which way it faces }
  function saw(x, f) {
    const n = now(), c = tags.at[x.id] || (tags.at[x.id] = { first: n, last: 0, looks: 0, fired: false }); if (n - c.last > Math.max(650, tags.every*3.4)) { c.first = n; c.looks = 0; c.fired = false; if (n - c.last > 2500) c.began = false; } c.last = n; c.looks++; const mm = f.mir ? -1 : 1, z = sizeOf(x.id);
    c.p = qRot(f.q, [x.t[0]*z*mm, -x.t[1]*z, -x.t[2]*z]).map((v, i) => v + f.pos[i]); c.up = qRot(f.q, [x.up[0]*mm, -x.up[1], -x.up[2]]); c.out = qRot(f.q, [x.out[0]*mm, -x.out[1], -x.out[2]]);
    if (!tags.seen && c.looks > 1) { tags.seen = true; top(); if (G.ask && G.phase === 'play') G.repaint = true; }
    // a card that begins something: the story, or one of the shows. It has to go away for a while before it can begin again
    const starts = isStory(x.id) || FUN.shows[x.id]; if (starts) {
      if (!c.began && c.looks > 1 && n - c.first > 180 && (G.phase !== 'play' && G.phase !== 'paused' || G.show && G.show !== x.id && !isStory(x.id)) && !(G.phase === 'title' && n - G.titleT < 1200) && WIN.talemenu.open !== (G.phase === 'play')) { c.began = true; sfx('card'); if (isStory(x.id)) { D.toast('Story card found'); begin(!!P.run[G.adv.id + P.opt.level]); } else show(x.id); }
      if (isStory(x.id) ? !G.show : G.show === x.id) stand(c, f); return;
    }
    if (c.looks < 2 || n - c.first < 180 || c.fired || G.phase !== 'play') return;
    const say = a => { c.fired = true; sfx('card'); reply(a, 'card'); }, q = G.ask;
    if (x.id === CARD.HELP) { if (q && q.kind !== 'wait') say({ help: true }); } else if (x.id === CARD.DONE) { if (q && q.build) say({ done: true }); else if (!q) { c.fired = true; G.skip = true; } }
    else if (q && q.items) { const name = (G.adv.cards || {})[x.id], i = name ? q.items.findIndex(y => y.card === name) : x.id >= 1 && x.id <= 4 && !q.items.some(y => y.card) ? x.id - 1 : -1; if (i >= 0 && i < q.items.length && (!q.build || q.items.length <= 4)) say({ i }); }
  }
  // the stage stands on the story card, always upright and turned towards you. Turn the card and the stage turns a little too
  function stand(c, f) {
    if (c.looks < 2) return; const H = head(), v = c.p.map((x, i) => x - f.pos[i]), d = Math.hypot(...v); if (d < .12 || d > 3) return; const flat = c.out[1] > .55, face = Math.atan2(-v[0], -v[2]);
    let twist = 0; if (flat) { const a = Math.atan2(-c.up[0], -c.up[2]) - face; twist = clamp(Math.atan2(Math.sin(a), Math.cos(a)), -.7, .7); if (Math.abs(twist) < .12) twist = 0; }
    const want = { o: c.p.slice(), yaw: face + twist, w: A.by === 'card' && Math.abs(d - A.d) < d*.45 ? A.w : clamp(d*.86, .24, 1) }; if (!flat) want.o[1] -= .07; if (A.by !== 'card' || Math.hypot(...want.o.map((x, i) => x - A.o[i])) > .5) { const first = A.by !== 'card'; Object.assign(A, want, { by: 'card', d, M: null, to: null, rake: 0 }); placeBar(); if (first && G.phase === 'play') D.toast('The stage stands on your card'); } else { A.to = want; A.d = d; } A.seen = now();
  }
  function settle(dt) {                                      // follow the card smoothly: calm when it lies still, quick when it's moved
    if (!A.to) return; const e = Math.hypot(...A.to.o.map((x, i) => x - A.o[i])), dy = Math.atan2(Math.sin(A.to.yaw - A.yaw), Math.cos(A.to.yaw - A.yaw)), q = 1 - Math.exp(-dt*(1.5 + Math.min(14, e*260))); A.o = A.o.map((x, i) => x + (A.to.o[i] - x)*q); A.yaw += dy*(1 - Math.exp(-dt*(1 + Math.min(8, Math.abs(dy)*14)))); A.M = null; if (e > .015) placeBar(1 - Math.exp(-dt*3)); if (now() - A.seen > 900) A.to = null;
  }

  /* ---------- answers out loud: it listens only while a question waits ---------- */
  const NUM = { zero: 0, one: 1, won: 1, two: 2, to: 2, too: 2, three: 3, tree: 3, four: 4, for: 4, five: 5, six: 6, seven: 7, eight: 8, ate: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 }, TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  function norm(s) { const w = String(s).toLowerCase().replace(/[’']/g, '').replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/), o = []; for (let i = 0; i < w.length; i++) { const x = w[i]; if (x in TENS) { const n = NUM[w[i + 1]]; if (n > 0 && n < 10) { o.push(TENS[x] + n); i++; } else o.push(TENS[x]); } else o.push(x in NUM ? NUM[x] : x); } return o.map(String); }
  const has = (a, b) => { for (let i = 0; i + b.length <= a.length; i++) if (b.every((x, j) => a[i + j] === x)) return true; return false; };
  function match(q, said) {
    const w = norm(said); if (!w[0]) return null; const j = w.join(' '); if (/^(help|hint|i dont know|i do not know|dont know)( please| me)?$/.test(j) || /\b(give me a hint|help me)\b/.test(j)) return { help: true }; if (q.build && /\b(done|finished|ready|thats it)\b/.test(j)) return { done: true }; if (q.build && /\b(undo|take 1 back|remove)\b/.test(j)) return { undo: true };
    if (/^(say (it|that) )?again$|^repeat( that)?$|^what$/.test(j)) return { again: true };
    const L = j.match(/^(?:(?:letter|answer|option|number|its|i pick|i choose) )?([abcd]|be|bee|see|sea)$/); if (L && q.items.length <= 4) { const i = LETTERS.indexOf(({ be: 'B', bee: 'B', see: 'C', sea: 'C' })[L[1]] || L[1].toUpperCase()); if (i < q.items.length) return { i }; }
    let best = null, bl = 0; for (const it of q.items) for (const s of it.say) { const n = norm(s), l = n.join('').length + n.length; if (n[0] && l > bl && has(w, n)) { bl = l; best = it.i; } } if (best != null && !(q.free && best === 1 && w.length > 3)) return { i: best };
    if (q.free && w.length > 1) return { i: -1, said, rude: /\b(stupid|dumb|ugly|hate|bad|give|stop|shut|worst|idiot|now)\b/.test(j) }; return null;
  }
  const ear = { on: false, rec: null, asked: false, ok: null, bad: 0,
    get can() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }, want: () => ear.can && (P.opt.hear == null ? ear.ok === true : P.opt.hear) && ear.bad < 3,
    start() { if (ear.rec || !ear.want() || !G.active) return; const SR = window.SpeechRecognition || window.webkitSpeechRecognition, r = new SR(); D.VOICE.pause('ostory'); r.lang = navigator.language && /^en/i.test(navigator.language) ? navigator.language : 'en-US'; r.interimResults = false; r.continuous = true; r.maxAlternatives = 4;
      r.onstart = () => { if (ear.rec === r) { ear.on = true; top(); } }; r.onresult = ev => { if (ear.rec !== r) return; for (let i = ev.resultIndex; i < ev.results.length; i++) { const R = ev.results[i]; if (!R.isFinal) continue; let a = null; for (let q = 0; q < R.length && !a; q++) a = G.ask && G.ask.items ? match(G.ask, R[q].transcript) : null; const said = R[0].transcript.trim(); ear.bad = 0; if (/^(go )?(back )?home$|^(pause|stop|quit|exit)( the)?( story| game)?$/.test(said.toLowerCase())) return pause(); if (a && a.again) { again(); return; } if (a) return reply(a, 'voice'); const h = (G.adv.overhear || []).find(x => R[0].transcript.match(x[0])); if (h && G.ask && G.ask.items) { G.aside = h.slice(1); return; } if (said) D.toast(`I heard “${said.slice(0, 40)}”`, 1600); } };
      r.onerror = ev => { if (/not-allowed|service|audio-capture/.test(ev.error)) { ear.bad = 9; P.opt.hear = false; } else if (ev.error === 'network') ear.bad++; }; r.onend = () => { if (ear.rec !== r) return; ear.rec = null; ear.on = false; top(); if (G.ask && G.phase === 'play') setTimeout(() => G.ask && G.phase === 'play' && ear.start(), 350); };
      ear.rec = r; try { const go = () => { if (ear.rec === r) try { r.start(); } catch { ear.rec = null; } }; setTimeout(go, 120); } catch { ear.rec = null; } },
    stop() { const r = ear.rec; ear.rec = null; if (ear.on) { ear.on = false; top(); } if (r) try { r.onend = null; r.abort(); } catch {} D.VOICE.resume('ostory'); } };
  const micState = () => { try { navigator.permissions.query({ name: 'microphone' }).then(p => { ear.ok = p.state === 'granted'; }).catch(() => {}); } catch {} };

  /* ---------- answering ---------- */
  function reply(a, by) { const q = G.ask; if (!q || G.phase !== 'play') return; if (q.kind === 'wait' && a.i == null && !a.done) { if (a.help) return; } if (q.tried && q.tried.has(a.i)) return; if (q.items && a.i >= q.items.length) return; G.used = by; G.ans = a; }
  function again() { if (t && t.last && G.phase === 'play') { const [w, l] = t.last; caption(w, l); speak(w, l); } }

  /* ---------- looking at something until the ring closes ---------- */
  const LOOK = 1.6; let handT = -1e9;
  // on when your hands aren't being read: nobody has to know there's another way before they need it
  const looking = () => P.opt.look && stereo() && G.phase === 'play' && G.ask && G.ask.items && (D.handsFailed() || (G.ask.t > 5 && now() - handT > 4000) || G.used === 'look');
  function lookTick(dt, aim) {
    if (D.handSeen()) { handT = now(); if (G.used === 'look' && D.pinching()) G.used = ''; } let key = ''; if (looking()) { if (aim.el && /^tale:(o\d|done|undo)/.test(aim.el.dataset.k || '')) key = aim.el.dataset.k; else if (hov && !aim.el) key = 'n:' + hov.pickAs; }
    if (G.ask !== G.dwellFor) { const same = G.dwellFor && G.ask && G.dwellFor.o === G.ask.o; G.dwellFor = G.ask; if (!same) { G.dwellKey = key; G.dwell = -1; return; } }      // what you happened to be looking at when the question came doesn't count: look away and back
    if (key !== G.dwellKey) { if (!key && G.dwell > 0 && (G.offT = (G.offT || 0) + dt) < .12) return; G.dwellKey = key; G.dwell = 0; G.offT = 0; return; } G.offT = 0; if (!key || G.dwell < 0) return;
    G.dwell += dt; if (G.dwell >= LOOK) { G.dwell = -1; const m = key.match(/^tale:o(\d+)$/) || key.match(/^n:(\d+)$/); D.click(); reply(m ? { i: +m[1] } : key === 'tale:done' ? { done: true } : { undo: true }, 'look'); }
  }

  /* ---------- the thing you're aiming at on the stage ---------- */
  let hov = null; const V3 = (m, p) => [m[0]*p[0] + m[4]*p[1] + m[8]*p[2] + m[12], m[1]*p[0] + m[5]*p[1] + m[9]*p[2] + m[13], m[2]*p[0] + m[6]*p[1] + m[10]*p[2] + m[14]];
  function px(e, p) { const H = head(), v = qRot(qConj(H.q), p.map((x, i) => x - H.pos[i])); return v[2] < -.05 ? [e.w/2 + e.persp*(v[0] - e.off/1000)/-v[2], e.h/2 - e.persp*v[1]/-v[2], e.persp/-v[2]] : null; }
  function pickAt(pt) {
    let best = null, bd = 1; const go = n => { if (!n.vis || (n.k != null && n.k < .5)) return; if (n.can && n.M) { const c = px(E0, V3(n.M, n.pc || [0, n.geo === 'card' ? .5 : 0, 0])); if (c) { const r = Math.max(26, (n.pr || .06)*A.w*c[2]), d = n.pb ? Math.max(Math.abs(pt[0] - c[0])/(n.pb[0]*A.w*c[2]), Math.abs(pt[1] - c[1])/(n.pb[1]*A.w*c[2])) : Math.hypot(pt[0] - c[0], pt[1] - c[1])/r; if (d < bd) { bd = d; best = n; } } } n.kids.forEach(go); }; go(root); return best;
  }
  function pinch(src) { const pt = src.id === 'touch' ? [src.x, src.y] : D.aim().pt, n = pickAt(pt); if (n) { D.click(); reply({ i: n.pickAs }, src.id === 'touch' ? 'touch' : 'pinch'); } }

  /* ---------- menus ---------- */
  const LOGO = name => `<div class="talelogo">oStory</div><div class="taletitle">${esc(name || G.adv.title)}</div>`, row = b => `<div class="gs-btns">${b.join('')}</div>`, mb = (id, a, l, pri) => btn('m' + id, a, l, pri ? 'pri' : '');
  function menu(page = G.page) {
    G.page = page; const a = G.adv, saved = P.run[bk()], best = BEST[bk()] | 0, ends = P.ends[a.id] || [], on = (v, s = 'on', n = 'off') => v ? s : n; let h;
    if (page === 'title') h = D.startHTML({ logo: LOGO(), tag: esc(a.tag), about: esc(a.about), extra: `<p class="taleage">Learn ${esc(a.teaches[0].toLowerCase() + a.teaches.slice(1))}.${stereo() ? ' Under 13? Play it handheld, without the headset.' : ''}</p>${P.opt.cards && cardsOn() && !tags.fail ? '<p class="taleage">Printed the cards? Show me the story card to begin.</p>' : ''}`, best: `${best ? `Best: <b>★ ${best} of ${most()}</b>` : 'No stars yet'} · Endings found: <b>${ends.length} of ${a.endings.length}</b>`,
      buttons: [...(saved ? [{ key: 'tale:mcont', act: 'tale:continue', label: 'Continue', pri: true }] : []), { key: 'tale:mstart', act: 'tale:start', label: saved ? 'Start over' : 'Start', pri: !saved && !!P.tut }, { key: 'tale:mtut', act: 'tale:tut', label: 'Tutorial', pri: !saved && !P.tut }, { key: 'tale:mlev', act: 'tale:level', label: a.levels[P.opt.level] }, { key: 'tale:mcards', act: 'tale:shows', label: 'Card shows' }, { key: 'tale:mopt', act: 'tale:options', label: 'Options' }, { key: 'tale:mquit', act: 'tale:quit', label: 'Back to oVision UnPro' }] });
    if (page === 'options') h = `${LOGO()}<div class="gs-tag">Options</div>${row([mb('v', 'o-voice', `Voices: ${on(P.opt.voice)}`), mb('mu', 'o-music', `Music: ${on(P.opt.music)}`), mb('lk', 'o-look', `Look to pick: ${on(P.opt.look)}`), mb('hr', 'o-hear', `Answer out loud: ${on(P.opt.hear == null ? ear.ok : P.opt.hear)}`), mb('cd', 'o-cards', `Read printed cards: ${on(P.opt.cards)}`)])}<p class="gs-about">Look to pick: when your hands aren’t seen, look at an answer until the ring closes. Answer out loud: it listens only while a question waits, and your words go to the browser’s own speech service, like voice commands.</p>${row([mb('back', 'menu', 'Back', 1)])}`;
    if (page === 'shows') h = `${LOGO('Card shows')}<p class="gs-about">Short and silly, one for each photo card. Hold up a card, or pick one here. No card needed.</p><div class="gs-btns taleshows">${Object.entries(FUN.shows).map(([i, x]) => mb('s' + i, 'show:' + i, esc(x.name), P.seen && P.seen[i] ? 0 : 1)).join('')}</div>${row([mb('print', 'cards', 'About printed cards'), mb('back', 'menu', 'Back')])}`;
    if (page === 'showdone') h = `${LOGO(FUN.shows[G.shown].name)}<div class="gs-tag">That was it. Certification: pending</div>${G.learned ? `<div class="talebig">★ ${G.learned.n}<small> of ${G.learned.most}</small></div>${G.learned.fresh ? '<div class="ccnew">🏆 NEW BEST</div>' : ''}` : ''}${row([mb('ag', 'show:' + G.shown, 'Again', 1), mb('more', 'shows', 'More card shows', 1), mb('menu', 'menu', 'Main menu')])}`;
    if (page === 'cards') h = `${LOGO()}<div class="gs-tag">Printed cards</div><p class="gs-about">You don’t need them. With them, the theatre stands on your table, and you can answer by showing a card.</p><p class="gs-about"><b>Print them</b> on a phone or computer: <b>oddly-inc.com/vision/story-cards.pdf</b><br>Three pages, black and white. Print at full size, on plain paper, then cut them out. You can tape a card to a toy or a box.</p><p class="gs-about">Lay the theatre card on the table, about an arm’s length away, in good light. A small photo card reads best about 10 inches (25 cm) in front of you. ${tags.fail ? 'The card reader could not start on this phone.' : cardsOn() ? seeing() ? `<b>I can see ${esc(seeing())}.</b>` : 'I don’t see a card yet.' : 'The camera is off, so cards can’t be read now.'}</p>${row([...(!stereo() ? [mb('pdf', 'pdf', 'Open the cards')] : []), mb('back', 'shows', 'Back', 1)])}`;
    if (page === 'voices') h = `${LOGO()}<div class="gs-tag">Getting the voices</div><div class="talebig">${Math.round(pack.got*100)}<small>%</small></div><p class="gs-about">About 5 MB, only this once. After that they stay on this phone.</p>${row([mb('nov', 'novoice', 'Start without voices'), mb('back', 'menu', 'Back')])}`;
    if (page === 'pause') h = `${LOGO()}<div class="gs-tag">Paused</div>${row([mb('res', 'resume', 'Resume', 1), mb('again', 'closer', 'Bring the stage here'), ...(P.tutoring || G.show ? [] : [mb('vo', 'o-voice', `Voices: ${on(P.opt.voice)}`), mb('mu', 'o-music', `Music: ${on(P.opt.music)}`)]), mb('menu', 'menu', 'Main menu')])}<p class="taleage">${G.show ? '' : 'Your place is kept each time you finish a floor.'}</p>`;
    if (page === 'tutdone') h = `${LOGO()}<div class="gs-tag">Tutorial complete</div><p class="gs-about">That is all of it. No answer ends the story. If one is wrong, you find out why and try again.</p>${row([mb('st', 'start', 'Start', 1), mb('menu', 'menu', 'Main menu')])}`;
    if (page === 'over') { const o = G.over; h = `${LOGO()}<div class="gs-tag">The end: ${esc(a.endings[o.ending])}</div><div class="talebig">★ ${o.stars}<small> of ${most()}</small></div><div class="ccnew">${o.fresh ? '🏆 NEW BEST' : `Best: ★ ${best}`}</div><p class="gs-about">Official <b>${esc(o.badge || 'Checker')}</b> of Oddly, Inc. You checked a quarter of a lasagna (1 of 4 pieces), of a dollar (25¢), of an hour (15 minutes) and of a year (3 months).</p><p class="taleage">Endings found: ${a.endings.map((e, i) => ends.includes(i) ? `<b>${esc(e)}</b>` : '???').join(' · ')}${stereo() ? '<br>A good moment to take the headset off for a while.' : ''}</p>${row([mb('ag', 'start', 'Play again', 1), ...(P.opt.level === 1 ? [mb('l2', 'next', `Try ${esc(a.levels[2].toLowerCase())}`)] : []), mb('menu', 'menu', 'Main menu')])}`; }
    html('talemenu', h); const w = WIN.talemenu; w.box = null; w.wsize = null; w.layers = []; if (!w.open || page === 'pause' || page === 'over') { D.placeInFront(w); } w.open = true; w.s = Math.min(1, fitTan()*2*.96/.62); D.focusWin(w);
  }
  // the card that's in view right now, by name
  const NAMES = { 0: 'The Missing Quarter', 1: 'card A', 2: 'card B', 3: 'card C', 4: 'card D', 5: 'the Help card', 6: 'the Done card', 7: 'the theatre card' }, seeing = () => { let b = null; for (const i in tags.at) if (now() - tags.at[i].last < 1500 && (!b || tags.at[i].last > tags.at[b].last)) b = i; return b == null ? '' : NAMES[b] || (FUN.shows[b] ? 'the ' + FUN.shows[b].name + ' card' : 'the Level ' + b + ' card'); };
  const closeMenu = () => { WIN.talemenu.open = false; D.unfocus(WIN.talemenu); };

  /* ---------- beginning, stopping, ending ---------- */
  function halt() { run++; hush(); ear.stop(); letGo(); G.ask = null; G.ans = null; t = null; root.kids = []; bits = []; live = []; hov = null; options(''); capWas = topWas = ''; }
  function begin(cont, fn, id0 = 0) {
    halt(); G.show = id0; G.adv = id0 ? FUN : home; if (P.opt.voice && pack.state === 'load') { G.phase = 'title'; G.after = [cont, fn, id0]; return menu('voices'); } closeMenu(); micState(); const id = bk(); if (!cont || !P.run[id]) P.run[id] = { did: {}, stars: {}, kept: {} }; if (fn && !id0) P.tutoring = 1; else delete P.tutoring; const save = fn ? { did: {}, stars: {}, kept: {} } : P.run[id]; G.phase = 'play'; G.stars = 0; if (!fn) store();
    if (A.by !== 'card' || now() - A.seen > 4000) placeStage(); const b = WIN.talebar; b.open = true; b.box = null; b.wsize = null; b.layers = []; placeBar(); D.focusWin(b); caption('e', ''); stage.start(); t = teller(G.adv, save); top(); const my = run, T = t;
    (fn || (x => G.adv.run(x)))(T).then(r => { if (my !== run) return; id0 ? showDone(id0, r) : fn ? tutDone() : over(r || {}, T, id); }).catch(e => { if (e === STOP || my !== run) return; console.error('story', e); D.toast('The story tripped over something. Your place is kept.', 4000); toMenu(); });
  }
  const home = G.adv, show = i => begin(false, T => FUN.shows[i].run(T), +i);
  function showDone(i, r) { const n = G.stars, id = 'card' + i + '-' + (r && r.key); G.learned = r && r.most ? { n, most: r.most, fresh: n > (BEST[id] | 0) } : null; if (G.learned && G.learned.fresh) { BEST[id] = n; try { localStorage.setItem(KEY + '-best', JSON.stringify(BEST)); } catch {} } (P.seen = P.seen || {})[i] = 1; store(); halt(); G.shown = i; G.show = 0; G.adv = home; G.phase = 'title'; G.titleT = now(); WIN.talebar.open = false; menu('showdone'); }
  function over(r, T, id) { const a = G.adv, e = P.ends[a.id] = P.ends[a.id] || [], n = G.stars, badge = T.kept('badge'); if (!e.includes(r.ending)) e.push(r.ending); const fresh = n > (BEST[id] | 0); if (fresh) { BEST[id] = n; try { localStorage.setItem(KEY + '-best', JSON.stringify(BEST)); } catch {} } delete P.run[id]; store(); G.over = { ending: r.ending | 0, stars: n, fresh, badge }; halt(); G.phase = 'over'; WIN.talebar.open = false; sfx('star'); menu('over'); }
  function tutDone() { P.tut = 1; delete P.tutoring; store(); halt(); G.phase = 'tutdone'; WIN.talebar.open = false; menu('tutdone'); }
  function toMenu() { halt(); G.show = 0; G.adv = home; G.phase = 'title'; G.titleT = now(); WIN.talebar.open = false; menu('title'); }
  function pause() { if (G.phase !== 'play') return; G.phase = 'paused'; hush(); ear.stop(); menu('pause'); }
  function resume() { if (G.phase !== 'paused') return; closeMenu(); G.phase = 'play'; if (t && t.last) { if (!G.ask || G.ask.kind === 'wait') speak(...t.last); else ear.start(); } }
  function launch() { if (G.active) return; G.active = true; document.body.classList.add('tale'); for (const w of Object.values(WIN)) if (!w.id.startsWith('tale')) { w.open = false; D.unfocus(w); } A.by = ''; D.audio(); stage.start(); micState(); tagStart(); getVoices(); toMenu(); }
  function clear() { for (const e of eyes) { const c = e.actx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, e.ar.width, e.ar.height); } }
  function quit() { halt(); G.active = false; G.phase = 'title'; tagStop(); closeMenu(); WIN.talebar.open = false; D.unfocus(WIN.talebar); document.body.classList.remove('tale'); clear(); stage.stop(); D.showHome(); }
  function act(v) {
    if (v.startsWith('o:')) return reply({ i: +v.slice(2) }, 'press'); if (v === 'done') return reply({ done: true }, 'press'); if (v === 'undo') return reply({ undo: true }, 'press'); if (v === 'help') return G.ask && G.ask.items ? reply({ help: true }, 'press') : undefined; if (v === 'skip') { G.skip = true; return; } if (v === 'again') return again();
    if (v === 'novoice') { const a = G.after || []; pack.state = 'later'; return begin(...a); } if (v === 'start') return begin(false); if (v === 'continue') return begin(true); if (v === 'tut') return begin(false, tutorial); if (v === 'next') { P.opt.level = 2; store(); return begin(false); } if (v === 'menu') return G.phase === 'title' ? menu('title') : toMenu(); if (v === 'quit') return quit(); if (v === 'pause') return pause(); if (v === 'resume') return resume();
    if (v.startsWith('show:')) return show(v.slice(5)); if (v === 'level') { P.opt.level = 3 - P.opt.level; store(); return menu('title'); } if (v === 'cards' || v === 'options' || v === 'shows') { tagStart(); return menu(v); } if (v === 'closer') { if (t) placeStage(); return resume(); } if (v === 'pdf') { try { window.open('story-cards.pdf', '_blank'); } catch {} return; }
    if (v.startsWith('o-')) { const o = v.slice(2); if (o === 'hear') { P.opt.hear = !(P.opt.hear == null ? ear.ok : P.opt.hear); ear.bad = 0; if (P.opt.hear && ear.ok !== true && navigator.mediaDevices) navigator.mediaDevices.getUserMedia({ audio: true }).then(s => { s.getTracks().forEach(x => x.stop()); ear.ok = true; }).catch(() => { P.opt.hear = false; store(); D.toast('The microphone isn’t allowed. Everything else still works.', 3000); if (G.page === 'options') menu(); }); } else P.opt[o] = !P.opt[o]; if (o === 'cards') P.opt.cards ? tagStart() : tagStop(); if (o === 'voice' && !P.opt.voice) hush(); store(); return menu(); }
  }

  /* ---------- the tutorial: the Elevator shows how to answer ---------- */
  async function tutorial(T) {
    const { e } = T.cast; await T.scene('lobby'); e.at(-.3, .05); e.floor('?'); T.enter(e); await wait(500);
    await T.say('e', 'Hello. I am the Elevator. I will show you how to answer.', { act: 'nod' });
    await T.ask({ by: 'e', q: stereo() ? 'Look at a button and pinch, thumb to finger. Pick B.' : 'Tap a button to answer. Pick B.', options: [{ t: 'Not this one' }, { t: 'This one' }, { t: 'Not this one' }], right: 1, wrong: () => T.say('e', 'That was not B. No problem. Wrong answers only show you something.') }); T.cheer();
    const c = [1, 5, 25].map((v, i) => coin(v, { p: [-.06 + i*.14, .09, .1], s: 1.5, pr: .07, pop: i*.1 })); T.add(...c);
    await T.ask({ by: 'e', q: `You can also pick things on the stage. ${stereo() ? 'Look at' : 'Tap'} the biggest coin${stereo() ? ' and pinch' : ''}.`, options: [{ t: 'Small', node: c[0] }, { t: 'Middle', node: c[1] }, { t: 'Biggest', node: c[2] }], right: 2, wrong: i => T.say('e', 'There is a bigger one.') }); T.cheer(); T.drop(...c);
    if (stereo()) await T.say('e', 'If I can’t see your hands, just look at an answer. A ring closes, and it is picked.');
    await T.say('e', 'Again says it once more. Hint helps you. Look up, or press the two bars, to stop for a while.');
    if (P.opt.cards && cardsOn() && !tags.fail) { const r = await T.ask({ by: 'e', q: 'Did you print the cards? Show me card A now. No cards? Pick B.', options: [{ t: 'I showed card A' }, { t: 'No cards, that is fine' }] }); if (r.i === 0) { T.cheer(); await T.say('e', 'Put the story card on the table, and the theatre stands on it.'); } }
    await T.say('e', 'That is all. You are ready, Checker.', { act: 'hop' });
  }

  /* ---------- every frame ---------- */
  let slow = 0, res = 0;
  function frame(dt) {
    if (!G.active) return; tagLook(); settle(dt); if (G.page === 'cards' && G.phase === 'title' && WIN.talemenu.open) { const s = seeing(); if (s !== G.cardSeen) { G.cardSeen = s; menu('cards'); } } music();
    if (G.page === 'voices' && G.phase === 'title') { if (pack.state !== 'load') { if (pack.state === 'fail') D.toast('The voices didn’t arrive, so the words are on the screen. Next time with internet they come back.', 4500); begin(...(G.after || [])); } else { const p = Math.round(pack.got*100); if (p !== G.gotWas) { G.gotWas = p; menu('voices'); } } } if (G.phase !== 'play') return;
    dt = Math.min(dt, .05); if (G.ask) G.ask.t = (G.ask.t || 0) + dt; if (G.repaint) { G.repaint = false; optWas = ''; }
    speechTick(dt); alive(root, dt); if (t) for (const a of t.actors) if (a.root.vis) a.tick(dt); for (const q in talkers) if (t && !t.cast[q] && talkers[q].tick) talkers[q].tick(dt); if (t) for (const n of root.kids[0].kids) if (n.tick) n.tick(dt); live = live.filter(x => !x.tick(dt)); for (const b of bits) { b.t += dt; b.v[1] -= 1.5*dt; b.p = b.p.map((v, i) => v + b.v[i]*dt); b.r += b.w*dt; } bits = bits.filter(b => b.t < b.T);
    const aim = D.aim(); if (hov) hov.hov = false; hov = null; if (G.ask && G.ask.items && !aim.el) { hov = pickAt(aim.pt); if (hov) hov.hov = true; } lookTick(dt, aim);
    for (let i = 0; i < waits.length; i++) { const w = waits[i]; let ok = false; try { ok = w.f(dt); } catch (e) { waits.splice(i--, 1); w.rej(e); continue; } if (ok) { waits.splice(i--, 1); w.res(); } }
    slow += (dt - slow)*.02; if (slow > .027 && res < 2) { res++; slow = .017; }      // a phone that can't keep up gets a softer picture, not a jumpy one
    if (root.kids.length) stage.pose(root, model());
  }
  const VM = new Float32Array(16);
  function drawEye(e, qi) {
    if (!G.active || (G.phase !== 'play' && G.phase !== 'paused') || !root.kids.length) return; const c = e.actx, H = head(), dpr = e.ar.width/e.w || 1; c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (stage.ok) {
      const X = qRot(qi, [1, 0, 0]), Y = qRot(qi, [0, 1, 0]), Z = qRot(qi, [0, 0, 1]), T = qRot(qi, H.pos); VM.set([X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, -T[0] - e.off/1000, -T[1], -T[2], 1]);
      let r = [1e9, 1e9, -1e9, -1e9], M = model(); for (const x of [-.62, .62]) for (const y of [-.05, .74]) for (const z of [-.36, .42]) { const p = px(e, V3(M, [x, y, z])); if (!p) { r = [0, 0, e.w, e.h]; break; } if (r[2] - r[0] !== e.w || r[0]) r = [Math.min(r[0], p[0]), Math.min(r[1], p[1]), Math.max(r[2], p[0]), Math.max(r[3], p[1])]; }
      const o = stage.draw(VM, e.w, e.h, e.persp, Math.min(dpr, [2, 1.5, 1][res]), r); if (o) { if (G.phase === 'paused') c.globalAlpha = .45; c.drawImage(o.cv, o.sx, o.sy, o.sw, o.sh, o.x, o.y, o.w, o.h); c.globalAlpha = 1; }
    }
    const M = model(); for (const b of bits) { const p = px(e, V3(M, b.p)); if (!p) continue; const q = 1 - b.t/b.T, s = (b.s ? .02 : .011)*A.w*p[2]; c.save(); c.globalAlpha = Math.min(1, q*2); c.translate(p[0], p[1]); c.rotate(b.r); c.fillStyle = b.c; if (b.s) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i*Math.PI/5, d = i % 2 ? s*.42 : s; c.lineTo(Math.cos(a)*d, Math.sin(a)*d); } c.fill(); } else c.fillRect(-s, -s*.5, s*2, s); c.restore(); }
    if (G.dwell > 0 && G.phase === 'play') { const x = e.w/2 + D.retDX(e), y = e.h/2, f = G.dwell/LOOK; c.lineCap = 'round'; c.lineWidth = 7; c.strokeStyle = 'rgba(0,0,0,.45)'; c.beginPath(); c.arc(x, y, 21, 0, 6.2832); c.stroke(); c.lineWidth = 5; c.strokeStyle = '#2ee9a5'; c.beginPath(); c.arc(x, y, 21, -Math.PI/2, -Math.PI/2 + f*6.2832); c.stroke(); }
  }
  return { launch, act, frame, drawEye, pinch, quit, G, A, P, tags, ear, stage, saw, match, begin, root, CARD, FUN, show, seeing, speech, pack, reply, tutorial, get t() { return t; }, get active() { return G.active; }, get playing() { return G.active && G.phase === 'play'; } };
}
