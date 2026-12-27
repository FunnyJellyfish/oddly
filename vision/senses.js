/* =====================================================================
   SENSES — oVision's seeing and hearing brains. They belong to oVision, not to one app: any app can use them.

     speech   writes down what's said                    Moonshine Base          recap-worker.js, the processor
     things   80 everyday things, several times a second EfficientDet-Lite2      find-worker.js, the processor
     names    finds anything you can name, slower        OWL-ViT                 find-worker.js
     faces    where faces are                            MediaPipe Face Landmarker   face-worker.js
     words    reads printed text in ten languages        Tesseract               its own worker
   (The sixth, hands, is always on: it's how pinching works. See startHands in ovision.html.)

   Two ways to use them.

   1. Ask once. Give it a picture (a canvas, an image or an ImageBitmap: it isn't used up) and wait for the answer.
      The brain wakes up by itself, and goes back to sleep after a minute without a question.
        await SENSES.find(picture, ['keys', 'cup'])  -> [{ name: 'keys', box: [x0, y0, x1, y1], score }]     0..1 across the picture
        await SENSES.faces(picture)                  -> [{ left: [x, y], right: [x, y], mouth: [x, y] }]       the eyes and the upper lip
        await SENSES.read(picture, 'es')             -> { text, lines: [{ text, box, score }] }
        const l = await SENSES.listen({ line: (id, text, final) => {} })   l.pause(true), l.flush(), l.off()
      A line of talk is sent again, with the same id, as more of it is heard; "final" says it's finished.

   2. Keep one going, frame after frame: SENSES.openThings(), openFaces(), openWords(), openEars(). Find My Keys,
      Friend Masks, Translate and Talk Recap do this.

   Every brain is downloaded once for the phone and shared by all its users. has(id), get(id, onProgress) and lost(id)
   keep track of which are here. All of them stay on the phone: no picture and no sound is sent anywhere.
   ===================================================================== */
