/* =====================================================================
   oSiri's VOICE — Stephen Stubborn, spoken on the phone itself.
   A small voice model (tiny-voca, taught on his lines) turns any sentence into sound in a worker of its own
   (osiri-voice-worker.js), one sentence at a time, and this plays them back to back. Nothing you say or hear leaves the phone.

   say(text, { done })   queue some words. done() when they've been said, or when they're given up on
   hush()                stop right now, and forget the rest
   busy                  true from say() until the last word is out
   warm()                fetch and wake the voice before it's needed

   If the voice can't be had (no internet the first time, or a browser that can't run it), the words go to the browser's own voice.
   ===================================================================== */
export const VOICE_FILE = './osiri.voices?r=1', VOICE_MB = 8;

// long answers are said in pieces, so the first words come quickly: whole sentences, and a long one is cut at a comma
export function pieces(text) {
  const out = []; for (const s of String(text).replace(/\s+/g, ' ').trim().split(/(?<=[.!?…]["”’)]?)\s+(?=["“‘(]?[\p{Lu}\d])/u)) {
    const last = out[out.length - 1]; if (last && /(?:\b(?:mr|mrs|ms|dr|prof|sr|jr|st|vs|etc|no|e\.g|i\.e|a\.m|p\.m)|\b\p{Lu})\.$/iu.test(last)) out[out.length - 1] = last + ' ' + s; else out.push(s); }
  // a long sentence takes longer to make than the short one before it lasts, which would leave a hole
  return out.filter(s => /[\p{L}\p{N}]/u.test(s)).flatMap(s => { const l = []; for (;;) { const m = s.length >= 90 && s.match(/^.{30,85}[,;:](?=\s)/); if (!m) return [...l, s]; l.push(m[0]); s = s.slice(m[0].length).trim(); } });
}

export function makeOsiriVoice({ audio, out, plain = null, quiet = () => {}, progress = () => {}, worker = () => new Worker('osiri-voice-worker.js', { type: 'module' }), idle = 120000 }) {
  let W = null, state = 'off', seq = 0, jobs = [], playing = new Set(), others = 0, at = 0, wait = [], napT = 0;     // state: off, waking, on, broken
  const nap = () => { clearTimeout(napT); napT = setTimeout(() => { if (jobs.length || playing.size) return nap(); if (W) W.terminate(); W = null; if (state === 'on') state = 'off'; }, idle); };      // not needed for a while: give the memory back
  function broken(why) { console.warn('oSiri’s voice:', why); if (W) try { W.terminate(); } catch {} W = null; state = 'broken'; for (const f of wait.splice(0)) f(false); const l = jobs.filter(j => !j.got); jobs = jobs.filter(j => j.got); for (const j of l) instead(j); setTimeout(() => { if (state === 'broken') state = 'off'; }, 20000); }   // worth another try a little later
  function wake() {
    if (state === 'on') return Promise.resolve(true); if (state === 'broken') return Promise.resolve(false);
    return new Promise(res => {
      wait.push(res); if (state === 'waking') return; state = 'waking';
      try { W = worker(); } catch (e) { return broken(e); }
      const w = W; w.onerror = e => { if (e && e.preventDefault) e.preventDefault(); if (W === w) broken(e && e.message || 'worker'); };
      w.onmessage = ({ data: m }) => { if (W !== w) return;
        if (m.type === 'part') return progress(m.p);
        if (m.type === 'ready') { state = 'on'; progress(1); for (const f of wait.splice(0)) f(true); return next(); }
        if (m.type === 'failed') return broken(m.why);
        if (m.type === 'sound') got(m); };
      w.postMessage({ type: 'wake', url: new URL(VOICE_FILE, location.href).href });
    });
  }
  const doing = () => jobs.find(j => j.sent && !j.got);
  function next() { if (state !== 'on' || doing()) return; const j = jobs.find(x => !x.sent); if (j) { j.sent = performance.now(); W.postMessage({ type: 'say', id: j.id, text: j.text }); } }
  // sentences follow each other with a short breath, the way he talks
  function got(m) {
    const j = jobs.find(x => x.id === m.id); if (!j) return next(); j.got = true; if (m.why) console.warn('oSiri’s voice:', j.text, m.why);
    if (!m.sound || !m.sound.length) { finish(j); return next(); }
    const ac = audio(); if (!ac) { finish(j); return next(); }
    const b = ac.createBuffer(1, m.sound.length, m.rate); b.copyToChannel(m.sound, 0); const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.connect(g).connect((out && out()) || ac.destination);
    const t = Math.max(ac.currentTime + .03, at); s.start(t); at = t + b.duration + j.rest; const x = { s, g, j }; playing.add(x);
    s.onended = () => { if (!playing.delete(x)) return; finish(j); }; next();
  }
  function finish(j) { const i = jobs.indexOf(j); if (i >= 0) jobs.splice(i, 1); over(j.call); if (!jobs.length) nap(); }
  function over(c) { if (c.left > 0 && --c.left === 0) c.done(); }
  function instead(j) { others++; const end = () => { if (!j.call.left) return; others = Math.max(0, others - 1); over(j.call); }; if (plain) plain(j.text, end); else end(); }
  function say(text, { done = () => {} } = {}) {
    const l = state === 'broken' ? [String(text)] : pieces(text); if (!l.length) return done(); const c = { left: l.length, done };
    for (const t of l) { const j = { id: ++seq, text: t, call: c, rest: /[,;:]$/.test(t) ? .02 : .12 }; if (state === 'broken') { instead(j); continue; } jobs.push(j); }
    clearTimeout(napT); if (state === 'on') next(); else if (state !== 'broken') wake();
  }
  function hush() {
    const calls = new Set([...jobs, ...[...playing].map(x => x.j)].map(j => j.call)), ac = playing.size && audio(); jobs = []; at = 0; if (others) quiet(); others = 0;
    for (const x of playing) { try { x.g.gain.setTargetAtTime(0, ac.currentTime, .012); x.s.stop(ac.currentTime + .06); } catch {} } playing.clear(); if (state === 'on') { W.postMessage({ type: 'drop' }); nap(); }
    for (const c of calls) if (c.left > 0) { c.left = 0; c.done(); }                 // whoever asked for the words hears that it's over
  }
  return { say, hush, warm: wake, get busy() { return jobs.length > 0 || playing.size > 0 || others > 0; }, get state() { return state; } };
}
