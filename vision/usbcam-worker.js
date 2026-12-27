/* Pictures from the USB Cam app (an Android helper that reads a USB camera, because Chrome on some phones can't).
   They come in as JPEGs over a connection that never leaves the phone, get unpacked here so the page stays smooth,
   and go out as a normal video track. The app sends a new one only when asked, so there's never a queue of old pictures.
   Full HD is twice the work of 720p, so two pictures are unpacked side by side, and go out in the order they came. */
importScripts('jpeg-check.js');
let o = null, ws = null, writer = null, retry = 0, timer = 0, held = 0, paused = false, closed = false, chain = Promise.resolve(), live = false, lostAt = 0, dark = 0, told = true, codec = null, codecBad = 0, last = 0, n = 0, lag = 0;

onmessage = e => {
  const m = e.data;
  if (m.type === 'open') { o = m; writer = m.out ? m.out.getWriter() : null; connect(); setInterval(report, 1000); }
  else if (m.type === 'pause') paused = true;
  else if (m.type === 'resume') { paused = false; T.fresh = true; while (held > 0) { held--; ask(); } if (!ws) { retry = 0; clearTimeout(timer); connect(); } }
  else if (m.type === 'size') { o.url = m.url; o.w = m.w; T.small = 0; redo(); }                      // another picture size: the last picture stays up while the camera changes over
  else if (m.type === 'close') { closed = true; clearTimeout(timer); clearInterval(dark); if (ws) ws.close(); if (writer) writer.close().catch(() => {}); setTimeout(() => close(), 50); }
};
function ask() { if (paused) { held++; return; } if (ws && ws.readyState === 1) ws.send('n'); }
function redo() { if (closed) return; const w = ws; ws = null; if (w) w.close(); T.fresh = true; retry = 0; clearTimeout(timer); if (live) gone(1800); connect(); }
function gone(more) { live = false; lostAt = performance.now() + more; told = false; clearInterval(dark); dark = setInterval(blank, 300); }

function connect() {
  if (closed || ws) return;
  const w = ws = new WebSocket(o.url); w.binaryType = 'arraybuffer'; held = 0;
  w.onopen = () => w.send(o.secret);
  w.onmessage = e => {
    if (ws !== w) return; if (typeof e.data === 'string') { postMessage({ type: 'state', state: JSON.parse(e.data).state }); return; }
    const p = start(e.data); chain = chain.then(() => finish(p)).catch(err => { T.bad++; console.warn('usb picture', err); }).then(() => { if (ws === w) ask(); });
  };
  w.onclose = e => {
    if (ws !== w) return; ws = null; if (closed) return;
    if (live) { T.drops++; gone(0); }
    if (e.code === 4401) { postMessage({ type: 'stranger' }); return; }
    timer = setTimeout(connect, Math.min(2000, 250*++retry));
  };
}

/* ---- what the last second was like, for the page to act on and for Picture check ---- */
const T = { n: 0, bad: 0, torn: 0, checked: 0, took: 0, wait: 0, bytes: 0, gap: 0, late: 0, drops: 0, blanks: 0, at: 0, w: 0, h: 0, fresh: true, small: 0, info: '', why: '', since: performance.now() };
function report() {
  const now = performance.now(), s = (now - T.since)/1000; if (paused || s < .5) { T.since = now; return; }
  const k = Math.max(1, T.n); postMessage({ type: 'facts', w: T.w, h: T.h, fps: T.n/s, unpack: T.took/k, lag, kb: T.bytes/k/1024, gap: T.gap, late: T.late, torn: T.torn, checked: T.checked, bad: T.bad, drops: T.drops, blanks: T.blanks, info: T.info, why: T.why, way: codec ? 'ImageDecoder' : 'bitmap', live, fresh: T.fresh });
  Object.assign(T, { n: 0, bad: 0, torn: 0, checked: 0, took: 0, bytes: 0, gap: 0, late: 0, drops: 0, blanks: 0, since: now, fresh: false });
}

/* ---- a picture with a piece missing would show as a flash of garbled blocks, so it's left out and the one before stays up.
   Reading a whole picture's code takes a while, so only odd ones are looked at: a size unlike its neighbours', or after a hiccup. ---- */
