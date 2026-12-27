/* =====================================================================
   PICTURE CHECK — Settings, Camera: what the camera is really sending, in plain words, for when the view flashes, looks
   blurry or has the wrong colors. Auto-calibrate (calibrate.js) finds the cause
   of streaks and fixes it; the color test finds a phone that changes the colors on the way. Copy gives it all as text. Nothing in it is about you or your room.
   ===================================================================== */
export function pictureHTML(k, WCTL) {
  return `<div class="win vuw stow pict"><div class="vuhead"><h2>Picture check</h2><span class="vuwho" data-b="picwho"></span></div>
    <div class="vubody"><div class="scroller" ${k('pic:scroll', 'data-scroll')}><div class="inner" data-b="picbody"></div></div></div>
    <div class="picb"><div class="pill hit pri" ${k('pic:fix2', 'data-act="pic:fix"')}>Auto-calibrate</div><div class="pill hit" ${k('pic:color', 'data-act="pic:color"')}>Test colors</div><div class="pill hit" ${k('pic:copy', 'data-act="pic:copy"')}>Copy</div></div></div>${WCTL('picture')}`;
}

export function makePicture(o) {
  const { k, CALIB, S, KEEPUP, SHARP, FACTS, LIGHT, GL, ORI, USBCAM, video, head, fps, esc, bind, bindHTML, toast, version } = o;
  const G = { open: false, iv: 0, busy: '', color: null };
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
    if (FACTS.chip) out.push([false, 'Ran out of graphics memory', 'Close and reopen oVision. Turning off an app that uses a brain helps.']);
    const x = LIGHT.G.slope; out.push([true, x > 1.05 ? `Brightened ×${x.toFixed(1)}` : 'Shown as the camera sends it', x > 1.05 ? 'The room is dim for this camera. More light helps the picture more than anything else.' : 'No brightening right now.']);
    const P = CALIB.G, way = P.path && (USBCAM.main() && USBCAM.main().on ? P.path.straight : P.path.video), q = P.stripes; if (P.running && P.running !== 'quiet') out.unshift([false, P.running, 'This takes up to half a minute.']);
    else if (S.calib && S.calib.day === new Date().toDateString()) out.unshift([!/nothing here|couldn’t|early/.test(S.calib.lines.join()), 'Last calibration', S.calib.lines.join(' ')]);
    if (way) out.push(way.err > 9 || way.streak > .012 ? [false, 'The picture changes on its way in', `${pct(way.streak)} of it is streaked. Tap Auto-calibrate.`] : [true, 'The picture reaches the screen whole', 'It matches what the camera sent, line by line.']);
    if (q && !q.moved) out.push(Math.max(q.bands, q.whole) > .05 && q.tone > .5 ? [false, `Lamps flicker by ${pct(Math.max(q.bands, q.whole))}`, 'They make stripes or pulses in the picture. Tap Auto-calibrate.'] : [true, 'No flicker from lamps', `Steady to within ${pct(Math.max(q.bands, q.whole))}.`]);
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
    for (const [key, name] of [['bright', 'Brightness'], ['gain', 'Gain'], ['contrast', 'Contrast'], ['sat', 'Color strength']]) if (c[key]) row(key, name, c[key].cur, !(key in me));
    return `<div class="sect lbl" style="margin:14px 2px 8px">THE CAMERA’S OWN SETTINGS</div><div class="vulist">${L.join('')}</div><div class="vuadd hit" ${k('pic:reset', 'data-act="pic:reset"')}>Everything back to automatic</div>`;
  }
  const TIMES = [10, 20, 42, 83, 100, 166];                 // ten-thousandths of a second; 83 is one flicker of a 60 Hz lamp, 100 of a 50 Hz one, and 166 two
  function turn(key, up) {
    const c = CALIB.G.ctl[key], me = CALIB.mine(), d = up ? 1 : -1; if (!c) return;
    if (key === 'plf') CALIB.set('plf', (c.cur + d + 3)%3);
    else if (key === 'exposure') { let i = 'exposure' in me ? TIMES.reduce((b, t, j) => Math.abs(t - me.exposure) < Math.abs(TIMES[b] - me.exposure) ? j : b, 0) + d : up ? 3 : 2; if (i < 0 || i >= TIMES.length) { CALIB.set('exposure', null); CALIB.set('aemode', null); } else { CALIB.set('aemode', 1); CALIB.set('exposure', TIMES[i]); } }
    else if (key === 'wb') { const v = ('wb' in me ? me.wb : 4600) + d*400; if (v < c.min || v > c.max) { CALIB.set('wb', null); CALIB.set('wbauto', null); } else { CALIB.set('wbauto', 0); CALIB.set('wb', v); } }
    else { const step = Math.max(c.res, Math.round((c.max - c.min)/12)); CALIB.set(key, Math.max(c.min, Math.min(c.max, (key in me ? me[key] : c.cur) + d*step))); }
    setTimeout(render, 350);
  }
  function text() {
    const v = video(), m = F.last || {}, T = F.tot, n = (x, d = 0) => x == null ? '?' : (+x).toFixed(d), chip = (() => { try { const e = GL.gl.getExtension('WEBGL_debug_renderer_info'); return GL.gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : GL.gl.RENDERER); } catch { return '?'; } })();
    return [`oVision ${version} picture check`, `browser: ${(navigator.userAgent.match(/Chrome\/[\d.]+/) || ['?'])[0]}, ${(navigator.userAgent.match(/Android \d+/) || ['not Android'])[0]}, graphics ${chip}`,
      `camera: ${v.videoWidth}x${v.videoHeight}, ${USBCAM.main() ? 'through USB Cam' : 'directly'}, asked ${KEEPUP.size().join('x')} (${KEEPUP.name()})${F.note ? ', ' + F.note : ''}`,
      `pictures: ${n(m.fps, 1)}/s, ${n(m.kb)} KB, unpack ${n(m.unpack, 1)} ms (${m.way || '?'}), age ${n(m.lag)} ms, longest gap ${n(m.gap)} ms, ${m.info || ''}`,
      `since start (${T.secs} s): damaged ${T.torn} of ${T.checked} looked at${T.why ? ' (' + T.why + ')' : ''}, unreadable ${T.bad}, late ${T.late}, dropouts ${T.drops}, blank ${T.blanks}, missed ${FACTS.missed}, held ${FACTS.held}, graphics lost ${FACTS.chip}, slow ${FACTS.slow}`,
      `view: ${n(fps(), 1)}/s, ${GL.ok ? GL.gl.canvas.width + 'x' + GL.gl.canvas.height : 'basic'}, screen ${innerWidth}x${innerHeight} x${n(devicePixelRatio, 2)}, ${S.mode}, zoom ${n(S.zoom, 1)}, lens ${n(S.lens, 2)}, field of view ${Math.round(S.camFov)} (${ORI.fovDone ? S.fovAuto ? 'measured' : 'set by hand' : 'not measured yet'})`,
      `brightness: ${S.lightAuto ? 'auto' : 'off'} x${n(LIGHT.G.slope, 2)}, own ${n(S.light, 1)}, changed ${LIGHT.G.moves} times`,
      CALIB.text(), `grain: ${S.grain === false ? 'left alone' : GL.calm ? 'calmed' : 'on, not needed'}`,
      `color test: ${G.color ? G.color.err == null ? G.color.why : `off by ${n(G.color.err, 1)} ${JSON.stringify(G.color.got)}` : 'not run'}`,
      `last minute (pictures/draws/longest gap): ${F.log.map(x => x.join('/')).join(' ')}`].join('\n');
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

  /* ---- copying needs a real tap, and a pinch in the headset isn't one: then it waits on the start page ---- */
  const KEY = 'ovision-picture';
  async function copy() {
    const t = text(); try { localStorage.setItem(KEY, t); } catch {}
    try { if (navigator.userActivation && !navigator.userActivation.isActive) throw 0; await navigator.clipboard.writeText(t); toast('Copied'); } catch { toast('Saved. After you take the headset off, tap Copy picture check on the start page.', 4600); }
  }
  function startPage(b) { let t = null; try { t = localStorage.getItem(KEY); } catch {} if (!b) return; b.hidden = !t; b.onclick = async () => { try { await navigator.clipboard.writeText(localStorage.getItem(KEY)); b.textContent = 'Copied ✓'; } catch { b.textContent = 'Chrome didn’t allow copying'; } }; }

  let sig = '';
  function render(now) {
    if (!G.open) return; const h = verdicts().map(([ok, a, b]) => `<div class="vu sto ${ok ? 'me' : ''}"><i>${ok ? '✓' : '!'}</i><div class="vun"><b>${esc(a)}</b><small>${esc(b)}</small></div></div>`).join('');
    const q = `<div class="vulist">${h}</div>` + knobs(); if (q !== sig) { sig = q; bindHTML('picbody', q); } if (now || !G.busy) bind('picwho', G.busy || CALIB.G.running && CALIB.G.running !== 'quiet' ? 'Testing…' : 'oVision ' + version);
  }
  function opened() { G.open = true; sig = ''; render(true); clearInterval(G.iv); G.iv = setInterval(render, 1000); }
  function closed() { G.open = false; clearInterval(G.iv); }
  function act(v) { if (v === 'fix') return CALIB.run().then(() => render(true)); if (v === 'color') return color(); if (v === 'copy') return copy(); if (v === 'reset') { CALIB.reset(); return setTimeout(render, 500); } if (v[0] === '+' || v[0] === '-') return turn(v.slice(1), v[0] === '+'); }
  return { act, opened, closed, render, text, verdicts, color, startPage, G };
}