import { oneAtATime, whyStopped } from './brains.js';
export function makeSenses({ PHONE, MP_URL, MP_WASM, audio }) {
  const TF_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';
  const CDN = 'https://cdn.jsdelivr.net/npm', TV = '7.0.0', MPM = 'https://storage.googleapis.com/mediapipe-models';
  const MODELS = {
    faces: `${MPM}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
    things: `${MPM}/object_detector/efficientdet_lite2/float16/1/efficientdet_lite2.tflite`,
    names: 'Xenova/owlvit-base-patch32',
    speech: 'onnx-community/moonshine-base-ONNX' };
  // languages it can read: translator code -> Tesseract's name for it
  const LANGS = { es: 'spa', fr: 'fra', de: 'deu', it: 'ita', pt: 'por', vi: 'vie', zh: 'chi_sim', ja: 'jpn', ko: 'kor', en: 'eng' }, READ = Object.values(LANGS);
  // the names "things" knows (COCO). Anything else is looked for by "names"
  const KNOWN = new Set('person,bicycle,car,motorcycle,airplane,bus,train,truck,boat,traffic light,fire hydrant,stop sign,parking meter,bench,bird,cat,dog,horse,sheep,cow,elephant,bear,zebra,giraffe,backpack,umbrella,handbag,tie,suitcase,frisbee,skis,snowboard,sports ball,kite,baseball bat,baseball glove,skateboard,surfboard,tennis racket,bottle,wine glass,cup,fork,knife,spoon,bowl,banana,apple,sandwich,orange,broccoli,carrot,hot dog,pizza,donut,cake,chair,couch,potted plant,bed,dining table,toilet,tv,laptop,mouse,remote,keyboard,cell phone,microwave,oven,toaster,sink,refrigerator,book,clock,vase,scissors,teddy bear,hair drier,toothbrush'.split(','));
  const why = () => navigator.onLine === false ? 'offline' : 'load';

  /* ---------- which are on this phone ---------- */
  // before oVision 3.6 the names finder had a flag of its own ("ovision-finder"), and faces and things came together as "small"
  const SHARE = 'ovision-finder', ls = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const flag = id => { const v = PHONE.get(id); if (v !== undefined) return !!v; return id === 'names' ? ls(SHARE) === '1' : id === 'speech' ? !!PHONE.get('ears') : id === 'faces' || id === 'things' ? !!PHONE.get('small') : false; };
  const has = id => id === 'words' ? READ.every(l => PHONE.get('read:' + l)) : flag(id);
  const got = id => { PHONE.set(id, 1); PHONE.done(id); };
  const lost = id => { if (id === 'words') READ.forEach(l => PHONE.set('read:' + l, 0)); else PHONE.set(id, 0); };
  // the names finder downloaded long ago, before anything kept count
  if (!has('names') && PHONE.get('names') === undefined && window.caches) caches.open('transformers-cache').then(c => c.keys()).then(ks => { if (ks.some(r => /owlvit-base-patch32\/resolve\/[^/]+\/onnx\/.+\.onnx/.test(r.url))) got('names'); }).catch(() => {});

  // the files themselves. A note can be wrong: a full phone, or a page closed in between
  const PARTS = { speech: [/\/encoder[^/]*\.onnx$/, /\/decoder[^/]*\.onnx$/], names: [/\.onnx$/] };
  async function saved(id) {
    if (!window.caches) return false;
    if (!PARTS[id]) return !!(await (await caches.open('ovmodels')).match(MODELS[id]));
    const l = (await (await caches.open('transformers-cache')).keys()).map(r => r.url).filter(u => u.includes(`/${MODELS[id]}/`));
    return PARTS[id].every(p => l.some(u => p.test(u)));
  }

  /* ---------- a worker used only to download: started, watched, let go ---------- */
  function fetchBy(file, first, onP, next) {
    return new Promise((res, rej) => {
      let w; try { w = new Worker(file, { type: 'module' }); } catch (e) { rej(e); return; }
      let idle = 0, tick = performance.now();          // time without news. A phone that's asleep stops this page's clock too, and that isn't the download's fault
      const end = e => { clearInterval(iv); try { w.terminate(); } catch {} e ? rej(e) : res(); };
      const iv = setInterval(() => { const t = performance.now(); if (t - tick < 6000) idle += t - tick; tick = t; if (idle > 120000) end(new Error('the download stopped')); }, 2000);
      w.onerror = e => { if (e && e.preventDefault) e.preventDefault(); end(new Error((e && e.message) || 'worker error')); };
      w.onmessage = ({ data: m }) => { idle = 0;
        if (m.type === 'progress' && m.mb) { if (onP) onP(Math.min(1, m.got/m.mb)); } else if (m.type === 'fail') end(new Error(m.error)); else if (m.type === 'ready') { if (onP) onP(1); end(); } };
      w.postMessage(first);
    });
  }
  // MediaPipe's small ones go in a store of their own (ovmodels), which the offline worker keeps across updates
  async function keep(url, onP) {
    if (!window.caches) throw new Error('no storage'); const c = await caches.open('ovmodels');
    if (!(await c.match(url))) { const r = await fetch(url, { mode: 'cors' }); if (!r.ok) throw new Error('HTTP ' + r.status); await c.put(url, r); }
    if (onP) onP(1);
  }
  async function getWords(onP) {
    const todo = READ.filter(l => !PHONE.get('read:' + l)); if (!todo.length) { if (onP) onP(1); return; }
    await loadTess(); const fails = [];
    for (let i = 0; i < todo.length; i++) {            // one language at a time, each in a reader that's let go straight after
      try { const w = await tess(todo[i], m => { if (onP && m && /load/i.test(m.status || '')) onP((i + (m.progress || 0)*.9)/todo.length); }); w.terminate().catch(() => {}); }
      catch (e) { console.warn('reader download:', todo[i], e); fails.push(todo[i]); }
      if (onP) onP((i + 1)/todo.length);
    }
    if (fails.length) throw new Error('readers: ' + fails.join(', '));
  }
  // download one for the phone without starting it. Whoever asks while it's on its way gets the same download
  const DL = new Map();
  function get(id, onP) {
    if (has(id)) { if (onP) onP(1); return Promise.resolve(); }
    let d = DL.get(id);
    if (!d) { d = { p: 0, fns: new Set() }; DL.set(id, d); PHONE.ask(id);
      d.done = oneAtATime(id, () => fetchIt(id, p => { d.p = p; for (const f of d.fns) try { f(p); } catch {} }))
        .catch(e => { PHONE.why(id, whyStopped(e)); throw e; }).finally(() => DL.delete(id)); }
    if (onP) { d.fns.add(onP); onP(d.p); }
    return d.done;
  }
  const arriving = id => { const d = DL.get(id); return d ? d.p : null; };
  async function fetchIt(id, onP) {
    if (has(id)) return;                                            // another page finished it while this one waited
    if (id === 'words') return getWords(onP).then(() => PHONE.done(id));
    if (await saved(id)) return got(id);                            // it was here all along
    if (id === 'faces' || id === 'things') await keep(MODELS[id], onP);
    else if (id === 'names') await fetchBy('find-worker.js', { type: 'init', kind: 'deep', tfUrl: TF_URL, model: MODELS.names, warm: false }, onP);
    else if (id === 'speech') await fetchBy('recap-worker.js', { type: 'init', tfUrl: TF_URL, model: MODELS.speech, warm: false }, onP);
    if (!(await saved(id))) throw Object.assign(new Error('the phone is full'), { name: 'full' });      // it came, but Chrome had no room to keep it
    got(id);
  }

  const NAMES_MB = 158, EARS_MB = 63;
  // before an app starts one: wait until it's on the phone. A phone with no room can still use it, just not keep it
  const here = (id, onP) => has(id) ? Promise.resolve() : get(id, onP).catch(e => { if (whyStopped(e) !== 'full') throw e; });

  /* ---------- finding things: one worker, each finder loaded only when needed ---------- */
  // wanted(): false once the app that opened it has closed, so a finder that was still loading lets go again
  function openThings({ wanted = () => true } = {}) {
    const FE = { w: null, ready: { quick: false, deep: false }, loading: {}, err: { quick: '', deep: '' }, delegate: {}, ms: { quick: 0, deep: 0 }, prog: -1, mb: 0, got: 0, wait: {}, reqs: new Map(), seq: 0, lastProg: 0 };
    function worker() {
      if (FE.w) return FE.w;
      const w = new Worker('find-worker.js', { type: 'module' });
      w.onerror = e => { e.preventDefault && e.preventDefault(); console.warn('find worker', e.message); for (const k of ['quick', 'deep']) if (FE.wait[k]) FE.wait[k].rej(new Error(e.message || 'find worker error')); };
      w.onmessage = ({ data: m }) => {
        if (m.type === 'ready') { FE.ready[m.kind] = true; FE.delegate[m.kind] = m.delegate; if (FE.wait[m.kind]) FE.wait[m.kind].res(); }
        else if (m.type === 'fail') { if (FE.wait[m.kind]) FE.wait[m.kind].rej(new Error(m.error)); }
        else if (m.type === 'progress') FE.lastProg = performance.now();        // only reading it off the phone: it was downloaded before this worker began
        else if (m.type === 'dets') {
          FE.ms[m.kind] = FE.ms[m.kind] ? FE.ms[m.kind]*.8 + m.ms*.2 : m.ms;
          // each answer goes back to the frame it was asked about (and so to that frame's head position), never to a newer one
          const r = FE.reqs.get(m.id); if (r) { FE.reqs.delete(m.id); r(m.dets || []); }
        }
      };
      FE.w = w; return w;
    }
    FE.engine = kind => {
      if (FE.ready[kind]) return Promise.resolve();
      if (FE.loading[kind]) return FE.loading[kind];
      FE.err[kind] = ''; if (kind === 'deep') { FE.prog = -1; FE.lastProg = performance.now(); }
      const id = kind === 'deep' ? 'names' : 'things';
      const p = here(id, f => { FE.prog = Math.round(f*100); FE.mb = NAMES_MB; FE.got = Math.round(f*NAMES_MB); }).then(() => { if (!wanted()) return; FE.mb = FE.got = 0; FE.lastProg = performance.now(); return new Promise((res, rej) => {
        let w; try { w = worker(); } catch (e) { rej(e); return; }
        // the names finder is a big download: only give up if it stops moving for a while
        const lim = kind === 'quick' ? 60000 : 120000, iv = setInterval(() => { if (performance.now() - (kind === 'deep' ? FE.lastProg : t0) > lim) { clearInterval(iv); rej(new Error(kind + ' finder took too long')); } }, 2000), t0 = performance.now();
        FE.wait[kind] = { res: () => { clearInterval(iv); res(); }, rej: e => { clearInterval(iv); rej(e); } };
        w.postMessage(kind === 'quick' ? { type: 'init', kind, mpUrl: MP_URL, wasm: MP_WASM, model: MODELS.things } : { type: 'init', kind, tfUrl: TF_URL, model: MODELS.names });
      }); });
      FE.loading[kind] = p.then(() => { if (!wanted()) FE.shutdown(); })
        .catch(e => { FE.err[kind] = why(); console.warn('finding things: ' + kind + ' finder', e); if (FE.w && !FE.ready.quick && !FE.ready.deep) FE.shutdown(); })
        .finally(() => { FE.loading[kind] = null; FE.wait[kind] = null; });
      return FE.loading[kind];
    };
    FE.shutdown = () => {
      if (FE.w) FE.w.terminate(); FE.w = null; FE.ready = { quick: false, deep: false }; FE.prog = -1;
      for (const k of ['quick', 'deep']) if (FE.wait[k]) FE.wait[k].rej(new Error('closed'));
      for (const r of FE.reqs.values()) r([]); FE.reqs.clear();
    };
    // what to look for from now on: { coco: a name or names } or { prompts: [ways to say one thing] }
    FE.query = q => { if (FE.w && q) FE.w.postMessage({ type: 'query', ...q }); };
    // one picture (it's used up). want: look for these in this picture only, and say which each box is
    FE.detect = (kind, bmp, want) => {
      if (!FE.w || !FE.ready[kind]) { bmp.close && bmp.close(); return Promise.resolve([]); }
      return new Promise(res => {
        // every frame gets its own number, so a slow answer can only ever land on the frame it belongs to.
        // A first look with the names finder can take a long while on a phone, so wait for it rather than send more frames
        // into a busy finder; only give up if the finder looks stuck (and then drop its answer if it turns up after all).
        const id = ++FE.seq, lim = kind === 'quick' ? 4000 : Math.max(90000, FE.ms.deep*4);
        const to = setTimeout(() => { if (FE.reqs.get(id) === done) { FE.reqs.delete(id); res([]); } }, lim);
        const done = d => { clearTimeout(to); res(d); }; FE.reqs.set(id, done);
        FE.w.postMessage({ type: 'frame', kind, bmp, id, t: performance.now(), want }, [bmp]);
      });
    };
    return FE;
  }

  /* ---------- faces (a worker, or this page if workers can't run it) ---------- */
  // each face: a flat list of points, 0..1 across the picture: [eye on the left, eye on the right, upper lip, forehead, chin]
  const PTS = [[33, 133, 159, 145], [263, 362, 386, 374], [13], [10], [152]];
  const pack = list => (list || []).map(lm => { const o = []; for (const ids of PTS) { let x = 0, y = 0; for (const i of ids) { x += lm[i].x; y += lm[i].y; } o.push(x/ids.length, y/ids.length); } return o; });
  function openFaces({ wanted = () => true } = {}) {
    const FE = { w: null, main: null, ready: false, loading: null, err: '', delegate: '', lastT: 0, ms: 0 }; let pend = null;
    const startWorker = () => new Promise((res, rej) => {
      let w; try { w = new Worker('face-worker.js', { type: 'module' }); } catch (e) { rej(e); return; }
      const fail = err => { clearTimeout(to); w.terminate(); rej(err instanceof Error ? err : new Error(String(err))); };
      const to = setTimeout(() => fail('face worker took too long to start'), 60000);
      w.onerror = e => { e.preventDefault && e.preventDefault(); fail(e.message || 'face worker error'); };
      w.onmessage = ({ data: m }) => {
        if (m.type === 'ready') { clearTimeout(to); FE.w = w; FE.delegate = m.delegate + ' worker'; w.onerror = e => console.warn('face worker', e.message); res(); }
        else if (m.type === 'fail') fail(m.error);
        else if (m.type === 'faces') { FE.ms = FE.ms*.8 + m.ms*.2; const p = pend; pend = null; if (p) p(m.faces || []); }
      };
      w.postMessage({ type: 'init', mpUrl: MP_URL, wasm: MP_WASM, model: MODELS.faces });
    });
    async function startMain() {
      const V = await import(MP_URL), files = await V.FilesetResolver.forVisionTasks(MP_WASM);
      const opts = d => ({ baseOptions: { modelAssetPath: MODELS.faces, delegate: d }, runningMode: 'VIDEO', numFaces: 4, minFaceDetectionConfidence: .45, minFacePresenceConfidence: .5, minTrackingConfidence: .5 });
      try { FE.main = await V.FaceLandmarker.createFromOptions(files, opts('GPU')); FE.delegate = 'GPU'; }
      catch { FE.main = await V.FaceLandmarker.createFromOptions(files, opts('CPU')); FE.delegate = 'CPU'; }
    }
    FE.engine = () => {
      if (FE.ready) return Promise.resolve();
      if (FE.loading) return FE.loading;
      FE.err = '';
      const p = (async () => {
        await here('faces'); if (!wanted()) return;                 // closed while it was downloading
        try { await startWorker(); } catch (e) { console.warn('face worker unavailable, finding faces on this page', e); await startMain(); }
        FE.ready = true;
        if (!wanted()) FE.shutdown();                           // closed while it was loading
      })();
      FE.loading = p.catch(e => { FE.err = why(); console.warn('face finder', e); }).finally(() => { FE.loading = null; });
      return FE.loading;
    };
    FE.shutdown = () => {
      if (FE.w) FE.w.terminate(); if (FE.main) try { FE.main.close(); } catch {}
      FE.w = FE.main = null; FE.ready = false; if (pend) { pend([]); pend = null; }
    };
    FE.detect = bmp => {
      const t = Math.max(performance.now(), FE.lastT + 1); FE.lastT = t;
      if (FE.w) return new Promise(res => {
        const to = setTimeout(() => { if (pend === done) { pend = null; res([]); } }, 4000);    // never wait forever on a stuck worker
        const done = f => { clearTimeout(to); res(f); }; pend = done;
        FE.w.postMessage({ type: 'frame', bmp, t }, [bmp]);
      });
      if (FE.main) { const t0 = performance.now(); let f = [];
        try { f = pack(FE.main.detectForVideo(bmp, t).faceLandmarks); } catch (e) { console.warn('face finder', e); }
        bmp.close && bmp.close(); FE.ms = FE.ms*.8 + (performance.now() - t0)*.2; return Promise.resolve(f); }
      bmp.close && bmp.close(); return Promise.resolve([]);
    };
    return FE;
  }

  /* ---------- reading words ---------- */
  let scriptP = null;
  const loadTess = () => scriptP || (scriptP = new Promise((res, rej) => {
    if (window.Tesseract) return res();
    const s = document.createElement('script'); s.src = `${CDN}/tesseract.js@${TV}/dist/tesseract.min.js`; s.crossOrigin = 'anonymous';
    s.onload = res; s.onerror = () => { scriptP = null; rej(new Error('script')); }; document.head.appendChild(s);
  }));
  async function tess(lang, logger) {
    const w = await Tesseract.createWorker(lang, 1, { workerPath: `${CDN}/tesseract.js@${TV}/dist/worker.min.js`, corePath: `${CDN}/tesseract.js-core@${TV}`,
      langPath: `${CDN}/@tesseract.js-data/${lang}/4.0.0_best_int`, logger });
    PHONE.set('read:' + lang); return w;
  }
  // one reader, for one language at a time. open('spa') gives Tesseract's own worker, ready to recognize()
  function openWords() {
    const R = { worker: null, lang: null, loading: null, want: null, prog: 0, err: '', ready: false };
    R.open = async lang => {
      if (R.worker && R.lang === lang) return R.worker;
      if (R.loading && R.want === lang) return R.loading;
      R.want = lang; R.ready = false; R.prog = 0; R.err = '';
      const p = (async () => {
        await loadTess();
        if (R.worker) { const old = R.worker; R.worker = null; old.terminate().catch(() => {}); }
        const w = await tess(lang, m => { if (m && /load|init/i.test(m.status || '') && R.want === lang) R.prog = m.progress || 0; });
        await w.setParameters({ tessedit_pageseg_mode: '3' });
        if (R.want !== lang) { w.terminate().catch(() => {}); throw new Error('changed'); }
        R.worker = w; R.lang = lang; R.ready = true; return w;
      })();
      R.loading = p;
      try { return await p; }
      catch (e) { if (R.want === lang && e.message !== 'changed') R.err = why(); throw e; }
      finally { if (R.loading === p) R.loading = null; }
    };
    R.shutdown = () => { const w = R.worker; R.worker = null; R.lang = R.want = null; R.ready = false; if (w) w.terminate().catch(() => {}); };
    return R;
  }

  /* ---------- hearing ---------- */
  // line(id, text, final): a line of talk, sent again as it grows. level(v): how loud it is, 0..1
  function openEars({ line = () => {}, level = () => {} } = {}) {
    const E = { w: null, state: 'off', prog: -1, mb: 0, got: 0, ready: null, last: 0, flushed: null, ms: 0, sess: 0 };
    const MIC = E.mic = { stream: null, src: null, node: null, sp: null, mod: null };
    const done = () => { const f = E.flushed; E.flushed = null; if (f) f(); };
    // load the ears, downloading them first if they aren't here. Talk heard meanwhile is kept and written down once they're ready.
    // mb and got only count a real download: reading them off the phone isn't one
    E.start = () => {
      if (E.ready) return E.ready;
      E.state = 'loading'; E.prog = -1; E.mb = E.got = 0; E.last = performance.now();
      const sess = ++E.sess;                 // each worker numbers its lines from 1, so lines are kept apart by worker
      const p = new Promise((res, rej) => {
        let w; try { w = new Worker('recap-worker.js', { type: 'module' }); } catch (e) { rej(e); return; }
        E.w = w;
        const iv = setInterval(() => { if (E.state === 'loading' && performance.now() - E.last > 120000) fail(new Error('the ears download stopped')); }, 2000);
        const fail = e => { clearInterval(iv); if (E.w === w) { try { w.terminate(); } catch {} E.w = null; E.ready = null; E.state = 'fail'; } done(); rej(e); };
        w.onerror = e => { if (e && e.preventDefault) e.preventDefault(); fail(new Error((e && e.message) || 'ears worker error')); };
        w.onmessage = ({ data: m }) => {
          if (E.w !== w || !m) return;
          if (m.type === 'progress') E.last = performance.now();
          else if (m.type === 'ready') { clearInterval(iv); E.state = 'ready'; E.ms = m.ms || 0; res(); }
          else if (m.type === 'fail') fail(new Error(m.error));
          else if (m.type === 'level') level(m.v);
          else if (m.type === 'line') line(sess + ':' + m.id, m.text, m.final);
          else if (m.type === 'flushed') done();
        };
        w.postMessage({ type: 'soon' });
        here('speech', f => { if (E.w !== w) return; E.last = performance.now(); E.prog = Math.round(f*100); E.mb = EARS_MB; E.got = Math.round(f*EARS_MB); })
          .then(() => { if (E.w !== w) return; E.last = performance.now(); E.mb = E.got = 0; w.postMessage({ type: 'init', tfUrl: TF_URL, model: MODELS.speech }); }, fail);
      });
      E.ready = p; p.catch(e => console.warn('ears', e));
      return p;
    };
    E.off = () => { const w = E.w; E.w = null; E.ready = null; E.state = 'off'; if (w) try { w.terminate(); } catch {} done(); };
    // finish what's being said and wait until it's all written down (at most 25 s)
    E.flush = () => new Promise(res => { if (!E.w) return res(); const prev = E.flushed; E.flushed = () => { if (prev) prev(); res(); }; E.w.postMessage({ type: 'flush' }); setTimeout(done, 25000); });
    E.pause = on => { if (E.w) E.w.postMessage({ type: 'pause', on }); };
    E.micOn = async () => {
      const c = audio(); if (!c) throw Object.assign(new Error('no audio'), { name: 'NoAudio' });
      MIC.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      MIC.src = c.createMediaStreamSource(MIC.stream);
      try {
        if (!c.audioWorklet || typeof AudioWorkletNode === 'undefined') throw new Error('no AudioWorklet');
        MIC.mod = MIC.mod || c.audioWorklet.addModule('recap-worklet.js');
        await MIC.mod;
        const node = new AudioWorkletNode(c, 'ov-recap-mic', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
        const ch = new MessageChannel();
        node.port.postMessage({ port: ch.port1 }, [ch.port1]);       // the pieces go straight to the ears, never through this page
        E.w.postMessage({ type: 'mic', port: ch.port2 }, [ch.port2]);
        MIC.src.connect(node); node.connect(c.destination);          // it only sends silence out; being connected keeps it running
        MIC.node = node;
      } catch (e) {
        MIC.mod = null; console.warn('ears: no AudioWorklet, listening the older way', e);
        const sp = c.createScriptProcessor(4096, 1, 1), step = c.sampleRate/16000;
        let buf = new Float32Array(1600), n = 0, acc = 0, an = 0, t = 0;
        sp.onaudioprocess = ev => { const x = ev.inputBuffer.getChannelData(0);
          for (let i = 0; i < x.length; i++) { acc += x[i]; an++; t++;
            if (t >= step) { t -= step; buf[n++] = acc/an; acc = 0; an = 0; if (n === 1600) { if (E.w) E.w.postMessage({ type: 'chunk', x: buf }, [buf.buffer]); buf = new Float32Array(1600); n = 0; } } } };
        MIC.src.connect(sp); sp.connect(c.destination); MIC.sp = sp;
      }
    };
    E.micOff = () => {
      for (const n of [MIC.src, MIC.node, MIC.sp]) if (n) try { n.disconnect(); } catch {}
      if (MIC.sp) MIC.sp.onaudioprocess = null;
      if (MIC.stream) MIC.stream.getTracks().forEach(t => { try { t.stop(); } catch {} });
      MIC.stream = MIC.src = MIC.node = MIC.sp = null;
      if (E.w) E.w.postMessage({ type: 'stop' });
    };
    return E;
  }

  /* ---------- asking once ---------- */
  // one of each, woken when asked and put to sleep after a minute; questions wait their turn
  const ONE = {};
  function once(id, make, fn) {
    const o = ONE[id] = ONE[id] || { x: null, q: Promise.resolve(), n: 0, t: 0 }; o.n++; clearTimeout(o.t);
    const p = o.q.then(async () => { o.x = o.x || make(); return fn(o.x); }); o.q = p.catch(() => {});
    return p.finally(() => { if (!--o.n) o.t = setTimeout(() => { if (o.x) o.x.shutdown(); o.x = null; }, 60000); });
  }
  const need = (ok, what) => { if (!ok) throw new Error('could not start the ' + what); };
  // names: things to look for, one name each
  async function find(pic, names) {
    names = [].concat(names).map(n => String(n).toLowerCase().trim()).filter(Boolean); if (!names.length) return [];
    const quick = names.filter(n => KNOWN.has(n)), deep = names.filter(n => !KNOWN.has(n)), side = Math.max(pic.width, pic.height) || 1;
    const shot = m => { const k = Math.min(1, m/side); return createImageBitmap(pic, { resizeWidth: Math.round(pic.width*k), resizeHeight: Math.round(pic.height*k), resizeQuality: 'medium' }); };
    const look = (kind, list, m) => once('things', openThings, async F => { await F.engine(kind); need(F.ready[kind], 'finder'); return F.detect(kind, await shot(m), list); });
    const all = [...quick.length ? await look('quick', quick, 640) : [], ...deep.length ? await look('deep', deep, 768) : []];
    return all.map(d => ({ name: d[5], box: d.slice(0, 4), score: d[4] })).sort((a, b) => b.score - a.score);
  }
  const faces = pic => once('faces', openFaces, async F => { await F.engine(); need(F.ready, 'face finder');
    let f = []; for (let i = 0; i < 3 && !f.length; i++) f = await F.detect(await createImageBitmap(pic));        // it's made for film: a single picture can take it a second look
    return f.map(p => ({ left: [p[0], p[1]], right: [p[2], p[3]], mouth: [p[4], p[5]] })); });
  const read = (pic, lang = 'en') => once('words', openWords, async R => {
    const w = await R.open(LANGS[lang] || lang), { data } = await w.recognize(pic, {}, { blocks: true, text: true }), W = pic.width, H = pic.height, lines = [];
    for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) if (l.text.trim()) lines.push({ text: l.text.trim(), box: [l.bbox.x0/W, l.bbox.y0/H, l.bbox.x1/W, l.bbox.y1/H], score: (l.confidence || 0)/100 });
    return { text: (data.text || '').trim(), lines };
  });
  async function listen(opt) {
    const E = openEars(opt); const p = E.start();
    try { await E.micOn(); } catch (e) { E.off(); throw e; }
    p.catch(() => E.micOff()); return { ready: p, pause: E.pause, flush: E.flush, off: () => { E.micOff(); E.off(); }, get state() { return E.state; } };
  }
  // Storage is about to remove one: let go of anything asleep here that uses it
  const letGo = id => { const o = ONE[id === 'names' ? 'things' : id]; if (o && o.x && !o.n) { clearTimeout(o.t); o.x.shutdown(); o.x = null; } };
  return { MODELS, LANGS, READ, KNOWN, PARTS, has, get, arriving, keep, found: got, lost, letGo, find, faces, read, listen, openThings, openFaces, openWords, openEars };
}
