// Temporary: asks one model everything oVision's apps ask theirs, and prints the answers. Removed when the comparison is done.
import fs from 'fs';
const [,, name, seed, sets, jobs] = process.argv, P = sets.split(',').flatMap(s => JSON.parse(fs.readFileSync(`qwen-test/${s}.json`)).map(p => ({ ...p, set: s }))).filter(p => !jobs || jobs.split(',').includes(p.job));
for (const p of P) {
  const t0 = Date.now(), b = { ...p.o, messages: p.m, seed: +seed, stream: false, cache_prompt: true, chat_template_kwargs: { enable_thinking: false } };
  let r; try { r = await (await fetch('http://127.0.0.1:8080/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(); } catch (e) { r = { error: e.message }; }
  const c = r.choices && r.choices[0]; console.log('RESULT ' + JSON.stringify({ name, seed: +seed, set: p.set, job: p.job, i: p.i, ms: Date.now() - t0, out: c ? c.message.content : null, err: c ? undefined : JSON.stringify(r).slice(0, 200), t: r.timings && { pn: r.timings.prompt_n, pms: Math.round(r.timings.prompt_ms), n: r.timings.predicted_n, ms: Math.round(r.timings.predicted_ms) } }));
}
