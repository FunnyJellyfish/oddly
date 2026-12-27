/* oVision UnPro ears (speech to text; senses.js: Talk Recap, and any app that listens), off the main thread so the headset view keeps drawing.
   Model: Moonshine Base (MIT, Useful Sensors), the ONNX copy at onnx-community/moonshine-base-ONNX, run by
   Transformers.js (Apache-2.0) on the phone's processor (WASM, 8-bit). About 63 MB, downloaded once.
   It never uses the graphics chip: the headset view, the camera and hand tracking need it every frame.
   The microphone's sound comes in 0.1-second pieces (from recap-worklet.js). This worker hears where
   speech starts and stops (a simple loudness check that learns the room's background noise), cuts the
   talk into lines, and writes each line down. While a long line is still being said, it writes what it
   has so far now and then, so the words show up while you talk.
   In:  { type: 'init', tfUrl, model, warm }   load the ears (warm: false = only download them)
        { type: 'soon' }                       the ears are still downloading and init will follow: keep what's heard
        { type: 'mic', port }                  the sound pieces arrive on port (Float32Array, 16 kHz)
        { type: 'chunk', x }                   one sound piece sent directly (when the page has no AudioWorklet)
        { type: 'pause', on }                  stop or start listening (pieces are dropped while paused)
        { type: 'flush' }                      finish the line being said now; 'flushed' comes when all is written
        { type: 'stop' }                       forget the microphone and anything not written yet
   Out: { type: 'ready', ms }  { type: 'fail', error }  { type: 'progress', p, mb, got }
        { type: 'level', v }                   how loud it is (0..1), five times a second
        { type: 'line', id, text, final }      a line of talk (sent again, final, when it's finished)
        { type: 'flushed' } */

const SR = 16000, PIECE = 1600;              // samples per second, samples per piece (0.1 s)
const MAX_LINE = 14*SR, MIN_LINE = .45*SR;   // a line is cut at 14 s; shorter than this is a cough, not words
const QUIET_END = 7;                         // pieces of quiet (0.7 s) that end a line
const PEEK = 1.6*SR;                         // write what's been said so far every 1.6 s of a long line
const S = { asr: null, loading: null, port: null, paused: false, floor: .004, on: false, seg: [], loud: 0, quiet: 0, pre: [], id: 0,
  peekAt: 0, queue: [], busy: false, flush: false, n: 0, lvl: 0, gen: 0 };

/* ---------- the ears ---------- */
async function init(m) {
  if (S.asr) return postMessage({ type: 'ready', ms: 0 });
  if (S.loading) return;
  S.loading = (async () => {
    const T = await import(m.tfUrl);
    T.env.allowLocalModels = false; T.env.useBrowserCache = true;          // kept on the phone after the first download
    try { T.env.backends.onnx.wasm.numThreads = 1; } catch {}          // the other cores are for the view, the camera and the shared brain
    const seen = {}; let lastP = -1;
    const progress_callback = p => {
      if (p.status !== 'progress' || !p.file || !p.total) return;
      seen[p.file] = [p.loaded || 0, p.total];
      let a = 0, b = 0; for (const [x, y] of Object.values(seen)) { a += x; b += y; }
      const pc = Math.floor(a/b*100); if (pc !== lastP) { lastP = pc; postMessage({ type: 'progress', p: pc, mb: Math.round(b/1048576), got: Math.round(a/1048576) }); }
    };
    const asr = await T.pipeline('automatic-speech-recognition', m.model, { device: 'wasm', dtype: 'q8', progress_callback });
    let ms = 0;
    if (m.warm !== false) { const t0 = performance.now(); try { await asr(new Float32Array(SR)); } catch (e) { console.warn('recap ears: warm-up', e); } ms = Math.round(performance.now() - t0); }
    S.asr = asr;
    postMessage({ type: 'ready', ms });
    pump();
  })().catch(e => { S.loading = null; postMessage({ type: 'fail', error: String((e && e.message) || e) }); });
}

