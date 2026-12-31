/* oSiri's voice, the worker: wakes the voice model and turns sentences into sound, so the headset's view never waits for it.
   The file is a few MB and stays on the phone (the offline worker keeps it across updates, like the stories' voices). */
let voice = null; const queue = []; let on = false;
async function fetchFile(url) {
  const keep = await caches.open('ovmodels').catch(() => null), kept = keep && await keep.match(url); if (kept) return kept.arrayBuffer();
  const r = await fetch(url); if (!r.ok || !r.body) throw new Error('HTTP ' + r.status); const n = +(r.headers.get('content-length') || 0), rd = r.body.getReader(), l = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; l.push(value); got += value.length; if (n) postMessage({ type: 'part', p: Math.min(1, got/n) }); }
  const b = new Uint8Array(got); let at = 0; for (const x of l) { b.set(x, at); at += x.length; }
  if (keep) { await keep.put(url, new Response(b, { headers: { 'content-length': String(got) } })).catch(() => {}); const path = new URL(url).pathname; for (const q of await keep.keys()) if (q.url !== url && new URL(q.url).pathname === path) await keep.delete(q); }      // an older recording of him goes
  return b.buffer;
}
async function wake(url) {
  const [{ makeSpeaker }, file] = await Promise.all([import('./osiri-speaker.js'), fetchFile(url)]);
  voice = await makeSpeaker(file); voice('Yes.'); postMessage({ type: 'ready' });                  // the first sentence is slow while the browser warms up: get that over with
}
async function work() {
  if (on) return; on = true;
  while (queue.length) { const { id, text } = queue.shift(); let sound = null, why = ''; try { sound = voice(text); } catch (e) { why = String(e && e.message || e); }
    postMessage({ type: 'sound', id, sound, rate: 24000, why }, sound ? [sound.buffer] : []); await new Promise(r => setTimeout(r)); }            // look at the post in between: someone may have said stop
  on = false;
}
onmessage = ({ data: m }) => {
  if (m.type === 'wake') wake(m.url).catch(e => postMessage({ type: 'failed', why: String(e && e.message || e) }));
  else if (m.type === 'say') { queue.push(m); work(); } else if (m.type === 'drop') queue.length = 0;
};