const odd = { size: 0, dev: .01, look: 0, got: 0, seen: 0, torn: 0, off: false };
function torn(d, got) {
  const H = JPEGCHECK.head(d); if (!H) return 'no picture';
  if (H.w !== T.w || H.h !== T.h) { T.info = `${H.w}×${H.h}, ${H.comps.map(c => c.hs + 'x' + c.vs).join(' ')}${H.dri ? ', marks ' + H.dri : ''}`; T.w = H.w; T.h = H.h; odd.size = 0; }
  const s = d.length, r = odd.size ? Math.abs(s/odd.size - 1) : 0; if (got - odd.got > 40) odd.look = 3; odd.got = got;
  const check = !odd.off && (odd.look > 0 || r > Math.max(.006, odd.dev*3)); if (odd.look) odd.look--;
  let why = ''; if (check) { T.checked++; why = JPEGCHECK.check(d, H); odd.seen++; if (why) odd.torn++; if (odd.seen >= 60) { if (odd.torn > 24) odd.off = true; odd.seen = odd.torn = 0; } }   // a camera whose pictures are all a bit off: show them anyway
  if (!why) { odd.size = odd.size ? odd.size*.6 + s*.4 : s; odd.dev = odd.dev*.95 + Math.min(.1, r)*.05; }
  return why;
}

// the picture straight to video where the phone can, else by way of a bitmap
async function viaDecoder(jpeg, timestamp) {
  const d = new ImageDecoder({ data: jpeg, type: 'image/jpeg' }); try { const { image } = await d.decode(); const f = new VideoFrame(image, { timestamp, duration: 0 }); image.close(); return f; } finally { d.close(); }
}
async function unpack(jpeg, timestamp) {
  if (codec === null) { try { codec = typeof ImageDecoder !== 'undefined' && await ImageDecoder.isTypeSupported('image/jpeg'); } catch { codec = false; } }
  if (codec && writer) try { const f = await viaDecoder(jpeg, timestamp); codecBad = 0; return f; }
    catch (e) { console.warn('ImageDecoder', e); if (++codecBad >= 5) codec = false; }              // one bad picture isn't a reason to give up the faster way
  const b = await createImageBitmap(new Blob([jpeg], { type: 'image/jpeg' }));
  if (!writer) return b;
  const f = new VideoFrame(b, { timestamp }); b.close(); return f;
}
function start(buf) {
  const got = performance.now(), age = new DataView(buf).getUint32(0, true)/1000, d = new Uint8Array(buf, 8), stamp = last = Math.max(last + 1000, Math.round((got - age)*1000));
  const why = torn(d, got); if (why) { T.torn++; T.why = why; return { why }; }
  const p = { got, age, size: d.length, f: unpack(d, stamp).then(f => { p.done = performance.now(); return f; }) }; p.f.catch(() => {}); return p;
}
async function finish(p) {
  if (p.why) return; const f = await p.f; if (closed) { f.close(); return; }
  const now = performance.now(), w = f.displayWidth || f.width, h = f.displayHeight || f.height;
  if (!live) { live = true; retry = 0; clearInterval(dark); dark = 0; postMessage({ type: 'live', back: told, w, h }); T.at = 0; }
  const took = now - p.got + p.age; lag = lag ? lag*.95 + took*.05 : took; if (++n%15 === 1) postMessage({ type: 'lag', lag });
  T.n++; T.took += p.done - p.got; T.bytes += p.size; if (T.at) { const g = now - T.at; T.gap = Math.max(T.gap, g); if (g > 50) T.late++; } T.at = now;
  await put(f);
  // something else on the phone (setup's little preview) asked for a smaller size, and the camera only has one at a time: ask again
  if (o.w && w < o.w*.7 && T.small < 3 && n%90 === 0) { T.small++; redo(); } else if (o.w && w >= o.w*.7) T.small = 0;
}
async function put(f) { if (writer) { await writer.ready; writer.write(f).catch(() => f.close()); } else postMessage({ type: 'bitmap', b: f }, [f]); }

// a frozen picture looks like the real room, and that's not safe to walk around in: go dark and say so
function blank() {
  if (live || closed || performance.now() - lostAt < 900) return;
  if (!told) { told = true; postMessage({ type: 'lost' }); } T.blanks++;
  const w = 640, h = 360, c = new OffscreenCanvas(w, h), g = c.getContext('2d');
  g.fillStyle = '#14142a'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '600 19px sans-serif'; g.fillText('No picture from the camera', w/2, h/2 - 6);
  g.fillStyle = '#b9b4d8'; g.font = '13px sans-serif'; g.fillText('It comes back by itself.', w/2, h/2 + 18);
  const b = c.transferToImageBitmap(); if (!writer) return void postMessage({ type: 'bitmap', b }, [b]);
  last = Math.max(last + 1000, Math.round(performance.now()*1000)); const f = new VideoFrame(b, { timestamp: last }); b.close(); writer.write(f).catch(() => f.close());
}