/* ---------- hearing where talk starts and stops ---------- */
const join = list => { const out = new Float32Array(list.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of list) { out.set(x, o); o += x.length; } return out; };
function rmsOf(x) { let s = 0; for (let i = 0; i < x.length; i++) s += x[i]*x[i]; return Math.sqrt(s/(x.length || 1)); }
function piece(x) {
  if (!(x instanceof Float32Array) || !x.length) return;
  const r = rmsOf(x);
  S.lvl = Math.max(r, S.lvl*.6); if (++S.n % 2 === 0) { postMessage({ type: 'level', v: Math.min(1, S.lvl*14) }); }
  if (S.paused) return;
  const th = Math.max(.009, S.floor*3), speech = r > th;
  if (!S.on) {
    S.pre.push(x); if (S.pre.length > 4) S.pre.shift();          // keep a little from just before the talk started
    if (speech) S.loud++;
    else { S.loud = 0; S.floor = Math.min(.04, Math.max(.0015, S.floor*.95 + r*.05)); }   // learn the room's background noise
    if (S.loud >= 2) { S.on = true; S.seg = S.pre; S.pre = []; S.quiet = 0; S.id++; S.peekAt = S.seg.length*PIECE + PEEK; }
    return;
  }
  S.seg.push(x);
  if (speech) S.quiet = 0; else { S.quiet++; S.floor = Math.min(.04, Math.max(.0015, S.floor*.99 + r*.01)); }
  const n = S.seg.length*PIECE;
  if (S.quiet >= QUIET_END || n >= MAX_LINE) endLine();
  else if (n >= S.peekAt && S.asr && !S.busy && !S.queue.length) { S.peekAt = n + PEEK; peek(); }
}
function endLine() {
  if (!S.on) return;
  const keep = S.seg.slice(0, Math.max(1, S.seg.length - Math.max(0, S.quiet - 3)));   // drop most of the quiet at the end
  S.on = false; S.seg = []; S.quiet = 0; S.loud = 0;
  const audio = join(keep);
  if (audio.length < MIN_LINE) { postMessage({ type: 'line', id: S.id, text: '', final: true }); return; }
  S.queue.push({ id: S.id, audio, gen: S.gen }); pump();
}

/* ---------- writing it down ---------- */
// small speech models sometimes repeat themselves on noise: "the the the the", or the same phrase over and over
function tidy(t) {
  t = String(t || '').replace(/\s+/g, ' ').trim();
  for (let n = 1; n <= 6; n++) {
    const w = t.split(' ');
    for (let i = 0; i + n*3 <= w.length; i++) {
      const a = w.slice(i, i + n).join(' ').toLowerCase(); let j = i + n, reps = 1;
      while (j + n <= w.length && w.slice(j, j + n).join(' ').toLowerCase() === a) { j += n; reps++; }
      if (reps >= 3) { w.splice(i + n, j - i - n); t = w.join(' '); }
    }
  }
  if (!/[a-z0-9]/i.test(t)) return '';
  return t;
}
async function hear(audio) { const r = await S.asr(audio); return tidy(Array.isArray(r) ? r.map(x => x.text).join(' ') : r && r.text); }
async function peek() {
  const id = S.id, gen = S.gen, audio = join(S.seg); S.busy = true;
  try { const text = await hear(audio); if (S.on && S.id === id && S.gen === gen && text) postMessage({ type: 'line', id, text, final: false }); }
  catch (e) { console.warn('recap ears: peek', e); }
  finally { S.busy = false; pump(); }
}
async function pump() {
  if (S.busy || !S.asr) return;
  const job = S.queue.shift();
  if (!job) { if (S.flush && !S.on) { S.flush = false; postMessage({ type: 'flushed' }); } return; }
  if (job.gen !== S.gen) return pump();
  S.busy = true;
  try { const text = await hear(job.audio); if (job.gen === S.gen) postMessage({ type: 'line', id: job.id, text, final: true }); }
  catch (e) { console.warn('recap ears: line', e); if (job.gen === S.gen) postMessage({ type: 'line', id: job.id, text: '', final: true }); }
  finally { S.busy = false; pump(); }
}
function stop() {
  if (S.port) { try { S.port.onmessage = null; S.port.close(); } catch {} S.port = null; }
  S.gen++; S.on = false; S.seg = []; S.pre = []; S.queue = []; S.loud = S.quiet = 0; S.flush = false; S.paused = false;
}

self.onmessage = ({ data: m }) => {
  if (!m) return;
  if (m.type === 'soon') { S.soon = true; return; }
  if (m.type === 'init') return init(m);
  if (m.type === 'mic') { stop(); S.port = m.port; S.port.onmessage = e => piece(e.data); if (S.port.start) S.port.start(); return; }
  if (m.type === 'chunk') return piece(m.x);
  if (m.type === 'pause') { S.paused = !!m.on; if (S.paused) endLine(); return; }
  if (m.type === 'flush') { S.flush = true; endLine(); if (!S.asr && !S.loading && !S.soon) { S.flush = false; postMessage({ type: 'flushed', early: true }); return; } return pump(); }
  if (m.type === 'stop') return stop();
};
