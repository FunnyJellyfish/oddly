/* oVision UnPro thing finder worker (senses.js: Find My Keys, and any app that looks for things).
   Two finders, each loaded only when it's needed, both off the main thread so the headset view keeps drawing:
   - quick: MediaPipe Object Detector (Apache-2.0) with EfficientDet-Lite2, about 12 MB. Knows 80 everyday things
     (remote, cup, bottle, book, backpack, cat …) and runs several times a second.
   - deep:  OWL-ViT (Apache-2.0) through Transformers.js (Apache-2.0). Finds things by name, so it can look for keys,
     a wallet or glasses, which the quick finder doesn't know. A one-time download of about 150-300 MB, slower.
   In:  { type: 'init', kind: 'quick', mpUrl, wasm, model }
        { type: 'init', kind: 'deep', tfUrl, model, warm }   warm: false skips the first practice look (a download only)
        { type: 'query', coco }        what the quick finder looks for (one of its 80 names, or a list of them)
        { type: 'query', prompts }     what the deep finder looks for ("a photo of keys", …)
        { type: 'frame', kind, bmp, id, t, want }   id: the frame's number, sent back with its answer. want: a list of names to
                                                    look for in this picture only, whatever the last query was
   Out: { type: 'ready', kind, delegate }   { type: 'fail', kind, error }   { type: 'progress', kind, p, mb, got }
        { type: 'dets', kind, id, t, ms, dets }   dets: [x0, y0, x1, y1, score, name] each, 0..1 across the picture sent */

// MediaPipe loads its wasm glue with importScripts, which module workers don't have,
// so load it with a plain synchronous request instead (allowed in workers). Same as hand-worker.js.
self.importScripts = (...urls) => {
  for (const u of urls) {
    const x = new XMLHttpRequest(); x.open('GET', String(u), false); x.send();
    if (x.status !== 200) throw new Error('could not load ' + u);
    (0, eval)(x.responseText);
  }
};

const Q = { det: null, delegate: '', coco: null, applied: null };
const D = { det: null, RawImage: null, delegate: '', prompts: null };

/* ---------- boxes ---------- */
const iou = (a, b) => {
  const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  if (w <= 0 || h <= 0) return 0;
  const i = w*h; return i/((a[2] - a[0])*(a[3] - a[1]) + (b[2] - b[0])*(b[3] - b[1]) - i);
};
// keep the best box where several overlap (the deep finder gives one box per patch of the picture, so neighbours repeat)
function nms(list, max = 8, over = .45) {
  const out = [];
  for (const d of list.slice().sort((a, b) => b[4] - a[4])) { if (out.length >= max) break; if (!out.some(o => iou(o, d) > over)) out.push(d); }
  return out;
}
// no box covering most of the picture: that's a guess about the whole room, not a thing
const sane = d => real(d) && (d[2] - d[0])*(d[3] - d[1]) < .6, real = d => d[2] - d[0] > .008 && d[3] - d[1] > .008;       // (a picture asked about by itself can be a close-up)

// several names asked for at once: boxes of different things may overlap (a cup on a book)
const each = list => [...new Set(list.map(d => d[5]))].flatMap(n => nms(list.filter(d => d[5] === n)));

/* ---------- quick finder ---------- */
async function initQuick(m) {
  const V = await import(m.mpUrl), files = await V.FilesetResolver.forVisionTasks(m.wasm);
  const opts = d => ({ baseOptions: { modelAssetPath: m.model, delegate: d }, runningMode: 'IMAGE', scoreThreshold: .15, maxResults: 12 });
  // the phone's processor, not its graphics chip: the graphics chip is busy drawing the headset view and tracking hands,
  // and sharing it with a detector that runs several times a second made the whole screen stall now and then
  try { Q.det = await V.ObjectDetector.createFromOptions(files, opts('CPU')); Q.delegate = 'CPU'; }
  catch (e) { console.warn('find worker: CPU delegate failed, using GPU', e); Q.det = await V.ObjectDetector.createFromOptions(files, opts('GPU')); Q.delegate = 'GPU'; }
}
async function runQuick(bmp, want) {
  const ask = want || Q.coco; if (!Q.det || !ask) return [];
  const names = [].concat(ask);
  if (Q.applied !== ask) { await Q.det.setOptions({ categoryAllowlist: names }); Q.applied = ask; }
  const W = bmp.width, H = bmp.height, r = Q.det.detect(bmp), out = [];
  for (const d of (r && r.detections) || []) {
    const c = (d.categories || []).find(x => names.includes(x.categoryName)); if (!c) continue;
    const b = d.boundingBox; out.push([b.originX/W, b.originY/H, (b.originX + b.width)/W, (b.originY + b.height)/H, c.score, c.categoryName]);
  }
  return want ? each(out.filter(real)) : nms(out.filter(sane));
}

