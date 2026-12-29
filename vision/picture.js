/* =====================================================================
   PICTURE CHECK — Settings, Camera: what the camera is really sending, in plain words, for when the view flashes, looks
   blurry or has the wrong colors. Auto-calibrate (calibrate.js) finds the cause
   of streaks and fixes it; the color test finds a phone that changes the colors on the way. Copy gives it all as text. Nothing in it is about you or your room.
   ===================================================================== */
export function pictureHTML(k, WCTL) {
  return `<div class="win vuw stow pict"><div class="vuhead"><h2>Picture check</h2><span class="vuwho" data-b="picwho"></span></div>
    <div class="vubody"><div class="scroller" ${k('pic:scroll', 'data-scroll')}><div class="inner" data-b="picbody"></div></div></div>
    <div class="picb"><div class="pill hit pri" ${k('pic:fix2', 'data-act="pic:fix"')}>Auto-calibrate</div><div class="pill hit" ${k('pic:color', 'data-act="pic:color"')}>Test colors</div><div class="pill hit" ${k('pic:flick', 'data-act="pic:flick"')}>Test flicker</div><div class="pill hit" ${k('pic:copy', 'data-act="pic:copy"')}>Copy</div></div></div>${WCTL('picture')}`;
}

export function makePicture(o) {
  const { k, CALIB, S, KEEPUP, SHARP, FACTS, LIGHT, GL, ORI, USBCAM, video, head, fps, esc, bind, toast, version } = o;
  const G = { open: false, iv: 0, busy: '', color: null, flick: null, asks: false };
  const F = KEEPUP.F, pct = x => (x*100).toFixed(x < .1 ? 1 : 0) + '%';

  /** [good or not, title, what it means] for each thing worth knowing, worst first */
  function verdicts() {
    const v = video(), w = v.videoWidth, h = v.videoHeight, m = F.last, usb = USBCAM.main(), out = [], T = F.tot;
    if (!w) return [[false, 'No camera picture', 'Plug the camera in, or open the USB Cam app.']];
    const why = !usb ? 'This is what the phone gives oVision for this camera.' : S.camSize === 'small' ? 'Camera sharpness is set to Smoothest. Change it in Settings, under Camera.' : /720p/.test(KEEPUP.name()) ? 'Full HD wasn’t coming in smoothly. To use it anyway, set Camera sharpness to Sharpest.' : KEEPUP.busy ? 'Trying a smaller size for a moment.' : 'oVision asked for 1920 × 1080, and this is what the camera sent.';
    out.push(w >= 1900 ? [true, 'Full HD', `${w} × ${h}, the most detail this camera has at 60 a second.`] : [false, `${w} × ${h}, not full HD`, why]);
    if (m && usb) {
      const steady = m.fps >= 48 && m.gap < 60; out.push([steady, `${Math.round(m.fps)} pictures a second`, steady ? `Coming in evenly. Each one is ${Math.round(m.lag)} ms old when it’s ready.` : `The longest wait in the last second was ${Math.round(m.gap)} ms. Heat, or a brain at work, can slow the phone down.`]);
      if (T.torn || T.drops || T.blanks) out.push([T.torn < T.secs*.05 && !T.drops, `${T.torn} damaged, ${T.drops} dropouts`, T.drops ? 'The connection to the camera broke off. Check that its cable and the hub sit tight.' : 'Damaged pictures are left out, so you see the one before instead of a flash.']);
    }
    const f = fps(); out.push([f >= 45, `View drawn ${Math.round(f)} times a second`, `${GL.gl ? GL.gl.canvas.width + ' × ' + GL.gl.canvas.height : 'basic'} pixels${SHARP.dpr < 3 ? ', one step softer so the phone keeps up' : ', every one the screen has'}.`]);
    { const l = hands(); if (l) out.push([l.rate >= 8, l.rate < 1 ? 'Hands aren’t being looked for' : `Looks for your hands ${Math.round(l.rate)} times a second`, l.rate < 1 ? 'Close and reopen oVision with internet on.' : l.found > .02 ? `A hand was there in ${pct(l.found)} of the looks since the start.` : 'No hand found yet. Hold one up, about an arm’s length away.']); }
    if (FACTS.chip) out.push([false, 'Ran out of graphics memory', 'Close and reopen oVision. Turning off an app that uses a brain helps.']);
    const x = LIGHT.G.slope; out.push([true, x > 1.05 ? `Brightened ×${x.toFixed(1)}` : 'Shown as the camera sends it', x > 1.05 ? 'The room is dim for this camera. More light helps the picture more than anything else.' : 'No brightening right now.']);
    const P = CALIB.G, way = P.path && (USBCAM.main() && USBCAM.main().on ? P.path.straight : P.path.video), q = P.stripes; if (P.running && P.running !== 'quiet') out.unshift([false, P.running, 'This takes up to a minute.']);
    else if (S.calib && S.calib.day === new Date().toDateString()) out.unshift([!/nothing here|couldn’t|early/.test(S.calib.lines.join()), 'Last calibration', S.calib.lines.join(' ')]);
    if (way) out.push(way.err > 9 || way.streak > .012 ? [false, 'The picture changes on its way in', `${pct(way.streak)} of it is streaked. Tap Auto-calibrate.`] : [true, 'The picture reaches the screen whole', 'It matches what the camera sent, line by line.']);
    if (q && !q.moved) out.push(Math.max(q.bands, q.whole) > .05 && q.tone > .5 ? [false, `Lamps flicker by ${pct(Math.max(q.bands, q.whole))}`, 'They make stripes or pulses in the picture. Tap Auto-calibrate.'] : [true, 'No flicker from lamps', `Steady to within ${pct(Math.max(q.bands, q.whole))}.`]);
    if (G.flick) out.unshift(...flickSays());
    if (G.color) out.push(G.color.err == null ? [false, 'Color test didn’t run', G.color.why] : G.color.err < 6 ? [true, 'Colors are right', 'This phone shows the camera’s colors as they come in. If they look off, it’s the camera or the light in the room.'] : [false, 'This phone changes the colors', `They come out about ${Math.round(G.color.err)} of 255 off. Tap Copy and send it to Claude.`]);
    return out.sort((a, b) => a[0] - b[0]);
  }
  /* ---- the camera's own settings, from USB Cam 1.2 on ---- */
  const HZ = { 0: 'Off', 1: '50 Hz', 2: '60 Hz', 3: 'Automatic' };
  function knobs() {
    const c = CALIB.G.ctl, me = CALIB.mine(), L = []; if (!USBCAM.main() || !Object.keys(c).length) return '';
    const row = (key, name, val, auto) => L.push(`<div class="vu sto knob"><div class="vun"><b>${name}</b><small>${c[key] && c[key].no ? 'The camera said no to this' : auto ? 'Automatic' : 'Set by you'}</small></div><div class="pill hit" ${k('pic:-' + key, `data-act="pic:-${key}"`)}>−</div><span class="vuin">${val}</span><div class="pill hit" ${k('pic:+' + key, `data-act="pic:+${key}"`)}>+</div></div>`);
    if (c.plf) row('plf', 'Lamps', HZ[c.plf.cur] || c.plf.cur, !('plf' in me));
    if (c.exposure && c.aemode) row('exposure', 'Light time', 'exposure' in me ? `1/${Math.round(1e4/c.exposure.cur)} s` : 'Auto', !('exposure' in me));
    if (c.wb && c.wbauto) row('wb', 'White balance', 'wb' in me ? c.wb.cur + ' K' : 'Auto', !('wb' in me));
    for (const [key, name] of [['backlight', 'Light target'], ['bright', 'Brightness'], ['gain', 'Gain'], ['gamma', 'Gamma'], ['contrast', 'Contrast'], ['sat', 'Color strength']]) if (c[key]) row(key, name, c[key].cur, !(key in me));
    return `<div class="sect lbl" style="margin:14px 2px 8px">THE CAMERA’S OWN SETTINGS</div><div class="vulist">${L.join('')}</div><div class="vuadd hit" ${k('pic:reset', 'data-act="pic:reset"')}>Everything back to automatic</div>`;
  }
  const TIMES = [10, 20, 42, 83, 100, 166];                 // ten-thousandths of a second; 83 is one flicker of a 60 Hz lamp, 100 of a 50 Hz one, and 166 two
  function turn(key, up) {
    const c = CALIB.G.ctl[key], me = CALIB.mine(), d = up ? 1 : -1; if (!c) return;
    if (key === 'exposure' || key === 'gain') CALIB.hand(false);                                            // from here on it's yours: nothing changes it but you
    if (key === 'plf') CALIB.set('plf', (c.cur + d + 3)%3);
    else if (key === 'exposure') { let i = 'exposure' in me ? TIMES.reduce((b, t, j) => Math.abs(t - me.exposure) < Math.abs(TIMES[b] - me.exposure) ? j : b, 0) + d : up ? 3 : 2; if (i < 0 || i >= TIMES.length) { CALIB.set('exposure', null); CALIB.set('aemode', null); } else { CALIB.set('aemode', 1); CALIB.set('exposure', TIMES[i]); } }
    else if (key === 'wb') { const v = ('wb' in me ? me.wb : 4600) + d*400; if (v < c.min || v > c.max) { CALIB.set('wb', null); CALIB.set('wbauto', null); } else { CALIB.set('wbauto', 0); CALIB.set('wb', v); } }
    else { const step = Math.max(c.res, Math.round((c.max - c.min)/12)); CALIB.set(key, Math.max(c.min, Math.min(c.max, (key in me ? me[key] : c.cur) + d*step))); }
    setTimeout(render, 350);
  }
  /** how often the hand model looks, and how often it finds something */
  let h0 = null; function hands() { const now = performance.now(), n = FACTS.looks || 0; if (!h0 || now - h0.t > 4000) h0 = { t: now, n, rate: h0 ? (n - h0.n)/(now - h0.t)*1000 : null }; return h0.rate == null ? null : { rate: h0.rate, found: n ? (FACTS.found || 0)/n : 0 }; }
  function text() {
    const v = video(), m = F.last || {}, T = F.tot, n = (x, d = 0) => x == null ? '?' : (+x).toFixed(d), chip = (() => { try { const e = GL.gl.getExtension('WEBGL_debug_renderer_info'); return GL.gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : GL.gl.RENDERER); } catch { return '?'; } })();
    return [`oVision ${version} picture check`, `browser: ${(navigator.userAgent.match(/Chrome\/[\d.]+/) || ['?'])[0]}, ${(navigator.userAgent.match(/Android \d+/) || ['not Android'])[0]}, graphics ${chip}`,
      `camera: ${v.videoWidth}x${v.videoHeight}, ${USBCAM.main() ? 'through USB Cam' : 'directly'}, asked ${KEEPUP.size().join('x')} (${KEEPUP.name()})${F.note ? ', ' + F.note : ''}`,
      `pictures: ${n(m.fps, 1)}/s, ${n(m.kb)} KB, unpack ${n(m.unpack, 1)} ms (${m.way || '?'}), age ${n(m.lag)} ms, longest gap ${n(m.gap)} ms, ${m.info || ''}`,
      m.jump == null ? '' : `light from one picture to the next: jumps ${pct(m.jump)}, evened out to ${pct(m.left)}; movement followed in ${pct(1 - m.lost)} of them, ${n(m.move, 1)} ms`,
      `since start (${T.secs} s): damaged ${T.torn} of ${T.checked} looked at${T.why ? ' (' + T.why + ')' : ''}, unreadable ${T.bad}, late ${T.late}, dropouts ${T.drops}, blank ${T.blanks}, missed ${FACTS.missed}, held ${FACTS.held}, graphics lost ${FACTS.chip}, slow ${FACTS.slow}`,
      `view: ${n(fps(), 1)}/s, ${GL.ok ? GL.gl.canvas.width + 'x' + GL.gl.canvas.height : 'basic'}, screen ${innerWidth}x${innerHeight} x${n(devicePixelRatio, 2)}, ${S.mode}, zoom ${n(S.zoom, 1)}, lens ${n(S.lens, 2)}, field of view ${Math.round(S.camFov)} (${ORI.fovDone ? S.fovAuto ? 'measured' : 'set by hand' : 'not measured yet'})`,
      `brightness: ${S.lightAuto ? 'auto' : 'off'} x${n(LIGHT.G.slope, 2)}, own ${n(S.light, 1)}, changed ${LIGHT.G.moves} times`,
      `hands: ${FACTS.looks || 0} looks, found in ${pct(FACTS.looks ? (FACTS.found || 0)/FACTS.looks : 0)}, ${h0 && h0.rate != null ? n(h0.rate, 1) + '/s' : '?'}, ${o.hand ? o.hand() : ''}, fell over ${FACTS.fell || 0} times`,
      CALIB.text(), `grain: ${S.grain === false ? 'left alone' : GL.calm ? 'calmed' : 'on, not needed'}`,
      flickText(),
      `color test: ${G.color ? G.color.err == null ? G.color.why : `off by ${n(G.color.err, 1)} ${JSON.stringify(G.color.got)}` : 'not run'}`,
      `last minute (pictures/draws/longest gap): ${F.log.map(x => x.join('/')).join(' ')}`].filter(Boolean).join('\n');
  }

  /* ---- colors: a small picture whose colors are known, sent the same way the camera's pictures go ---- */
  const PATCH = [[200, 60, 50], [60, 150, 70], [50, 70, 180], [225, 190, 60], [205, 150, 125], [128, 128, 128], [240, 240, 240], [40, 40, 40]];
  async function color() {
    if (G.busy) return; G.busy = 'color'; let v = null, tr = null, gl = null;
    try {
      const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); PATCH.forEach((p, i) => { x.fillStyle = `rgb(${p})`; x.fillRect(i*32, 0, 32, 64); });
      const jpg = await new Promise(r => c.toBlob(r, 'image/jpeg', .95)); let src;
      if (window.ImageDecoder && window.MediaStreamTrackGenerator && window.VideoFrame) {
        tr = new MediaStreamTrackGenerator({ kind: 'video' }); const wr = tr.writable.getWriter(), buf = await jpg.arrayBuffer(); v = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = new MediaStream([tr]); v.play().catch(() => {});
        for (let i = 0; i < 6; i++) { const d = new ImageDecoder({ data: buf, type: 'image/jpeg' }), { image } = await d.decode(); d.close(); const f = new VideoFrame(image, { timestamp: Math.round(performance.now()*1000), duration: 0 }); image.close(); await wr.ready; await wr.write(f); await new Promise(r => setTimeout(r, 40)); }
        for (let i = 0; i < 40 && v.readyState < 2; i++) await new Promise(r => setTimeout(r, 50)); if (v.readyState < 2) throw new Error('no picture came through'); src = v;
      } else src = await createImageBitmap(jpg);
      const k = document.createElement('canvas'); k.width = 256; k.height = 64; gl = k.getContext('webgl2'); if (!gl) throw new Error('no graphics');
      const t = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      const px = new Uint8Array(4); let e = 0; const got = PATCH.map((p, i) => { gl.readPixels(i*32 + 16, 32, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const q = [...px.slice(0, 3)]; e += q.reduce((s, z, j) => s + Math.abs(z - p[j]), 0)/3; return q; });
      G.color = { err: e/PATCH.length, got };
    } catch (e) { console.warn('color test', e); G.color = { err: null, why: String(e.message || e) }; }
    finally { try { tr && tr.stop(); if (v) v.srcObject = null; const l = gl && gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); } catch {} G.busy = ''; render(true); }
  }

  /* ---- flicker: which part of the way from the lamp to your eye makes it ----
     1. the camera's own pictures, one after the other: does all of it pulse (light), do rows pulse (lamps), do squares jump (the camera
        squeezing its pictures), or do single pixels jump (grain)? And how much of that is left in the view after calming.
     2. how evenly the screen draws.
     3. the last picture stands still for a moment. Whatever still flickers then can't come from the camera. Only you can see that, so it asks. */
  const lum = a => { const n = a.length/4, o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = .3*a[i*4] + .59*a[i*4 + 1] + .11*a[i*4 + 2]; return o; };
  const lines = s => [...s.cols, ...s.rows].map(lum);
  /** how far two pictures in a row differ, in steps of 255: single pixels, and squares of 8 */
  function apart(a, b, sum) {
    a.forEach((A, l) => { const B = b[l], n = A.length >> 3; const m = new Float32Array(n);
      for (let j = 0; j < n; j++) { let x = 0; for (let i = 0; i < 8; i++) x += B[j*8 + i] - A[j*8 + i]; m[j] = x/8; for (let i = 0; i < 8; i++) sum.px += (B[j*8 + i] - A[j*8 + i] - m[j])**2; }
      for (let j = 1; j < n - 1; j++) sum.sq += (m[j] - (m[j - 1] + m[j + 1])/2)**2/1.5; sum.n += n; sum.k += n - 2; });      // against its neighbours, so a soft stripe isn't a square
  }
  const size = s => { const px = s.px/(s.n*7) || 0, sq = s.sq/s.k || 0; return { px: Math.sqrt(px/2), sq: Math.sqrt(Math.max(0, sq - px/8)/2) }; };      // grain alone moves a square a little too
  const raf = () => new Promise(r => requestAnimationFrame(r));
  async function flicker() {
    if (G.busy) return toast('One check at a time. Try again in a moment.'); if (S.env !== 'reality' || !video().videoWidth) return toast('Turn on the view of your room first.');
    G.busy = 'flick'; for (let i = 0; i < 150 && CALIB.busy; i++) await new Promise(r => setTimeout(r, 100)); if (CALIB.busy) { G.busy = ''; return toast('One check at a time. Try again in a moment.'); }      // a quiet check first gets to finish
    G.asks = false; const R = {}, was = { moves: LIGHT.G.moves, swaps: FACTS.swaps, sized: FACTS.sized, size: video().videoHeight };
    try {
      toast('Look at a plain wall and hold still.', 3000); await new Promise(r => setTimeout(r, 1500));
      R.light = await CALIB.watch(4000);
      if (GL.ok) { const raw = { px: 0, sq: 0, n: 0, k: 0 }, out = { px: 0, sq: 0, n: 0, k: 0 }; GL.roomStrips(); await new Promise(r => setTimeout(r, 200));                          // the whole picture gets calmed while it's compared, not just the part you see
        let a = null, b = null, p = GL.pics, k = 0; const end = performance.now() + 6000;
        while (k < 40 && performance.now() < end) { await raf(); if (GL.pics === p) continue; const next = GL.pics === p + 1; p = GL.pics; const x = lines(GL.rawStrips()), y = lines(GL.roomStrips()); if (next && a && a[0].length === x[0].length) { apart(a, x, raw); apart(b, y, out); k++; } a = x; b = y; }
        if (k) { R.raw = size(raw); R.out = size(out); } R.pics = k; }
      const T = []; for (let i = 0, end = performance.now() + 2500; performance.now() < end && i < 400; i++) T.push(await raf());
      const D = T.slice(1).map((x, i) => x - T[i]), mid = D.slice().sort((x, y) => x - y)[D.length >> 1] || 0; R.hz = mid ? 1000/mid : 0; R.uneven = D.length ? D.filter(d => d > mid*1.5 || d < mid*.6).length/D.length : 0;
      R.moves = LIGHT.G.moves - was.moves; R.swaps = FACTS.swaps - was.swaps; R.sized = FACTS.sized - was.sized + (video().videoHeight !== was.size ? 1 : 0);
      if (GL.ok) { GL.freeze(15000); G.asks = true; toast('The picture stands still now. Stay where you are. Does it still flicker?', 6000); G.flick = R; render(true); const end = performance.now() + 15000; while (G.asks === true && performance.now() < end) await new Promise(r => setTimeout(r, 100)); R.still = G.asks === true ? null : G.asks === 'yes'; }
      G.flick = R;
    } catch (e) { console.warn('flicker test', e); G.flick = { why: String(e.message || e) }; }
    finally { GL.ok && GL.freeze(0); G.asks = false; G.busy = ''; render(true); const s = flickSays()[0]; if (s) toast(s[1] + '. Tap Copy to send all of it.', 5000); }
  }
  function flickSays() {
    const R = G.flick; if (!R) return []; if (R.why) return [[false, 'Flicker test didn’t run', R.why]]; if (G.asks) return []; const q = R.light, o = []; if (!q || q.moved) return [[false, 'Your head moved', 'The flicker test needs you to hold still. Try it once more, facing a plain wall.']];
    if (R.still) o.push([false, 'The phone’s screen flickers', 'It went on with a picture that stood still, so it isn’t the camera. A brighter screen often flickers less.']);
    const amp = Math.max(q.whole, q.bands);
    if (amp > .015 && q.tone > .5) o.push(q.whole >= q.bands && q.hz < 4 ? [false, `The camera’s light goes up and down by ${pct(q.whole)}`, `${q.hz.toFixed(1)} times a second. The camera keeps changing its own light.`] : [false, `Lamps flicker by ${pct(amp)}`, 'All of the picture or stripes of it pulse in a steady beat. Tap Auto-calibrate.']);
    else if (q.whole > .015) o.push([false, `The light jumps by ${pct(q.whole)}`, 'Not in a steady beat. The camera may be hunting for the right light.']);
    if (R.raw && R.out.sq > 1.2) o.push([false, 'Small squares jump', 'The camera squeezes its pictures hard, and each one comes out a little different.']);
    if (R.raw && R.out.px > 2) o.push([false, 'Grain is left in the view', 'Single pixels jump from picture to picture. More light in the room helps most.']);
    if (R.swaps || R.sized) o.push([false, 'oVision changed the picture’s way in', 'That can show as a flash.']);
    if (!o.length) o.push([true, 'Nothing here flickers much', R.still === false ? 'And it stopped with a still picture, so it does come from the camera. Tap Copy.' : 'Tap Copy to send the numbers.']);
    return o;
  }
  function flickText() {
    const R = G.flick, n = (x, d = 1) => x == null ? '?' : (+x).toFixed(d); if (!R) return 'flicker test: not run'; if (R.why) return 'flicker test: ' + R.why; const q = R.light || {};
    return `flicker test: ${q.moved ? 'head moved, ' : ''}whole ${pct(q.whole || 0)}, stripes ${pct(q.bands || 0)}, ${n(q.hz)} a second, beat ${pct(q.tone || 0)}, light ${n((q.light || 0)*100)}, ${q.n || 0} pictures; pixels ${R.raw ? `${n(R.raw.px, 2)} in, ${n(R.out.px, 2)} shown` : '?'}, squares ${R.raw ? `${n(R.raw.sq, 2)} in, ${n(R.out.sq, 2)} shown` : '?'} (${R.pics || 0}); screen ${n(R.hz, 0)} a second, ${pct(R.uneven || 0)} uneven; brightness moved ${R.moves}, way changed ${R.swaps}, size changed ${R.sized}; with a still picture: ${R.still == null ? 'no answer' : R.still ? 'still flickers' : 'stopped'}`;
  }

  /* ---- copying needs a real tap, and a pinch in the headset isn't one: then it waits on the start page ---- */
  const KEY = 'ovision-picture';
  async function copy() {
    const t = text(); try { localStorage.setItem(KEY, t); } catch {}
    try { if (navigator.userActivation && !navigator.userActivation.isActive) throw 0; await navigator.clipboard.writeText(t); toast('Copied'); } catch { toast('Saved. After you take the headset off, tap Copy picture check on the start page.', 4600); }
  }
  function startPage(b) { let t = null; try { t = localStorage.getItem(KEY); } catch {} if (!b) return; b.hidden = !t; b.onclick = async () => { try { await navigator.clipboard.writeText(localStorage.getItem(KEY)); b.textContent = 'Copied ✓'; } catch { b.textContent = 'Chrome didn’t allow copying'; } }; }

  // Putting a whole new list in once a second made the window blink: the phone has to paint all of it again. Only what's different is touched now
  const tree = h => { const t = document.createElement('template'); t.innerHTML = h; return t.content; };
  function patch(live, was, now) {
    if (live.nodeType !== now.nodeType || live.nodeName !== now.nodeName || live.childNodes.length !== now.childNodes.length || was.childNodes.length !== now.childNodes.length) { live.replaceWith(now.cloneNode(true)); return; }
    if (live.nodeType === 3) { if (was.data !== now.data) live.data = now.data; return; }
    for (const a of now.attributes || []) if (was.getAttribute(a.name) !== a.value) live.setAttribute(a.name, a.value); for (const a of [...(was.attributes || [])]) if (!now.hasAttribute(a.name)) live.removeAttribute(a.name);
    const L = [...live.childNodes], W = [...was.childNodes], N = [...now.childNodes]; L.forEach((x, i) => patch(x, W[i], N[i]));
  }
  function show(was, now) {
    const A = tree(was), B = tree(now), n = Math.min(A.childNodes.length, B.childNodes.length);
    document.querySelectorAll('[data-b="picbody"]').forEach(x => { if (!was || x.childNodes.length !== A.childNodes.length || n !== B.childNodes.length || A.childNodes.length !== n) { x.innerHTML = now; return; } const L = [...x.childNodes], W = [...A.childNodes], N = [...B.childNodes]; L.forEach((y, i) => patch(y, W[i], N[i])); });
  }
  let sig = '';
  function render(now) {
    if (!G.open) return; const h = verdicts().map(([ok, a, b]) => `<div class="vu sto ${ok ? 'me' : ''}"><i>${ok ? '✓' : '!'}</i><div class="vun"><b>${esc(a)}</b><small>${esc(b)}</small></div></div>`).join('');
    const ask = G.asks === true ? `<div class="sect lbl" style="margin:2px 2px 8px">THE PICTURE STANDS STILL. DOES IT STILL FLICKER?</div><div class="picb" style="margin:0 0 12px"><div class="pill hit" ${k('pic:yes', 'data-act="pic:yes"')}>Still flickers</div><div class="pill hit" ${k('pic:no', 'data-act="pic:no"')}>It stopped</div></div>` : '';
    const q = ask + `<div class="vulist">${h}</div>` + knobs(); if (q !== sig) { const was = sig; sig = q; show(was, q); } if (now || !G.busy) bind('picwho', G.busy || CALIB.G.running && CALIB.G.running !== 'quiet' ? 'Testing…' : 'oVision ' + version);
  }
  function opened() { G.open = true; sig = ''; render(true); clearInterval(G.iv); G.iv = setInterval(render, 1000); }
  function closed() { G.open = false; clearInterval(G.iv); }
  function act(v) { if (v === 'fix') return CALIB.run().then(() => render(true)); if (v === 'color') return color(); if (v === 'flick') return flicker(); if (v === 'yes' || v === 'no') { if (G.asks === true) G.asks = v; return; } if (v === 'copy') return copy(); if (v === 'reset') { CALIB.reset(); return setTimeout(render, 500); } if (v[0] === '+' || v[0] === '-') return turn(v.slice(1), v[0] === '+'); }
  return { act, opened, closed, render, text, verdicts, color, flicker, startPage, G };
}
