/* The line between oVision and a Mac on the same home WiFi (Mac Mirror).
   Everything after the first hello is encrypted here: both sides mix a fresh one-time key with a secret only the paired
   Mac and headset know, so nobody else on the WiFi can watch, listen in, pretend to be the Mac, or replay anything.
   The picture arrives as H.264 video and is unpacked here, off the main thread, so the headset view stays smooth.

   In:  { type: 'open', hosts, port, kid, key, hello }   { type: 'send', m }   { type: 'close' }   { type: 'eyes', on }
   Out: { type: 'up' }   { type: 'msg', m }   { type: 'frame', f, w, h }   { type: 'down', why }
        why: 'far' (no answer), 'stranger' (this Mac doesn't know us), 'busy', 'wrong' (it couldn't prove it's our Mac), 'lost' */
const te = new TextEncoder(), td = new TextDecoder();
const b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const PROTO = 'oVision Mac Mirror v1';

let L = null, eyes = true;                      // L: the one live line

onmessage = ({ data: m }) => {
  if (m.type === 'open') { drop(); open(m); }
  else if (m.type === 'send') { if (L && L.up) send(L, m.m); }
  else if (m.type === 'eyes') { eyes = m.on; }
  else if (m.type === 'close') drop();
};
function drop() { const l = L; L = null; if (!l) return; l.over = true; clearInterval(l.beat); for (const w of l.socks) try { w.close(); } catch {} if (l.dec) try { l.dec.close(); } catch {} }
function fail(l, why) { if (L !== l) return; drop(); postMessage({ type: 'down', why }); }

// the Mac may have a new address since last time: try everything we know at once and keep the first that answers
function open(o) {
  const l = L = { o, socks: [], up: false, over: false, out: 0n, in: 0n, sendQ: Promise.resolve(), readQ: Promise.resolve(), dec: null, need: true, seq: 0, heard: performance.now() };
  let left = o.hosts.length, won = false;
  if (!left) return fail(l, 'far');
  const late = setTimeout(() => { if (!won) fail(l, 'far'); }, 6000);
  for (const h of o.hosts) {
    let w; const url = `ws://${h}:${o.port}/ovision`;
    try { w = new WebSocket(url); } catch (e) { if (!--left) { clearTimeout(late); fail(l, 'far'); } continue; }
    l.socks.push(w); w.binaryType = 'arraybuffer';
    w.onopen = () => { if (won || l.over) { w.close(); return; } won = true; clearTimeout(late); l.host = h; for (const x of l.socks) if (x !== w) x.close(); l.socks = [w]; talk(l, w).catch(e => { console.warn('mac', e); fail(l, e.why || 'lost'); }); };
    w.onclose = () => { if (l.over) return; if (won) { if (l.socks[0] === w) fail(l, l.said || 'lost'); } else if (!--left) { clearTimeout(late); fail(l, 'far'); } };
  }
}

