/* oVision UnPro hand tracking worker.
   Runs MediaPipe Hand Landmarker (Apache-2.0) off the main thread, so drawing the headset view
   never has to wait for the hand model. One landmarker per camera: 'main' (front) and 'lap'.
   In:  { type: 'init', mpUrl, wasm, model }   { type: 'frame', slot, bmp, t }
   Out: { type: 'ready', delegate }   { type: 'fail', error }   { type: 'hands', slot, t, ms, landmarks }
   landmarks is null while that camera's landmarker is still starting. */

// MediaPipe loads its wasm glue with importScripts, which module workers don't have,
// so load it with a plain synchronous request instead (allowed in workers).
self.importScripts = (...urls) => {
  for (const u of urls) {
    const x = new XMLHttpRequest(); x.open('GET', String(u), false); x.send();
    if (x.status !== 200) throw new Error('could not load ' + u);
    (0, eval)(x.responseText);
  }
};

let V = null, files = null, cfg = null, delegate = 'GPU';
const markers = {}, making = {};

async function make() {
  const opts = d => ({ baseOptions: { modelAssetPath: cfg.model, delegate: d }, runningMode: 'VIDEO', numHands: 2,
    minHandDetectionConfidence: .5, minHandPresenceConfidence: .5, minTrackingConfidence: .5 });
  if (delegate === 'GPU') {
    try { return await V.HandLandmarker.createFromOptions(files, opts('GPU')); }
    catch (e) { console.warn('hand worker: GPU delegate failed, using CPU', e); delegate = 'CPU'; }
  }
  return await V.HandLandmarker.createFromOptions(files, opts('CPU'));
}

onmessage = async ({ data: m }) => {
  if (m.type === 'init') {
    try {
      cfg = m; V = await import(m.mpUrl);
      files = await V.FilesetResolver.forVisionTasks(m.wasm);
      markers.main = await make();
      postMessage({ type: 'ready', delegate });
    } catch (e) { postMessage({ type: 'fail', error: String((e && e.message) || e) }); }
    return;
  }
  if (m.type !== 'frame') return;
  const mk = markers[m.slot];
  if (!mk) {
    if (V && !making[m.slot]) making[m.slot] = make().then(x => { markers[m.slot] = x; }).catch(e => console.warn('hand worker', e));
    m.bmp.close(); postMessage({ type: 'hands', slot: m.slot, t: m.t, ms: 0, landmarks: null });
    return;
  }
  const t0 = performance.now(); let landmarks = [];
  try { landmarks = mk.detectForVideo(m.bmp, m.t).landmarks || []; } catch (e) { console.warn('hand worker', e); }
  m.bmp.close();
  postMessage({ type: 'hands', slot: m.slot, t: m.t, ms: performance.now() - t0, landmarks });
};
