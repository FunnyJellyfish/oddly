// Checks the app's camera and server code end to end, without a browser: node wire.mjs <sim out folder>
import { spawn } from 'child_process'; import net from 'net'; import crypto from 'crypto'; import fs from 'fs';
const O = process.argv[2]; let port = 48000 + Math.floor(Math.random()*900), bad = 0; const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (n, c, x = '') => { console.log((c ? 'ok   ' : 'FAIL ') + n + (x !== '' ? '  ' + x : '')); if (!c) bad++; };
function sim(env = {}) { const p = port++, c = spawn('java', ['-Djava.library.path=' + O, '-cp', O + '/c', 'com.oddlyinc.usbcam.Sim', 'https://oddly-inc.com', p], { env: { ...process.env, JAVA_TOOL_OPTIONS: '', SIM_FRAMES: O + '/720.bin', ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  let out = []; c.stdout.on('data', d => out.push(...d.toString().trim().split('\n'))); c.log = ''; c.stderr.on('data', d => c.log += d);
  c.say = async s => { out = []; c.stdin.write(s + '\n'); for (let i = 0; i < 100 && !out.length; i++) await sleep(30); return out[0] || ''; }; c.port = p; c.up = async () => { for (let i = 0; i < 200 && !out.some(x => x.startsWith('ready')); i++) await sleep(20); return c; }; return c.up(); }
function ws(p, path, { origin = 'https://oddly-inc.com', host, secret = '0123456789abcdef0123456789abcdef', upgrade = 'websocket' } = {}) {
  return new Promise(res => { const s = net.connect(p, '127.0.0.1'), o = { msgs: [], code: 0, status: '', s }; let buf = Buffer.alloc(0), hs = false;
    o.send = t => { const b = Buffer.from(t), m = crypto.randomBytes(4), f = Buffer.alloc(6 + b.length); f[0] = 0x81; f[1] = 0x80 | b.length; m.copy(f, 2); for (let i = 0; i < b.length; i++) f[6 + i] = b[i] ^ m[i & 3]; s.write(f); };
    s.on('error', () => {}); s.on('close', () => { o.closed = true; res(o); });
    s.on('data', d => { buf = Buffer.concat([buf, d]); if (!hs) { const i = buf.indexOf('\r\n\r\n'); if (i < 0) return; o.status = buf.subarray(0, i).toString().split('\r\n')[0]; hs = true; buf = buf.subarray(i + 4); if (o.status.includes('101')) { if (secret != null) o.send(secret); setTimeout(() => res(o), 60); } else res(o); }
      for (;;) { if (buf.length < 2) return; let n = buf[1] & 127, h = 2; if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); h = 4; } else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); h = 10; } if (buf.length < h + n) return;
        const op = buf[0] & 15, d2 = Buffer.from(buf.subarray(h, h + n)); buf = buf.subarray(h + n); if (op === 8) o.code = d2.readUInt16BE(0); else if (op < 3) { o.msgs.push(d2); o.on && o.on(d2, op); } } });
    s.write(`GET ${path} HTTP/1.1\r\nHost: ${host || '127.0.0.1:' + p}\r\nUpgrade: ${upgrade}\r\nConnection: Upgrade\r\n${origin ? `Origin: ${origin}\r\n` : ''}Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`); }); }
async function watch(c, ms, q = 'w=1280&h=720&fps=60', slow = 0) { const o = await ws(c.port, '/stream?cam=32e4%3A9201&' + q); let n = 0, ages = [], last = 0, jumps = 0, junk = 0, first = 0, t0 = Date.now();
  const take = (d, op) => { if (op !== 2) return; if (!first) first = Date.now() - t0; n++; ages.push(d.readUInt32LE(0)/1000); const s = d.readUInt32LE(4); if (s <= last) jumps++; last = s; if (d[8] !== 0xff || d[9] !== 0xd8 || d[d.length - 1] !== 0xd9 || d.indexOf(Buffer.from([0xff, 0xc4])) < 0) junk++; setTimeout(() => o.send('n'), slow); };
  o.on = take; for (const m of o.msgs) take(m, m[0] === 123 ? 1 : 2); await sleep(ms); ages.sort((a, b) => a - b); return { o, n, fps: Math.round(n*1000/(ms - first)), first, age: ages[ages.length >> 1], worst: ages.at(-1), junk, jumps, end: () => o.s.destroy() }; }