/* ---------- the hello ---------- */
async function talk(l, w) {
  const S = crypto.subtle, mine = await S.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const e = new Uint8Array(await S.exportKey('raw', mine.publicKey)), n = crypto.getRandomValues(new Uint8Array(16)), key = un64(l.o.key);
  const first = new Promise((res, rej) => { w.onmessage = ev => res(ev.data); setTimeout(() => rej(Object.assign(new Error('no hello'), { why: 'lost' })), 6000); });
  w.send(JSON.stringify({ v: 1, kid: l.o.kid, e: b64(e), n: b64(n) }));
  const a = JSON.parse(await first);
  if (a.err) { l.said = a.err === 'unknown' ? 'stranger' : a.err === 'busy' ? 'busy' : 'lost'; throw Object.assign(new Error(a.err), { why: l.said }); }
  const e2 = un64(a.e), n2 = un64(a.n), shared = new Uint8Array(await S.deriveBits({ name: 'ECDH', public: await S.importKey('raw', e2, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, mine.privateKey, 256));
  const th = new Uint8Array(await S.digest('SHA-256', cat(te.encode(PROTO), te.encode(l.o.kid), e, n, e2, n2)));
  const okm = new Uint8Array(await S.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: th, info: te.encode('keys') }, await S.importKey('raw', cat(shared, key), 'HKDF', false, ['deriveBits']), 96*8));
  const mac = await S.importKey('raw', okm.slice(64, 96), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  if (!await S.verify('HMAC', mac, un64(a.m), te.encode('server'))) throw Object.assign(new Error('not our Mac'), { why: 'wrong' });
  l.kOut = await S.importKey('raw', okm.slice(0, 32), 'AES-GCM', false, ['encrypt']);
  l.kIn = await S.importKey('raw', okm.slice(32, 64), 'AES-GCM', false, ['decrypt']);
  if (l.over) return;
  l.w = w; l.up = true; l.heard = performance.now();
  w.onmessage = ev => { l.heard = performance.now(); const data = ev.data; l.readQ = l.readQ.then(() => read(l, data)).catch(e => { console.warn('mac', e); fail(l, 'lost'); }); };
  send(l, l.o.hello);
  postMessage({ type: 'up', host: l.host });
  // WiFi can vanish without a goodbye: both sides say something every couple of seconds
  l.beat = setInterval(() => { if (performance.now() - l.heard > 7000) fail(l, 'lost'); else send(l, { t: 'ping' }); }, 2000);
}
const nonce = c => { const b = new Uint8Array(12); new DataView(b.buffer).setBigUint64(4, c); return b; };
function send(l, m) {
  const iv = nonce(l.out++), body = te.encode(JSON.stringify(m));
  l.sendQ = l.sendQ.then(async () => { const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, l.kOut, body); if (!l.over && l.w.readyState === 1) l.w.send(c); }).catch(e => console.warn('mac send', e));
}
async function read(l, data) {
  if (l.over) return;
  const p = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce(l.in++) }, l.kIn, data));
  if (l.over) return;
  if (p[0] === 1) { const m = JSON.parse(td.decode(p.subarray(1))); if (m.t === 'pong') return; postMessage({ type: 'msg', m }); }
  else if (p[0] === 2) video(l, p);
}

/* ---------- the picture: [2][flags: 1 = whole picture][seq u32][data in Annex B] ---------- */
function video(l, p) {
  const v = new DataView(p.buffer, p.byteOffset), key = !!(p[1] & 1), seq = v.getUint32(2), data = p.subarray(6);
  const ack = () => { if (!l.over) send(l, { t: 'a', q: seq }); };
  if (l.need && !key) { ack(); again(l); return; }
  if (key) {
    const codec = codecOf(data);
    if (!l.dec || l.dec.state === 'closed' || (codec && codec !== l.codec)) {
      if (l.dec && l.dec.state !== 'closed') l.dec.close();
      l.codec = codec || 'avc1.640028';
      l.dec = new VideoDecoder({ output: f => { if (l.over || !eyes) { f.close(); return; } postMessage({ type: 'frame', f, w: f.displayWidth, h: f.displayHeight }, [f]); }, error: e => { console.warn('mac video', e.message); l.need = true; again(l); } });
      l.dec.configure({ codec: l.codec, optimizeForLatency: true });
    }
    l.need = false;
  }
  try { l.dec.decode(new EncodedVideoChunk({ type: key ? 'key' : 'delta', timestamp: ++l.seq*1000, data })); } catch (e) { console.warn('mac video', e.message); l.need = true; again(l); }
  // say "got it" once the decoder has room, so a slow phone gets fewer pictures instead of a growing delay
  if (l.dec.state === 'configured' && l.dec.decodeQueueSize > 2) l.dec.addEventListener('dequeue', ack, { once: true }); else ack();
}
function again(l) { const t = performance.now(); if (t - (l.asked || -1e9) > 400) { l.asked = t; send(l, { t: 'whole' }); } }
// "avc1.PPCCLL" from the video's own header
function codecOf(d) {
  for (let i = 0; i + 7 < Math.min(d.length, 400); i++) if (d[i] === 0 && d[i + 1] === 0 && d[i + 2] === 1 && (d[i + 3] & 31) === 7) return 'avc1.' + [d[i + 4], d[i + 5], d[i + 6]].map(x => x.toString(16).padStart(2, '0')).join('');
  return '';
}
