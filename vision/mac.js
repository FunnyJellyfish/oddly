/* =====================================================================
   MAC MIRROR — your Mac's screen as a window in the room, and a way to use it.

   A small app on the Mac (mac-app/) sends its screen straight over your home WiFi; mac-worker.js is the encrypted line
   to it. This file is the rest: pairing, noticing the Mac through the headset camera and floating Connect above it,
   the window itself, and turning pinches, talking and typing into clicks and keys.

   How a pinch works on the Mac's screen (the Mac's own pointer only moves when you pinch, so its trackpad stays free):
     quick pinch            click where you were looking (twice: double click)
     pinch and move a hand  scroll
     pinch, hold, look      drag; let go to drop
   With the Air Fingers arrow it's a plain mouse: move, click, drag, two fingers to scroll or right click.
   ===================================================================== */
export function makeMac(o) {
  const { $, $$, k, esc, WCTL, clamp, D2R, eyes, qRot, qConj, qMul, qAxis, dirOf, bind, bindHTML, onFlag, cls, toast, VOICE, MP_URL, MP_WASM, INSIDE } = o;
  const KEY = 'ovision-mac', HOLD = 480, W = 960, CROP = .96;
  const E0 = eyes[0], win = () => o.WIN.mac, pop = () => o.WIN.macpop;

  // P: the paired Mac. G.line: off (nothing paired or not looking), look (trying to reach it), near (there, not showing), live
  let P = null; try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.kid && s.key && Array.isArray(s.hosts)) P = s; } catch {}
  const store = () => { try { P ? localStorage.setItem(KEY, JSON.stringify(P)) : localStorage.removeItem(KEY); } catch {} };
  const G = { line: 'off', want: false, why: '', offer: null, pairing: false, info: null, w: null, tries: 0, timer: 0, f: null, dirty: false, sw: 16, sh: 10, h: 0, z: 1, cx: .5, cy: .5, max: 1920, kb: false, mods: new Set(), right: false, talk: null, heard: '', said: 0, seenAt: 0, shownFps: 0, fpsN: 0, fpsT: 0, note: '' };

  /* ---------- the line to the Mac ---------- */
  function worker() {
    if (G.w) return G.w;
    const w = G.w = new Worker('mac-worker.js');
    w.onerror = e => { e.preventDefault && e.preventDefault(); console.warn('mac worker', e.message); w.terminate(); if (G.w === w) G.w = null; down('lost'); };
    w.onmessage = ({ data: m }) => {
      if (m.type === 'up') up(m.host); else if (m.type === 'down') down(m.why); else if (m.type === 'msg') hear(m.m);
      else if (m.type === 'frame') { if (G.f) G.f.close(); G.f = m.f; G.dirty = true; G.fpsN++; if (!G.got) { G.got = true; paint(); } if (m.w !== G.sw || m.h !== G.sh) { G.sw = m.w; G.sh = m.h; fitStage(); } }
    };
    return w;
  }
  const say = m => { if (G.w) G.w.postMessage({ type: 'send', m }); };
  const hello = extra => ({ t: 'hi', ...extra });
  function dial() {
    clearTimeout(G.timer); if (INSIDE || G.pairing || !P || G.line === 'near' || G.line === 'live' || G.line === 'look') return;
    if (document.visibilityState === 'hidden') return;
    G.line = 'look'; worker().postMessage({ type: 'open', hosts: P.hosts, port: P.port, kid: P.kid, key: P.key, hello: hello({}) }); paint();
  }
  function up(host) {
    G.tries = 0; G.why = '';
    if (G.pairing) return;
    G.line = 'near'; if (P && host && P.hosts[0] !== host) { P.hosts = [host, ...P.hosts.filter(h => h !== host)].slice(0, 6); store(); }
    if (G.want) begin(); paint();
  }
  function down(why) {
    const was = G.line, live = was === 'live'; G.why = why; G.got = false; release();
    if (G.pairing) { G.pairing = false; pairDone(why); return; }
    G.line = 'off'; G.info = null; stopTalk();
    if (live && win().open) toast('Lost touch with your Mac. Trying again.');
    // quick tries while you're waiting for it, slow ones in the background; a Mac that doesn't know us won't change its mind
    if (P && why !== 'stranger' && why !== 'wrong') { const s = G.want ? Math.min(5000, 500*1.6**Math.min(G.tries, 6)) : Math.min(30000, 4000*1.5**Math.min(G.tries, 6)); G.tries++; G.timer = setTimeout(dial, s); }
    paint();
  }
  function hear(m) {
    if (m.t === 'paired') { P = { kid: m.kid, key: m.key, name: String(m.name || 'Mac').slice(0, 60), kind: m.kind === 'desktop' ? 'desktop' : 'laptop', hosts: [...new Set([...(m.hosts || []), ...G.offer.h])].filter(okHost).slice(0, 6), port: G.offer.p }; store(); say({ t: 'saved' }); G.pairing = false; G.offer = null; G.line = 'near'; pairDone(''); paint(); return; }
    if (m.t === 'info') { G.info = m; if (P) { let ch = false; if (m.name && m.name !== P.name) { P.name = String(m.name).slice(0, 60); ch = true; } if (m.kind && m.kind !== P.kind) { P.kind = m.kind === 'desktop' ? 'desktop' : 'laptop'; ch = true; }
      const hs = [...new Set([P.hosts[0], ...(m.hosts || []).filter(okHost), ...P.hosts])].slice(0, 6); if (hs.join() !== P.hosts.join()) { P.hosts = hs; ch = true; } if (ch) store(); } paint(); }
    if (m.t === 'stopped') { release(); G.got = false; if (G.line === 'live') { G.line = 'near'; G.want = false; } G.note = m.why || ''; paint(); }        // stopped on the Mac itself
    if (m.t === 'locked') { G.locked = !!m.on; paint(); }
  }
  function begin() { if (G.line !== 'near') return; G.line = 'live'; G.got = false; G.note = ''; G.locked = false; say({ t: 'start', max: G.max }); paint(); }
  function connect() { G.want = true; G.note = ''; if (G.line === 'near') begin(); else { if (G.line === 'off') { G.tries = 0; dial(); } } hidePop(); paint(); }
  function disconnect() { G.want = false; release(); stopTalk(); if (G.line === 'live') { say({ t: 'stop' }); G.line = 'near'; } G.got = false; if (G.f) { G.f.close(); G.f = null; } G.kb = false; G.mods.clear(); G.right = false; paint(); }
  function forget() { disconnect(); if (G.w) G.w.postMessage({ type: 'close' }); P = null; store(); G.line = 'off'; clearTimeout(G.timer); paint(); card(); }

  /* ---------- pairing: the Mac shows a square code, the phone's camera opens it here ---------- */
  // only addresses on a home network, or a Mac's own .local name: a code can never point oVision at the internet
  const okHost = h => typeof h === 'string' && (/^[a-z0-9-]{1,63}\.local$/i.test(h) || /^(10\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3})\.\d{1,3}$/.test(h) && h.split('.').every(x => +x < 256));
  function readCode() {
    const m = /(?:^#|&)mac=([A-Za-z0-9_-]{40,900})(?:&|$)/.exec(location.hash); if (!m) return false;
    history.replaceState(history.state, '', location.pathname + location.search);
    try { const c = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (c.v !== 1 || !/^p[0-9a-f]{8,32}$/.test(c.k) || !/^[A-Za-z0-9_-]{43}$/.test(c.s) || !(c.p > 1023 && c.p < 65536)) return false;
      c.h = (c.h || []).filter(okHost).slice(0, 6); if (!c.h.length) return false; G.offer = c; return true;
    } catch (e) { console.warn('mac code', e); return false; }
  }
  function pair() {
    const c = G.offer; if (!c || G.pairing) return; clearTimeout(G.timer); if (G.line === 'live') disconnect();
    G.pairing = true; G.pairMsg = ''; card();
    worker().postMessage({ type: 'open', hosts: c.h, port: c.p, kid: c.k, key: c.s, hello: hello({ pair: true }) });
  }
  async function pairDone(why) {
    if (!why) { G.pairMsg = 'ok'; card(); return; }
    let no = false; try { no = (await navigator.permissions.query({ name: 'local-network' })).state === 'denied'; } catch {}
    G.pairMsg = no ? 'blocked' : why; card(); if (P) { G.line = 'off'; dial(); }
  }
  function card() {
    const b = $('#macBtn'), get = $('#macGet'); if (!b) return; const n = P ? esc(P.name) : 'your Mac';
    const t = G.pairing ? ['Connecting…', 'If Chrome asks to find devices on your network, tap Allow.']
      : G.pairMsg === 'ok' ? [`${n} is connected ✓`, 'Start the headset and look at your Mac. Connect floats above it.']
      : G.pairMsg === 'blocked' ? ['Chrome is keeping your Mac out', 'Tap the icon left of the web address, open Permissions and allow local network. Then scan the code again.']
      : G.pairMsg === 'stranger' || G.pairMsg === 'wrong' ? ['That code has been used', 'Press New code on your Mac and scan it again.']
      : G.pairMsg ? ['Couldn’t reach your Mac', 'Check that the phone and the Mac are on the same WiFi, then tap to try again.']
      : G.offer ? ['Connect to your Mac?', 'Only if you just scanned the code on your own Mac. It lets this headset see and control it. Tap to connect.'] : null;
    b.hidden = !t; if (t) b.innerHTML = `<b>💻 ${t[0]}</b><span>${t[1]}</span>`; if (get) get.hidden = !!(P || G.offer);
  }

  /* ---------- noticing the Mac ----------
     Only while a paired Mac is switched on, nearby and not already showing. About once a second the camera picture goes
     through the same small finder Find My Keys uses, inside the phone, looking for a laptop or a screen. */
  const D = { w: null, ready: false, bad: 0, busy: false, next: 0, id: 0, m: null, hideUntil: 0, told: false, nearAt: 0 };
  const looking = () => G.line === 'near' && !win().open && performance.now() > D.hideUntil && o.free() && !o.FK.active && document.visibilityState === 'visible';
  function finder() {
    if (D.w || performance.now() < D.bad) return;
    const w = D.w = new Worker('find-worker.js', { type: 'module' });
    const gone = e => { console.warn('mac finder', e); w.terminate(); if (D.w === w) { D.w = null; D.ready = false; D.busy = false; D.bad = performance.now() + 30000; } };
    w.onerror = e => { e.preventDefault && e.preventDefault(); gone(e.message); };
    w.onmessage = ({ data: m }) => { if (m.type === 'ready') { D.ready = true; w.postMessage({ type: 'query', coco: P && P.kind === 'desktop' ? ['tv', 'laptop'] : ['laptop', 'tv'] }); } else if (m.type === 'fail') gone(m.error); else if (m.type === 'dets' && D.ask && D.ask.id === m.id) { const a = D.ask; D.ask = null; D.busy = false; seen(m.dets || [], a); } };
    w.postMessage({ type: 'init', kind: 'quick', mpUrl: MP_URL, wasm: MP_WASM, model: o.SENSES.MODELS.things });
  }
  function rest() { if (D.w) D.w.terminate(); D.w = null; D.ready = false; D.busy = false; D.ask = null; }
  async function scan() {
    const T = o.TR._t, m = T.viewMap(); if (!m) return; D.busy = true; D.next = performance.now() + (D.m ? 1300 : 800);
    try {
      const vw = Math.min(m.vw, m.e.w/m.sc), vh = Math.min(m.vh, m.e.h/m.sc), cw = vw*CROP, ch = vh*CROP, sx = (m.vw - cw)/2, sy = (m.vh - ch)/2, s = Math.min(1, 512/Math.max(cw, ch)), q = o.head.q.slice();
      const bmp = await createImageBitmap(E0.video, sx, sy, cw, ch, { resizeWidth: Math.round(cw*s), resizeHeight: Math.round(ch*s), resizeQuality: 'low' });
      if (!D.w) { bmp.close(); D.busy = false; return; }
      const id = ++D.id; D.ask = { id, dir: (x, y) => T.pixDir(m, q, sx + x*cw, sy + y*ch) }; D.w.postMessage({ type: 'frame', kind: 'quick', bmp, id, t: performance.now() }, [bmp]);
      setTimeout(() => { if (D.ask && D.ask.id === id) { D.ask = null; D.busy = false; } }, 6000);
    } catch (e) { D.busy = false; D.next = performance.now() + 3000; }
  }
  const ang = (a, b) => Math.acos(clamp(a[0]*b[0] + a[1]*b[1] + a[2]*b[2], -1, 1));
  function seen(dets, a) {
    const now = performance.now(); let best = null;
    for (const [x0, y0, x1, y1, s] of dets) {
      if (s < (D.m ? .3 : .42)) continue; const c = a.dir((x0 + x1)/2, (y0 + y1)/2), top = a.dir((x0 + x1)/2, y0), l = a.dir(x0, (y0 + y1)/2), r = a.dir(x1, (y0 + y1)/2); if (!c || !top || !l || !r) continue;
      const wide = ang(l, r); if (wide < 7*D2R || wide > 110*D2R) continue;          // a screen across the street, or one filling the view
      const near = D.m && ang(D.m.c, c) < 15*D2R, score = s + (near ? .3 : 0); if (!best || score > best.score) best = { c, top, wide, score };
    }
    if (!best) { if (D.m) D.m.miss++; return; }
    const m = D.m;
    if (m && ang(m.c, best.c) < 12*D2R) { const mix = (u, v, t) => { const r = u.map((x, i) => x + (v[i] - x)*t), n = Math.hypot(...r); return r.map(x => x/n); }, t = ang(m.c, best.c) > 4*D2R ? 1 : .35; m.c = mix(m.c, best.c, t); m.top = mix(m.top, best.top, t); m.hits++; m.miss = 0; m.t = now; }
    else D.m = { c: best.c, top: best.top, wide: best.wide, hits: 1, miss: 0, t: now };
    if (D.m.hits >= 2) showPop();
  }
  const yawOf = d => Math.atan2(-d[0], -d[2]), pitchOf = d => Math.asin(clamp(d[1], -1, 1));
  function showPop() {
    const w = pop(), m = D.m, yaw = yawOf(m.top), pitch = clamp(pitchOf(m.top) + 5.5*D2R, -60*D2R, 60*D2R);
    if (!D.show) { bind('macpopn', P ? P.name : 'Mac'); w.yaw = yaw; w.pitch = pitch; w.o = o.head.pos.slice(); w.open = D.show = true; D.told = true; for (const el of w.els) { const p = $('.macpopw', el); p.classList.remove('in'); void p.offsetWidth; p.classList.add('in'); } o.SND(); }
    D.goal = { yaw, pitch };
  }
  function hidePop() { const w = pop(); D.show = false; if (w) w.open = false; }

  /* ---------- the window ---------- */
  const keyRow = (a, cls = '') => `<div class="ytkr">${a.map(x => { const [id, l, c] = Array.isArray(x) ? x : [x, x]; return `<div class="ytk hit ${c || ''}" ${k('mac:kk:' + id, `data-act="mac:k:${id}"`)} data-mk="${esc(id)}">${l}</div>`; }).join('')}</div>`;
  const KR = [
    [['esc', 'esc', 'wide'], ...'1234567890', ['minus', '-'], ['delete', '⌫', 'wide']],
    [['tab', 'tab', 'wide'], ...'qwertyuiop', ['slash', '/']],
    [...'asdfghjkl', ['semi', ';'], ['quote', '’'], ['return', 'return', 'wide macgo']],
    [['m-shift', '⇧', 'wide'], ...'zxcvbnm', ['comma', ','], ['dot', '.'], ['up', '↑']],
    [['m-ctrl', '⌃', 'wide'], ['m-opt', '⌥', 'wide'], ['m-cmd', '⌘', 'wide'], ['space', 'space', 'space'], ['left', '←'], ['down', '↓'], ['right', '→']]];
  const SYM = { minus: ['-', '_'], slash: ['/', '?'], semi: [';', ':'], quote: ["'", '"'], comma: [',', '<'], dot: ['.', '>'], 1: ['1', '!'], 2: ['2', '@'], 3: ['3', '#'], 4: ['4', '$'], 5: ['5', '%'], 6: ['6', '^'], 7: ['7', '&'], 8: ['8', '*'], 9: ['9', '('], 0: ['0', ')'] };
  const CUTS = [['copy', 'Copy', 'c', ['cmd']], ['paste', 'Paste', 'v', ['cmd']], ['undo', 'Undo', 'z', ['cmd']], ['spot', 'Search', 'space', ['cmd']], ['swap', 'Last app', 'tab', ['cmd']], ['wins', 'All windows', 'up', ['ctrl']], ['shut', 'Close window', 'w', ['cmd']]];
  const btn = (id, l, flag) => `<div class="btnp hit" ${k('mac:b:' + id, `data-act="mac:${id}"`)}${flag ? ` data-on="${flag}"` : ''}>${l}</div>`;
  const html = () => `<div class="win macw"><div class="machead"><i class="macdot" data-on="maclive"></i><b class="macname" data-b="macname">Mac</b><span class="sp"></span>
      <div class="macbtns" data-on="macbtns">${btn('right', 'Right click', 'macright')}${btn('kb', '⌨ Keys', 'mackb')}${btn('talk', '🎤 <span data-b="mactalk">Talk</span>', 'mactalk')}${btn('zoom:-', '−')}<span class="maczv" data-b="maczv">1×</span>${btn('zoom:+', '+')}${btn('off', 'Disconnect')}</div></div>
    <div class="macstage" ${k('mac:screen')} data-macv><canvas data-maccv></canvas><div class="macmark" data-macmark></div><div class="macheard" data-on="macheard"><span data-b="macheard"></span></div><div class="macov" data-on="macov"><div data-b="macov"></div></div></div>
    <div class="mackb" data-on="mackb"><div class="maccuts">${CUTS.map(c => btn('cut:' + c[0], c[1])).join('')}</div>${KR.map(r => keyRow(r)).join('')}</div></div>${WCTL('mac')}`;
  const popHTML = () => `<div class="macpopw"><div class="macpill hit" ${k('mac:go', 'data-act="mac:go"')}><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="11" rx="1.6"/><path d="M2 19h20"/></svg><span class="macpn" data-b="macpopn">Mac</span><b>Connect</b></div><div class="macx hit" ${k('mac:hide', 'data-act="mac:hide"')}>✕</div></div>`;
  let cvs = [], box = null;
  const canv = () => cvs.length ? cvs : cvs = win().els.map(el => { const c = $('[data-maccv]', el), x = c.getContext('2d', { alpha: false }); return { c, x }; });
  function remeasure() { const w = win(); w.box = null; w.wsize = null; w.layers = []; box = null; }
  function fitStage() { const h = Math.round(clamp(W*G.sh/G.sw, 380, 720)); if (h === G.h) return; G.h = h; for (const el of win().els) $('.macstage', el).style.height = h + 'px'; remeasure(); }
  function stage() { if (box) return box; const el = $('.macstage', win().els[0]), wr = win().els[0]; let x = 0, y = 0, e = el; while (e && e !== wr) { x += e.offsetLeft + (e !== el ? e.clientLeft : 0); y += e.offsetTop + (e !== el ? e.clientTop : 0); e = e.offsetParent; } return box = { x, y, w: el.offsetWidth, h: el.offsetHeight, W: wr.offsetWidth, H: wr.offsetHeight }; }

  function paint() {
    const w = win(); if (!w || !w.els) return; const on = G.line === 'live' && G.got, n = P ? P.name : 'Mac';
    bind('macname', n); onFlag('maclive', on); onFlag('macbtns', G.line === 'live'); onFlag('macright', G.right); onFlag('mactalk', !!G.talk); bind('mactalk', G.talk ? 'Stop' : 'Talk'); bind('maczv', (G.z % 1 ? G.z.toFixed(1) : G.z) + '×');
    const kbWas = $('.mackb', w.els[0]).classList.contains('on'); onFlag('mackb', G.kb && G.line === 'live'); if (kbWas !== (G.kb && G.line === 'live')) remeasure();
    for (const m of ['shift', 'ctrl', 'opt', 'cmd']) cls('mac:kk:m-' + m, 'armed', G.mods.has(m));
    let ov = '';
    const big = (h, p, b = '') => `<h2>${h}</h2><p>${p}</p>${b}`;
    if (G.locked && G.line === 'live') ov = big('Your Mac is locked', 'Unlock it on the Mac, and its screen comes back here.');
    else if (on && G.info && !G.info.screen) ov = big('Your Mac isn’t sharing its screen yet', 'On the Mac, allow Mac Mirror under Privacy &amp; Security, Screen Recording. Then reopen Mac Mirror.');
    else if (!on && !P) ov = big('Meet your Mac', 'On your Mac, open <b>oddly-inc.com/mac</b> and follow the three steps. Then scan its code with this phone.');
    else if (!on && G.why === 'stranger') ov = big('Pair with your Mac again', 'This Mac doesn’t know your headset any more. Press New code in Mac Mirror and scan it with this phone.');
    else if (!on && G.why === 'wrong') ov = big('That didn’t look like your Mac', 'Something else answered, so nothing was sent. Pair again if you set your Mac up fresh.');
    else if (!on && G.line === 'live') ov = G.info && !G.info.screen ? big('Your Mac isn’t sharing its screen yet', 'On the Mac, allow Mac Mirror under Privacy &amp; Security, Screen Recording. Then reopen Mac Mirror.') : big('Connecting…', 'Bringing over your Mac’s screen.');
    else if (!on && G.line === 'near') ov = big(G.note === 'user' ? 'Stopped on your Mac' : esc(n), G.note === 'user' ? 'You can start again whenever you like.' : 'It’s nearby and ready.', btn('go', 'Connect').replace('btnp', 'btnp pri subig'));
    else if (!on && G.want && G.tries > 2) ov = big('Can’t find your Mac', 'Open Mac Mirror on it, and check that both are on the same WiFi. I’ll keep looking.');
    else if (!on) ov = big('Looking for your Mac…', 'Mac Mirror needs to be open on it.');
    bindHTML('macov', ov); onFlag('macov', !!ov);
    if (G.line === 'live' && on && G.info && G.info.control === false && !G.toldCtl) { G.toldCtl = true; toast('You can look but not click yet. On the Mac, allow Mac Mirror under Privacy & Security, Accessibility.', 6000); }
  }
  // the part of the Mac's screen you see: all of it, or a zoomed piece that slides when you look at its edge
  const view = () => { const s = 1/G.z; return { x: clamp(G.cx - s/2, 0, 1 - s), y: clamp(G.cy - s/2, 0, 1 - s), s }; };
  function draw() {
    if (!G.f || !win().open) return; const v = view(), cw = Math.min(1600, Math.max(960, Math.round(G.sw))), ch = Math.round(cw*G.sh/G.sw);
    canv().forEach(({ c, x }, i) => { if (!eyes[i].on) return; if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; x.imageSmoothingQuality = 'high'; } x.drawImage(G.f, v.x*G.f.displayWidth, v.y*G.f.displayHeight, v.s*G.f.displayWidth, v.s*G.f.displayHeight, 0, 0, cw, ch); });
    G.dirty = false;
  }
  function zoom(z, at) { const p = at || aimOn(); if (p && G.z === 1) { G.cx = p[0]; G.cy = p[1]; } G.z = clamp(Math.round(z*2)/2, 1, 4); G.dirty = true; const max = G.z >= 1.5 ? 2880 : 1920; if (max !== G.max) { G.max = max; if (G.line === 'live') say({ t: 'size', max }); } paint(); }

  /* ---------- where you're looking on the Mac's screen ---------- */
  // eye pixels to a spot on the picture (0..1 across the Mac's screen); loose: also a little past its edges
  function spot(pt, loose) {
    const w = win(), H = o.head; if (!w.open || !w.q || !w.pos) return null; const e = E0, b = stage();
    const off = qRot(H.q, [e.off || 0, 0, 0]), C = H.pos.map((v, i) => v*1000 + off[i]), d = qRot(H.q, [(pt[0] - e.w/2)/e.persp, -(pt[1] - e.h/2)/e.persp, -1]), n = qRot(w.q, [0, 0, 1]), den = d[0]*n[0] + d[1]*n[1] + d[2]*n[2]; if (den > -1e-3) return null;
    const t = ((w.pos[0] - C[0])*n[0] + (w.pos[1] - C[1])*n[1] + (w.pos[2] - C[2])*n[2])/den; if (t <= 0) return null;
    const l = qRot(qConj(w.q), C.map((v, i) => v + d[i]*t - w.pos[i])), x = (l[0]/w.s + b.W/2 - b.x)/b.w, y = (-l[1]/w.s + b.H/2 - b.y)/b.h, m = loose ? 1 : 0;
    if (x < -m || x > 1 + m || y < -m || y > 1 + m) return null; const v = view(), lx = clamp(x, 0, 1), ly = clamp(y, 0, 1);
    return [v.x + lx*v.s, v.y + ly*v.s, lx, ly];
  }
  const aimOn = () => { const a = o.aim(); return a && a.pt ? spot(a.pt) : null; };
  const r4 = v => Math.round(v*1e4)/1e4;

  /* ---------- pinches ---------- */
  let H = null;                                     // the pinch being held on the screen
  const finger = src => src.id === 'touch' || src.id === 'mouse' || src.air;
  function press(src, pt) {
    if (G.line !== 'live' || !G.got || G.locked) return false; const p = spot(pt); if (!p) return false;
    H = { src, p, sx: src.x, sy: src.y, lx: src.x, ly: src.y, t: performance.now(), mode: 'wait', right: G.right, last: p };
    if (src.id === 'mouse') { H.mode = 'drag'; say({ t: 'down', x: r4(p[0]), y: r4(p[1]), b: H.right ? 1 : 0 }); }     // a real mouse acts like one
    if (G.right) { G.right = false; paint(); }
    mark(p, H.right ? 'r' : ''); return true;
  }
  function move(src) {
    if (!H || H.src !== src) return; const dx = src.x - H.sx, dy = src.y - H.sy;
    if (src.air && H.mode === 'wait' && Math.hypot(dx, dy) > 7) { H.mode = 'drag'; say({ t: 'down', x: r4(H.p[0]), y: r4(H.p[1]), b: H.right ? 1 : 0 }); mark(H.p, 'drag'); H.sent = 0; }      // the arrow drags like a mouse; two fingers scroll
    if (H.mode === 'wait' && Math.hypot(dx, dy) > (src.id === 'touch' ? 9 : 16)) { H.mode = 'scroll'; H.lx = src.x; H.ly = src.y; }
    if (H.mode === 'scroll') { const g = src.id === 'touch' ? 1.6 : 3.2, sx = (src.x - H.lx)*g, sy = (src.y - H.ly)*g; if (Math.abs(sx) + Math.abs(sy) >= 1) { H.lx = src.x; H.ly = src.y; const s = H.sum || (H.sum = [0, 0]); s[0] += sx; s[1] += sy; } }
  }
  function lift() {
    if (!H) return; const h = H; H = null; mark(null);
    if (h.mode === 'wait') { say({ t: 'click', x: r4(h.p[0]), y: r4(h.p[1]), b: h.right ? 1 : 0 }); ripple(h.p); }
    else if (h.mode === 'drag') { const p = h.last; say({ t: 'up', x: r4(p[0]), y: r4(p[1]), b: h.right ? 1 : 0 }); }
    else if (h.mode === 'scroll') flushScroll(h, true);
  }
  function release() { if (H && H.mode === 'drag') say({ t: 'up', x: r4(H.last[0]), y: r4(H.last[1]), b: H.right ? 1 : 0 }); H = null; mark(null); }
  function flushScroll(h, end) { const s = h.sum; if (s && (s[0] || s[1])) { say({ t: 'scroll', x: r4(h.p[0]), y: r4(h.p[1]), dx: Math.round(s[0]), dy: Math.round(s[1]) }); h.sum = [0, 0]; } }
  /* ---------- the arrow at your fingertip (air.js) ---------- */
  const W2 = { x: 0, y: 0, dx: 0, dy: 0, t: 0, p: null }, ready = () => G.line === 'live' && G.got && !G.locked;
  function wheel(pt, dx, dy) { const p = ready() && spot(pt); if (!p) return false; W2.p = p; W2.dx -= dx*1.4; W2.dy -= dy*1.4; const now = performance.now(); if (now - W2.t > 15 && Math.abs(W2.dx) + Math.abs(W2.dy) >= 1) { W2.t = now; say({ t: 'scroll', x: r4(p[0]), y: r4(p[1]), dx: Math.round(W2.dx), dy: Math.round(W2.dy) }); W2.dx = W2.dy = 0; } return true; }
  function rightAt(pt) { const p = ready() && spot(pt); if (!p) return false; say({ t: 'click', x: r4(p[0]), y: r4(p[1]), b: 1 }); mark(p, 'r'); setTimeout(() => { if (!H) mark(null); }, 260); return true; }
  // while the arrow is up, the Mac's own pointer goes with it, so things that wait for a pointer (tips, the Dock) work
  function hover(a, now) { if (!a || a.by !== 'point' || !a.src || !a.src.air || H || now - (W2.h || 0) < 33) return; const p = spot(a.pt); if (!p || Math.hypot(p[0] - W2.x, p[1] - W2.y) < .0008) return; W2.h = now; W2.x = p[0]; W2.y = p[1]; say({ t: 'move', x: r4(p[0]), y: r4(p[1]) }); }

  function mark(p, kind = '') { for (const el of win().els || []) { const m = $('[data-macmark]', el); if (!p) { m.className = 'macmark'; continue; } m.style.left = p[2]*100 + '%'; m.style.top = p[3]*100 + '%'; m.className = 'macmark on ' + kind; } }
  function ripple(p) { mark(p, 'tap'); setTimeout(() => { if (!H) mark(null); }, 260); }

  /* ---------- every frame ---------- */
  // (a hold counts drawn time, not clock time, so a hiccup in the headset never turns a scroll into a drag)
  function frame(dt) {
    const w = win(), now = performance.now(); if (!w) return;
    if (looking()) { if (!D.nearAt) D.nearAt = now; if (o.hasCam()) { if (!D.w) finder(); else if (D.ready && !D.busy && now > D.next) scan(); }
      if (!D.told && now - D.nearAt > 25000) { D.told = true; toast(`${P.name} is nearby. Open Mac from Home to use it.`, 4000); } }
    else { if (D.w && G.line !== 'near') rest(); if (D.show) hidePop(); D.m = null; if (G.line !== 'near') { D.nearAt = 0; D.told = false; } }
    const pw = pop(); pw.open = !!D.show && !o.WIN.home.open; if (D.show) { const g = D.goal; if (g) { const e = Math.min(1, dt*6); pw.yaw += Math.atan2(Math.sin(g.yaw - pw.yaw), Math.cos(g.yaw - pw.yaw))*e; pw.pitch += (g.pitch - pw.pitch)*e; } if (D.m && (D.m.miss > 5 || now - D.m.t > 45000)) { D.m = null; hidePop(); } }
    if (!w.open || w.min) { if (H) release(); return; }
    if (G.line === 'live' && G.got) {
      if (!G.locked) hover(o.aim(), now);
      const a = H && finger(H.src) ? [H.src.x, H.src.y] : o.aim() && o.aim().pt, p = a && spot(a, !!H);
      if (H && H.mode === 'wait' && (H.still = (H.still || 0) + dt*1000) > HOLD) { H.mode = 'drag'; say({ t: 'down', x: r4(H.p[0]), y: r4(H.p[1]), b: H.right ? 1 : 0 }); mark(H.p, 'drag'); H.sent = 0; }
      if (H && H.mode === 'drag' && p && now - (H.sent || 0) > 15 && Math.hypot(p[0] - H.last[0], p[1] - H.last[1]) > .0006) { H.sent = now; H.last = p; say({ t: 'move', x: r4(p[0]), y: r4(p[1]) }); mark(p, 'drag'); }
      if (H && H.mode === 'scroll' && now - (H.sent || 0) > 15) { H.sent = now; flushScroll(H); }
      // zoomed in: look near an edge to slide that way
      if (G.z > 1 && p && (!H || H.mode === 'drag')) { const E = .13, sp = dt*.9/G.z, f = v => v < E ? -(E - v)/E : v > 1 - E ? (v - 1 + E)/E : 0, ux = f(p[2]), uy = f(p[3]); if (ux || uy) { const s = .5/G.z; G.cx = clamp(clamp(G.cx, s, 1 - s) + ux*sp, s, 1 - s); G.cy = clamp(clamp(G.cy, s, 1 - s) + uy*sp, s, 1 - s); G.dirty = true; } }
    }
    if (G.dirty) draw();
    if (now - G.fpsT > 1000) { G.shownFps = G.fpsN; G.fpsN = 0; G.fpsT = now; }
  }

  /* ---------- keys and talking ---------- */
  function key(id) {
    if (id.startsWith('m-')) { const m = id.slice(2); G.mods.has(m) ? G.mods.delete(m) : G.mods.add(m); caps(); paint(); return; }
    const mods = [...G.mods], hot = mods.some(m => m !== 'shift'), sh = G.mods.has('shift'), ch = SYM[id] ? SYM[id][sh ? 1 : 0] : id.length === 1 ? (sh ? id.toUpperCase() : id) : id === 'space' ? ' ' : '';
    if (ch && !hot) say({ t: 'text', s: ch }); else say({ t: 'key', k: SYM[id] ? SYM[id][0] : id, m: mods });
    if (G.mods.size) { G.mods.clear(); caps(); paint(); }                    // like a phone: a modifier counts for one key
  }
  function caps() { const sh = G.mods.has('shift'); for (const el of $$('.mackb [data-mk]')) { const id = el.dataset.mk, t = SYM[id] ? SYM[id][sh ? 1 : 0] : id.length === 1 ? (sh ? id.toUpperCase() : id) : ''; if (t && el.textContent !== t) el.textContent = t; } }
  const showHeard = t => { bind('macheard', t); onFlag('macheard', !!t); clearTimeout(G.hT); if (t) G.hT = setTimeout(() => onFlag('macheard', false), 2600); };
  function typed(t) {
    const s = t.trim(); if (!s) return; const l = s.toLowerCase().replace(/[.!?]$/, '');
    if (/^(press |hit )?(enter|return|new line)$/.test(l)) { G.said = 0; say({ t: 'key', k: 'return', m: [] }); return showHeard('⏎'); }
    if (/^(delete|scratch|undo) that$/.test(l)) { if (G.said) { say({ t: 'back', n: G.said }); G.said = 0; } return showHeard('⌫'); }
    if (/^stop (talking|typing|listening|dictat(ing|ion))$/.test(l)) return stopTalk();
    const out = (G.said ? ' ' : '') + s; G.said = [...out].length; say({ t: 'text', s: out }); showHeard(s);
  }
  function talk() {
    if (G.talk) return stopTalk(); const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) { toast('Talking to type needs Chrome with speech recognition'); return; }
    const was = VOICE.pause('mac'), r = new SR(); r.continuous = true; r.interimResults = true; r.lang = navigator.language || 'en-US'; G.talk = r; G.said = 0;
    r.onresult = ev => { for (let i = ev.resultIndex; i < ev.results.length; i++) { const x = ev.results[i]; if (x.isFinal) typed(x[0].transcript); else showHeard(x[0].transcript); } };
    r.onerror = ev => { if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { toast('The microphone is blocked. Allow it in Chrome site settings.'); stopTalk(); } else if (ev.error === 'network') { toast('Talking to type needs internet'); stopTalk(); } };
    r.onend = () => { if (G.talk === r) setTimeout(() => { if (G.talk === r) try { r.start(); } catch {} }, 200); };
    setTimeout(() => { if (G.talk === r) try { r.start(); } catch { stopTalk(); } }, was ? 350 : 0); showHeard('Say what to type. “Press enter” and “delete that” work too.'); paint();
  }
  function stopTalk() { const r = G.talk; if (!r) return; G.talk = null; try { r.stop(); } catch {} VOICE.resume('mac'); showHeard(''); paint(); }

  function act(v) {
    const i = v.indexOf(':'), a = i < 0 ? v : v.slice(0, i), x = i < 0 ? '' : v.slice(i + 1);
    if (a === 'go') { const m = D.show ? D.m : null; o.openWin('mac'); if (m) { const w = win(); w.yaw = yawOf(m.c); w.pitch = clamp(pitchOf(m.c) + 16*D2R, -20*D2R, 26*D2R); w.mine = true; } connect(); }
    else if (a === 'hide') { D.hideUntil = performance.now() + 10*60000; hidePop(); toast('Hidden for now. Mac is always on Home.'); }
    else if (a === 'off') { disconnect(); o.closeWin('mac'); }
    else if (a === 'right') { G.right = !G.right; paint(); }
    else if (a === 'kb') { G.kb = !G.kb; paint(); }
    else if (a === 'k') key(x);
    else if (a === 'cut') { const c = CUTS.find(c => c[0] === x); if (c) say({ t: 'key', k: c[2], m: c[3] }); }
    else if (a === 'talk') talk();
    else if (a === 'zoom') zoom(G.z + (x === '+' ? .5 : -.5));
  }
  // voice commands while the Mac window is open or not
  function voice(t) {
    if (/^(connect|connect to|open|show|mirror)( to)?( my)? mac( book| mirror)?$/.test(t)) { act('go'); return 'Mac'; }
    if (/^(disconnect|close|stop)( from)?( my)? mac( book| mirror)?$/.test(t)) { act('off'); return 'Mac disconnected'; }
    return null;
  }
  function opened() { fitStage(); connect(); if (!P) G.want = false; paint(); }
  function closed() { disconnect(); D.hideUntil = Math.max(D.hideUntil, performance.now() + 4000); }
  function boot() {
    if (INSIDE) return; readCode(); card(); if ($('#macBtn')) $('#macBtn').onclick = () => { if (G.offer) pair(); };
    addEventListener('hashchange', () => { if (readCode()) { G.pairMsg = ''; card(); } });
    // the phone put down or another app in front: stop sharing the Mac's screen after a moment, and pick it up again when you're back
    let away = 0, rest = false;
    document.addEventListener('visibilitychange', () => {
      clearTimeout(away);
      if (document.visibilityState === 'visible') { if (rest) { rest = false; if (win().open && G.line === 'near') { G.want = true; begin(); } } G.tries = 0; dial(); }
      else { release(); stopTalk(); away = setTimeout(() => { if (G.line === 'live') { rest = true; say({ t: 'stop' }); G.line = 'near'; G.got = false; paint(); } }, 8000); }
    });
    if (P && !G.offer) setTimeout(dial, 1500);
  }
  return { boot, html, popHTML, frame, down: press, move, up: lift, cancel: release, wheel, right: rightAt, act, voice, opened, closed, forget, spot, G, D, get P() { return P; }, get live() { return G.line === 'live' && G.got; }, _t: { seen, showPop, zoom, typed, key, readCode, pair, okHost } };
}
