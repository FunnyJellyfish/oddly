// Temporary: the phone's own path. Real page, real wllama, real download, one processor thread. Removed before merging.
import http from 'http'; import fs from 'fs'; import path from 'path'; import puppeteer from 'puppeteer-core';
const ROOT = process.cwd(), T = { '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/json' };
const s = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }); await new Promise(r => s.listen(8099, r));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, protocolTimeout: 1.8e6, args: ['--no-sandbox', '--disable-gpu', '--disable-features=ServiceWorker'] }), pg = await b.newPage();
pg.on('console', m => { const t = m.text(); if (/brain|wllama|create|memory/i.test(t)) console.log('PAGE', t.slice(0, 300)); }); pg.on('pageerror', e => console.log('PAGEERR', e.message));
await pg.goto('http://localhost:8099/vision/ovision.html', { waitUntil: 'domcontentloaded' }); await pg.waitForFunction('window.__ov', { timeout: 60000 });
const t0 = Date.now(), say = (...a) => console.log(((Date.now() - t0)/1000).toFixed(0) + 's', ...a);
say('isolated', await pg.evaluate(() => crossOriginIsolated));
await pg.evaluate(() => { __ov.openWin('create'); return __ov.LLM.fetchOnly('maker', () => {}); }); say('downloaded', await pg.evaluate(() => __ov.LLM.has('maker')));
for (const idea of process.argv.slice(2)) { const t1 = Date.now(); await pg.evaluate(i => { __ov.CYO.G.idea = i; __ov.CYO.act('go'); }, idea); let seen = 0, first = 0;
  for (;;) { await new Promise(r => setTimeout(r, 2000)); const g = await pg.evaluate(() => ({ st: __ov.CYO.G.st, stage: __ov.CYO.G.stage, n: __ov.CYO.G.n, len: __ov.CYO.G.text.length })); if (g.len && !first) first = Date.now(); if (Date.now() - seen > 20000) { seen = Date.now(); say(JSON.stringify(g)); } if (g.st !== 'work') { say(idea, '->', g.st, 'first letter after', ((first - t1)/1000).toFixed(0) + 's', 'total', ((Date.now() - t1)/1000).toFixed(0) + 's', g.len, 'letters', await pg.evaluate(() => (__ov.CYO.G.app || {}).name + ' | ' + __ov.CYO.G.why + ' | heap ' + (performance.memory ? Math.round(performance.memory.usedJSHeapSize/1e6) : '?'))); break; } if (Date.now() - t1 > 1.2e6) { say('gave up'); break; } } }
await b.close(); s.close(); process.exit(0);
