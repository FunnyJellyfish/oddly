/* Reads printed AprilTags (the tag36h11 family) for oStory and the floor tag, off the main thread so the headset view stays smooth.
   The reading itself is the AprilTag library by the APRIL Robotics Laboratory at the University of Michigan, compiled
   to tags.wasm (how: story-tags/build.sh). Pictures stay here: nothing is kept or sent.

   In:  { type: 'look', bmp: an ImageBitmap, f: the camera's focal length in that picture's pixels,
         cx, cy: where the middle of the camera's view is in it, when bmp is only a part of the picture }
   Out: { type: 'ready' }   { type: 'tags', list, ms }   { type: 'fail', error }
        list: { id, sure, t: [x, y, z] from the camera in tag widths (x right, y down, z ahead), up, out: directions of the tag } */
let X = null, cv = null, cx = null; const OUT = 26, SURE = 14;
(async () => {
  try {
    const r = await fetch('tags.wasm'); if (!r.ok) throw new Error('HTTP ' + r.status); const m = await WebAssembly.compile(await r.arrayBuffer()), imp = {};
    for (const i of WebAssembly.Module.imports(m)) (imp[i.module] = imp[i.module] || {})[i.name] = i.name === 'fd_prestat_get' ? () => 8 : i.name === 'clock_time_get' ? (a, b, p) => { new DataView(X.memory.buffer).setBigUint64(p, BigInt(Math.round(performance.now()*1e6)), true); return 0; } : () => 0;
    const x = (await WebAssembly.instantiate(m, imp)).exports; X = x; x._initialize(); x.start(); postMessage({ type: 'ready' });
  } catch (e) { postMessage({ type: 'fail', error: String(e && e.message || e) }); }
})();
onmessage = ({ data: m }) => {
  if (m.type !== 'look') return; const t0 = performance.now(), b = m.bmp, w = b.width, h = b.height, list = [];
  try {
    if (!X) throw new Error('not ready'); if (!cv || cv.width !== w || cv.height !== h) { cv = new OffscreenCanvas(w, h); cx = cv.getContext('2d', { willReadFrequently: true }); }
    cx.drawImage(b, 0, 0); const d = cx.getImageData(0, 0, w, h).data, p = X.room(w*h), g = new Uint8Array(X.memory.buffer, p, w*h); for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (d[i]*77 + d[i + 1]*150 + d[i + 2]*29) >> 8;
    const n = X.look(w, h, w > 700 ? 1.5 : 1, 1, 0, m.f, m.f, m.cx ?? w/2, m.cy ?? h/2), o = new Float64Array(X.memory.buffer, X.results(), n*OUT);
    // o: id, bits put right, how sure, middle, corners, then the turn (3 x 3) and the place. The tag's own y runs down and its z into the paper
    for (let i = 0; i < n; i++) { const a = o.subarray(i*OUT, i*OUT + OUT); if (a[1] > 1 || a[2] < SURE || !(a[24] > 0)) continue; list.push({ id: a[0], sure: a[2], t: [a[22], a[23], a[24]], up: [-a[14], -a[17], -a[20]], out: [-a[15], -a[18], -a[21]] }); }
  } catch (e) { console.warn('cards', e); } finally { b.close(); }
  postMessage({ type: 'tags', list, ms: performance.now() - t0 });
};
