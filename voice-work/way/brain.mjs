// Asks oVision's own brain, in Chrome with the same engine as on the phone, each question under each set of instructions
import http from 'node:http'; import fs from 'node:fs'; import puppeteer from 'puppeteer-core';
const P = JSON.parse(fs.readFileSync('voice-work/way/prompts.json')), only = JSON.parse(fs.readFileSync('voice-work/way/now.json')), Q = fs.readFileSync('voice-work/way/asks.txt', 'utf8').split('\n').filter(Boolean).map(l => { const i = l.indexOf('|'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; });
const s = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'credentialless' }); r.end('<body>'); }); await new Promise(r => s.listen(0, r));
const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'], protocolTimeout: 2400000 }), pg = await b.newPage(); pg.on('console', m => { const t = m.text(); if (/^(ASK|INFO)/.test(t)) console.log(t); }); await pg.goto(`http://localhost:${s.address().port}/`);
await pg.evaluate(async ([P, Q, only]) => {
  const WL = 'https://cdn.jsdelivr.net/npm/@wllama/wllama@4.0.0/esm', { Wllama } = await import(WL + '/index.js'), quiet = { debug() {}, log() {}, warn() {}, error() {} };
  const w = new Wllama({ default: WL + '/wasm/wllama.wasm' }, { suppressNativeLog: true, logger: quiet }); let t = performance.now();
  await w.loadModelFromUrl(only.model, { n_ctx: 4096, n_gpu_layers: 0, n_threads: self.crossOriginIsolated ? 4 : 1 }); console.log('INFO loaded in', Math.round(performance.now() - t), 'ms, isolated', self.crossOriginIsolated);
  for (const name of only.ways) { t = performance.now(); await w.createChatCompletion({ messages: P[name], max_tokens: 1, temperature: 0, cache_prompt: true }); console.log('INFO', name, 'read its instructions in', Math.round(performance.now() - t), 'ms');
    let ok = 0, of = 0, words = 0, bangs = 0, first = 0;
    for (const [q, want] of Q) for (let n = 0; n < (only.times || 1); n++) { let a = '', f = 0; const t0 = performance.now(); await w.createChatCompletion({ messages: [...P[name], { role: 'user', content: q }], max_tokens: 220, temperature: .7, cache_prompt: true, stream: true, onData: c => { const d = c?.choices?.[0]?.delta?.content; if (d) { a += d; if (!f && /[.!?…:]\s/.test(a)) f = performance.now() - t0; } } });
      f = f || performance.now() - t0; first += f; words += a.split(/\s+/).length; bangs += (a.match(/!/g) || []).length; let r = ''; if (want) { of++; const y = new RegExp(want, 'i').test(a); ok += y; r = y ? 'right' : 'WRONG'; } console.log(`ASK ${name} | ${q} | ${r} | ${Math.round(f)} ms | ${a.replace(/\s+/g, ' ')}`); }
    const N = Q.length*(only.times || 1); console.log(`INFO ${name}: right ${ok}/${of}, ${(words/N).toFixed(0)} words, ${bangs} exclamation marks, first sentence after ${Math.round(first/N)} ms`); }
}, [P, Q, only]); await b.close(); s.close();
