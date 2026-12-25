// Temporary: asks a small open model for tiny made-up apps and saves what it writes. Removed before merging.
import fs from 'fs'; import * as K from './kit.js';
const [,, name, shots = '1', port = '8080'] = process.argv, ideas = JSON.parse(fs.readFileSync(new URL('./ideas.json', import.meta.url)));
fs.mkdirSync('out', { recursive: true }); const res = [];
for (const [n, idea] of ideas.entries()) for (const seed of [1, 2]) {
  const t0 = Date.now();
  try {
    const r = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: K.messages(idea, { shots: +shots }), grammar: K.GRAMMAR, temperature: seed === 1 ? .2 : .6, top_p: .95, seed, max_tokens: 1100, cache_prompt: true, chat_template_kwargs: { enable_thinking: false } }) });
    const j = await r.json(); if (!j.choices) throw new Error(JSON.stringify(j).slice(0, 300));
    const c = j.choices[0]; res.push({ n, idea, seed, kind: K.kindOf(idea), text: c.message.content, end: c.finish_reason, inTok: j.usage.prompt_tokens, outTok: j.usage.completion_tokens, ms: Date.now() - t0 });
    console.log(name, n, seed, c.finish_reason, j.usage.prompt_tokens, j.usage.completion_tokens, Date.now() - t0 + 'ms');
  } catch (e) { console.log('ERR', n, e.message); res.push({ n, idea, seed, err: e.message }); }
  fs.writeFileSync(`out/${name}-s${shots}.json`, JSON.stringify(res));
}
