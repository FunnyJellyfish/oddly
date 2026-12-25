// Temporary: runs the real page's own make() loop (write, check, write again) with a real model behind it. Removed before merging.
import http from 'http'; import fs from 'fs'; import path from 'path'; import puppeteer from 'puppeteer-core';
const [,, name, from = '0', to = '999', port = '8080'] = process.argv, ROOT = process.cwd(), ideas = JSON.parse(fs.readFileSync(ROOT + '/qwen-test/ideas.json')).slice(+from, +to);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/json' };
const s = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }); await new Promise(r => s.listen(8099, r));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu', '--disable-features=ServiceWorker'] }), pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
let ac = null, used = 0, inn = 0, ms = 0;
await pg.exposeFunction('__stopGen', () => { if (ac) ac.abort(); });
await pg.exposeFunction('__gen', async (messages, opt) => { ac = new AbortController(); const t0 = Date.now(); let out = '';
  try { const r = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, { method: 'POST', signal: ac.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...opt, messages, stream: true, cache_prompt: true, stream_options: { include_usage: true } }) });
    let buf = ''; for await (const c of r.body) { buf += Buffer.from(c).toString(); let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l.startsWith('data: {')) continue; const j = JSON.parse(l.slice(6)), d = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content; if (d) { out += d; used++; pg.evaluate(t => window.__onT && window.__onT(t), out).catch(() => {}); } } }
  } catch (e) { if (e.name !== 'AbortError') console.log('GENERR', e.message); }
  ms += Date.now() - t0; return out; });
await pg.goto('http://localhost:8099/vision/ovision.html', { waitUntil: 'domcontentloaded' }); await pg.waitForFunction('window.__ov', { timeout: 60000 });
await pg.evaluate(() => { __ov.CYO.write = async (m, o, onText) => { let last = ''; window.__onT = t => { if (t.length > last.length) { last = t; onText(t); } }; const r = await window.__gen(m, o); window.__onT = null; return r; }; });
for (const [n, idea] of ideas.entries()) {
  used = ms = 0; const r = await pg.evaluate(async idea => { const r = await __ov.CYO.make(idea, { quit: () => window.__stopGen() }); if (r.log) r.log = { zoom: r.log.zoom, taps: r.log.taps, react: r.log.react, first: (r.log.first || '').slice(0, 90), last: (r.log.last || '').slice(0, 90) }; return r; }, idea).catch(e => ({ ok: false, why: 'HARNESS ' + e.message, tries: [] }));
  console.log('RESULT ' + JSON.stringify({ n: n + +from, idea, ok: r.ok, why: r.why, kind: r.kind, name: r.name, used, ms, log: r.log, text: r.ok ? r.file : '', tries: (r.tries || []).map(t => ({ ok: t.ok, kind: t.kind, why: t.why, page: t.page })) }));
}
// and changes to an app that's already there
if (+from === 0) for (const [k, what] of [['timer', 'add a button for herbal tea, 6 minutes'], ['count', 'make it count glasses of juice'], ['random', 'add two more dinners and make the title Tonight'], ['quiz', 'add a question about sharks'], ['list', 'add a button that clears the list'], ['tap', 'make the game 30 seconds long'], ['calc', 'make it 10 slices in a pizza']]) {
  used = ms = 0; const r = await pg.evaluate(async (k, what) => { const K = __ov.KIT, h = K.EXAMPLES[k].html, a = __ov.UAPP.parse(K.toFile(h, { name: K.extract(h).name, idea: K.EXAMPLES[k].ask })); const r = await __ov.CYO.make(what, { from: { a, what }, quit: () => window.__stopGen() }); delete r.log; return r; }, k, what).catch(e => ({ ok: false, why: 'HARNESS ' + e.message, tries: [] }));
  console.log('RESULT ' + JSON.stringify({ n: 900, idea: 'CHANGE ' + k + ': ' + what, ok: r.ok, why: r.why, kind: r.kind, name: r.name, used, ms, text: r.ok ? r.file : '', tries: (r.tries || []).map(t => ({ ok: t.ok, kind: t.kind, why: t.why, page: t.page })) }));
}
await b.close(); s.close(); process.exit(0);
 
