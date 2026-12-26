/* oVision UnPro face finding worker (senses.js: Friend Masks, and any app that looks for faces).
   Runs MediaPipe Face Landmarker (Apache-2.0) off the main thread, so the headset view keeps drawing
   while the face model works.
   In:  { type: 'init', mpUrl, wasm, model }   { type: 'frame', bmp, t }
   Out: { type: 'ready', delegate }   { type: 'fail', error }   { type: 'faces', t, ms, faces }
   faces: one entry per face found, a flat list of x,y pairs (0..1 across the picture it was sent):
   [left-of-picture eye, right-of-picture eye, upper lip, forehead, chin] (see PTS). */

// MediaPipe loads its wasm glue with importScripts, which module workers don't have,
// so load it with a plain synchronous request instead (allowed in workers). Same as hand-worker.js.
self.importScripts = (...urls) => {
  for (const u of urls) {
    const x = new XMLHttpRequest(); x.open('GET', String(u), false); x.send();
    if (x.status !== 200) throw new Error('could not load ' + u);
    (0, eval)(x.responseText);
  }
};

// Face mesh points: each eye is the middle of its four corner points, then the upper lip, forehead and chin.
const PTS = [[33, 133, 159, 145], [263, 362, 386, 374], [13], [10], [152]];
let marker = null, delegate = 'GPU', lastT = 0;

async function make(V, files, model) {
  const opts = d => ({ baseOptions: { modelAssetPath: model, delegate: d }, runningMode: 'VIDEO', numFaces: 4,
    minFaceDetectionConfidence: .45, minFacePresenceConfidence: .5, minTrackingConfidence: .5,
    outputFaceBlendshapes: false, outputFacialTransformationMatrixes: false });
  try { return await V.FaceLandmarker.createFromOptions(files, opts('GPU')); }
  catch (e) { console.warn('face worker: GPU delegate failed, using CPU', e); delegate = 'CPU'; }
  return await V.FaceLandmarker.createFromOptions(files, opts('CPU'));
}

function pack(list) {
  return (list || []).map(lm => {
    const out = [];
    for (const ids of PTS) { let x = 0, y = 0; for (const i of ids) { x += lm[i].x; y += lm[i].y; } out.push(x/ids.length, y/ids.length); }
    return out;
  });
}

onmessage = async ({ data: m }) => {
  if (m.type === 'init') {
    try {
      const V = await import(m.mpUrl), files = await V.FilesetResolver.forVisionTasks(m.wasm);
      marker = await make(V, files, m.model);
      postMessage({ type: 'ready', delegate });
    } catch (e) { postMessage({ type: 'fail', error: String((e && e.message) || e) }); }
    return;
  }
  if (m.type !== 'frame') return;
  const t0 = performance.now(); let faces = [];
  if (marker) {
    const t = Math.max(m.t, lastT + 1); lastT = t;          // the model needs every picture's time to be later than the last
    try { faces = pack(marker.detectForVideo(m.bmp, t).faceLandmarks); } catch (e) { console.warn('face worker', e); }
  }
  m.bmp.close && m.bmp.close();
  postMessage({ type: 'faces', t: m.t, ms: performance.now() - t0, faces });
};
