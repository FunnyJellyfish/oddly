/* =====================================================================
   BRAINS, THE FILES — finds, measures and deletes the AI models saved on this phone.

   Each tool that runs a model keeps its files in a place of its own, so this looks in all of them:
     wllama            (the processor brain)      the browser's private file folder "cache": <hash>_<file name>.gguf
     WebLLM            (the graphics-chip brain)  Cache storage "webllm/model" and "webllm/config"
     Transformers.js   (speech, finding by name)  Cache storage "transformers-cache"
     MediaPipe         (hands, faces, things)     Cache storage "ovmodels", with a copy in the offline worker's own store
     Tesseract         (reading words)            the database "keyval-store": ./<language>.traineddata
     what a brain has already read (see LLM)      Cache storage "ovmind"

   It only ever touches files that match one of those patterns. Photos, videos, music, notes, apps, saves and settings
   live in other databases (ovision, otheater, omusic, ofiles) and in localStorage, which this file never opens.

   A brain says which files are its own with a "spec":
     { gguf: [file names], webllm: 'model name', hf: 'maker/model', urls: [addresses], tess: [languages], mind: true }
   ===================================================================== */
export function makeStore() {
  const BOXES = ['ovmodels', 'transformers-cache', 'webllm/model', 'webllm/config', 'webllm/wasm', 'ovmind'], TESS = /(?:^|\/)([a-z_]+)\.traineddata$/;
  const folder = async () => { try { return await (await navigator.storage.getDirectory()).getDirectoryHandle('cache'); } catch (e) { if (e && e.name === 'NotFoundError') return null; throw e; } };   // no folder yet isn't the same as one that couldn't be opened
  const ask = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  // Tesseract's little database, only if it's already there (opening one that isn't would make it)
  async function words() {
    if (!window.indexedDB || !indexedDB.databases) return null;
    if (!(await indexedDB.databases()).some(d => d.name === 'keyval-store')) return null;
    const db = await ask(indexedDB.open('keyval-store')); if (db.objectStoreNames.contains('keyval')) return db;
    db.close(); return null;
  }
  async function sizeOf(c, req) {
    const r = await c.match(req); if (!r) return 0;
    const n = +(r.headers.get('content-length') || 0); if (n > 0 && !r.headers.get('content-encoding')) return n;
    try { return (await r.blob()).size; } catch { return 0; }
  }

  // every model file on the phone: { at, box, key, size }. "ok" says which places could be read.
  // wllama writes a note beside a file once all of it is here, and another kind of note while it's still coming: "whole" is
  // true, false or (no note at all) undefined
  const memo = async (dir, name) => { try { return JSON.parse(await (await (await dir.getFileHandle(name)).getFile()).text()); } catch { return null; } };
  async function scan() {
    const out = [], ok = {};
    try {
      const dir = await folder(); ok.gguf = true;
      if (dir) for await (const [key, h] of dir.entries()) if (h.kind === 'file' && /^(?!__metadata__).*\.gguf$/.test(key)) { const size = (await h.getFile()).size, m = await memo(dir, '__metadata__' + key);
        out.push({ at: 'folder', key, size, whole: m ? m.originalSize === size : await memo(dir, '__metadata____partial__' + key) ? false : undefined }); }
    } catch (e) { ok.gguf = false; console.warn('storage: file folder', e); }
    try {
      if (window.caches) for (const box of await caches.keys()) {
        const own = BOXES.includes(box), app = /^ovision-/.test(box); if (!own && !app) continue;
        const c = await caches.open(box);
        for (const req of await c.keys()) if (own || /\/mediapipe-models\//.test(req.url)) out.push({ at: 'cache', box, key: req.url, size: await sizeOf(c, req) });
      }
      ok.cache = true;
    } catch (e) { ok.cache = false; console.warn('storage: caches', e); }
    try {
      const db = await words(); ok.tess = true;
      if (db) { try { const st = () => db.transaction('keyval').objectStore('keyval');
        for (const key of await ask(st().getAllKeys())) if (typeof key === 'string' && TESS.test(key)) { const v = await ask(st().get(key)); out.push({ at: 'words', key, size: v ? v.byteLength || v.size || v.length || 0 : 0 }); } } finally { db.close(); } }
    } catch (e) { ok.tess = false; console.warn('storage: word readers', e); }
    return { files: out, ok };
  }

  // is this file one of that brain's?
  function owns(f, s) {
    if (f.at === 'folder') return !!s.gguf && s.gguf.some(n => f.key.endsWith('_' + n));
    if (f.at === 'words') return !!s.tess && s.tess.includes((f.key.match(TESS) || [])[1]);
    if (f.box === 'ovmind') return !!s.mind;
    if (f.box.startsWith('webllm/')) return !!s.webllm && f.key.includes(`/${s.webllm}-q4f`);
    if (f.box === 'transformers-cache') return !!s.hf && f.key.includes(`/${s.hf}/`);
    return !!s.urls && s.urls.includes(f.key);
  }
  // is all of that brain here, among these files? true, false, or undefined when the files don't say
  function whole(files, s) {
    const l = files.filter(f => owns(f, s) && f.box !== 'ovmind');
    if (s.gguf) return l.some(f => f.whole) ? true : l.some(f => f.whole === undefined) ? undefined : false;
    if (s.webllm) return l.length ? undefined : false;
    if (s.tess) return s.tess.every(t => l.some(f => f.key.match(TESS)[1] === t));
    if (s.hf) return (s.parts || [/\.onnx$/]).every(p => l.some(f => p.test(f.key)));
    return !!s.urls && s.urls.every(u => l.some(f => f.key === u));
  }
  const total = l => l.reduce((n, f) => n + f.size, 0);

  // delete files from a scan (and wllama's little note about each). Gives back how many bytes that freed
  async function drop(files) {
    let freed = 0, dir = null, db = null; const nap = ms => new Promise(r => setTimeout(r, ms));
    try {
      for (const f of files) {
        if (f.at === 'folder') {
          dir = dir || await folder(); if (!dir) continue;
          for (let i = 0; ; i++) { try { await dir.removeEntry(f.key); break; } catch (e) { if (e.name === 'NotFoundError') break; if (i > 5) throw e; await nap(200); } }     // the brain may still be letting go of it
          for (const p of ['__metadata__', '__metadata____partial__']) try { await dir.removeEntry(p + f.key); } catch {}
        } else if (f.at === 'cache') await (await caches.open(f.box)).delete(f.key);
        else if (f.at === 'words') { db = db || await words(); if (db) { const t = db.transaction('keyval', 'readwrite'); t.objectStore('keyval').delete(f.key); await new Promise((res, rej) => { t.oncomplete = res; t.onerror = t.onabort = () => rej(t.error); }); } }
        freed += f.size;
      }
    } finally { if (db) db.close(); }
    return freed;
  }
  const bytes = n => n >= 1e9 ? (n/1e9).toFixed(n >= 1e10 ? 0 : 1) + ' GB' : n >= 1e6 ? Math.round(n/1e6) + ' MB' : n > 0 ? 'under 1 MB' : '0 MB';
  return { scan, owns, whole, drop, total, bytes };
}

/* One page at a time. oVision can be open twice (the installed app and a tab), and both would fetch the same file. The second
   one waits a little for the first to finish or close, then gives up for now. A page that's gone lets go by itself. */
export async function oneAtATime(id, fn, wait = 15000) {
  if (!navigator.locks) return fn();
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), wait); let mine = false;
  try { return await navigator.locks.request('ovision-get-' + id, { signal: ac.signal }, () => { mine = true; clearTimeout(t); return fn(); }); }
  catch (e) { clearTimeout(t); if (mine) throw e; throw Object.assign(new Error('another oVision page has it'), { name: 'Elsewhere' }); }
}
// why a download stopped, in one word (Storage says it in a sentence)
export const whyStopped = e => { const n = (e && e.name) || '', t = n + ' ' + ((e && e.message) || e);
  return /Quota|full/i.test(t) ? 'full' : /Elsewhere|NoModificationAllowed/.test(t) ? 'elsewhere' : navigator.onLine === false ? 'offline' : 'stopped'; };

/* What a brain has already read. Every app starts its questions with the same instructions, and a phone takes a while to
   read them. The first time, the brain's memory of just those instructions is saved here, and put back the next time it
   wakes up, so it only has to read your question. Nothing you said is ever in it: only the app's own fixed text. */
export function makeMind(version) {
  const BOX = 'ovmind', at = who => 'https://ovision.mind/' + who;
  const mark = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(version + '\n' + t)))].map(b => b.toString(16).padStart(2, '0')).join('');
  async function get(who, text) {
    if (!window.caches || !crypto.subtle) return null;
    const r = await (await caches.open(BOX)).match(at(who)); if (!r || r.headers.get('x-mark') !== await mark(text)) return null;
    return new Uint8Array(await r.arrayBuffer());
  }
  async function put(who, text, data) {
    if (!window.caches || !crypto.subtle) return;
    await (await caches.open(BOX)).put(at(who), new Response(data, { headers: { 'x-mark': await mark(text), 'content-length': String(data.byteLength) } }));
  }
  return { get, put };
}
