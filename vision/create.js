/* =====================================================================
   CREATE YOUR OWN! — say what app you want, and Qwen writes it here on the phone.

   Qwen (a small coding model, the one brain every app shares: see LLM) writes one little web page, copying the pattern of the closest
   finished example (create-kit.js). Before the app can reach Home it's opened once out of sight, in the same sealed
   frame every added app runs in, and every button is pinched. An error, a button that does nothing, a blank or frozen
   page: Qwen is told what went wrong and writes it again. If it still doesn't work, nothing is added, and the
   window says where a full-size AI can make it: oddly-inc.com/app.

   A made app is an ordinary added app (UAPP): it belongs to the oVision user who made it, has no internet, and
   can't see other apps, other users, the cameras or the Mac.
   ===================================================================== */
import * as KIT from './create-kit.js';

export function makeCreate(o) {
  const { UAPP, LLM, k, esc, WCTL, bindHTML, onFlag, toast } = o, SITE = KIT.SITE, BRAIN = 'maker';
  const nap = ms => new Promise(r => setTimeout(r, ms));

  /* ---------- the check: an app runs once, sealed and out of sight, before it can reach Home ---------- */
  function check(file, data = null) {
    let a; try { a = UAPP.parse(file); } catch (e) { return Promise.resolve({ ok: false, why: e.message, kind: 'file' }); }
    const f = UAPP.makeFrame(a, data), log = { html: '', shows: 0, err: '', says: 0, zoom: 1, press: false, rep: null, taps: 0, react: 0, shots: [] };
    const send = m => { try { f.contentWindow.postMessage(m, '*'); } catch {} };
    let onRep = null, wantF = false;
    const hear = e => { if (e.source !== f.contentWindow) return; const m = e.data || {};
      if (m.t === 'render') { log.html = String(m.html); log.shows++; }
      else if (m.t === 'error') { if (!log.err) log.err = String(m.msg).replace(/^Uncaught /, '').replace(/Failed to execute 'append' on 'Element': /, '').slice(0, 200); }
      else if (m.t === 'toast' || m.t === 'sound') log.says++;
      else if (m.t === 'want') { wantF = !!m.frame; log.press = !!m.press; }
      else if (m.t === 'bmp' || m.t === 'done') { if (m.b) { if (log.bmp) log.bmp.close(); log.bmp = m.b; } }
      else if (m.t === 'report') { if ('zoom' in m) log.zoom = Math.min(log.zoom, m.zoom); else { log.rep = m; if (onRep) onRep(m); } } };
    addEventListener('message', hear); document.body.appendChild(f);
    const beat = setInterval(() => { if (wantF) send({ t: 'frame', dt: .033 }); }, 33);
    const names = () => [...log.html.matchAll(/data-tap="([^"]+)"/g)].map(m => m[1]).filter(n => !['!how', '!back', '!opt:x'].includes(n));
    const textOf = () => log.html.replace(/<[^>]+>/g, ' ').replace(/&\w+;/g, ' ').replace(/\s+/g, ' ').trim();
    const ask = () => new Promise(r => { onRep = r; send({ t: 'ask' }); setTimeout(() => r(null), 2500); });
    const bad = (kind, why) => ({ ok: false, kind, why, log });
    return (async () => {
      try {
        for (let i = 0; i < 80 && !log.shows && !log.err; i++) await nap(50);
        await nap(150); let r = await ask();
        if (!r) return bad('freeze', 'The app froze as it opened.');
        if (log.err) return bad('error', log.err);
        const dead = new Set(r.dead || []);
        if (r.mode === 'start') {
          log.shots.push(log.html); send({ t: 'tap', name: '!start' }); await nap(300); r = await ask();
          if (!r) return bad('freeze', 'The game froze when it started.');
          for (const d of r.dead || []) dead.add(d);
          if (r.mode === 'over') return bad('over', 'The game ended as soon as it started.');
        }
        if (log.err) return bad('error', log.err);
        if (!textOf() && !r.canvas) return bad('blank', 'The page shows nothing.');
        log.shots.push(log.html); log.first = textOf();
        // pinch everything it offers, a few rounds, because a pinch can bring up new buttons
        const did = new Map();
        for (let step = 0; step < 26 && !log.err; step++) {
          if (/data-tap="!k:/.test(log.html)) { for (const c of [log.html.includes('"!k:q"') ? 'a' : '7', 'ok']) { send({ t: 'tap', name: '!k:' + c }); await nap(110); } continue; }
          const n = names().sort((x, y) => (did.get(x) || 0) - (did.get(y) || 0))[0]; if (!n || (did.get(n) || 0) > 1) break;
          did.set(n, (did.get(n) || 0) + 1); const h = log.html, s = log.says;
          send({ t: 'tap', name: n }); log.taps++; await nap(110); if (log.html !== h || log.says !== s) log.react++;
        }
        // a stopwatch only moves a second after Start
        if (log.taps && !log.react && !log.err) for (const n of [...did.keys()].slice(0, 3)) { const h = log.html; send({ t: 'tap', name: n }); await nap(1300); if (log.html !== h) { log.react++; break; } }
        if (log.press && r.canvas) for (const [x, y] of [[100, 100], [300, 200], [500, 100]]) { send({ t: 'press', x, y }); await nap(60); send({ t: 'release' }); await nap(120); }
        r = await ask(); if (!r) return bad('freeze', 'The app froze when it was used.');
        if (log.err) return bad('error', log.err);
        for (const d of r.dead || []) dead.add(d);
        log.shots.push(log.html); log.last = textOf();
        if (dead.size) return bad('dead', `The button "${[...dead][0]}" does nothing.`);
        if (r.game && !r.hasStart && !log.taps && !r.canvas) return bad('nothing', 'There is nothing to tap. The function startGame() is missing.');
        if (!log.taps && !r.canvas && !log.press) return bad('nothing', 'There is nothing to tap.');
        if (log.taps && !log.react && !r.canvas) return bad('nothing', 'Tapping the buttons changes nothing.');
        return { ok: true, log };
      } finally { clearInterval(beat); removeEventListener('message', hear); f.remove(); }
    })();
  }

  /* ---------- making: write, check, and write again with what went wrong ---------- */
  const TRIES = 3;
  let write = (msgs, opt, onText, onProg) => LLM.borrow(BRAIN, msgs, opt, onText, onProg);
  const OPT = n => ({ fixed: 1, max_tokens: 1000, temperature: [.2, .5, .7][n] ?? .7, top_p: .95, seed: Math.floor(Math.random()*1e6), grammar: KIT.GRAMMAR, chat_template_kwargs: { enable_thinking: false } });
  // idea: what they asked for. from: an app being changed ({ a, what }). say(stage) hears how it's going
  async function make(idea, { from = null, say = () => {}, alive = () => true, quit = () => LLM.stop() } = {}) {
    // a change needs no example: the app itself is the pattern (and there's only room for so much)
    const base = from ? [{ role: 'system', content: KIT.SYSTEM }, { role: 'user', content: KIT.askOf(KIT.ideaOf(from.a.code) || from.a.name) }, { role: 'assistant', content: KIT.pageOf(from.a.code) }, { role: 'user', content: KIT.CHANGE(from.what) }] : KIT.messages(idea);
    let msgs = base, last = null, tries = [];
    for (let n = 0; n < TRIES; n++) {
      say({ st: 'write', n, why: last && last.why }); let ended = false;
      const text = await write(msgs, OPT(n), t => { if (!alive()) { if (!ended) { ended = true; quit(); } return; } say({ st: 'text', n, text: t }); if (!ended && (KIT.complete(t) || KIT.stuck(t))) { ended = true; quit(); } }, p => say({ st: 'load', p }));
      if (!alive()) return { stopped: true };
      const e = KIT.extract(text); if (!from) e.page = KIT.tidy(e.page, idea); say({ st: 'check', n });
      let r; if (KIT.stuck(text) && !KIT.complete(text)) r = { ok: false, kind: 'stuck', why: 'It repeats itself and never ends.' };
      else if (!e.name || !/<script/i.test(e.page)) r = { ok: false, kind: 'cut', why: 'The page has no working script.' };
      else {
        const name = from ? from.a.name : freeName(e.name, idea), asked = from ? KIT.ideaOf(from.a.code) || idea : idea, look = from ? { icon: from.a.icon, hue: from.a.c1 + ' ' + from.a.c2 } : {};
        for (let i = 0; i < 4; i++) {
          const file = KIT.toFile(e.page, { name, idea: asked, ...look }); r = await check(file); r.file = file; r.name = name;
          if (r.ok && !from) { const why = KIT.off(idea, e.page, (r.log.first || '') + ' ' + (r.log.last || '')); if (why) r = { ok: false, kind: 'off', why, log: r.log }; }
          if (r.log && r.log.bmp) { r.log.bmp.close(); r.log.bmp = null; }
          const better = r.ok || !['error', 'nothing', 'blank'].includes(r.kind) ? null : KIT.repair(e.page, r.why, r.kind); if (!better || !alive()) break; e.page = better;
        }
      }
      tries.push({ text, page: e.page, ok: r.ok, kind: r.kind, why: r.why }); if (!alive()) return { stopped: true };
      if (r.ok) {        // a changed app opens with what was saved in it: if the new version can't read that, it starts fresh
        let fresh = false; const kept = from && UAPP.saved(from.a.id); if (kept) { const again = await check(r.file, kept); fresh = !again.ok && ['error', 'blank', 'freeze'].includes(again.kind); if (again.log && again.log.bmp) again.log.bmp.close(); }
        return { ok: true, file: r.file, name: r.name, tries, log: r.log, fresh };
      }
      last = r;
      // told what went wrong, it often fixes a small mistake. A page that never ended is better started afresh
      msgs = ['stuck', 'cut'].includes(r.kind) || n ? base : [...base, { role: 'assistant', content: e.page }, { role: 'user', content: KIT.FIX(r.why) }];
    }
    return { ok: false, why: last.why, kind: last.kind, tries };
  }
  // same name = an update, so a new app never takes over one that's already there
  function freeName(name, idea) { const has = n => UAPP.list.some(a => a.name.toLowerCase() === n.toLowerCase()); if (!has(name)) return name; for (let i = 2; i < 50; i++) { const n = name.slice(0, 19) + ' ' + i; if (!has(n)) return n; } return name.slice(0, 14) + ' ' + Date.now() % 1e5; }


  /* ---------- the window ---------- */
  // st: home, hear (listening), say (is this right?), type, big (too much for it), get (needs Qwen), work, done, fail, del
  const G = { st: 'home', idea: '', from: null, mic: null, heard: '', q: '', run: 0, stage: '', n: 0, why: '', text: '', t0: 0, app: null, big: null, dl: -1, page: 0, ex: 0, last: '' };
  const SURE = ['an egg timer', 'a tip calculator', 'a dinner picker', 'a quiz about space', 'a shopping list', 'a push-up counter', 'a small piano', 'a game where you tap the frog', 'a scoreboard for two teams', 'a magic 8 ball'];
  const btn = (a, label, c = '') => `<div class="btnp hit ${c}" ${k('cyo:' + a, `data-act="cyo:${a}"`)}>${label}</div>`;
  const mine = () => UAPP.list.filter(a => KIT.isPage(a.code)).reverse(), art = (a, c = '') => `<i class="cyoi ${c}" style="background:linear-gradient(135deg,${a.c1},${a.c2})">${esc(a.icon)}</i>`;
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1), working = () => G.st === 'work';
  const HEAD = '<div class="cyoh"><h2>Create your Own!</h2></div>', foot = `<p class="cyof">For something bigger, open <b>${SITE}</b> on any phone or computer.</p>`;
  const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  function body() {
    const what = G.from ? `What should change in ${esc(G.from.name)}?` : 'What app do you want?';
    switch (G.st) {
      case 'home': { const list = mine(), per = 3, pages = Math.ceil(list.length/per); if (G.page >= pages) G.page = Math.max(0, pages - 1); const ex = [0, 1, 2].map(i => (G.ex + i) % SURE.length);
        return `${HEAD}<p class="cyol">Say what you want. Qwen writes the app here on your phone and tries it before it goes on your Home.</p>
          <div class="cyor">${btn('mic', MIC + 'Say it', 'pri cyob')}${btn('type', 'Type it', 'cyob')}</div>
          <div class="cyor cyox">${ex.map(i => btn('ex:' + i, esc(cap(SURE[i])))).join('')}${btn('more', '↻')}</div>
          ${list.length ? `<div class="cyoa">${list.slice(G.page*per, G.page*per + per).map(a => `<div class="cyoapp">${art(a)}<b>${esc(a.name)}</b><span class="sp"></span>${btn('open:' + a.id, 'Open')}${btn('chg:' + a.id, 'Change')}${btn('del:' + a.id, 'Delete')}</div>`).join('')}</div>` : ''}<div class="cyofr">${foot}${pages > 1 ? `<span class="sp"></span>${btn('pg:-', '‹')}<span class="cyol">${G.page + 1} of ${pages}</span>${btn('pg:+', '›')}` : ''}</div>`; }
      case 'hear': return `<div class="cyoc"><div class="cyomic on">${MIC}</div><h2>${what}</h2><p class="cyoq" data-b="cyoheard">${esc(G.heard) || 'Listening…'}</p><div class="cyor">${btn('hush', 'Done', 'pri cyob')}${btn('home', 'Cancel', 'cyob')}</div></div>`;
      case 'type': return `<div class="cyoc cyot"><h2>${what}</h2><p class="cyoq" data-b="cyoq">${esc(G.q) || '&nbsp;'}</p>${o.DESK.kbHTML('cyo', 'cyokb', 'Next')}<div class="cyor">${btn('home', 'Cancel')}</div></div>`;
      case 'say': return `<div class="cyoc"><p class="cyol">${G.from ? `Change ${esc(G.from.name)}:` : 'Make this app?'}</p><p class="cyoq">${esc(G.idea)}</p><div class="cyor">${btn('go', G.from ? 'Change it' : 'Make it', 'pri cyob')}${btn('mic', 'Say it again', 'cyob')}${btn('fix', 'Edit', 'cyob')}</div></div>`;
      case 'big': return `<div class="cyoc"><h2>${esc(G.big.why)}</h2>${G.big.site ? `<p class="cyol">A full-size AI can do it. On any phone or computer, open</p><p class="cyou">${SITE}</p><p class="cyol">It shows how to ask one, then you add the app in Upload.</p>` : '<p class="cyol">Try something that works by itself, like a timer, a list, a quiz or a small game.</p>'}<div class="cyor">${btn('home', 'New idea', 'pri cyob')}${G.big.none ? '' : btn('force', 'Let Qwen try', 'cyob')}</div></div>`;
      case 'get': return `<div class="cyoc"><h2>${G.dl >= 0 ? 'Downloading Qwen' : 'Qwen needs a download first'}</h2><p class="cyol">${G.why || (G.dl >= 0 ? 'Keep oVision open. It only happens once.' : `It’s the small AI that writes your apps: about ${size()}, once for everyone on this phone. Use Wi-Fi.`)}</p>${G.dl >= 0 ? `<div class="cyobar"><i data-cyobar style="width:${Math.round(G.dl*100)}%"></i></div><p class="cyol" data-b="cyodl">${Math.round(G.dl*100)}%</p>` : `<div class="cyor">${btn('get', 'Download', 'pri cyob')}${btn('home', 'Not now', 'cyob')}</div>`}</div>`;
      case 'work': return `<div class="cyoc"><p class="cyol">${G.from ? 'Changing ' + esc(G.from.name) : 'Making'}</p><p class="cyoq sm">${esc(G.idea)}</p><h2 data-b="cyostage">${esc(G.stage)}</h2><div class="cyobar"><i data-cyobar style="width:${bar()}%"></i></div><pre class="cyocode" data-b="cyocode">${esc(peek())}</pre><div class="cyor"><span class="cyol">It takes a few minutes. You can use other apps meanwhile.</span>${btn('stop', 'Stop')}</div></div>`;
      case 'done': return `<div class="cyoc">${art(G.app, 'xl')}<h2>${esc(G.app.name)} is on your Home</h2><p class="cyol">${G.from ? 'It’s changed' : 'It opened'} and every button worked. Try it to see that it does what you meant.</p><div class="cyor">${btn('open:' + G.app.id, 'Open', 'pri cyob')}${btn('chg:' + G.app.id, 'Change it', 'cyob')}${btn('home', 'Make another', 'cyob')}</div></div>`;
      case 'fail': return `<div class="cyoc"><h2>Qwen couldn’t get this one working</h2><p class="cyol">It tried ${KIT_N(G.n)}. ${G.from ? `${esc(G.from.name)} is still the way it was.` : 'Nothing was added to your Home.'}</p><p class="cyol">Say it in a simpler way, or have a full-size AI make it. On any phone or computer, open</p><p class="cyou">${SITE}</p><div class="cyor">${btn('go', 'Try again', 'pri cyob')}${btn('fix', 'Edit the idea', 'cyob')}${btn('home', 'New idea', 'cyob')}</div></div>`;
      case 'del': return `<div class="cyoc">${art(G.app, 'xl')}<h2>Delete ${esc(G.app.name)}?</h2><p class="cyol">What you saved in it goes too.</p><div class="cyor">${btn('delyes', 'Delete', 'warn cyob')}${btn('home', 'Keep it', 'cyob')}</div></div>`;
    }
    return '';
  }
  const KIT_N = n => n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times', size = () => { const m = LLM.mb(BRAIN); return m >= 950 ? (m/1000).toFixed(1) + ' GB' : m + ' MB'; };
  const bar = () => G.pct || 0, peek = () => G.text.split('\n').filter(l => l.trim()).slice(-5).join('\n');
  const html = () => `<div class="win cyow" ${k('cyo:bg')}><div data-b="cyo"></div></div>${WCTL('create')}`;
  function draw() { const h = body(); if (h !== G.last) { G.last = h; bindHTML('cyo', h); } onFlag('cyokb', G.st === 'type'); }
  const live = () => { document.querySelectorAll('[data-b="cyocode"]').forEach(e => { e.textContent = peek(); }); document.querySelectorAll('[data-b="cyostage"]').forEach(e => { if (e.textContent !== G.stage) e.textContent = G.stage; }); bars(bar()); };
  const bars = p => document.querySelectorAll('[data-cyobar]').forEach(e => { e.style.width = p + '%'; });
  const go = st => { hush(); G.st = st; G.last = ''; draw(); };

  /* ---------- talking ---------- */
  function hush() { const m = G.mic; G.mic = null; if (m) { try { m.abort(); } catch {} o.VOICE.resume('cyo'); } }
  function listen() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast('Talking needs Chrome with speech recognition. You can type instead.'); G.q = ''; return go('type'); }
    hush(); const wait = o.VOICE.pause('cyo') ? 350 : 0, r = new SR(); r.lang = navigator.language || 'en-US'; r.interimResults = true; r.continuous = false;
    const end = why => { if (G.mic !== r) return; G.mic = null; o.VOICE.resume('cyo'); if (why) toast(why); const t = G.heard.trim(); if (t) { G.idea = t; go('say'); } else go('home'); };
    let why = '';
    r.onresult = ev => { G.heard = [...ev.results].map(x => x[0].transcript).join(' '); document.querySelectorAll('[data-b="cyoheard"]').forEach(e => { e.textContent = G.heard; }); };
    r.onerror = ev => { why = ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? 'Allow the microphone in Chrome’s site settings, or type it' : ev.error === 'network' ? 'Speech recognition needs internet. You can type it' : ev.error === 'no-speech' ? 'I didn’t hear anything' : ''; };
    r.onend = () => end(why);
    G.heard = ''; go('hear'); G.mic = r; const start = () => { if (G.mic !== r) return; try { r.start(); } catch { end('The microphone is busy. Try again'); } }; wait ? setTimeout(start, wait) : start();
  }

  /* ---------- making one ---------- */
  async function download() {
    if (G.dl >= 0) return; G.dl = 0; G.why = ''; go('get');
    try { await LLM.fetchOnly(BRAIN, p => { G.dl = p; bars(Math.round(p*100)); document.querySelectorAll('[data-b="cyodl"]').forEach(e => { e.textContent = Math.round(p*100) + '%'; }); }); G.dl = -1; if (G.st === 'get') G.idea ? begin() : go('home'); else toast('Qwen is ready to write apps'); }
    catch (e) { console.warn('create: brain download', e); G.dl = -1; G.why = 'The download stopped. Check the Wi-Fi and the phone’s free space, then try again.'; if (G.st === 'get') { G.last = ''; draw(); } }
  }
  function start(force) {
    if (G.idea.trim().length < 3) return go('home');
    const big = !force && KIT.tooBig(G.idea); if (big) { G.big = big; return go('big'); }
    if (!LLM.cpuOk) { G.big = { why: o.APPLE ? `Qwen needs more memory than an ${o.APPLE} gives it` : 'This browser can’t run Qwen.', site: true, none: true }; return go('big'); }
    if (!LLM.has(BRAIN) && !G.fake) { G.why = ''; return G.dl < 0 && LLM.arriving(BRAIN) != null ? download() : go('get'); }           // it's downloading already, for everyone: show that one
    begin();
  }
  async function begin() {
    if (working()) return; const run = ++G.run, idea = G.idea, from = G.from; let t = 0;
    G.pct = 2; G.text = ''; G.stage = 'Waking Qwen up…'; G.n = 0; go('work');
    // reading the pattern takes about a minute before the first letter: keep the bar moving
    clearInterval(G.tickT); const t0 = performance.now(); let q0 = t0; G.tickT = setInterval(() => { if (G.run !== run || !working()) return clearInterval(G.tickT); if (G.text) { q0 = performance.now(); return; } if (G.pct < 20) { G.pct = 2 + 14*(1 - Math.exp(-(performance.now() - q0)/40000)); live(); } }, 1000);
    const seen = () => { const w = o.WIN.create; return w && w.open && !w.min; };
    let r; try {
      r = await make(idea, { from: from ? { a: from, what: idea } : null, alive: () => G.run === run, say: s => {
        if (G.run !== run) return;
        if (s.st === 'load') { if (s.p < 1) G.stage = 'Waking Qwen up…'; }
        else if (s.st === 'write') { G.n = s.n + 1; G.pct = 5; G.text = ''; G.stage = s.n ? `That one didn’t work. Try ${s.n + 1} of ${TRIES}…` : 'Qwen is planning…'; }
        else if (s.st === 'text') { G.text = s.text; if (s.text.length > 12) G.stage = s.n ? `Writing it again (${s.n + 1} of ${TRIES})…` : 'Qwen is writing…'; G.pct = Math.min(88, 16 + 72*(1 - Math.exp(-s.text.length/900))); if (performance.now() - t < 120) return; t = performance.now(); }
        else if (s.st === 'check') { G.stage = 'Trying every button…'; G.pct = 93; }
        live();
      } });
    } catch (e) { console.warn('create', e); r = { ok: false, broke: true }; }
    idle(); if (G.run !== run || r.stopped) return;
    if (r.ok) try {
      if (r.fresh && from) UAPP.forget(from.id); const x = UAPP.install(r.file); G.app = x.app; go('done'); try { o.ding(); } catch {} if (!seen()) toast(`${x.app.name} is on your Home`, 3500); return;
    } catch (e) { G.why = e.message; toast(e.message, 3500); }
    if (r.broke) toast('Qwen stopped. The phone may be low on memory', 3500);
    G.why = r.why || ''; go('fail'); if (!seen()) toast('Qwen couldn’t get that app working', 3000);
  }
  // Qwen holds about a gigabyte of the phone's memory: let it go once nobody needs it
  function idle() { clearTimeout(G.restT); G.restT = setTimeout(() => { if (!working()) LLM.rest(BRAIN); }, 60000); }
  function stop() { if (!working()) return; G.run++; try { if (LLM.writer === BRAIN) LLM.stop(); } catch {} go(G.from || G.idea ? 'say' : 'home'); }

  function act(v) {
    const [a, b] = [v.split(':')[0], v.slice(v.indexOf(':') + 1)];
    if (working() && !['stop', 'open'].includes(a)) return;
    switch (a) {
      case 'mic': return listen();
      case 'hush': { const m = G.mic; if (m) try { m.stop(); } catch {} return; }
      case 'type': G.q = ''; return go('type');
      case 'fix': G.q = G.idea; return go('type');
      case 'home': G.from = null; G.idea = ''; return go('home');
      case 'more': G.ex = (G.ex + 3) % SURE.length; return draw();
      case 'ex': G.from = null; G.idea = SURE[+b]; return start();
      case 'go': return start();
      case 'force': return start(true);
      case 'get': return download();
      case 'stop': return stop();
      case 'open': return o.openWin('u:' + b);
      case 'chg': { const x = UAPP.list.find(q => q.id === b); if (!x) return go('home'); G.from = x; G.idea = ''; return listen(); }
      case 'del': { const x = UAPP.list.find(q => q.id === b); if (!x) return go('home'); G.app = x; return go('del'); }
      case 'delyes': if (G.app) UAPP.remove(G.app.id); G.app = null; G.from = null; return go('home');
      case 'pg': G.page = Math.max(0, G.page + (b === '-' ? -1 : 1)); return draw();
      case 'k': { if (G.st !== 'type') return; if (b === 'go') { const t = G.q.trim(); if (t.length < 3) return toast('Type what you want first'); G.idea = t; return G.from ? start() : start(); }
        G.q = b === 'bs' ? G.q.slice(0, -1) : b === 'clear' ? '' : (G.q + (b === 'sp' ? ' ' : b)).slice(0, 200); document.querySelectorAll('[data-b="cyoq"]').forEach(e => { e.textContent = G.q || '\u00a0'; }); return; }
    }
  }
  function opened() { if (!working() && !['get', 'done', 'fail'].includes(G.st)) { G.st = 'home'; G.from = null; } G.last = ''; draw(); }
  function closed() { if (G.st === 'hear') { hush(); G.st = 'home'; } else hush(); }        // writing goes on; a message says when it's ready
  // "make me an app that …", "create a snake game", "make an egg timer app"
  function voice(said) {
    const m = said.trim().replace(/^(?:please|can you|could you|hey|okay|ok)[, ]+/i, '').match(/^(?:make|create|build|code|write)(?: me)? (an? (?:new )?app(?:\b.*)|an? .+ (?:app|game))$/i); if (!m) return null;
    const t = m[1].replace(/^an? (?:new )?app\b ?(?:that |which |for |about |to |called )?/i, x => /for |about /.test(x) ? 'an app ' + x.trim().split(' ').pop() + ' ' : '').replace(/[.!?]+$/, '').trim();
    if (working()) return 'Qwen is still writing the last one'; o.openWin('create'); G.from = null; if (t.length > 2) { G.idea = t; go('say'); } return 'Create your Own!';
  }
  return { check, make, html, act, opened, closed, voice, draw, G, freeName, BRAIN, fixed: () => [{ role: 'system', content: KIT.SYSTEM }], get working() { return working(); }, set write(f) { write = f; G.fake = true; } };
}
