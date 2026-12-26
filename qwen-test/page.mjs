// Temporary: the real oVision page with the real brains, one processor thread, as on a phone. Removed when the test is done.
import http from 'http'; import fs from 'fs'; import path from 'path'; import puppeteer from 'puppeteer-core';
const ROOT = process.cwd(), T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webmanifest': 'application/json', '.jpg': 'image/jpeg', '.webp': 'image/webp' }, part = process.argv[2];
const s = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }); await new Promise(r => s.listen(8099, r));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, protocolTimeout: 1.5e6, args: ['--no-sandbox', '--disable-gpu', '--disable-features=ServiceWorker', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', ...(fs.existsSync('/tmp/talk.wav') ? ['--use-file-for-fake-audio-capture=/tmp/talk.wav%noloop'] : [])] });
const t0 = Date.now(), say = (...a) => console.log('OUT ' + ((Date.now() - t0)/1000).toFixed(0) + 's', ...a.map(x => typeof x === 'string' ? x : JSON.stringify(x))); let pg;
async function open() { if (pg) await pg.close(); pg = await b.newPage(); pg.on('console', m => { const t = m.text(); if (/brain|storage|ears|finder|reader|memory|senses/i.test(t) && !/Failed to load/.test(t)) say('PAGE', t.slice(0, 260)); }); pg.on('pageerror', e => say('PAGEERR', e.message));
  await pg.goto('http://localhost:8099/vision/ovision.html', { waitUntil: 'domcontentloaded' }); await pg.waitForFunction('window.__ov', { timeout: 60000 }); }
await open(); await pg.evaluate(() => { localStorage.setItem('ov-users', JSON.stringify({ users: [{ id: 'u0', name: 'Pat', emoji: '🙂', made: 1 }], cur: 'u0', wipe: [] })); }); await open();
const scan = () => pg.evaluate(async () => { const L = await __ov.BRAINS.look(); return { total: L.total, sizes: L.sizes, files: L.files.map(f => (f.box || f.at) + ' ' + f.key.split('/').slice(-3).join('/') + ' ' + f.size), has: __ov.BRAINS.ITEMS.filter(i => i.has()).map(i => i.id) }; });
const ask = q => pg.evaluate(async q => { const S = __ov.SIRI, L = __ov.LLM; S.G.speak = false; const t = performance.now(); let first = 0; const iv = setInterval(() => { if (!first && S.G.live) first = performance.now() - t; }, 50); await S.ask(q); while (S.G.live != null || S.G.st === 'think' || L.busy || S.G.msgs[S.G.msgs.length - 1].role === 'user' || /one moment|still loading/.test(S.G.msgs[S.G.msgs.length - 1].content)) await new Promise(r => setTimeout(r, 100)); clearInterval(iv); return { q, first: Math.round(first), all: Math.round(performance.now() - t), a: S.G.msgs[S.G.msgs.length - 1].content.slice(0, 220) }; }, q);
if (part === 'think') {
  say('isolated', await pg.evaluate(() => crossOriginIsolated));
  const n = await pg.evaluate(async () => { const n = [0, 0]; await Promise.all([__ov.LLM.fetchOnly('maker', () => n[0]++), __ov.LLM.fetchOnly('pilot', () => n[1]++)]); return n; }); say('two apps asked at once, progress calls', n); say('files', await scan());
  say('first question ever', await ask('What is the capital of Australia?')); say('second', await ask('Why is the sky blue?')); say('third', await ask('How many legs does a spider have?'));
  say('kept', (await scan()).files.filter(f => /ovmind/.test(f)));
  const pilot = q => pg.evaluate(async q => { const P = __ov.PILOT; const t = performance.now(); P.go(q); await new Promise(r => setTimeout(r, 500)); while (P.busy()) await new Promise(r => setTimeout(r, 100)); return { q, ms: Math.round(performance.now() - t), steps: P.G.steps.map(s => s.t + ':' + s.s), a: P.G.answer }; }, q);
  await pg.evaluate(() => document.querySelector('#goHand').click()); await new Promise(r => setTimeout(r, 2500));
  say('parachute 1', await pilot('I can not find my wallet anywhere')); say('parachute 2', await pilot('write a haiku about snow'));
  const recap = () => pg.evaluate(async () => { const t = performance.now(), r = await __ov.TRC._t.writeTodos('Your library books are overdue.\nOh no. I will return them after school.\nAnd please empty the dishwasher when you get home.'); return { ms: Math.round(performance.now() - t), r }; });
  say('recap 1', await recap()); say('recap 2', await recap());
  say('oSiri after the others', await ask('What is 12 times 7?'));
  await open(); say('--- opened again'); say('first question after a restart', await ask('Who wrote Romeo and Juliet?')); say('second', await ask('What do bees make?')); say('recap after a restart', await recap());
  say('stop works', await pg.evaluate(async () => { const S = __ov.SIRI; S.ask('Tell me a very long story about a whale'); while (!S.G.live) await new Promise(r => setTimeout(r, 100)); const t = performance.now(); S.act ? __ov.LLM.stop() : 0; while (__ov.LLM.writer) await new Promise(r => setTimeout(r, 20)); return Math.round(performance.now() - t); }));
  say('make an app', await pg.evaluate(async () => { const t = performance.now(), r = await __ov.CYO.make('a counter for glasses of water'); return { ok: r.ok, why: r.why, name: r.name, tries: (r.tries || []).length, ms: Math.round(performance.now() - t) }; }));
  say('removing while it thinks', await pg.evaluate(() => { __ov.SIRI.ask('Tell me a story'); return new Promise(r => setTimeout(() => r(__ov.BRAINS.inUse(__ov.BRAINS.ITEMS[0])), 1500)); }));
  await pg.evaluate(async () => { __ov.LLM.stop(); while (__ov.LLM.writer) await new Promise(r => setTimeout(r, 50)); });
  say('removed, bytes', await pg.evaluate(() => __ov.BRAINS.remove(__ov.BRAINS.ITEMS[0]))); say('after', await scan()); say('oSiri without it', await pg.evaluate(async () => { await __ov.SIRI.ask('What is gravity?'); return __ov.SIRI.G.msgs.slice(-1)[0].content; }));
} else {
  const items = part === 'setup' ? null : 1;
  const r = await pg.evaluate(async () => { const B = __ov.BRAINS, out = {}; for (const it of B.need().filter(i => i.id !== 'main')) { const t = performance.now(); let p = 0; try { await B.fetch(it, f => { p = f; }); out[it.id] = 'ok ' + Math.round(performance.now() - t) + 'ms p=' + p; } catch (e) { out[it.id] = 'FAIL ' + e.message; } } return out; }); say('downloads', r); say('files', await scan());
  const pic = `(async () => { const i = new Image(); i.src = 'masks/practice.jpg'; await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); return c; })()`;
  const words = `(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 260; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 900, 260); x.fillStyle = '#111'; x.font = '64px sans-serif'; x.fillText('SALIDA DE EMERGENCIA', 40, 100); x.fillText('Abierto hoy', 40, 200); return c; })()`;
  const go = (n, js) => pg.evaluate(async js => { const t = performance.now(); try { const r = await eval(js); return { ms: Math.round(performance.now() - t), r }; } catch (e) { return { err: String(e.message || e) }; } }, js).then(r => say(n, r));
  await go('find a person and a tie, by the quick finder', `(async () => __ov.SENSES.find(await ${pic}, ['person', 'tie']))()`);
  await go('find by name', `(async () => __ov.SENSES.find(await ${pic}, ['a face', 'a shirt', 'keys']))()`);
  await go('faces', `(async () => __ov.SENSES.faces(await ${pic}))()`);
  await go('read Spanish', `__ov.SENSES.read(${words}, 'es')`);
  await go('listen', `(async () => { const got = {}; const l = await __ov.SENSES.listen({ line: (id, t, f) => { got[id] = t + (f ? ' .' : ' …'); } }); await l.ready; await new Promise(r => setTimeout(r, 14000)); await l.flush(); l.off(); return got; })()`);
  for (const id of ['things', 'faces', 'names', 'speech', 'words']) say('remove ' + id, await pg.evaluate(async id => { const it = __ov.BRAINS.ITEMS.find(i => i.id === id); return [__ov.BRAINS.inUse(it), await __ov.BRAINS.remove(it), it.has()]; }, id)); say('after', await scan());
}
await b.close(); s.close(); process.exit(0);
