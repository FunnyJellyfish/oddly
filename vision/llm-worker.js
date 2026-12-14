/* oVision UnPro brain worker (oSiri and oPet).
   Runs the on-phone language model (WebLLM, Apache-2.0) off the main thread, so the headset view
   keeps drawing while the model loads from the phone and while it writes an answer.
   The page asks for one piece of the answer at a time ("next"), so it decides how fast the model
   may use the graphics chip and the headset gets a frame drawn between pieces.
   In:  { id, type: 'load', lib, base }                  -> 'prog' { p } ..., then 'ok' { model }
        { id, type: 'gen', messages, opts }              -> 'ok' { sid }
        { id, type: 'next', sid }                        -> 'ok' { done, d, finish }
        { id, type: 'end', sid }                         -> 'ok'
        { type: 'stop' }                                 (stops the answer being written, no reply)
        { id, type: 'unload' }                           -> 'ok'
   Out: { type: 'hello', gpu } once at start; { id, type: 'err', error } when something fails. */

let lib = null, engine = null, model = null, seq = 0;
const gens = new Map();
const reply = (id, type, extra) => postMessage({ id, type, ...extra });
const need = () => { if (!engine || !model) throw new Error('not loaded'); return engine; };

async function load(m) {
  if (!navigator.gpu) throw new Error('nogpu');
  const adapter = await navigator.gpu.requestAdapter(); if (!adapter) throw new Error('nogpu');
  const id = `${m.base}-${adapter.features.has('shader-f16') ? 'q4f16_1' : 'q4f32_1'}-MLC`;
  lib = lib || await import(m.lib);
  const cb = p => reply(m.id, 'prog', { p: (p && p.progress) || 0 });
  for (const g of gens.values()) try { await g.return(); } catch {}
  gens.clear();
  if (engine) { model = null; engine.setInitProgressCallback(cb); await engine.reload(id); }
  else engine = await lib.CreateMLCEngine(id, { initProgressCallback: cb });
  model = id;
  return { model: id };
}

self.onmessage = async ev => {
  const m = ev.data || {};
  try {
    switch (m.type) {
      case 'load': return reply(m.id, 'ok', await load(m));
      case 'gen': {
        const it = await need().chat.completions.create({ ...(m.opts || {}), messages: m.messages, stream: true });
        const sid = ++seq; gens.set(sid, it[Symbol.asyncIterator] ? it[Symbol.asyncIterator]() : it);
        return reply(m.id, 'ok', { sid });
      }
      case 'next': {
        const g = gens.get(m.sid); if (!g) return reply(m.id, 'ok', { done: true, d: '' });
        let r;
        try { r = await g.next(); } catch (e) { gens.delete(m.sid); throw e; }
        if (r.done) { gens.delete(m.sid); return reply(m.id, 'ok', { done: true, d: '' }); }
        const c = r.value && r.value.choices && r.value.choices[0];
        return reply(m.id, 'ok', { done: false, d: (c && c.delta && c.delta.content) || '', finish: (c && c.finish_reason) || null });
      }
      case 'end': {
        const g = gens.get(m.sid); gens.delete(m.sid);
        if (g) try { await g.return(); } catch {}
        return reply(m.id, 'ok');
      }
      case 'stop': try { engine && engine.interruptGenerate(); } catch {} return;
      case 'unload': {
        gens.clear(); try { engine && await engine.unload(); } catch {} engine = null; model = null;
        return reply(m.id, 'ok');
      }
    }
  } catch (e) {
    reply(m.id, 'err', { error: String((e && (e.message || e)) || 'error') });
  }
};

postMessage({ type: 'hello', gpu: !!(self.navigator && navigator.gpu) });
