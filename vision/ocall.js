/* =====================================================================
   oCALL — phone calls and texts, in an app and by voice.

   A web page can't call or text by itself: the most it may do is open the phone's own app, and that leaves the headset
   view. So a small app on the same phone (call-app/, "oCall Helper") does the calling, and this file talks to it over a
   line that exists only inside the phone. It works like USB Cam: the helper opens oVision with a secret after the #,
   and without one nothing here does anything at all. The secret is kept per user, so another person who uses oVision on
   this phone doesn't get your contacts.

   Nothing is called or sent by one stray pinch or a misheard word. You always see who it is (and what it says) first,
   then pinch Call or Send, or say yes. A button that has only just appeared doesn't count yet.
   Names, numbers and texts are only ever in memory here. Nothing of them is saved.
   ===================================================================== */
export function makeCall(o) {
  const { $, k, esc, WCTL, clamp, D2R, bindHTML, toast, VOICE, S, INSIDE } = o;
  const KEY = 'ovision-ocall', T = { base: 'ws://127.0.0.1:47814' }, FRESH = 700, ASKS = 25000, NOTE = 14000;
  const android = /Android/i.test(navigator.userAgent), win = () => o.WIN.ocall, pop = () => o.WIN.ocallpop, now = () => performance.now();

  // state: off (never connected), looking, on, blocked, stranger
  const G = { secret: '', cand: '', state: 'off', ws: null, tries: 0, timer: 0, got: false, can: {}, call: { state: 'idle' }, view: 'people', back: [], page: 0, find: '', kb: '', who: null, num: '', chat: '', draft: null, ask: null, note: null, choose: null, busy: '', result: null, drawn: 0, popKind: '', popAt: 0, missed: '', last: null, hide: false, perm: '', gone: false, full: false, muted: false, aloud: false };
  try { G.aloud = localStorage.getItem(KEY + '-aloud') === '1'; } catch {}
  let people = [], parts = [], chats = new Map(), nextId = 1; const waiting = new Map();

  /* ---------- the line to the helper ---------- */
  // The helper opens oVision as whoever used it last. If someone else is then picked, the line is meant for them: NEW holds it
  // in this tab until somebody is in, so the next page can hand it on
  const NEW = 'ovision-ocall-new', me = () => { const U = window.OVU; return U && U.cur ? U.cur.id : 'u0'; };
  const held = () => { try { const h = JSON.parse(sessionStorage.getItem(NEW) || 'null'); return h && Date.now() - h.at < 600000 ? h : null; } catch { return null; } }, letGo = () => { if (holding) try { sessionStorage.removeItem(NEW); } catch {} holding = false; };
  let holding = false;
  function readSecret() {
    const m = /(?:^#|&)ocall=([0-9a-f]{32,96})(?:&|$)/.exec(location.hash);
    if (!m) { const h = held(); if (!h) return false; holding = true; if (h.to !== me()) { G.cand = h.s; if (h.first && window.OVU) OVU.unset(h.to, KEY); hold(h.s); } return true; }
    history.replaceState(history.state, '', location.pathname + location.search); G.cand = m[1]; if (window.OVU && OVU.users.length > 1) hold(m[1]); return true;
  }
  function hold(s) { holding = true; try { sessionStorage.setItem(NEW, JSON.stringify({ s, to: me(), first: !G.secret, at: Date.now() })); } catch {} }
  function connect() {
    clearTimeout(G.timer); const sec = G.cand || G.secret; if (!sec || G.ws || document.visibilityState === 'hidden') return;
    let w; try { w = G.ws = new WebSocket(T.base + '/phone'); } catch (e) { console.warn(e); return; }
    if (G.state === 'off') set('looking');
    w.onopen = () => w.send(sec);
    w.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } hear(m, sec); };
    w.onclose = async e => {
      if (G.ws !== w) return; G.ws = null; lost();
      if (e.code === 4401) { if (G.cand && G.secret && G.cand !== G.secret) { G.cand = ''; return connect(); } G.cand = ''; try { localStorage.removeItem(KEY); } catch {} G.secret = ''; set('stranger'); return; }
      let q = ''; try { q = (await navigator.permissions.query({ name: 'loopback-network' })).state; } catch {}     // only this name: asking about the older one can crash some Chromes
      if (!G.ws) { const had = G.perm; G.perm = q; set(q === 'denied' ? 'blocked' : 'looking'); if (had !== q || G.tries < 4) { card(); paint(); } G.timer = setTimeout(connect, Math.min(5000, 600*++G.tries)); }
    };
  }
  const say = m => { if (G.ws && G.ws.readyState === 1) { G.ws.send(JSON.stringify(m)); return true; } return false; };
  // ask the helper to do something, and wait for what came of it: '' is good, anything else is the reason
  const ask = m => new Promise(res => { const id = 'r' + nextId++; if (G.state !== 'on' || !say({ ...m, id })) return res('off'); waiting.set(id, res); setTimeout(() => { if (waiting.delete(id)) res('waiting'); }, 55000); });
  function lost() { for (const f of waiting.values()) f('lost'); waiting.clear(); people = []; parts = []; if (G.call.state !== 'idle') { G.call = { state: 'idle' }; callEnded(); } }
  function set(s) { if (G.state === s) return; G.state = s; card(); paint(); }

  // which piece is missing, in words: [title, what to do on the phone's start page, what to do from inside the headset]
  const OUT = 'Take the phone out for a minute. ', NOSIM = 'Your phone says it has no active SIM, so it may not be able to call or text.';
  function piece() {
    if (G.state === 'blocked') return ['Chrome is keeping oCall Helper out', 'Tap the icon left of the web address, open Permissions, and allow apps on this device. Then reload.', OUT + 'Tap the icon left of the web address, open Permissions, and allow apps on this device. Then reload.'];
    if (G.state === 'looking') return G.tries >= 3 && G.perm === 'prompt' ? ['oCall Helper isn’t answering', 'Tap here to wake it. If Chrome then asks to reach apps on this device, tap Allow.', OUT + 'On oVision’s start page, tap the oCall button. If Chrome then asks to reach apps on this device, tap Allow.'] : G.tries < 3 ? ['Looking for oCall Helper…', 'Tap to wake it. If Chrome asks to reach apps on this device, tap Allow.', 'One moment.'] : ['oCall Helper isn’t running', 'It’s closed or turned off. Tap here to wake it.', OUT + 'oCall Helper is closed or turned off. Open it, and it connects by itself.'];
    if (G.state === 'stranger') return ['Connect oCall again', 'Tap here, or open oCall Helper and tap Open oVision.', OUT + 'Open oCall Helper and tap <b>Open oVision</b>.'];
    if (G.state === 'off') return ['oCall isn’t connected yet', 'Once oCall Helper is installed, tap here to connect it. Or open it and tap Open oVision.', OUT + 'Open oCall Helper and tap <b>Open oVision</b>. Don’t have it yet? Tap <b>Calls and texts in the headset</b> on oVision’s start page.'];
    return null;
  }
  const lacking = () => [!G.can.call && 'calls', !G.can.names && 'contacts', !G.can.text && 'texts'].filter(Boolean), joined = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l.join('');

  function hear(m, sec) {
    if (m.t === 'hello') { G.tries = 0; if (G.secret !== sec) { G.secret = sec; try { localStorage.setItem(KEY, sec); } catch {} } G.cand = ''; G.can = m.can || {}; set('on'); say({ t: 'contacts' }); for (const x of m.texts || []) got(x, true); onCall(m.call); card(); paint(); }
    else if (m.t === 'can') { const names = G.can.names; G.can = m.can || {}; if (G.can.names && !names) say({ t: 'contacts' }); card(); paint(); }
    else if (m.t === 'contacts') { if (m.part === 0) parts = []; parts[m.part] = m.list || []; if (parts.filter(Boolean).length >= m.of) { people = parts.flat().map((p, i) => ({ id: i, name: String(p.name), star: !!p.star, w: norm(p.name).split(' '), n: (p.n || []).map(q => ({ num: String(q[0]), kind: String(q[1] || ''), cell: !!q[2], main: !!q[3] })) })); parts = []; paint(); } }
    else if (m.t === 'done') { const f = waiting.get(m.id); if (f) { waiting.delete(m.id); f(String(m.why || '')); } }
    else if (m.t === 'call') onCall(m.call);
    else if (m.t === 'nocall') { G.dialing = null; result('The call didn’t start', G.can.sim === false ? NOSIM : 'Look at the phone: it may be asking something, or have no signal.'); }
    else if (m.t === 'text') got(m.text, false);
  }

  /* ---------- names and numbers ---------- */
  const norm = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/[^\p{L}\p{N}+ ]+/gu, ' ').replace(/\s+/g, ' ').trim();
  const lev = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; };
  const FAMILY = [['mom', 'mum', 'mommy', 'mummy', 'mama', 'mother', 'ma'], ['dad', 'daddy', 'papa', 'father', 'pa'], ['grandma', 'granny', 'nana', 'grandmother', 'nonna'], ['grandpa', 'granddad', 'grandad', 'grandfather', 'gramps', 'nonno']];
  const digits = s => String(s).replace(/[^\d]/g, ''), tail = s => { const d = digits(s); return d.length > 10 ? d.slice(-10) : d; };
  // "555 0134", "five five five…" comes from Chrome as digits already. Never codes with * or #
  const asNumber = s => { const t = String(s).trim(); return /^\+?[\d\s().-]+$/.test(t) && digits(t).length >= 3 && digits(t).length <= 15 ? (t.startsWith('+') ? '+' : '') + digits(t) : ''; };
  const pretty = n => { const d = digits(n); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : d.length === 11 && d[0] === '1' ? `(${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7)}` : n; };
  const byNumber = n => n && tail(n).length >= 7 ? people.find(p => p.n.some(q => tail(q.num) === tail(n))) : null;
  // how well a contact fits what was said: 0 is the name itself, null is no fit. strict: no guessing at misheard names
  function fit(p, q, strict) {
    const full = p.w.join(' '), qs = q.split(' '); if (full === q) return 0; const fam = FAMILY.find(f => f.includes(q)); if (fam && p.w.length <= 2 && p.w.some(w => fam.includes(w))) return .5;
    if (qs.length === 1 && p.w[0] === q) return 1; if (full.startsWith(q + ' ')) return 1; if (qs.every(x => p.w.includes(x))) return 2; if (strict) return null;
    if (q.length >= 5 && lev(full, q) <= 1) return 3; if (qs.length === 1 && q.length >= 4 && Math.abs(p.w[0].length - q.length) <= 1 && lev(p.w[0], q) <= 1) return 4; return null;
  }
  function find(said, strict = false) {
    const q = norm(said).replace(/^(my|the) /, ''); if (!q) return []; let best = 9, l = [];
    for (const p of people) { const f = fit(p, q, strict); if (f == null || f > best) continue; if (f < best) { best = f; l = []; } l.push(p); }
    if (l.length > 1) { const s = l.filter(p => p.star); if (s.length === 1) return s; } return l;
  }
  const numOf = (p, forText, kind = '') => { const n = p.n, by = kind && n.find(q => norm(q.kind).startsWith(kind)); return by || (forText ? n.find(q => q.cell) || n.find(q => q.main) : n.find(q => q.main) || n.find(q => q.cell)) || n[0]; };
  const list = () => { const q = norm(G.find); if (!q) { const st = people.filter(p => p.star); return [...st, ...people.filter(p => !p.star)]; } return people.filter(p => q.split(' ').every(x => p.w.some(w => w.startsWith(x)))); };

  /* ---------- calls ---------- */
  const inHeadset = () => S.mode === 'stereo', app = () => ['fullscreen', 'standalone'].some(m => matchMedia(`(display-mode: ${m})`).matches) && !document.fullscreenElement;
  const live = () => G.call.state === 'live', ringing = () => G.call.state === 'ringing';
  // an emergency number skips the question. Android lets only the phone's own call app dial it, so the helper opens that with the number in it
  const URGENT = /^(911|112|999)$/, urgent = num => placeCall({ name: num, num });
  function askCall(name, num, kind) { if (URGENT.test(num)) return urgent(num); if (live() || ringing()) return toast('You’re already on a call'); G.ask = { t: 'call', name, num, kind, at: now() }; G.hide = false; show(true); }
  async function placeCall(a) {
    if (URGENT.test(a.num) && (G.state !== 'on' || !G.can.call)) return result('Take the headset off', `Call ${esc(a.num)} on the phone itself.`, 20000);
    G.ask = null; G.dialing = { name: a.name, num: a.num, at: now() }; G.last = { name: a.name, num: a.num }; G.full = !!document.fullscreenElement; show();
    const why = await ask({ t: 'call', to: a.num, name: a.name, back: inHeadset(), pwa: app() });
    if (why) { G.dialing = null; result(...({ emergency: ['Take the headset off', `Android only lets the phone’s own app call ${esc(a.num)}. It’s open on the phone now: press Call there.`, 20000], allow: ['Calls aren’t allowed yet', 'Open oCall Helper on the phone and allow calls.'], busy: ['The phone is already on a call', ''], slow: ['One moment', 'Wait a few seconds, then try again.'], number: ['That number doesn’t look right', esc(a.num)] }[why] || ['The call didn’t start', SAD[why] || ''])); }
  }
  const SAD = { off: 'oCall Helper isn’t answering. Open it on the phone.', lost: 'oVision lost touch with oCall Helper.' };
  function onCall(c) {
    if (!c) return; const was = G.call.state; G.call = c; if (c.state !== 'idle') G.dialing = null;
    if (c.state === 'live' && was !== 'live') { G.ask = null; G.result = null; G.hide = false; hush(); quiet(true); G.liveAt = Date.now(); }
    if (c.state === 'ringing' && was === 'idle') { G.hide = false; stopTalk(); hushSpeech(); }
    if (c.state === 'idle' && was !== 'idle') return callEnded(was);
    show(c.state !== was && c.state !== 'idle');
  }
  function callEnded(was) { quiet(false); if (was === 'live') toast('Call ended'); if (was === 'ringing') toast('They hung up'); G.saidNo = false; show(); fullAgain(); }
  // a call takes the microphone, so everything here that listens or talks stops until it's over
  function quiet(on) { if (on === G.muted) return; G.muted = on; if (on) { stopTalk(); hushSpeech(); o.osiri(); VOICE.pause('ocall-call'); G.song = o.music(false); } else { VOICE.resume('ocall-call'); if (G.song) o.music(true); G.song = false; } }
  async function answer() { if (!ringing()) return; G.full = !!document.fullscreenElement; const why = await ask({ t: 'answer', back: inHeadset(), pwa: app() }); if (why) result('Couldn’t answer', why === 'allow' ? 'Open oCall Helper on the phone and allow calls.' : SAD[why] || ''); }
  async function end() { const r = ringing(); G.saidNo = r; const why = await ask({ t: 'end' }); if (why && why !== 'gone') result(r ? 'Couldn’t decline' : 'Couldn’t hang up', 'Use the phone for this one.'); }

  // the call screen covers oVision for a moment. The helper brings it back; Chrome's full screen needs one real tap
  function away() { const on = document.visibilityState === 'visible' && document.hasFocus(); if (on === !G.gone) return; G.gone = !on; say({ t: 'see', on }); if (on) setTimeout(fullAgain, 500); }
  function fullAgain() { if (!G.full || document.fullscreenElement || document.visibilityState !== 'visible') return; if (!G.tapped) { G.tapped = true; toast('For full screen again, tap the phone’s screen or press your headset’s button', 5000); addEventListener('pointerup', () => { G.tapped = false; G.full = false; if (!document.fullscreenElement) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation.lock('landscape')).catch(() => {}); }, { once: true, capture: true }); } }

  /* ---------- texts ---------- */
  const chatId = x => { const p = byNumber(x.number); return x.group ? 'g:' + x.key : 'p:' + norm(p ? p.name : x.chat || x.number); };
  function got(x, old) {
    if (!x || !x.text) return; const id = chatId(x), c = chats.get(id) || { id, name: x.group ? x.chat : (byNumber(x.number) || {}).name || x.chat, group: !!x.group, l: [], new: 0 };
    if (c.l.some(q => q.at === x.at && q.text === x.text)) return; chats.delete(id); chats.set(id, c); if (x.reply) c.key = x.key; if (x.number) c.num = x.number;
    c.l.push({ from: String(x.from), text: String(x.text), at: +x.at || Date.now() }); if (c.l.length > 40) c.l.shift(); c.new++;
    if (!old && Date.now() - x.at < 90000) { G.note = { id, from: String(x.from), chat: c.name, group: c.group, text: String(x.text), at: now() }; if (inApp() && (G.view === 'chats' || G.view === 'chat' && G.chat === id)) G.note = null; if (!live() && !ringing()) { o.chime(); if (o.gaming()) toast(`Text from ${x.from}`); else if (G.note) { G.hide = false; show(!G.ask && !G.draft); } if (G.aloud && !o.locked() && !o.gaming()) read(id); } }
    paint();
  }
  const sorted = () => [...chats.values()].sort((a, b) => b.l[b.l.length - 1].at - a.l[a.l.length - 1].at);
  // a draft: who it's for, what it says so far, and whether it goes into a chat that's there or to a number
  function write(to, text = '') { stopTalk(); G.draft = { ...to, text: tidy(text), at: now() }; G.ask = null; G.note = null; G.hide = false; if (G.kb === 'say') G.kb = ''; show(true); paint(); if (!text) talk('text'); }
  const tidy = t => { t = String(t || '').replace(/\s+/g, ' ').trim().slice(0, 1000); return t ? t[0].toUpperCase() + t.slice(1) : ''; };
  async function send() {
    const d = G.draft; if (!d || d.going || !d.text) return; stopTalk(); d.going = true; show(); paint();
    const why = await ask(d.key ? { t: 'reply', key: d.key, body: d.text } : { t: 'text', to: d.num, body: d.text });
    // the chat's notification is gone (read on the phone, say): it can still go to the number as a plain text, after you say so
    if (why === 'gone' && d.key && d.num) { G.draft = { ...d, key: '', going: false, at: now(), note: 'That chat was closed on the phone. This sends it as a plain text instead.' }; show(); return paint(); }
    if (G.draft === d) G.draft = null;
    if (!why || why === 'waiting') { const id = d.id || 'p:' + norm(d.name), c = chats.get(id) || { id, name: d.name, num: d.num, l: [], new: 0 }; chats.set(id, c); c.l.push({ me: true, text: d.text, at: Date.now(), slow: !!why }); if (G.kb === 'text') G.kb = ''; o.chime(); result(why ? 'Still sending' : `Sent to ${esc(d.name)}`, why ? 'The phone hasn’t said yet whether it went out.' : '', 3500); }
    else { G.lost = d; result('Not sent', { allow: 'Texts aren’t allowed yet. Open oCall Helper on the phone and allow them.', signal: G.can.sim === false ? NOSIM : 'The phone has no signal.', slow: 'That’s a lot of texts at once. Wait a minute.', gone: 'That chat was closed on the phone. Text them by name instead.', lost: 'oVision lost touch with oCall Helper. Look in your texting app before you send it again.', number: 'That number doesn’t look right.' }[why] || SAD[why] || 'The phone couldn’t send it.', 9000); }
    paint();
  }
  const replyTo = c => { const n = c.num || (people.find(p => norm(p.name) === norm(c.name)) || { n: [] }).n.length && numOf(people.find(p => norm(p.name) === norm(c.name)), true).num || ''; return c.key || n ? { id: c.id, name: c.name, key: c.key || '', num: c.group ? '' : n } : null; };
  function reply(id, text = '') { const c = chats.get(id), to = c && replyTo(c); if (!to) return toast('You can’t answer this one from here'); c.new = 0; write(to, text); }

  /* ---------- hearing and speaking ---------- */
  const R = { r: null, what: '', heard: 0, t0: 0, paused: false, live: '', base: '' };
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  // what: text (the message) or name (who to look for)
  function talk(what) {
    stopTalk(); if (live() || ringing()) return; if (!SR) return toast('Talking needs Chrome with speech recognition');
    const wait = VOICE.pause('ocall') ? 350 : 0; R.paused = true; const r = new SR(); r.continuous = true; r.interimResults = true; r.lang = navigator.language || 'en-US'; Object.assign(R, { r, what, heard: 0, t0: now(), live: '', base: what === 'text' && G.draft ? G.draft.text : '' });
    let said = '';
    r.onresult = ev => { if (R.r !== r) return; let mid = ''; for (let i = ev.resultIndex; i < ev.results.length; i++) { const x = ev.results[i]; if (x.isFinal) said = (said + ' ' + x[0].transcript).trim(); else mid += x[0].transcript; }
      R.heard = now(); const all = (said + ' ' + mid).trim(), n = norm(all);
      if (/^(cancel|never ?mind|stop)$/.test(n)) { stopTalk(); if (what === 'text') { G.draft = null; toast('Cancelled'); } show(); return paint(); }
      if (what === 'name') { G.find = all.replace(/[.!?]$/, ''); G.page = 0; } else if (G.draft) G.draft.text = tidy(R.base + ' ' + all); R.settled = !mid; show(); paint(); };
    r.onerror = ev => { if (R.r !== r) return; if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { toast('The microphone is blocked. Allow it in Chrome site settings.', 3500); stopTalk(); } else if (ev.error === 'network') { toast('Talking needs an internet connection'); stopTalk(); } show(); paint(); };
    r.onend = () => { if (R.r === r) setTimeout(() => { if (R.r === r) try { r.start(); } catch {} }, 150); };
    setTimeout(() => { if (R.r === r) try { r.start(); } catch { stopTalk(); } }, wait); show(); paint();
  }
  function stopTalk() { const r = R.r; R.r = null; R.what = ''; if (r) try { r.abort(); } catch {} if (G.draft && r) G.draft.at = now(); if (R.paused) { R.paused = false; VOICE.resume('ocall'); } }
  let speaking = null;
  function hushSpeech() { if (!speaking) return; speaking = null; try { speechSynthesis.cancel(); } catch {} VOICE.resume('ocall-read'); }
  function speak(t, then) { if (!window.speechSynthesis || !t || live()) return then && then(); hushSpeech(); o.osiri(); try { speechSynthesis.cancel(); } catch {} const u = new SpeechSynthesisUtterance(t); u.lang = navigator.language || 'en-US'; speaking = u; VOICE.pause('ocall-read'); u.onend = u.onerror = () => { if (speaking !== u) return; speaking = null; VOICE.resume('ocall-read'); if (then) then(); }; speechSynthesis.speak(u); }
  function hush() { hushSpeech(); stopTalk(); }
  function read(id) { const c = chats.get(id); if (!c) return; const l = c.l.filter(x => !x.me).slice(-Math.max(1, Math.min(5, c.new))); c.new = 0; if (G.note && G.note.id === id) G.note.at = now(); speak((c.group ? `${c.name}. ` : '') + l.map((x, i) => (i && l[i - 1].from === x.from ? '' : `${x.from} says: `) + x.text).join('. ')); paint(); }

  /* ---------- the small window: it opens where you're looking, then stays there ---------- */
  // with the app's own window in front of you, it shows calls itself, and results go under it
  const inApp = () => { const w = win(); return w.open && !w.min && !o.WIN.home.open && !o.gaming() && G.state === 'on' && o.angleTo(w) < 34*D2R; };
  function result(h, p = '', ms = 6000) { G.hide = false; if (inApp()) { G.result = null; toast(plain(h + (p ? '. ' + p : '')), Math.max(2500, ms - 1500)); } else G.result = { h, p, until: now() + ms }; show(); }
  const plain = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent.replace(/([?!.])\. /g, '$1 '); };
  const kind = () => ringing() && !G.saidNo ? 'ring' : live() ? 'live' : G.dialing ? 'dial' : G.ask ? 'ask' : G.draft && !(win().open && !win().min && G.view === 'write') ? 'draft' : G.result ? 'result' : G.note && !o.gaming() ? 'note' : '';
  const btn = (key, label, c = '') => `<div class="btnp hit ${c}" ${k('oc:' + key, `data-act="oc:${key}"`)}>${label}</div>`;
  const clock = () => { const s = Math.max(0, Math.round((Date.now() - (G.liveAt || Date.now()))/1000)); return `${Math.floor(s/60)}:${String(s % 60).padStart(2, '0')}`; };
  const face = n => { const w = norm(n || '?').replace(/^\+?\d.*/, '#').split(' '), h = [...(n || '?')].reduce((a, c) => a*31 + c.charCodeAt(0) >>> 0, 7) % 360; return `<i class="ocf" style="background:hsl(${h} 45% 42%)">${esc(((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase())}</i>`; };
  function popBody() {
    const d = G.draft, c = G.call, who = c.who || '';
    switch (G.popKind) {
      case 'ring': return `${face(who)}<div class="ocpt"><small>Calling you</small><b>${esc(who || 'Someone')}</b></div><div class="ocpb">${btn('end', 'Decline', 'warn')}${btn('answer', 'Answer', 'go')}</div>`;
      case 'live': return `${face(who)}<div class="ocpt"><small>${c.out ? 'You called' : 'On a call'} · ${clock()}</small><b>${esc(who || 'On a call')}</b></div><div class="ocpb">${c.speaker && !c.loud ? btn('speaker', 'Speaker') : ''}${btn('hide', 'Hide')}${btn('end', 'Hang up', 'warn')}</div>`;
      case 'dial': return `${face(G.dialing.name)}<div class="ocpt"><small>Starting the call</small><b>${esc(G.dialing.name)}</b></div>`;
      case 'ask': return `${face(G.ask.name)}<div class="ocpt"><small>${esc([G.ask.kind, G.ask.name === G.ask.num ? '' : pretty(G.ask.num)].filter(Boolean).join(' · ') || 'Phone call')}</small><b>Call ${esc(G.ask.name === G.ask.num ? pretty(G.ask.num) : G.ask.name)}?</b></div><div class="ocpb">${btn('no', 'No')}${btn('yes', 'Call', 'go')}</div>${S.voice ? '<p>Or say “yes” or “no”</p>' : ''}`;
      case 'draft': return `${face(d.name)}<div class="ocpt"><small>${d.going ? 'Sending…' : R.r ? 'Listening… say your text' : `Text to`}</small><b>${esc(d.name)}</b></div><div class="ocmsg ${d.text ? '' : 'dim'}">${esc(d.text) || '…'}</div>${d.note ? `<p>${d.note}</p>` : ''}${d.going ? '' : `<div class="ocpb wide">${btn('drop', 'Cancel')}${R.r ? btn('hush', 'That’s it') : btn('more', d.text ? 'Say more' : 'Say it') + (d.text ? btn('redo', 'Start over') + btn('send', 'Send', 'go') : '')}</div>`}${S.voice && d.text && !d.going && !R.r ? '<p>Or say “send it” or “cancel”</p>' : ''}`;
      case 'result': return `<div class="ocpt mid"><b>${G.result.h}</b>${G.result.p ? `<small>${G.result.p}</small>` : ''}</div>`;
      case 'note': { const n = G.note, to = chats.get(n.id) && replyTo(chats.get(n.id)); return `${face(n.from)}<div class="ocpt"><small>${n.group ? esc(n.chat) : 'New text'}</small><b>${esc(n.from)}</b></div><div class="ocmsg">${esc(n.text.length > 180 ? n.text.slice(0, 178) + '…' : n.text)}</div><div class="ocpb wide">${btn('later', 'Later')}${btn('read:' + n.id, 'Read it')}${to ? btn('reply:' + n.id, 'Reply', 'pri') : ''}</div>`; }
    } return '';
  }
  // front: bring it to where you're looking now. Otherwise it stays where it is
  function show(front) {
    const w = pop(); if (!w || !w.els) return; const sos = G.result && /headset off/.test(G.result.h); const kd = kind(); if (kd !== G.popKind) { G.popAt = now(); if (kd === 'ring' || !G.popKind) front = true; } G.popKind = kd;
    const on = !!kd && !(G.hide && kd === 'live') && !(inApp() && /^(ring|live)$/.test(kd)) && (!o.locked() && !o.setup() || sos);
    if (on) { bindHTML('ocallpop', popBody()); if (!w.open || front && o.angleTo(w) > 30*D2R) { o.placeInFront(w, -9*D2R); w.pitch = clamp(w.pitch, -25*D2R, 15*D2R); } } w.open = on;
  }

  /* ---------- the app's window ---------- */
  const N = 8, tabs = () => `<div class="octabs">${[['people', 'People'], ['chats', 'Texts'], ['pad', 'Keypad']].map(([v, l]) => btn('tab:' + v, l + (v === 'chats' && [...chats.values()].some(c => c.new) ? ' <em></em>' : ''), G.view === v ? 'on' : '')).join('')}</div>`;
  const big = (e, h, p, b = '') => `<div class="ocmid"><div class="oce">${e}</div><h2>${h}</h2><p>${p}</p>${b ? `<div class="ocpb">${b}</div>` : ''}</div>`;
  const when = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const bar = (title, right = '') => `<div class="ochead">${btn('back', '‹ Back')}<h2>${title}</h2><span class="sp"></span>${right}</div>`;
  function body() {
    if (!android && G.state !== 'on') return big('📞', 'oCall needs an Android phone', 'It works through a small helper app that only Android phones can run.');
    { const q = piece(); if (q) return big(G.state === 'blocked' ? '🔒' : '📞', q[0], q[2], q[2].startsWith(OUT) ? btn('out', 'Go to the start page', 'pri') : ''); }
    if (!G.can.call && !G.can.text) return big('📞', 'oCall Helper isn’t allowed to do anything yet', 'Open it on the phone and allow calls, texts, or both.');
    const onCallBar = live() || ringing() ? `<div class="ocbar"><b>${esc(G.call.who || (live() ? 'On a call' : 'Someone is calling'))}</b><span class="sp"></span>${ringing() ? btn('w:answer', 'Answer', 'go') : ''}${btn('w:end', live() ? 'Hang up' : 'Decline', 'warn')}</div>` : '';
    if (G.view === 'pick' && G.choose) return onCallBar + bar(G.choose.text != null ? 'Text which one?' : 'Call which one?') + `<div class="ocgrid">${G.choose.l.slice(0, N).map((p, i) => row('ch:' + i, p.name, p.n.length > 1 ? `${p.n.length} numbers` : [p.n[0].kind, pretty(p.n[0].num)].filter(Boolean).join(' · '))).join('')}</div>`;
    if (G.view === 'person' && G.who) { const p = G.who; return onCallBar + bar(esc(p.name)) + `<div class="ocnums">${p.n.slice(0, 5).map((q, i) => `<div class="ocnum"><div><b>${esc(pretty(q.num))}</b><small>${esc(q.kind)}</small></div><span class="sp"></span>${G.can.text ? btn('ptext:' + i, 'Text') : ''}${G.can.call ? btn('pcall:' + i, 'Call', 'go') : ''}</div>`).join('')}</div>`; }
    if (G.view === 'chat' && chats.get(G.chat)) { const c = chats.get(G.chat); return onCallBar + bar(esc(c.name), btn('read:' + c.id, '🔊 Read')) + `<div class="ocbub">${c.l.slice(-6).map(x => `<div class="${x.me ? 'me' : ''}">${!x.me && c.group ? `<small>${esc(x.from)}</small>` : ''}${esc(x.text.length > 260 ? x.text.slice(0, 258) + '…' : x.text)}<u>${when(x.at)}</u></div>`).join('')}</div><div class="ocfoot">${replyTo(c) ? btn('reply:' + c.id, '🎙 Say a reply', 'pri') + btn('type:' + c.id, '⌨ Type') : '<p>You can’t answer this one from here.</p>'}</div>`; }
    if (G.view === 'write' && G.draft) { const d = G.draft; return bar(`To ${esc(d.name)}`) + `<div class="ocmsg tall ${d.text ? '' : 'dim'}">${esc(d.text) || 'Type your text'}</div>${d.note ? `<p class="ocn">${d.note}</p>` : ''}${o.kbHTML('oc', 'ockb', 'Space').replace('data-on="ockb"', 'data-on="ockb" style="display:block"').replace(/<div class="ytk wide go[\s\S]*?<\/div>/, '')}<div class="ocfoot">${btn('k:,', ',')}${btn('k:.', '.')}${btn('k:?', '?')}${btn('k:’', '’')}<span class="sp"></span>${btn('talk', '🎙')}${d.going ? '<b>Sending…</b>' : btn('send2', 'Send', d.text ? 'go' : 'off')}</div>`; }
    if (G.view === 'chats') { const l = sorted(), pg = Math.max(1, Math.ceil(l.length/N)); G.page = clamp(G.page, 0, pg - 1); return onCallBar + tabs() + (l.length ? `<div class="ocgrid">${l.slice(G.page*N, G.page*N + N).map(c => { const x = c.l[c.l.length - 1]; return row('chat:' + c.id, c.name, (x.me ? 'You: ' : '') + x.text, c.new); }).join('')}</div>` : big('💬', G.can.hear ? 'No new texts' : 'New texts can show up here', G.can.hear ? 'Texts that arrive while oCall Helper is on show up here. Older ones stay in your texting app.' : 'Open oCall Helper on the phone and allow “New texts and who’s calling”.')) + foot(pg, btn('aloud', G.aloud ? 'Read aloud: on' : 'Read aloud: off')); }
    if (G.view === 'pad') return onCallBar + tabs() + `<div class="ocnumv ${G.num ? '' : 'dim'}">${esc(G.num ? pretty(G.num) : 'Enter a number')}</div><div class="ocpad">${[...'123456789+0'].map(c => btn('d:' + c, c)).join('')}${btn('d:x', '⌫')}</div><div class="ocfoot mid">${btn('dtext', 'Text', G.can.text && asNumber(G.num) ? '' : 'off')}${btn('dcall', 'Call', G.can.call && asNumber(G.num) ? 'go' : 'off')}</div>`;
    const l = list(), pg = Math.max(1, Math.ceil(l.length/N)); G.page = clamp(G.page, 0, pg - 1);
    if (!G.can.names) return onCallBar + tabs() + big('👤', 'Your contacts aren’t allowed yet', 'Open oCall Helper on the phone and allow Contacts. The keypad already works.');
    const hd = `<div class="ocfind">${btn('say', R.what === 'name' ? 'Listening…' : '🎙 Say a name', R.what === 'name' ? 'on' : '')}<div class="ytfield hit" ${k('oc:kb', 'data-act="oc:kb"')}><span class="ytq">${G.find ? esc(G.find) : 'Pinch here to type a name'}</span></div>${G.find ? btn('clear', 'Clear') : ''}</div>`;
    if (G.kb === 'find') return onCallBar + tabs() + hd + `<div class="ocgrid short">${l.slice(0, 2).map(p => row('p:' + p.id, p.name, sub(p))).join('')}</div>` + o.kbHTML('oc', 'ocfk', 'Done').replace('data-on="ocfk"', 'data-on="ocfk" style="display:block"');
    return onCallBar + tabs() + hd + (l.length ? `<div class="ocgrid six">${l.slice(G.page*6, G.page*6 + 6).map(p => row('p:' + p.id, (p.star ? '★ ' : '') + p.name, sub(p))).join('')}</div>` : `<div class="ocgrid six"><p class="ocn">${G.find ? `Nobody called “${esc(G.find)}”` : 'No contacts with a phone number on this phone.'}</p></div>`) + foot(Math.max(1, Math.ceil(l.length/6)));
  }
  const sub = p => p.n.length > 1 ? `${p.n.length} numbers` : p.n[0].kind;
  const row = (key, a, b, dot) => `<div class="ocrow hit" ${k('oc:' + key, `data-act="oc:${key}"`)}>${face(a.replace('★ ', ''))}<div><b>${esc(a)}</b><small>${esc(b || '')}</small></div>${dot ? '<em></em>' : ''}</div>`;
  const foot = (pg, extra = '') => pg > 1 || extra ? `<div class="ocfoot">${pg > 1 ? btn('pg:-', '‹') + `<span class="ocpg">${G.page + 1} / ${pg}</span>` + btn('pg:+', '›') : ''}<span class="sp"></span>${extra}</div>` : '';
  let memo = ''; function paint() { const w = win(); if (!w || !w.open) return; const h = body(); if (h !== memo) { memo = h; G.drawn = now(); bindHTML('ocall', h); } }
  const html = () => `<div class="win ocw"><div class="ocb" data-b="ocall"></div></div>${WCTL('ocall')}`, popHTML = () => '<div class="ocpop" data-b="ocallpop"></div>';
  function go(v, keep) { if (!keep) G.back = []; else G.back.push(G.view); G.view = v; G.page = 0; G.kb = ''; if (R.what === 'name') stopTalk(); paint(); }

  /* ---------- every frame ---------- */
  let tick = 0;
  function frame() {
    if (holding && o.inside() && !o.locked() && !o.setup()) letGo();                       // somebody is in: the line stays theirs
    if (G.state === 'off' && !pop().open) return; const t = now();
    if (R.r) { if (R.heard && R.settled && t - R.heard > 1900 || !R.heard && t - R.t0 > 12000 || R.heard && t - R.heard > 6000) { const none = !R.heard; stopTalk(); if (none) toast('I didn’t hear anything'); show(); paint(); } }
    if (t - tick < 250) return; tick = t;
    if (G.ask && t - G.ask.at > ASKS) { G.ask = null; toast('No call made'); } if (G.result && t > G.result.until) G.result = null; if (G.dialing && t - G.dialing.at > 20000) G.dialing = null;
    if (G.note && t - G.note.at > NOTE && !speaking && !(o.hov() || '').startsWith('oc:')) G.note = null;
    const kd = kind(); if (kd !== G.popKind || pop().open === (o.locked() || o.setup()) || kd === 'live' || kd === 'ring') show(); if (win().open) paint();
  }

  /* ---------- pinches ---------- */
  // calling, sending, answering and hanging up only count once the button has been there for a moment
  const early = at => now() - at < FRESH;
  function act(v) {
    const i = v.indexOf(':'), a = i < 0 ? v : v.slice(0, i), b = i < 0 ? '' : v.slice(i + 1); o.audio();
    switch (a) {
      case 'yes': if (G.ask && !early(Math.max(G.popAt, G.ask.at))) placeCall(G.ask); return;
      case 'no': G.ask = null; return show();
      case 'answer': if (!early(G.popAt)) answer(); return; case 'end': if (!early(G.popAt)) end(); return; case 'speaker': return ask({ t: 'speaker' });
      case 'w': if (early(G.drawn)) return; return b === 'answer' ? answer() : end();
      case 'hide': G.hide = true; toast('Open oCall to hang up'); return show();
      case 'send': if (G.draft && !early(Math.max(G.popAt, G.draft.at))) send(); return; case 'send2': if (G.draft && G.draft.text && !early(G.draft.at)) { send(); G.view = 'chats'; G.back = []; } return;
      case 'drop': stopTalk(); G.draft = null; return show(); case 'hush': stopTalk(); show(); return paint(); case 'more': case 'talk': return talk('text'); case 'redo': if (G.draft) { G.draft.text = ''; talk('text'); } return;
      case 'later': hushSpeech(); G.note = null; return show(); case 'read': return speaking ? hushSpeech() : read(b); case 'reply': hushSpeech(); return reply(b);
      case 'type': { const c = chats.get(b), to = c && replyTo(c); if (!to) return; stopTalk(); G.draft = { ...to, text: '', at: now() }; go('write', true); return show(); }
      case 'tab': return go(b); case 'pg': G.page += b === '+' ? 1 : -1; return paint();
      case 'back': { stopTalk(); if (G.view === 'write') { G.draft = null; show(); } G.view = G.back.pop() || 'people'; if (G.view === 'pick' && !G.choose) G.view = 'people'; return paint(); }
      case 'say': return R.what === 'name' ? (stopTalk(), paint()) : (G.kb = '', talk('name')); case 'kb': stopTalk(); G.kb = G.kb ? '' : 'find'; return paint(); case 'clear': G.find = ''; G.page = 0; return paint();
      case 'p': G.who = people.find(p => p.id === +b); if (G.who) go('person', true); return;
      case 'ch': { const p = G.choose && G.choose.l[+b], t = G.choose && G.choose.text; if (!p) return; const c = G.choose; G.choose = null; G.view = 'people'; G.back = []; o.closeWin('ocall'); return t != null ? textTo(p, t) : callTo(p, c.kind); }
      case 'pcall': { const q = G.who && G.who.n[+b]; if (q) askCall(G.who.name, q.num, q.kind); return; } case 'ptext': { const q = G.who && G.who.n[+b]; if (q) write({ name: G.who.name, num: q.num }); return; }
      case 'chat': { G.chat = b; const c = chats.get(b); if (c) c.new = 0; if (G.note && G.note.id === b) { G.note = null; show(); } return go('chat', true); }
      case 'd': if (b === 'x') G.num = G.num.slice(0, -1); else if (G.num.length < 16 && (b !== '+' || !G.num)) G.num += b; return paint();
      case 'dcall': { const n = asNumber(G.num), p = byNumber(n); if (n) askCall(p ? p.name : n, n, ''); return; } case 'dtext': { const n = asNumber(G.num), p = byNumber(n); if (n) write({ name: p ? p.name : pretty(n), num: n }); return; }
      case 'aloud': G.aloud = !G.aloud; try { localStorage.setItem(KEY + '-aloud', G.aloud ? '1' : '0'); } catch {} return paint();
      case 'k': { const f = s => b === 'bs' ? s.slice(0, -1) : b === 'clear' ? '' : b === 'sp' ? (s && !s.endsWith(' ') ? s + ' ' : s) : b === 'go' ? s : s + (!s || /[.?!] $/.test(s) ? b.toUpperCase() : b); if (G.view === 'write' && G.draft) { G.draft.text = f(G.draft.text).slice(0, 1000); } else { if (b === 'go') G.kb = ''; G.find = f(G.find); G.page = 0; } return paint(); }
      case 'out': return o.leave();
    }
  }

  /* ---------- "call Mom", "text Dad I'm on my way" ---------- */
  function callTo(p, kd = '') { const q = numOf(p, false, kd); askCall(p.name, q.num, q.kind); return true; }
  function textTo(p, text) { write({ name: p.name, num: numOf(p, true).num }, text); return true; }
  function choose(l, text, kd = '') { G.choose = { l, text, kind: kd }; o.openWin('ocall'); G.view = 'pick'; G.back = ['people']; paint(); return true; }
  // several guesses at the same words come in one after the other: only when none of them fits is it worth saying so
  function miss(name) { G.missed = name; setTimeout(() => { if (G.missed) { toast(`Nobody called “${G.missed}” in your contacts`, 3000); G.missed = ''; } }, 60); return null; }
  const CALL = /^(?:please )?(?:call|phone|ring|dial|give)\s+(.+?)(?:\s+a (?:call|ring))?(?:\s+on (?:his |her |their |the )?(mobile|cell|home|work)(?: phone| number)?)?$/, TEXT = /^(?:please\s+)?(?:(?:text|message)|(?:send|write)\s+(?:a\s+|an\s+)?(?:text|message|sms)(?:\s+message)?\s+to)\s+(.+)$/i, TEXT2 = /^(?:please\s+)?send\s+(.+?)\s+a\s+(?:text|message)(?:\s+(?:saying|that says)\s+(.+))?$/i;
  // the name at the start of what follows "text", and the message after it: as many words as still make a name
  function split(rest) { const w = rest.trim().split(/\s+/); for (let n = Math.min(4, w.length); n; n--) { const said = w.slice(0, n).join(' ').replace(/[,:;.]+$/, ''), num = n === Math.min(4, w.length) ? asNumber(rest) : ''; if (num) return { num, text: '' }; const l = find(said, true); if (l.length) return { l, text: w.slice(n).join(' ').replace(/^(?:that|saying|to say|and say)\s+/i, '').replace(/^[,:]\s*/, '') }; }
    { const m = rest.match(/^(\+?[\d(][\d\s().-]{5,}\d)\s*(.*)$/); if (m && asNumber(m[1])) return { num: asNumber(m[1]), text: m[2].replace(/^(?:that|saying)\s+/i, '') }; }
    for (let n = Math.min(2, w.length); n; n--) { const l = find(w.slice(0, n).join(' ')); if (l.length) return { l, text: w.slice(n).join(' ') }; } return null; }
  const intent = said => { const raw = String(said).trim().replace(/^(?:hey |ok |okay )?(?:o ?vision|oh vision)[,.!]?\s*/i, '').replace(/^(?:can|could|would) you (?:please )?/i, ''), t = norm(raw); let m;
    if ((m = raw.match(TEXT2)) && !/^(?:me|us)$/i.test(m[1])) return { do: 'text', rest: m[1] + (m[2] ? ' ' + m[2] : '') }; if (m = raw.match(TEXT)) return { do: 'text', rest: m[1] };
    if ((m = t.match(CALL)) && !/^(?:me|it|this|that|us|up|out|off|back)\b/.test(m[1]) && (!t.startsWith('give') || / a (?:call|ring)\b/.test(t))) return { do: 'call', name: m[1], kind: ({ cell: 'mobile' })[m[2]] || m[2] || '' };
    if (/^(?:redial|call (?:them |him |her )?(?:back|again))$/.test(t)) return { do: 'redial' };
    if (/^(?:read|check|show|open)(?: me)?(?: my| the)?(?: new| unread| last| latest)? (?:text|texts|text messages|messages)$|^(?:do i have )?any (?:new )?(?:texts|messages)$/.test(t)) return { do: 'read', show: /^(?:show|open|check)/.test(t) };
    if (m = raw.match(/^(?:reply|respond|answer(?: the)? text)(?:\s+(?:with|saying|that))?(?:[,:]?\s+(.+))?$/i)) return { do: 'reply', text: m[1] || '' };
    if (/^(?:open |show )?(?:the |my )?(?:phone|phone app|contacts|keypad|dial ?pad|dialer|o ?call)$/.test(t) && /open|show/.test(t)) return { do: 'open', view: /key|dial/.test(t) ? 'pad' : 'people' };
    return null; };
  // true: handled. null: not for the phone
  function voice(said) {
    if (INSIDE) return null; const t = norm(said).replace(/^please | please$/g, '');
    if (ringing()) { if (/^(?:answer|pick up|answer it|pick it up|accept|answer the (?:call|phone))$/.test(t)) { answer(); return true; } if (/^(?:decline|reject|ignore|hang up|decline it|ignore it|(?:decline|reject|ignore) the call)$/.test(t)) { end(); return true; } }
    if (live() && /^(?:hang up|end (?:the )?call|goodbye)$/.test(t)) { end(); return true; }
    if (G.ask && !o.locked()) { if (/^(?:yes|yeah|yep|yup|sure|call|do it|yes call|call (?:them|him|her|now)|yes please)$/.test(t)) { act('yes'); return true; } if (/^(?:no|nope|cancel|stop|dont|never ?mind|no thanks)$/.test(t)) { act('no'); toast('No call made'); return true; } }
    if (G.draft && G.draft.text && !G.draft.going && !o.locked()) { if (/^(?:yes|yeah|yep|send|send it|yes send it|send that|send the text|send now)$/.test(t)) { act('send'); return true; } if (/^(?:no|cancel|dont send(?: it)?|never ?mind|delete it|stop)$/.test(t)) { act('drop'); toast('Not sent'); return true; } if (/^(?:start over|say it again|change it|redo)$/.test(t)) { act('redo'); return true; } }
    if (G.note && /^(?:read(?: it| that)?(?: to me)?|what does it say)$/.test(t)) { read(G.note.id); return true; }
    const sos = t.match(/^(?:call|dial|phone) (?:(911|112|999)|(?:the |an |a )?(?:police|ambulance|fire department|emergency(?: services| number)?)|for help)$/); if (sos && android) { urgent(sos[1] || (/^en-US|^es-US/.test(navigator.language) ? '911' : '112')); return true; }
    const q = intent(said); if (!q || o.locked()) return null;
    if (G.state !== 'on') { if (!android || G.state === 'off' && q.do !== 'call' && q.do !== 'text' && q.do !== 'open') return null; if (q.do === 'call' && q.name.split(' ').length > 4) return null; o.openWin('ocall'); return true; }
    if (q.do === 'open') { o.openWin('ocall'); go(q.view); return true; }
    if (q.do === 'read') { const n = sorted().filter(c => c.new); if (q.show || !n.length) { o.openWin('ocall'); go('chats'); if (!q.show) toast('No new texts'); } else { G.note = null; read(n[0].id); } return true; }
    if (q.do === 'reply') { const c = sorted().find(c => c.l.some(x => !x.me) && replyTo(c)); if (!c) return null; reply(c.id, q.text); return true; }
    if (q.do === 'redial') { const l = G.last; if (!l) return null; askCall(l.name, l.num, ''); return true; }
    if (q.do === 'call') { if (!G.can.call) { toast('Calls aren’t allowed yet. Allow them in oCall Helper', 3500); return true; } const n = asNumber(q.name); if (n) { G.missed = ''; const p = byNumber(n); askCall(p ? p.name : n, n, ''); return true; } const l = find(q.name); if (!l.length) return miss(q.name); G.missed = ''; return l.length > 1 ? choose(l, null, q.kind) : callTo(l[0], q.kind); }
    if (q.do === 'text') { if (!G.can.text) { toast('Texts aren’t allowed yet. Allow them in oCall Helper', 3500); return true; } const s = split(q.rest); if (!s) return miss(q.rest.split(/\s+/).slice(0, 2).join(' ')); G.missed = ''; if (s.num) { const p = byNumber(s.num); write({ name: p ? p.name : pretty(s.num), num: s.num }, s.text); return true; } return s.l.length > 1 ? choose(s.l, s.text) : textTo(s.l[0], s.text); }
    return null;
  }
  // is this for the phone? (Parachute Failure asks, so it hands the whole sentence over instead of cutting it at "and")
  function mine(said) { const q = intent(said); if (G.state !== 'on') return android && !!q && (q.do === 'call' && q.name.split(' ').length < 4 || q.do === 'text');        // the app then says what's missing, rather than the brain making something up
    return !!q && (q.do === 'call' ? !!(asNumber(q.name) || find(q.name).length) : q.do === 'text' ? !!split(q.rest) : q.do !== 'reply' || chats.size > 0); }

  /* ---------- the start page ---------- */
  const APK = () => $('#callGet').getAttribute('href');
  const NEXT = 'Open the download and tap Install. Then tap here, and oCall Helper takes you through the rest.';
  function card() {
    const b = $('#callBtn'), g = $('#callGet'), h = $('#callHave'); if (!b || INSIDE) return; const U = window.OVU, whose = U && U.users.length > 1 && U.cur ? ` for ${esc(U.cur.name)}` : '', no = lacking();
    const t = G.state === 'on' ? G.can.call || G.can.text ? [`oCall is ready${whose} ✓`, (no.length ? `Not allowed yet: ${joined(no)}. Tap to allow them in oCall Helper.` : 'Say “call” or “text” and a name in the headset.' + (!G.can.back ? ' When a call starts, switch back to Chrome yourself, or allow “Come back by itself” in oCall Helper.' : '')) + (G.can.sim === false ? ' ' + NOSIM : '')] : ['oCall Helper needs your OK', 'Open it and allow calls, texts, or both.']
      : G.state === 'off' ? G.got ? ['Finish connecting oCall', NEXT] : null : piece();
    b.hidden = !t; if (t) b.innerHTML = `<b>📞 ${t[0]}</b><span>${t[1]}</span>`; g.hidden = !android || G.state !== 'off' || G.got; h.hidden = !android || G.state !== 'off' || G.got;
  }
  // link: the helper opens oVision again with the secret. open: it only has to wake up. allow: its screen stays, to allow more
  const helper = what => { location.href = `intent://${what}#Intent;scheme=ovisioncall;package=com.oddlyinc.ocall;S.browser_fallback_url=${encodeURIComponent(new URL(APK(), location.href).href)};end`; };
  const wake = () => { if (G.state === 'blocked') return; helper(G.state === 'on' ? 'allow' : G.state === 'looking' ? 'open' : 'link'); };
  function opened() { memo = ''; if (G.view === 'write' && !G.draft || G.view === 'pick' && !G.choose) G.view = 'people'; if (G.state === 'on' && !people.length) say({ t: 'contacts' }); if (G.state === 'looking') { G.tries = 0; connect(); } G.hide = false; paint(); show(); }
  function closed() { if (R.what === 'name') stopTalk(); if (G.view === 'write') { G.draft = null; stopTalk(); G.view = 'people'; } G.choose = null; G.kb = ''; G.find = ''; if (G.view === 'pick' || G.view === 'person') G.view = 'people'; G.back = []; memo = ''; show(); }
  // connected in another tab meanwhile
  function late() { if (G.secret || G.cand) return; try { G.secret = localStorage.getItem(KEY) || ''; } catch {} if (G.secret) { G.tries = 0; connect(); } }
  function boot() {
    if (INSIDE) return; try { G.secret = localStorage.getItem(KEY) || ''; G.got = localStorage.getItem(KEY + '-got') === '1'; } catch {} readSecret(); card(); connect(); $('#callBtn').onclick = wake; $('#callHave').onclick = () => helper('link'); $('#callGet').addEventListener('click', () => { G.got = true; try { localStorage.setItem(KEY + '-got', '1'); } catch {} setTimeout(card, 50); });
    addEventListener('storage', late);
    addEventListener('hashchange', () => { if (readSecret()) { G.tries = 0; if (G.ws) { const w = G.ws; G.ws = null; w.onclose = null; w.close(); lost(); } connect(); } });
    document.addEventListener('visibilitychange', () => { away(); if (document.visibilityState === 'visible') { late(); G.tries = 0; connect(); if (G.state === 'on') say({ t: 'can' }); } else if (R.r) { stopTalk(); } });
    addEventListener('blur', () => setTimeout(away, 60)); addEventListener('focus', away);
  }
  return { boot, html, popHTML, frame, act, voice, mine, opened, closed, show, G, T, get people() { return people; }, get chats() { return chats; }, _t: { find, split, intent, asNumber, pretty, hear, R, body, popBody } };
}