const T = {
  async locks() { const c = await sim(); let r;
    r = await ws(c.port, '/cameras', { origin: 'https://evil.example' }); ok('another website is refused', r.status.includes('403'), r.status);
    r = await ws(c.port, '/cameras', { origin: 'null' }); ok('a sandboxed frame is refused', r.status.includes('403'));
    r = await ws(c.port, '/cameras', { origin: '' }); ok('no origin is refused', r.status.includes('403'));
    r = await ws(c.port, '/cameras', { host: 'evil.example' }); ok('a rebound name is refused', r.status.includes('403'));
    r = await ws(c.port, '/cameras', { upgrade: 'no' }); ok('a plain page load is refused', r.status.includes('426'), r.status);
    r = await ws(c.port, '/stream?cam=32e4%3A9201', { secret: 'wrong' }); await sleep(100); ok('the wrong secret is refused', r.code === 4401 && !r.msgs.length, r.code);
    r = await ws(c.port, '/cameras', { secret: null }); await sleep(300); ok('nothing is said before the secret', !r.msgs.length); r.s.destroy();
    r = await ws(c.port, '/cameras'); ok('oVision gets the list', r.msgs[0] && JSON.parse(r.msgs[0]).cameras[0].id === '32e4:9201', String(r.msgs[0]));
    const bound = ['/proc/net/tcp', '/proc/net/tcp6'].map(f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '').join(''), h = c.port.toString(16).toUpperCase().padStart(4, '0'); ok('listens on this device only', bound.split('\n').filter(l => l.includes(':' + h + ' ') && / 0A /.test(l)).every(l => /0100007F:/.test(l)));
    for (let i = 0; i < 40; i++) net.connect(c.port, '127.0.0.1').on('error', () => {}).end('garbage\r\n\r\n'); await sleep(300); r = await ws(c.port, '/cameras'); ok('still fine after 40 junk connections', r.msgs.length === 1); c.kill(); },
  async run() { const c = await sim(); const r = await watch(c, 4000); const st = await c.say('stats'); ok('60 pictures a second', r.fps >= 57, `${r.fps} fps, first after ${r.first} ms, age ${r.age.toFixed(1)} ms, worst ${r.worst.toFixed(1)}`); ok('all whole, in order, with tables', !r.junk && !r.jumps, st); ok('takes both parts', st.includes('held 2')); ok('nothing lost', /damaged [01] /.test(st));
    r.end(); await sleep(3800); const s2 = await c.say('stats'); ok('lets go of the camera when nobody watches', s2.includes('held 0') && s2.startsWith('ready'), s2); const r2 = await watch(c, 1500); ok('and starts again', r2.fps > 50, r2.fps); r2.end(); c.kill(); },
  async slow() { const c = await sim(); const r = await watch(c, 3000, undefined, 90); ok('a busy page gets fresh pictures, not a queue', r.n > 30 && r.n < 90 && r.age < 25, `${r.n} pictures, age ${r.age.toFixed(1)} ms, worst ${r.worst.toFixed(1)}`); c.kill(); },
  async size() { const c = await sim(); let r = await watch(c, 900); r.end(); r = await watch(c, 1200, 'w=640&h=480&fps=24'); let s = await c.say('stats'); ok('changes size on request', s.includes('640x480 @ 30'), s); r.end(); r = await watch(c, 1200, 'w=1920&h=1080&fps=60'); s = await c.say('stats'); ok('full HD runs at 30', s.includes('1920x1080 @ 30') && r.n > 15, s); r.end(); c.kill(); },
  async replug() { const c = await sim(); const list = await ws(c.port, '/cameras'); const r = await watch(c, 1200); await c.say('unplug'); await sleep(700); ok('says the camera is gone', JSON.parse(list.msgs.at(-1)).cameras.length === 0 && r.o.closed, `code ${r.o.code}`); await c.say('plug'); await sleep(300); ok('says it is back', JSON.parse(list.msgs.at(-1)).cameras.length === 1); const r2 = await watch(c, 1500); ok('picture is back', r2.fps > 50, r2.fps); c.kill(); },
  async loss() { const c = await sim({ SIM_LOSS: '40' }); const r = await watch(c, 3000); const s = await c.say('stats'); ok('lost packets: damaged pictures are dropped', !r.junk && r.n > 40, s); c.kill(); },
  async awful() { const c = await sim({ SIM_ERRBIT: '30000' }); const r = await watch(c, 4000); ok('a camera that always says "error" still shows a picture', r.n > 20 && !r.junk, r.n); c.kill(); },
  async noeof() { const c = await sim({ SIM_NOEOF: '1' }); const r = await watch(c, 2500); ok('no end marks', r.fps >= 55 && !r.junk, r.fps); c.kill(); },
  async nofid() { const c = await sim({ SIM_NOFID: '1' }); const r = await watch(c, 2500); ok('no flip marks', r.fps >= 55 && !r.junk, r.fps); c.kill(); },
  async tight() { const c = await sim({ SIM_MAXALT: '3', SIM_PAYLOAD: '3072' }); const r = await watch(c, 2500); ok('a smaller pipe is used when the big one is refused', r.n > 40 && !r.junk, `${r.fps} fps  ` + c.log.match(/pipe.*/)); c.kill(); },
  async busy() { const c = await sim({ SIM_BUSY: '3', SIM_SHORTPROBE: '1' }); const r = await watch(c, 3500); ok('waits for another app to let go; old-style camera', r.n > 60, `${r.n}  ` + c.log.split('\n')[0]); c.kill(); },
  async bulk() { const c = await sim({ SIM_BULK: '1', SIM_PAYLOAD: '4194304' }); const r = await watch(c, 2500); ok('bulk camera', r.n > 30 && !r.junk, r.fps); c.kill(); },
};
const only = process.argv.slice(3); await Promise.all((only.length ? only : ['locks']).map(k => T[k]())); process.exit(bad ? 1 : 0);
export { T };
