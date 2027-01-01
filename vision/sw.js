/* oVision UnPro offline worker.
   The app itself: fetched fresh when you're online (so updates arrive), served from storage when you're not.
   Hand tracking, fonts and everything else: kept after the first download and served from storage after that. */
const VERSION = 'ovision-4.8.2';
const KEEP = 'ovmodels';                // the new-user download's small AI models (hands, faces, objects): never cleared by an update
const SHELL = ['./ovision.html', './war.html', './APP_MAKER_GUIDE.txt', './app/', './cannon-es.js', './balloons-assets.js', './cube-worker.js', './hand-worker.js', './lap-look.js', './tap.js', './tap.js?v=4.8.2', './track-worker.js', './usbcam-worker.js?v=4.8.2', './jpeg-check.js', './motion.js', './picture.js?v=4.8.2', './calibrate.js?v=4.8.2', './create.js?v=4.8.2', './create-kit.js?v=4.8.2', './mac.js?v=4.8.2', './ocall.js?v=4.8.2', './air.js?v=4.8.2', './brains.js?v=4.8.2', './senses.js?v=4.8.2', './osiri-voice.js?v=4.8.2', './osiri-way.js?v=4.8.2', './osiri-voice-worker.js', './osiri-speaker.js', './voca/tiny-voca.js', './voca/text.js', './voca/dizione/align.js', './voca/dizione/convert.js', './voca/dizione/engine.js', './voca/dizione/g2p.js', './voca/dizione/homographs.js', './voca/dizione/lexicon.js', './voca/dizione/morphology.js', './voca/dizione/normalize.js', './voca/dizione/pyre.js', './voca/dizione/sentence.js', './voca/dizione/symbols.js', './voca/dizione/tables.js', './storage.js?v=4.8.2', './cards.js?v=4.8.2', './floor.js?v=4.8.2', './story.js?v=4.8.2', './story-stage.js?v=4.8.2', './story-cast.js?v=4.8.2', './story-quarter.js?v=4.8.2', './story-kit.js?v=4.8.2', './story-west.js?v=4.8.2', './story-name.js?v=4.8.2', './story-number.js?v=4.8.2', './story-robot.js?v=4.8.2', './story-dinner.js?v=4.8.2', './story-fab.js?v=4.8.2', './story-road.js?v=4.8.2', './story-katana.js?v=4.8.2', './story-fountain.js?v=4.8.2', './story-pool.js?v=4.8.2', './story-tag.js?v=4.8.2', './story-park.js?v=4.8.2', './story-store.js?v=4.8.2', './story-tv.js?v=4.8.2', './story-lift.js?v=4.8.2', './story-fab-film.jpg', './tag-worker.js', './tags.wasm', './mac-worker.js', './face-worker.js', './find-worker.js', './llm-worker.js', './recap-worker.js', './recap-worklet.js', './masks/stephen-stubborn.webp', './masks/stephen-stupid.webp', './masks/vincenzo.webp', './masks/practice.jpg', './alva_ar.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const HEAVY = [
  `${MP}/vision_bundle.mjs`,
  `${MP}/wasm/vision_wasm_internal.js`,
  `${MP}/wasm/vision_wasm_internal.wasm`,
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,650&family=JetBrains+Mono:wght@500&family=Space+Grotesk:wght@400;500;600&family=Press+Start+2P&display=swap',
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await c.addAll(SHELL);
    // the big hand-tracking files: best effort, one at a time, so one failure doesn't stop the rest
    for (const url of HEAVY) {
      // an older version, or the new-user download, may have it already: a new version is no reason to fetch it again
      try { if (!(await c.match(url))) { const r = await caches.match(url, { ignoreVary: true }) || await fetch(url, { mode: 'cors' }); if (r.ok) await c.put(url, r); } } catch (err) {}
    }
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    // small AI models an app fetched by itself went into the old version's copy: move them somewhere that lasts
    try { const keep = await caches.open(KEEP);
      for (const k of await caches.keys()) if (k.startsWith('ovision-') && k !== VERSION) { const old = await caches.open(k);
        for (const q of await old.keys()) if (/\/mediapipe-models\//.test(q.url) && !(await keep.match(q.url, { ignoreVary: true }))) { const r = await old.match(q); if (r && r.ok) await keep.put(q.url, r); } } } catch (err) {}
    // only clear oVision UnPro's own old copies; the AI models (ovmodels, the model loaders' own stores) stay
    for (const k of await caches.keys()) if (k.startsWith('ovision-') && k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
  // the helper apps are downloads, not part of the page
  if (url.pathname.endsWith('.apk')) return;
  // films are streamed, never kept
  if (url.pathname.endsWith('.mp4')) return;
  // the smart brain's model files are large and already saved by the model loader itself
  if (/(^|\.)huggingface\.co$|(^|\.)hf\.co$|raw\.githubusercontent\.com$/.test(url.hostname)) return;
  // Oddly ID talks to the Oddly Cloud live; never answer it from storage
  if (/(^|\.)supabase\.(co|in)$/.test(url.hostname)) return;
  // the Oddly ID script: fresh when online, the saved copy when not
  if (url.origin === location.origin && url.pathname === '/oddly-account.js') {
    e.respondWith((async () => {
      const c = await caches.open(VERSION);
      try { const r = await fetch(req, { cache: 'no-cache' }); if (r.ok) c.put(req, r.clone()); return r; }
      catch { return (await c.match(req, { ignoreSearch: true })) || new Response('', { status: 504 }); }
    })());
    return;
  }
  const isApp = req.mode === 'navigate' || (url.origin === location.origin && url.pathname.endsWith('.html'));
  if (isApp) {
    // each page is saved under its own name (war.html used to overwrite the saved ovision.html)
    // a folder page like /vision/app/ is saved as './app/', never as the main app
    const scope = new URL(self.registration.scope).pathname, rel = url.pathname.startsWith(scope) ? url.pathname.slice(scope.length) : url.pathname.split('/').pop();
    const key = './' + (rel || 'ovision.html');
    e.respondWith((async () => {
      const c = await caches.open(VERSION);
      try {
        const r = await fetch(req, { cache: 'no-cache' });
        if (r.ok) c.put(key, r.clone());
        return r;
      } catch {
        return (await c.match(key)) || (req.mode === 'navigate' && await c.match('./ovision.html')) || new Response('oVision UnPro is offline and not saved yet. Open it once with internet first.', { status: 503, headers: { 'Content-Type': 'text/plain' } });
      }
    })());
    return;
  }
  // oVision's own code: fresh when online, so a new page never runs with old parts; the saved copy when offline or when the network hangs
  if (url.origin === location.origin && /\.js$/.test(url.pathname) && url.pathname.startsWith(new URL(self.registration.scope).pathname)) {
    e.respondWith((async () => {
      const c = await caches.open(VERSION), saved = async () => await c.match(req, { ignoreVary: true }) || await c.match(req, { ignoreVary: true, ignoreSearch: true });
      const net = fetch(req, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(req, r.clone()).catch(() => {}); return r; });
      const slow = new Promise(r => setTimeout(r, 4000)).then(saved).then(r => r || net);
      try { const r = await Promise.race([net, slow]); return r.ok ? r : await saved() || r; } catch { return await saved() || new Response('', { status: 504 }); }
    })());
    return;
  }
  // oStory's recorded voices and oSiri's own voice: a few MB, kept across updates. A new recording has a new ?r=, and then the old one goes
  if (url.origin === location.origin && url.pathname.endsWith('.voices')) {
    e.respondWith((async () => {
      const keep = await caches.open(KEEP), kept = await keep.match(req.url, { ignoreVary: true }); if (kept) return kept;
      try {
        const r = await fetch(req);
        if (r.ok) { const copy = r.clone(); e.waitUntil((async () => { await keep.put(req.url, copy); for (const q of await keep.keys()) if (q.url !== req.url && new URL(q.url).pathname === url.pathname) await keep.delete(q); })().catch(() => {})); }
        return r;
      } catch (err) { return new Response('', { status: 504 }); }
    })());
    return;
  }
  // everything else: storage first, then network (and keep a copy)
  e.respondWith((async () => {
    // the small AI models saved by the new-user download, kept across updates
    const keep = await caches.open(KEEP), kept = await keep.match(req.url, { ignoreVary: true });
    if (kept) return kept;
    const c = await caches.open(VERSION);
    const hit = await c.match(req, { ignoreVary: true }) || await c.match(req.url, { ignoreVary: true });
    if (hit) return hit;
    try {
      const r = await fetch(req);
      if (r && (r.ok || r.type === 'opaque') && !url.pathname.endsWith('.mp4')) c.put(req, r.clone()).catch(() => {});
      return r;
    } catch (err) {
      return new Response('', { status: 504 });
    }
  })());
});
