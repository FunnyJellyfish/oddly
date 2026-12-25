/* Pictures from the USB Cam app (an Android helper that reads a USB camera, because Chrome on some phones can't).
   They come in as JPEGs over a connection that never leaves the phone, get unpacked here so the page stays smooth,
   and go out as a normal video track. The app sends a new one only when asked, so there's never a queue of old pictures. */
let o = null, ws = null, writer = null, retry = 0, timer = 0, held = 0, paused = false, closed = false, chain = Promise.resolve(), shown = 0, live = false, lostAt = 0, dark = 0, told = true, codec = null, last = 0, n = 0, lag = 0;

onmessage = e => {
  const m = e.data;
  if (m.type === 'open') { o = m; writer = m.out ? m.out.getWriter() : null; connect(); }
  else if (m.type === 'pause') paused = true;
  else if (m.type === 'resume') { paused = false; while (held > 0) { held--; ask(); } if (!ws) { retry = 0; clearTimeout(timer); connect(); } }
  else if (m.type === 'close') { closed = true; clearTimeout(timer); clearInterval(dark); if (ws) ws.close(); if (writer) writer.close().catch(() => {}); setTimeout(() => close(), 50); }
};
function ask() { if (paused) { held++; return; } if (ws && ws.readyState === 1) ws.send('n'); }

function connect() {
  if (closed || ws) return;
  const w = ws = new WebSocket(o.url); w.binaryType = 'arraybuffer'; held = 0;
  w.onopen = () => w.send(o.secret);
  w.onmessage = e => { if (typeof e.data === 'string') { postMessage({ type: 'state', state: JSON.parse(e.data).state }); return; } chain = chain.then(() => picture(e.data)).catch(err => console.warn('usb picture', err)).then(() => { if (ws === w) ask(); }); };
  w.onclose = e => {
    if (ws === w) ws = null; if (closed) return;
    if (live) { live = false; lostAt = performance.now(); told = false; clearInterval(dark); dark = setInterval(blank, 300); }
    if (e.code === 4401) { postMessage({ type: 'stranger' }); return; }
    timer = setTimeout(connect, Math.min(2000, 250*++retry));
  };
}

// the picture straight to video where the phone can, else by way of a bitmap
async function unpack(jpeg, timestamp) {
  if (codec === null) { try { codec = typeof ImageDecoder !== 'undefined' && await ImageDecoder.isTypeSupported('image/jpeg'); } catch { codec = false; } }
  if (codec && writer) try {
    const d = new ImageDecoder({ data: jpeg, type: 'image/jpeg' }), { image } = await d.decode(); d.close();
    const f = new VideoFrame(image, { timestamp, duration: 0 }); image.close(); return f;
  } catch (e) { console.warn('ImageDecoder', e); codec = false; }
  const b = await createImageBitmap(new Blob([jpeg], { type: 'image/jpeg' }));
  if (!writer) return b;
  const f = new VideoFrame(b, { timestamp }); b.close(); return f;
}
async function picture(buf) {
  const got = performance.now(), v = new DataView(buf), age = v.getUint32(0, true)/1000;
  const stamp = last = Math.max(last + 1000, Math.round((got - age)*1000));
  const f = await unpack(new Uint8Array(buf, 8), stamp);
  if (closed) { f.close(); return; }
  if (!live) { live = true; retry = 0; clearInterval(dark); dark = 0; postMessage({ type: 'live', back: told, w: f.displayWidth || f.width, h: f.displayHeight || f.height }); }
  const took = performance.now() - got + age; lag = lag ? lag*.95 + took*.05 : took; if (++n%15 === 1) postMessage({ type: 'lag', lag });
  await put(f);
}
async function put(f) { if (writer) { await writer.ready; writer.write(f).catch(() => f.close()); } else postMessage({ type: 'bitmap', b: f }, [f]); }

// a frozen picture looks like the real room, and that's not safe to walk around in: go dark and say so
function blank() {
  if (live || closed || performance.now() - lostAt < 900) return;
  if (!told) { told = true; postMessage({ type: 'lost' }); }
  const w = 640, h = 360, c = new OffscreenCanvas(w, h), g = c.getContext('2d');
  g.fillStyle = '#14142a'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '600 19px sans-serif'; g.fillText('No picture from the camera', w/2, h/2 - 6);
  g.fillStyle = '#b9b4d8'; g.font = '13px sans-serif'; g.fillText('It comes back by itself.', w/2, h/2 + 18);
  const b = c.transferToImageBitmap(); if (!writer) return void postMessage({ type: 'bitmap', b }, [b]);
  last = Math.max(last + 1000, Math.round(performance.now()*1000)); const f = new VideoFrame(b, { timestamp: last }); b.close(); writer.write(f).catch(() => f.close());
}