/* ---------- deep finder ---------- */
async function initDeep(m) {
  const T = await import(m.tfUrl);
  T.env.allowLocalModels = false; T.env.useBrowserCache = true;          // kept on the phone after the first download
  try { T.env.backends.onnx.wasm.numThreads = 1; } catch {}          // the other cores are for the view, the camera and the shared brain
  D.RawImage = T.RawImage;
  const seen = {}; let lastP = -1;
  const progress_callback = p => {
    if (p.status !== 'progress' || !p.file || !p.total) return;
    seen[p.file] = [p.loaded || 0, p.total];
    let a = 0, b = 0; for (const [x, y] of Object.values(seen)) { a += x; b += y; }
    const pc = Math.floor(a/b*100); if (pc !== lastP) { lastP = pc; postMessage({ type: 'progress', kind: 'deep', p: pc, mb: Math.round(b/1048576), got: Math.round(a/1048576) }); }
  };
  // the phone's graphics chip when it can (much faster), otherwise its processor
  let gpu = false;
  try { const ad = self.navigator && navigator.gpu && await navigator.gpu.requestAdapter(); gpu = !!(ad && ad.features && ad.features.has('shader-f16')); } catch {}
  if (gpu) {
    try {
      D.det = await T.pipeline('zero-shot-object-detection', m.model, { device: 'webgpu', dtype: 'fp16', progress_callback }); D.delegate = 'GPU';
      // the first look builds all of the graphics chip's programs at once, which holds up the whole screen for a moment.
      // Do it now, while the app says it's getting ready, not in the middle of looking around
      if (m.warm !== false) {
        postMessage({ type: 'progress', kind: 'deep', p: 100, mb: 0, got: 0, warm: true });
        try { const W = 768; await D.det(new T.RawImage(new Uint8ClampedArray(W*W*3).fill(128), W, W, 3), ['a photo of keys'], { threshold: .9 }); }
        catch (e) { console.warn('find worker: warm-up', e); }
      }
      return;
    } catch (e) { console.warn('find worker: deep finder on the GPU failed, using the processor', e); }
  }
  D.det = await T.pipeline('zero-shot-object-detection', m.model, { device: 'wasm', dtype: 'q8', progress_callback }); D.delegate = 'CPU';
}
let cv = null;
async function runDeep(bmp, want) {
  const prompts = want ? want.map(n => 'a photo of ' + n) : D.prompts; if (!D.det || !prompts || !prompts.length) return [];
  const W = bmp.width, H = bmp.height;
  if (!cv || cv.width !== W || cv.height !== H) cv = new OffscreenCanvas(W, H);
  const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0);
  const img = new D.RawImage(x.getImageData(0, 0, W, H).data, W, H, 4).rgb();
  const r = await D.det(img, prompts, { threshold: .06, percentage: true });
  const all = (r || []).map(o => [o.box.xmin, o.box.ymin, o.box.xmax, o.box.ymax, o.score, want ? want[prompts.indexOf(o.label)] : o.label]).filter(want ? real : sane);
  return want ? each(all) : nms(all);
}

/* ---------- messages ---------- */
const box = { quick: Q, deep: D };
onmessage = async ({ data: m }) => {
  if (m.type === 'init') {
    try { if (m.kind === 'quick') await initQuick(m); else await initDeep(m); postMessage({ type: 'ready', kind: m.kind, delegate: box[m.kind].delegate }); }
    catch (e) { postMessage({ type: 'fail', kind: m.kind, error: String((e && e.message) || e) }); }
    return;
  }
  if (m.type === 'query') { if ('coco' in m) Q.coco = m.coco; if ('prompts' in m) D.prompts = m.prompts; return; }
  if (m.type !== 'frame') return;
  const t0 = performance.now(); let dets = [];
  try { dets = m.kind === 'quick' ? await runQuick(m.bmp, m.want) : await runDeep(m.bmp, m.want); } catch (e) { console.warn('find worker', e); }
  m.bmp.close && m.bmp.close();
  postMessage({ type: 'dets', kind: m.kind, id: m.id, t: m.t, ms: performance.now() - t0, dets });
};
