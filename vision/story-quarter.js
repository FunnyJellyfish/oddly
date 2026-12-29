/* =====================================================================
   THE MISSING QUARTER — an oStory adventure at Oddly Headquarters.

   Stephen Stupid wrote down "we are missing a quarter" and forgot to write down a quarter of what. So everyone checks every
   quarter in the building: of a lasagna, of a dollar, of an hour, of a year. The one idea under all of it: a quarter is one of
   four equal parts, and it always is a quarter OF something. The Stephens are sure of themselves and mostly wrong, the Elevator
   knows better, and the child is the Checker who gets it right.
   Level 1 is made for about 6 to 7 years, level 2 for about 8 to 9.

   To add an adventure: a file like this one, and a line in ADVENTURES in story.js. t is the storyteller (see the top of story.js).
   ===================================================================== */
import { node, paper, card, mat, box, label, coin, plain, shadow, round, oval, path, words, fade, glowAt, FONT, SERIF, ease, canvas, COINS } from './story-stage.js';
import { stephen, elevator } from './story-cast.js';

const rnd = seed => () => (seed = (seed*9301 + 49297) % 233280)/233280;
const FLOORS = { 75: { name: 'Stephen Stubborn’s office', of: 'an hour', say: ['seventy five', '75', 'office', 'hour', 'clock', 'stubborn', 'top'] }, 72: { name: 'The restaurant', of: 'a lasagna', say: ['seventy two', '72', 'restaurant', 'lasagna', 'food'] },
  71: { name: 'Stephen Stupid’s office', of: 'a dollar', say: ['seventy one', '71', 'dollar', 'money', 'coins', 'stupid'] }, 70: { name: 'The Decision Room', of: 'a year', say: ['seventy', '70', 'decision', 'year', 'calendar'] } };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const COL4 = ['#7b4fff', '#ff9d2e', '#2ec4a0', '#ff5e7e'];

/* ---------- rooms ---------- */
const WALL = [1040, 600];
const wall = (key, draw) => card(paper('wall-' + key, ...WALL, (c, w, h) => { draw(c, w, h); c.strokeStyle = '#fbf8f1'; c.lineWidth = 14; c.strokeRect(7, 7, w - 14, h - 14); }), 1.04, 0, 0, -.3, { lit: .5, pop: 0 });
const floor = (key, draw) => { const n = node(); n.kids.push(node({ geo: 'sides', tex: plain('#e9e2d2'), s: [1.06, .014, .66], p: [0, -.014, 0] }), mat(paper('floor-' + key, 1024, 640, (c, w, h) => { draw(c, w, h); c.strokeStyle = '#fbf8f1'; c.lineWidth = 12; c.strokeRect(6, 6, w - 12, h - 12); }), 1.06, .66, 0, 0, 0, { lit: .3, order: -9 })); return n; };
const boards = (a, b, n = 8) => (c, w, h) => { for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? a : b; c.fillRect(0, i*h/n, w, h/n + 1); } };
const tiles = (a, b, n = 10) => (c, w, h) => { const s = w/n; for (let y = 0; y*s < h; y++) for (let x = 0; x < n; x++) { c.fillStyle = (x + y) % 2 ? a : b; c.fillRect(x*s, y*s, s + 1, s + 1); } };
const cut = (key, w, h, draw, edge = 8) => paper(key, w, h, draw, { edge });
function city(c, x, y, w, h, seed) { const r = rnd(seed); for (let k = 0; k < 2; k++) for (let i = x; i < x + w;) { const bw = 26 + r()*50, bh = h*(.18 + r()*(k ? .3 : .5)); c.fillStyle = k ? '#232650' : '#363a6e'; c.fillRect(i, y + h - bh, Math.min(bw, x + w - i), bh); if (k) for (let q = 0; q < bh/16 - 1; q++) for (let p = 6; p < bw - 8; p += 11) if (r() > .5 && i + p + 5 < x + w) { c.fillStyle = '#ffd98a'; c.fillRect(i + p, y + h - bh + 7 + q*16, 5, 7); } i += bw + 2; } }
function plant(k = 0) { return cut('plant' + k, 150, 260, c => { for (const [a, l] of [[-.9, 90], [-.45, 130], [0, 150], [.45, 130], [.95, 88]]) { c.save(); c.translate(75, 170); c.rotate(a); path(c, [[0, 0], [-26, -l*.6, 0, -l], [26, -l*.6, 0, 0]], a < 0 ? '#2f9e6e' : '#3cba84'); path(c, [[0, 0], [0, -l*.85]], null, '#23795a', 3); c.restore(); } path(c, [[34, 168], [116, 168], [104, 248], [46, 248]], '#7b4fff'); round(c, 28, 158, 94, 20, 6, '#9a77ff'); }); }

const SETS = {
  lobby(R) {
    R.add(floor('lobby', tiles('#d9d4ea', '#efeaf8', 12)), wall('lobby', (c, w, h) => { c.fillStyle = fade(c, 0, 0, 0, h, '#34306b', '#5a4fa8'); c.fillRect(0, 0, w, h); for (const x of [60, 240]) { round(c, x, 90, 150, 300, 14, fade(c, 0, 90, 0, 390, '#ffb98a', '#7a6ad8')); c.save(); c.beginPath(); c.rect(x, 90, 150, 300); c.clip(); city(c, x, 90, 150, 300, x); c.restore(); round(c, x, 90, 150, 300, 14, null, '#efeaf8', 9); path(c, [[x + 75, 92], [x + 75, 388]], null, '#efeaf8', 6); }
      glowAt(c, 700, 180, 260, '180,150,255', .55); words(c, 'Oddly', 700, 160, SERIF(130), '#fff'); words(c, 'HEADQUARTERS', 702, 250, FONT(34, 700), '#2ee9a5'); round(c, 560, 300, 290, 46, 23, 'rgba(0,0,0,.25)'); words(c, 'Certification: pending', 705, 324, FONT(24, 600), '#ffd54a'); c.fillStyle = 'rgba(20,12,60,.35)'; c.fillRect(0, h - 60, w, 60); }));
    const desk = box(.34, .13, .1, paper('desk-side', 340, 130, c => { c.fillStyle = fade(c, 0, 0, 0, 130, '#8f6bff', '#5f3fd0'); c.fillRect(0, 0, 340, 130); words(c, 'WELCOME', 170, 68, FONT(44, 800), 'rgba(255,255,255,.92)'); }), plain('#cdbcff'), { p: [.24, 0, -.17], pop: .15 }); R.add(desk, card(plant(), .1, -.12, 0, -.2, { pop: .2 }), card(plant(1), .085, .47, 0, -.16, { pop: .25 }));
  },
  restaurant(R) {
    R.add(floor('rest', tiles('#f4d9b8', '#e8b98c', 12)), wall('rest', (c, w, h) => { c.fillStyle = fade(c, 0, 0, 0, h, '#7e2c3f', '#c25a48'); c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 52) { c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(x, 0, 26, h); }
      words(c, 'Soixante-Douze', w/2, 82, SERIF(74), '#ffe6c2'); words(c, 'That is French for 72', w/2, 140, FONT(26, 600), 'rgba(255,230,194,.8)'); round(c, 250, 190, 540, 200, 16, '#3a1520'); c.save(); c.beginPath(); c.rect(258, 198, 524, 184); c.clip(); glowAt(c, 430, 380, 190, '255,150,50', .9); glowAt(c, 640, 390, 150, '255,190,70', .8); for (const [x, s] of [[430, 1], [640, .75]]) { path(c, [[x - 44*s, 382], [x - 60*s, 320, x - 10*s, 300], [x, 270*s + 50, x + 10*s, 240 + (1 - s)*90], [x + 60*s, 310, x + 44*s, 382]], '#ff8a2e'); path(c, [[x - 22*s, 382], [x - 24*s, 340, x, 312], [x + 28*s, 340, x + 20*s, 382]], '#ffd54a'); } c.restore(); round(c, 250, 190, 540, 200, 16, null, '#ffe6c2', 9); for (const x of [300, 380, 700]) { path(c, [[x, 198], [x, 232]], null, '#caa', 4); oval(c, x, 252, 24, 22, '#8f98ab'); }
      for (const x of [120, 920]) { path(c, [[x, 0], [x, 190]], null, '#3a1520', 5); path(c, [[x - 44, 236], [x - 30, 190], [x + 30, 190], [x + 44, 236]], '#2ec4a0'); glowAt(c, x, 250, 90, '255,230,150', .5); } c.fillStyle = 'rgba(50,10,20,.35)'; c.fillRect(0, h - 60, w, 60); }));
  },
  cfo(R) {
    R.add(floor('cfo', (c, w, h) => { boards('#d6a36c', '#c8935b')(c, w, h); c.fillStyle = 'rgba(60,70,110,.42)'; c.fillRect(w*.64, 0, w*.36, h); c.setLineDash([46, 26]); path(c, [[w*.64, 0], [w*.64, h]], null, '#ffd54a', 16); c.setLineDash([]); }), wall('cfo', (c, w, h) => { c.fillStyle = fade(c, 0, 0, 0, h, '#f3a045', '#e5792f'); c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(50,60,110,.5)'; c.fillRect(w*.64, 0, w*.36, h);
      for (const [y, t] of [[70, 'DEFERRED WINS'], [215, 'MORE DEFERRED WINS']]) { round(c, 60, y + 70, 480, 14, 4, '#7a3d16'); const r = rnd(y); for (let x = 74, i = 0; x < 500; i++) { const bw = 24 + r()*20, bh = 74 + r()*26; round(c, x, y + 70 - bh, bw, bh, 4, ['#7b4fff', '#2ec4a0', '#fbf8f1', '#ff5e7e', '#34375a'][i % 5]); x += bw + 5; } words(c, t, 300, y + 102, FONT(24, 800), '#5a2a0c'); }
      words(c, 'THIS HALF IS', 850, 150, FONT(34, 800), '#fff'); words(c, 'RENTED', 850, 206, FONT(64, 900), '#ffd54a'); words(c, 'by me, from me', 850, 262, SERIF(36), '#fff'); c.fillStyle = 'rgba(60,20,0,.28)'; c.fillRect(0, h - 60, w, 60); }));
  },
  ceo(R) {
    R.add(floor('ceo', boards('#3d3670', '#443c7c', 6)), wall('ceo', (c, w, h) => { c.fillStyle = fade(c, 0, 0, 0, h, '#1b1f4e', '#6a4aa8', '#ff9d7a'); c.fillRect(0, 0, w, h); const r = rnd(5); for (let i = 0; i < 70; i++) oval(c, r()*w, r()*h*.45, 1.5 + r()*2, 1.5 + r()*2, 'rgba(255,255,255,.8)'); oval(c, 880, 110, 46, 46, '#fff2cf'); city(c, 0, 150, w, h - 210, 9); for (let x = 0; x <= w; x += w/5) path(c, [[x, 0], [x, h]], null, '#d8d2f2', 12); path(c, [[0, h*.7], [w, h*.7]], null, '#d8d2f2', 9); c.fillStyle = '#2a2456'; c.fillRect(0, h - 60, w, 60); }));
  },
  decide(R) {
    R.add(floor('dec', tiles('#c9e6dc', '#e2f4ed', 12)), wall('dec', (c, w, h) => { c.fillStyle = fade(c, 0, 0, 0, h, '#1d7d74', '#2ec4a0'); c.fillRect(0, 0, w, h); round(c, 60, 50, 920, 400, 20, '#fdfdfd', '#0f4f49', 12); words(c, 'DECISIONS', w/2, 100, FONT(52, 900), '#1d2a3a'); path(c, [[330, 136], [710, 136]], null, '#ff5e7e', 7); round(c, 380, 462, 280, 16, 6, '#0f4f49'); for (let i = 0; i < 3; i++) round(c, 420 + i*70, 452, 50, 12, 5, ['#ff5e7e', '#1d2a3a', '#7b4fff'][i]); c.fillStyle = 'rgba(0,50,40,.3)'; c.fillRect(0, h - 60, w, 60); }));
  },
  snack(R) {
    R.add(floor('snack', tiles('#b9bfd0', '#ccd2e0', 14)), wall('snack', (c, w, h) => { c.fillStyle = '#7d88a8'; c.fillRect(0, 0, w, h); for (let y = 0, k = 0; y < h; y += 40, k++) for (let x = -(k % 2)*45; x < w; x += 90) round(c, x + 3, y + 3, 84, 34, 3, k*7 % 3 ? '#8691b2' : '#8c97b8');
      for (let i = 0; i < 7; i++) { c.fillStyle = i % 2 ? '#525c7a' : '#5d6786'; c.fillRect(720 + i*46, h - 60 - i*62 - 62, 340, i*62 + 62); } path(c, [[716, h - 180], [1040, h - 610]], null, '#ffd54a', 12); round(c, 90, 90, 200, 110, 14, '#2a2d45'); words(c, 'LEVEL', 190, 122, FONT(28, 700), '#fff'); words(c, '2', 190, 166, FONT(60, 900), '#ffd54a'); c.fillStyle = 'rgba(20,24,50,.3)'; c.fillRect(0, h - 60, w, 60); }));
  },
  tower(R) {
    R.add(floor('tower', (c, w, h) => { c.fillStyle = fade(c, 0, 0, 0, h, '#5cae7a', '#7fcf94'); c.fillRect(0, 0, w, h); path(c, [[430, 0], [600, 0], [760, h], [280, h]], '#d8cfbd'); }), wall('tower', (c, w, h) => { c.fillStyle = fade(c, 0, 0, 0, h, '#1c1f55', '#5b46a5', '#ff9f86'); c.fillRect(0, 0, w, h); const r = rnd(8); for (let i = 0; i < 90; i++) oval(c, r()*w, r()*h*.55, 1.4 + r()*2, 1.4 + r()*2, 'rgba(255,255,255,.85)'); oval(c, 140, 110, 44, 44, '#fff2cf'); oval(c, 158, 100, 38, 38, '#2c2a6b'); city(c, 0, h - 330, w, 280, 21); }));
  },
};

/* ---------- props ---------- */
export const ICONS = {                                      // a little picture of each room for the tower
  75: c => { oval(c, 60, 60, 46, 46, '#fff', '#2a2456', 7); path(c, [[60, 60], [60, 28]], null, '#2a2456', 7); path(c, [[60, 60], [84, 60]], null, '#ff5e7e', 7); }, 72: c => { round(c, 14, 34, 92, 56, 8, '#ffcf5e', '#a8442c', 7); path(c, [[60, 36], [60, 88]], null, '#a8442c', 5); path(c, [[16, 62], [104, 62]], null, '#a8442c', 5); },
  71: c => { oval(c, 60, 60, 44, 44, '#dfe4ec', '#747c8a', 7); words(c, '25¢', 60, 64, FONT(36, 900), '#2a2d3a'); }, 70: c => { round(c, 18, 24, 84, 78, 8, '#fff', '#1d2a3a', 6); c.fillStyle = '#ff5e7e'; c.fillRect(21, 27, 78, 18); for (let i = 0; i < 12; i++) oval(c, 34 + (i % 4)*18, 58 + (i >> 2)*15, 5, 5, COL4[i/3 | 0]); } };
function tower(done) {
  const n = node({ p: [.02, 0, -.12], pop: .1 }), W = .52, rowH = .108; n.rows = {};
  n.kids.push(card(cut('tower-body', 560, 640, c => { path(c, [[60, 636], [60, 84], [280, 20], [500, 84], [500, 636]], '#4a4390'); round(c, 246, 0, 68, 60, 10, '#ff5e7e'); path(c, [[60, 84], [280, 20], [500, 84]], null, '#6c63c4', 14); for (const x of [40, 484]) round(c, x, 84, 36, 552, 8, '#36306f'); round(c, 180, 568, 200, 70, 10, '#1c1f45'); words(c, '2', 280, 604, FONT(44, 900), '#8d86d8'); }, 10), .56, 0, 0, -.012), shadow(.6, .2));
  Object.keys(FLOORS).sort((a, b) => b - a).forEach((f, i) => { const F = FLOORS[f], ok = done.includes(+f), r = node({ geo: 'face', s: [W*.86, rowH, 1], p: [0, .468 - i*.117, .004], lit: 0, tex: paper(`tw${f}${ok ? 'x' : ''}`, 540, 130, c => { round(c, 4, 4, 532, 122, 16, ok ? '#5d58a0' : fade(c, 0, 0, 540, 0, '#fff4d6', '#ffe1a8'), ok ? '#7a75bd' : '#ffd54a', 7); c.save(); c.translate(100, 5); ICONS[f](c); c.restore(); words(c, f, 54, 68, FONT(50, 900), ok ? '#c9c5f0' : '#3a2f7a'); words(c, 'A quarter of', 236, 44, FONT(24, 600), ok ? '#c9c5f0' : '#6b5a8e', { align: 'left' }); words(c, F.of.replace(/^a\w* /, m => m), 236, 82, FONT(44, 900), ok ? '#dedcf5' : '#3a2f7a', { align: 'left' }); if (ok) { oval(c, 480, 64, 30, 30, '#2ee9a5'); path(c, [[466, 64], [477, 76], [496, 52]], null, '#0f4f49', 8); } }) }); r.pick = ok ? null : f; r.pr = .1; n.rows[f] = r; n.kids.push(r); });
  return n;
}
// a pan of lasagna, cut however you like: pieces are [x0, z0, x1, z1] across the pan, 0 to 1
function lasagna(pieces, o = {}) {
  const w = o.w || .3, d = o.d || .22, n = node({ p: o.p || [0, 0, 0], pop: o.pop }), top = (i) => paper('las-top' + i, 160, 120, c => { c.fillStyle = '#f6c04d'; c.fillRect(0, 0, 160, 120); const r = rnd(i*31 + 7); for (let k = 0; k < 12; k++) oval(c, r()*160, r()*120, 9 + r()*18, 6 + r()*11, ['#e8932f', '#d2452c', '#ffe08a', '#ffd06a'][k % 4]); for (let k = 0; k < 5; k++) oval(c, r()*160, r()*120, 5, 3, '#3f8f4f'); c.strokeStyle = 'rgba(150,60,20,.55)'; c.lineWidth = 7; c.strokeRect(2, 2, 156, 116); }), side = paper('las-side', 64, 64, c => { ['#f6c04d', '#d2452c', '#ffe9a8', '#c23a28', '#ffe9a8', '#a8302a', '#f3cf7a'].forEach((k, i) => { c.fillStyle = k; c.fillRect(0, i*64/7, 64, 10); }); });
  n.kids.push(box(w + .03, .012, d + .03, plain('#59607b'), plain('#8f98b5')));
  for (const [sx, sz, sw, sd] of [[0, d/2 + .012, w + .03, .008], [0, -d/2 - .012, w + .03, .008], [w/2 + .012, 0, .008, d + .03], [-w/2 - .012, 0, .008, d + .03]]) n.kids.push(box(sw, .034, sd, plain('#737c9b'), plain('#b7bfd8'), { p: [sx, 0, sz] }));
  const lean = o.lean ?? .5; n.r = [lean, 0, 0]; n.p[1] += Math.sin(lean)*d*.55; n.bits = pieces.map(([x0, z0, x1, z1], i) => { const g = .006, b = box((x1 - x0)*w - g, .046, (z1 - z0)*d - g, side, top(i % 4), { p: [((x0 + x1)/2 - .5)*w, .012, ((z0 + z1)/2 - .5)*d] }); b.home = b.p.slice(); b.pr = Math.min(.09, Math.max(x1 - x0, z1 - z0)*w*.6); n.kids.push(b); return b; });
  n.kids.push(box(w*.5, .03, d*.5, plain('#59607b'), plain('#59607b'), { p: [0, -.032, -d*.22] })); return n;
}
const EQ4 = [[0, 0, .5, .5], [.5, 0, 1, .5], [0, .5, .5, 1], [.5, .5, 1, 1]], BAD4 = [[0, 0, .62, 1], [.62, 0, 1, .52], [.62, .52, .84, 1], [.84, .52, 1, 1]], EQ3 = [[0, 0, 1/3, 1], [1/3, 0, 2/3, 1], [2/3, 0, 1, 1]], EQ8 = [0, 1, 2, 3].flatMap(i => [[i/4, 0, (i + 1)/4, .5], [i/4, .5, (i + 1)/4, 1]]);
function table(w = .5, d = .26, o = {}) { const n = node({ p: [o.x || 0, 0, o.z || .06], pop: .12 }), h = .1; n.kids.push(shadow(w*1.2, d*1.3), box(w - .06, h, d - .05, paper('cloth' + (o.c || ''), 256, 64, c => { const [a, b] = o.c === 'wood' ? ['#8a5a34', '#7a4c29'] : ['#fbf8f1', '#e9574f']; for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? a : b; c.fillRect(i*16, 0, 16, 64); } }), plain('#ddd')), box(w, .012, d, plain(o.c === 'wood' ? '#a9713f' : '#e8dccb'), paper('ttop' + (o.c || ''), 256, 128, c => { c.fillStyle = o.c === 'wood' ? '#b98050' : '#fbf3e4'; c.fillRect(0, 0, 256, 128); }), { p: [0, h, 0] })); n.top = h + .012; return n; }
function bigClock() {
  const n = node({ p: [-.07, .235, .02], pop: .12 }), R = .2;
  n.kids.push(node({ geo: 'coin', s: [R*2.16, R*2.16, .03], p: [0, 0, -.004], tex: plain('#ffb43a') }), node({ geo: 'coin', s: [R*2, R*2, .004], p: [0, 0, .001], tex: paper('clock', 600, 600, c => { oval(c, 300, 300, 299, 299, '#fffdf6'); for (let i = 0; i < 60; i++) { const a = i/60*6.2832, r0 = i % 5 ? 280 : 266; path(c, [[300 + Math.sin(a)*r0, 300 - Math.cos(a)*r0], [300 + Math.sin(a)*292, 300 - Math.cos(a)*292]], null, i % 5 ? '#b9b3d0' : '#2a2456', i % 5 ? 4 : 9); } for (let i = 1; i <= 12; i++) { const a = i/12*6.2832; words(c, i, 300 + Math.sin(a)*218, 304 - Math.cos(a)*218, FONT(62, 800), '#2a2456'); } }) }));
  const wedges = [0, 1, 2, 3].map(i => { const w = node({ geo: 'wedge', s: [R*.97, R*.97, 1], p: [0, 0, .004], r: [0, 0, -i*Math.PI/2], tex: plain(COL4[i]), a: 0, lit: 0, order: 1 }); n.kids.push(w); return w; });
  const fives = [5, 10, 15].map(m => { const a = m/60*6.2832, l = label(m, .026, '#fff', { bg: '#7b4fff' }); l.p = [Math.sin(a)*R*1.2, Math.cos(a)*R*1.2, .012]; l.a = 0; l.order = 4; n.kids.push(l); return l; });
  const hand = (w, h, col, z) => { const x = node({ geo: 'card', s: [w, h, 1], p: [0, 0, z], lit: 0, order: 2, tex: paper('hand' + col, 40, 240, c => { round(c, 4, 4, 32, 234, 16, col); }) }); n.kids.push(x); return x; };
  n.hour = hand(.017, .105, '#2a2456', .008); n.min = hand(.014, .158, '#ff3d63', .011); n.kids.push(node({ geo: 'coin', s: [.03, .03, .004], p: [0, 0, .016], tex: plain('#2a2456'), order: 3 }));
  n.marks = [12, 3, 6, 9].map((v, i) => { const a = i*Math.PI/2, m = node({ p: [Math.sin(a)*R*.73, Math.cos(a)*R*.73, .02], pr: .055 }), ring = node({ geo: 'coin', s: [.075, .075, .001], tex: paper('mark', 64, 64, c => oval(c, 32, 32, 28, 28, null, '#7b4fff', 7)), a: 0, lit: 0, order: 3 }); m.kids.push(ring); m.ring = ring; m.v = v; n.kids.push(m); return m; });
  Object.assign(n, { wedges, fives, R, at: (h, m) => { n.min.r[2] = -m/60*6.2832; n.hour.r[2] = -(h % 12 + m/60)/12*6.2832; } }); n.at(3, 0);
  // two little legs, so that it stands
  for (const s of [-1, 1]) n.kids.push(node({ geo: 'face', s: [.03, .07, 1], p: [s*.1, -.205, -.01], r: [0, 0, s*.4], tex: plain('#ffb43a') })); n.kids.push(shadow(.42, .12)); n.kids[n.kids.length - 1].p[1] = -.232;
  return n;
}
// the sword from Stephen Stubborn's first company. It still thinks
function katana() { const n = node({ p: [.27, .5, -.285], pop: .3 }); const T = on => cut('k1' + (on ? 'on' : ''), 620, 130, c => { path(c, [[190, 58], [420, 40, 596, 74], [420, 66, 190, 82]], '#e9eef7'); path(c, [[190, 74], [420, 60, 590, 75]], null, '#aeb8cc', 4); round(c, 166, 40, 22, 60, 8, '#ffb43a'); round(c, 24, 54, 146, 32, 14, '#2a2456'); for (let i = 0; i < 6; i++) path(c, [[38 + i*20, 56], [50 + i*20, 84]], null, '#7b4fff', 6); oval(c, 230, 66, 13, 13, '#14162b'); oval(c, 230, 66, 8, 8, on ? '#2ee9a5' : '#1d7d74'); }, 7); const f = node({ geo: 'face', s: [.4, .084, 1], tex: T(false), r: [0, 0, .04], lit: 0 }); n.kids.push(f); let k = 0; n.talk = on => { n.on = on; f.tex = T(on); }; n.tick = dt => { k += dt; f.p[1] = n.on ? Math.sin(k*22)*.004 : 0; f.r[2] = .04 + (n.on ? Math.sin(k*15)*.02 : 0); }; T(true); n.who = 'k'; n.f = f; return n; }
const monthTile = (i, col) => paper('mon' + i + (col || ''), 160, 120, c => { round(c, 4, 4, 152, 112, 16, col || '#eef1f7', col ? '#fff' : '#b9c0d2', 6); if (!col) { c.fillStyle = '#ff5e7e'; c.beginPath(); c.roundRect ? c.roundRect(4, 4, 152, 28, [16, 16, 0, 0]) : c.rect(4, 4, 152, 28); c.fill(); } words(c, MONTHS[i], 80, col ? 66 : 78, FONT(52, 900), col ? '#fff' : '#1d2a3a'); });
function vending() {
  const n = node({ p: [-.06, 0, -.06], pop: .1 }), W = 360, H = 640, u = .5/H;
  const front = paper('vend', W, H, c => { round(c, 0, 0, W, H, 18, fade(c, 0, 0, 0, H, '#ff5e7e', '#c22f57')); round(c, 22, 176, 226, 330, 10, '#2b1030'); for (let y = 0; y < 4; y++) { const r = rnd(y + 3); for (let x = 0; x < 4; x++) { const X = 34 + x*53, Y = 190 + y*80; if (y === 1 && x === 2) continue; round(c, X, Y + 6, 42, 54, 7, ['#ffd54a', '#2ec4a0', '#7b4fff', '#ff9d2e', '#5ad1ff'][(x*3 + y*2) % 5]); round(c, X + 7, Y + 22, 28, 15, 4, 'rgba(255,255,255,.75)'); } round(c, 24, 254 + y*80, 222, 6, 2, '#6d4a72'); }
    path(c, [[34, 190], [150, 190], [60, 500], [34, 500]], 'rgba(255,255,255,.08)'); round(c, 264, 190, 76, 54, 8, '#ffd54a'); words(c, 'KIND', 302, 208, FONT(19, 900), '#5a1530'); words(c, 'WORDS', 302, 229, FONT(19, 900), '#5a1530'); for (let i = 0; i < 9; i++) oval(c, 280 + (i % 3)*22, 270 + (i/3 | 0)*24, 8, 8, '#fff0f4'); round(c, 282, 356, 40, 10, 5, '#2b1030'); round(c, 48, 530, 200, 66, 10, '#2b1030'); round(c, 56, 536, 184, 24, 6, '#5a1530'); words(c, 'SNACKS', 302, 420, FONT(24, 900), '#fff'); });
  const F = m => paper('vface' + m, 300, 128, c => { round(c, 4, 4, 292, 120, 20, '#14162b', '#ffd54a', 7); for (const s of [-1, 1]) { if (m === 3) path(c, [[150 + s*62 - 20, 56], [150 + s*62, 36, 150 + s*62 + 20, 56]], null, '#ffd54a', 9); else round(c, 150 + s*62 - 14, 32, 28, 34, 8, '#ffd54a'); } if (m === 1 || m === 2) round(c, 124 - m*6, 82, 52 + m*12, 10 + m*8, 6, '#ffd54a'); else path(c, m === 3 ? [[112, 80], [150, 118, 188, 80]] : [[122, 92], [178, 92]], null, '#ffd54a', 9); });
  const face = card(F(0), 320*u, 0, 508*u, .056, { lit: 0 }), slot = node({ p: [-.03, .06, .075] }); let on = false, k = 0, m = 0, happy = false;
  n.kids.push(shadow(.42, .26), box(W*u, .5, .11, plain('#a82749'), plain('#ff8aa3')), card(front, W*u, 0, 0, .0555), face, slot);
  Object.assign(n, { slot, who: 'v', talk: v => { on = v; if (!v) face.tex = F(happy ? 3 : 0); }, happy: () => { happy = true; face.tex = F(3); }, tick: dt => { k -= dt; if (on && k < 0) { k = .09; m = m === 1 ? 2 : 1; face.tex = F(m); } n.r[2] = on ? Math.sin(performance.now()/60)*.006 : 0; }, mouth: F }); [1, 2, 3].forEach(F); return n;
}
// the photo: the vending machine with a coin in it. Cut into four equal pieces
function photo() {
  const t = paper('photo', 512, 512, c => { c.fillStyle = '#8c97b8'; c.fillRect(0, 0, 512, 512); for (let y = 0, k = 0; y < 512; y += 44, k++) for (let x = -(k % 2)*50; x < 512; x += 100) round(c, x + 3, y + 3, 94, 38, 3, '#7d88a8'); c.fillStyle = '#5d6786'; for (let i = 0; i < 5; i++) c.fillRect(380 + i*30, 512 - 70 - i*70, 200, 512); round(c, 120, 60, 250, 420, 16, '#e14467'); round(c, 138, 150, 150, 210, 8, '#2b1030'); for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) round(c, 148 + x*47, 162 + y*66, 36, 44, 6, ['#ffd54a', '#2ec4a0', '#7b4fff', '#ff9d2e'][(x + y*2) % 4]); round(c, 138, 78, 214, 60, 12, '#14162b'); round(c, 180, 94, 18, 24, 5, '#ffd54a'); round(c, 290, 94, 18, 24, 5, '#ffd54a'); round(c, 226, 116, 38, 8, 4, '#ffd54a'); round(c, 140, 392, 150, 62, 8, '#2b1030');
    glowAt(c, 214, 424, 80, '255,255,255', .7); oval(c, 214, 424, 34, 34, '#dfe4ec', '#747c8a', 6); words(c, '25¢', 214, 427, FONT(28, 900), '#2a2d3a'); c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, 0, 512, 40); words(c, 'CAMERA 2   ● REC', 130, 21, FONT(22, 700), '#7dffcf'); });
  const n = node(), back = plain('#fbf8f1'); n.parts = [0, 1, 2, 3].map(i => { const x = i % 2, y = i >> 1, q = node({ p: [(x - .5)*.5, (.5 - y)*.5, 0], a: 0 }); q.kids.push(node({ geo: 'face', s: [.512, .512, 1], p: [0, 0, -.002], tex: back }), node({ geo: 'face', s: [.488, .488, 1], tex: t, uv: [x*.5, y*.5, .5, .5], lit: 0 })); n.kids.push(q); return q; });
  n.gaps = [0, 1, 2, 3].map(i => { const g = node({ geo: 'face', s: [.47, .47, 1], p: [((i % 2) - .5)*.5, (.5 - (i >> 1))*.5, -.004], tex: paper('gap', 128, 128, c => { c.setLineDash([12, 9]); round(c, 6, 6, 116, 116, 10, 'rgba(255,255,255,.14)', 'rgba(255,255,255,.7)', 5); }), lit: 0, a: .9 }); n.kids.push(g); return g; });
  return n;
}

export { rnd, cut, wall, floor, boards, tiles, city, plant, table, lasagna, EQ4, SETS };

/* ---------- the story ---------- */
export default {
  id: 'quarter', num: 0, title: 'The Missing Quarter', tag: 'A story about the Stephens (no relation)',
  about: 'Stephen Stupid wrote down that Oddly is missing a quarter. He forgot to write down a quarter of what. You are the new Checker: ride the Elevator, check every quarter in the building, and find the missing one.',
  teaches: 'What a quarter is, with food, money, clocks and the year', levels: { 1: 'Ages 6 to 7', 2: 'Ages 8 to 9' },
  endings: ['Improved', 'Invested', 'Payday'], scored: ['cut', 'pans', 'serve', 'coin', 'make', 'dollar', 'turn', 'mins', 'time', 'split', 'first', 'last', 'where', 'big'], pieces: 4,
  // cards that mean a floor here. story.js knows the others: the story card, A, B, C, Help and Done
  cards: { 70: 'f70', 71: 'f71', 72: 'f72', 75: 'f75' },
  // whoever says his name gets it said back, also a player who says it out loud while a question waits
  overhear: [[/stubborn|st(u|ew|oo) ?-?born/i, 'b', 'Stū-born. As in stew. That was a reminder.']],
  voices: { e: { name: 'Elevator', pitch: 1.05, rate: 1, col: '#2ee9a5' }, b: { name: 'Stephen Stubborn', pitch: .62, rate: .92, col: '#b79bff' }, p: { name: 'Stephen Stupid', pitch: 1.18, rate: 1.06, col: '#ffb45e' }, k: { name: 'K-1, a sword', pitch: 1.5, rate: 1.12, col: '#7dffcf' }, v: { name: 'Vending machine', pitch: .4, rate: .86, col: '#ff8aa3' } },
  sound: 'story-quarter.voices?r=2e6ee175',
  cast: () => ({ b: stephen('b'), p: stephen('p'), e: elevator() }), sets: SETS,

  async run(t) {
    const { b, p, e } = t.cast, L2 = t.level === 2; t.photo = t.hang(photo());
    if (!t.did('lobby')) { await lobby(t); t.done('lobby'); }
    const rooms = { 72: restaurant, 71: cfo, 75: ceo, 70: decide };
    for (;;) {
      const left = [75, 72, 71, 70].filter(f => !t.did('f' + f)); if (!left.length) break;
      const f = await ride(t, left); await rooms[f](t, L2); t.done('f' + f);
    }
    if (!t.did('photo')) { await together(t); t.done('photo'); }
    return finale(t);

    /* ---------- level 1: the lobby ---------- */
    async function lobby(t) {
      await t.scene('lobby'); e.at(-.36, .02); e.floor(1); b.at(.02, .04); p.at(.33, .06); t.enter(e); await t.wait(500);
      await t.say('e', 'Welcome to Oddly Headquarters. I am the Elevator.');
      await t.say('e', 'I know who you are. You are our new Checker.', { act: 'nod' });
      t.enter(b); await t.say('e', 'And this is our boss, Stephen Stubborn.');
      await t.say('b', 'Stū-born. “Stu,” as in stew. “Born,” as in born stubborn.', { act: 'point' });
      await t.say('e', 'That is what I said.'); await t.say('b', 'And I have said it back to you. It was a reminder.');
      await t.say('b', 'I run this company. I have never been wrong.');
      t.enter(p); await t.say('p', 'Stephen Stupid. No relation. Say my name any way you like. I will send you a bill.', { act: 'nod' });
      await t.say('p', 'We have a problem. We are missing a quarter.', { act: 'shrug' });
      await t.say('b', 'A quarter of what?', { act: 'point' });
      await t.say('p', 'I wrote down “a quarter.” I did not write down of what.', { act: 'shrug' });
      await t.say('b', 'Simple. We check every quarter in the building. I will be right. You will check.');
      const c = await t.ask({ by: 'e', q: 'Every Checker gets a badge. What should yours say?', options: [{ t: 'Checker' }, { t: 'Super Checker', say: ['super'] }, { t: 'Boss of Checking', say: ['boss'] }] });
      t.keep('badge', ['Checker', 'Super Checker', 'Boss of Checking'][c.i]); e.act('nod'); await t.say('e', `Your badge says ${t.kept('badge')}. It suits you.`);
      await t.say('e', 'My camera took a picture of the missing quarter. But the printer cut it into 4 equal pieces, and lost them.');
      t.photo.show(); await t.say('e', 'One piece is hiding on each of 4 floors. Find them all.');
    }

    /* ---------- between floors: you choose ---------- */
    async function ride(t, left) {
      await t.scene('tower'); const done = [75, 72, 71, 70].filter(f => !left.includes(f)), T = tower(done); t.add(T); e.at(-.38, .08); t.enter(e); b.root.vis = p.root.vis = false; t.photo.show();
      const n = done.length, r = await t.ask({ by: 'e', q: n === 0 ? 'I go anywhere you like. Which quarter do we check first?' : n === 3 ? 'One floor left. Shall we go?' : ['', 'One piece found. Where to now?', 'Two pieces found. That is half. Where to now?'][n],
        options: left.map(f => ({ t: `${f} · ${FLOORS[f].of[0].toUpperCase() + FLOORS[f].of.slice(1)}`, say: FLOORS[f].say, node: T.rows[f], card: 'f' + f })), letters: false });
      const f = left[r.i]; for (const k in T.rows) if (+k !== f) T.rows[k].a = .45; T.rows[f].glow = .25; e.floor(f); t.sfx('ding'); await t.say('e', `Level ${f}. ${FLOORS[f].name}. Going up.`, { act: 'hop' }); return f;
    }
    // a piece of the photo turns up
    async function found(t, by, line, from) {
      const n = t.photo.count + 1; await t.photo.find(from); t.sfx('piece'); e.act('hop'); if (line) await t.say(by, line);
      await t.say('e', ['', 'That is 1 of 4 equal pieces. One quarter of the picture.', '2 of 4 pieces. Two quarters. That is half of the picture.', '3 of 4 pieces. Three quarters of the picture.', '4 of 4 pieces. Four quarters. That makes a whole picture.'][n]);
    }

    /* ---------- 72: a quarter of a lasagna ---------- */
    async function restaurant(t, L2) {
      await t.scene('restaurant'); const T = table(.46, .3, { x: -.07, z: .1 }); t.add(T); let pan = lasagna(BAD4, { p: [-.07, T.top, .1], pop: .3 }); t.add(pan); e.at(-.41, -.08); b.at(.29, -.04); p.at(.43, .12); t.enter(e, b, p); await t.wait(600);
      await t.say('b', 'I cut this lasagna into quarters myself. Four pieces. Four quarters.', { act: 'point' });
      await t.say('p', 'The big piece is mine. That is a coincidence.');
      await t.ask({ id: 'cut', by: 'e', q: 'Checker, look closely. Did he cut it into quarters?', options: [{ t: 'Yes, there are 4 pieces', say: ['yes'] }, { t: 'No, they are not equal', say: ['no', 'equal', 'not'] }], right: 1, hint: 'Count the pieces. Then look at their size. Are they all the same?',
        wrong: async () => { t.show(pan.bits[0]); await t.say('e', 'There are 4 pieces, that is true. But one is huge and one is tiny. Quarters are all the same size.'); } });
      await t.say('b', 'They are the same size. In their own way.'); await t.say('e', 'A quarter is one of 4 equal parts. Equal means the same size.', { act: 'nod' });
      t.drop(pan); const A = lasagna(L2 ? EQ3 : EQ3, { w: .17, d: .15, p: [-.27, T.top, .1], pop: 0 }), B = lasagna(L2 ? EQ8 : EQ4, { w: .17, d: .15, p: [-.07, T.top, .1], pop: .1 }), C = lasagna(BAD4, { w: .17, d: .15, p: [.13, T.top, .1], pop: .2 }); T.s = [1.45, 1, 1]; t.add(A, B, C); b.to(.36, -.1); p.to(.45, .02); for (const x of [A, B, C]) x.pr = .1;
      if (!L2) await t.ask({ id: 'pans', by: 'e', q: 'The chef made three more. Which one is cut into quarters?', options: [{ t: 'This one', node: A }, { t: 'This one', node: B }, { t: 'This one', node: C }], right: 1, hint: 'Look for 4 pieces, all the same size.',
        wrong: async i => { t.show([A, B, C][i]); await t.say('e', i === 0 ? 'Those pieces are equal, but there are only 3. Quarters need 4.' : 'There are 4 pieces, but they are not the same size.'); } });
      else await t.ask({ id: 'pans', by: 'e', q: 'The middle one has 8 equal pieces. How many of those make one quarter?', options: [{ t: '1', say: ['one'] }, { t: '2', say: ['two', 'to', 'too'] }, { t: '4', say: ['four', 'for'] }], right: 1, hint: 'Share the 8 pieces between 4 people. How many does each one get?',
        wrong: async i => { [0, 1].forEach(k => B.bits[k].glow = 0); await t.say('e', i === 0 ? '1 of 8 pieces is an eighth. That is half as big as a quarter.' : '4 of 8 pieces is a half. A quarter is smaller.'); } });
      t.cheer(); if (L2) { t.lift([B.bits[0], B.bits[1]]); await t.say('e', 'Yes. 8 shared by 4 is 2. Two eighths are as big as one quarter.'); } else await t.say('e', 'Yes. 4 pieces, all equal. Those are real quarters.');
      t.drop(A, B, C); T.s = 1; pan = lasagna(EQ4, { p: [-.07, T.top, .1], pop: 0 }); t.add(pan); b.to(.27, -.02); p.to(.43, .1);
      const want = L2 ? 3 : 2, fig = L2 ? 'three quarters' : 'half'; await t.say('b', L2 ? 'I am hungry. I will have three quarters of the lasagna.' : 'I am hungry. I will have half of the lasagna.', { act: 'point' });
      await t.build({ id: 'serve', by: 'e', q: `Serve him ${fig}. Pick the pieces, then press Done.`, items: pan.bits.map((n, i) => ({ t: ['Back left', 'Back right', 'Front left', 'Front right'][i], node: n })), toggle: true, change: (i, on) => { pan.bits[i].to = [pan.bits[i].home[0], on ? .07 : .012, pan.bits[i].home[2]]; pan.bits[i].glow = on ? .18 : 0; },
        status: s => `${s.length} of 4 pieces`, ok: s => s.length === want, hint: L2 ? 'Three quarters means 3 of the 4 equal pieces.' : 'Half means the same on both sides. Leave as much as you take.', wrong: async s => t.say('e', s.length < want ? `That is ${['nothing yet', 'one quarter', 'two quarters, which is half'][s.length]}. He wants more.` : s.length === 4 ? 'That is the whole lasagna. Leave some.' : 'That is a bit too much. He wants half.') });
      t.cheer(); for (const x of pan.bits) if (x.glow) x.to = [.3, .2, -.1]; await t.wait(500); for (const x of pan.bits) if (x.glow) x.vis = false; t.sfx('munch');
      await t.say('b', L2 ? 'Three quarters. Excellent. The last quarter was cold anyway.' : 'I asked for half. You gave me two quarters. I will allow it.'); await t.say('e', L2 ? 'He ate 3 quarters. 1 quarter is left. 3 and 1 make 4.' : 'Two quarters and one half are the same amount.');
      await t.say('p', 'So the lasagna was all here. That is not our missing quarter.', { act: 'shrug' }); await found(t, 'p', 'A piece of the picture, under the pan. It has sauce on it.', [-.07, T.top + .05, .1]);
    }

    /* ---------- 71: a quarter of a dollar ---------- */
    async function cfo(t, L2) {
      await t.scene('cfo'); const T = table(.5, .26, { x: -.08, z: .1, c: 'wood' }); t.add(T); e.at(-.42, -.1); p.at(.2, -.05); b.at(.42, .04); t.enter(e, p, b); await t.wait(500);
      await t.say('p', 'My office is half of this floor. I rent the other half to myself.', { act: 'point' }); await t.say('p', 'The rent is one quarter. I am very strict. I am also late.');
      const V = [1, 5, 10, 25], row = V.map((v, i) => coin(v, { p: [-.24 + i*.107, T.top + .052, .16], s: 1.12, pr: .055, pop: .1 + i*.07 })); t.add(...row);
      await t.say('b', 'A quarter is the shiniest coin. Simple.'); 
      await t.ask({ id: 'coin', by: 'e', q: 'One of these coins is called a quarter. Which one?', options: V.map((v, i) => ({ t: v + '¢', say: [COINS[v].name], node: row[i] })), right: 3, letters: false, hint: 'It is the biggest of these four. It is worth 25 cents.',
        wrong: async i => { t.show(row[i]); await t.say('e', `That is a ${COINS[V[i]].name}. It is worth ${V[i]} cent${V[i] === 1 ? '' : 's'}. A quarter is worth 25.`); } });
      t.cheer(); t.lift([row[3]]); await t.say('e', 'Yes. A quarter is worth 25 cents.'); await t.say('p', 'Not that one. That one is my favorite. It is glued down.');
      await t.say('p', L2 ? 'Pay my rent with other coins. I like exactly 4 coins. It feels like a quarter.' : 'Pay my rent with other coins. They must add up to 25 cents.', { act: 'nod' });
      row[3].vis = false; row.slice(0, 3).forEach((c, i) => { c.to = [-.27 + i*.09, T.top + .046, .19]; }); const env = card(cut('rent', 300, 190, c => { round(c, 8, 8, 284, 174, 10, '#fff6df', '#c9a25e', 5); path(c, [[10, 12], [150, 104], [290, 12]], null, '#c9a25e', 5); words(c, 'RENT 25¢', 150, 142, FONT(44, 900), '#5a2a0c'); }), .2, .05, T.top, .06, { pop: 0 }); t.add(env); const paid = [];
      await t.build({ id: 'make', by: 'e', q: L2 ? 'Make 25 cents with exactly 4 coins.' : 'Make 25 cents. Pick coins, then press Done.', items: [1, 5, 10].map((v, i) => ({ t: v + '¢', node: row[i], v })), max: 12, change: (i, on, sel) => { if (on) { const v = [1, 5, 10][i], c = coin(v, { p: row[i].p.slice() }), k = paid.length; c.to = [-.09 + (k % 6)*.056, T.top + .04 + (k/6 | 0)*.07, .15 + (k/6 | 0)*-.03]; t.add(c); paid.push(c); t.sfx('coin'); } else { const c = paid.pop(); if (c) t.drop(c); } },
        status: s => { const n = s.reduce((a, i) => a + [1, 5, 10][i], 0); return L2 ? `${s.length} coin${s.length === 1 ? '' : 's'}, ${n}¢` : `${n}¢ so far`; }, ok: s => s.reduce((a, i) => a + [1, 5, 10][i], 0) === 25 && (!L2 || s.length === 4), hint: L2 ? 'Start with one 10. Then you need 15 more, from 3 coins that are the same.' : 'Try 10 and 10. That is 20. What is missing?',
        wrong: async s => { const n = s.reduce((a, i) => a + [1, 5, 10][i], 0); if (n > 25) { await t.say('p', 'Too much. I love it.'); await t.say('e', 'That is more than 25 cents. Take some back.'); } else if (n < 25) await t.say('e', 'That is not 25 cents yet. Add some more.'); else await t.say('e', 'That is 25 cents. But he wants exactly 4 coins.'); } });
      t.cheer(); await t.say('p', 'Rent is paid. I have paid me. I am rich, and I am also poorer.', { act: 'cheer' }); for (const c of paid) t.drop(c); t.drop(env); row.forEach(c => t.drop(c));
      const Q = [0, 1, 2, 3].map(i => coin(25, { p: [-.24 + i*.105, T.top + .05, .16], pop: i*.12 })); t.add(...Q);
      if (!L2) await t.ask({ id: 'dollar', by: 'e', q: 'Last one here. How many quarters make one whole dollar?', options: [{ t: '2', say: ['two'] }, { t: '4', say: ['four', 'for'] }, { t: '10', say: ['ten'] }], right: 1, hint: 'A dollar is 100 cents. Count by 25: 25, 50, 75...',
        wrong: async i => t.say('e', i === 0 ? '2 quarters are 50 cents. That is half of a dollar.' : '10 quarters are more than 2 dollars. Think of 4 equal parts.') });
      else await t.ask({ id: 'dollar', by: 'e', q: 'He gives you three quarters of a dollar for helping. How many cents is that?', options: [{ t: '50¢', say: ['fifty', '50'] }, { t: '75¢', say: ['seventy five', '75'] }, { t: '34¢', say: ['thirty four', '34'] }], right: 1, hint: 'Count by 25, three times.', wrong: async i => t.say('e', i === 0 ? '50 cents is only two quarters. Add one more.' : 'Three quarters means 25, and 25, and 25.') });
      t.cheer(); const tags = []; for (let i = 0; i < (L2 ? 3 : 4); i++) { const l = label(['25¢', '50¢', '75¢', '$1'][i], .032, '#fff', { bg: COL4[i] }); l.p = [Q[i].p[0], T.top + .125, .16]; l.order = 3; t.add(l); tags.push(l); t.sfx('coin'); await t.wait(420); }
      await t.say('e', L2 ? '25, 50, 75. And one more quarter would make a dollar.' : '25, 50, 75, one dollar. The coin is called a quarter because it is a quarter of a dollar.'); await t.say('p', 'All my quarters are here. So it is not that one either.'); await found(t, 'p', 'Look. A piece of the picture, in my drawer. Next to my other phone.', [-.05, T.top + .05, .1]);
    }

    /* ---------- 75: a quarter of an hour ---------- */
    async function ceo(t, L2) {
      await t.scene('ceo'); const C = bigClock(), K = katana(); t.add(C, K); t.guest('k', K); e.at(-.42, 0); b.at(.24, .06); p.at(.42, .1); t.enter(e, b, p); await t.wait(600);
      await t.say('b', 'Stū-born. I heard you say my name in the elevator.'); await t.say('b', 'This is my office. This is my clock.', { act: 'point' }); await t.say('b', 'Second lunch is at a quarter past 3. That is 3:25. A quarter is 25.');
      await t.say('k', 'It is not.'); await t.say('b', 'The sword has opinions. Ignore the sword.');
      await t.turn(C, 3, 0); await t.say('e', 'It is 3 o’clock now. The long red hand points straight up.');
      await t.ask({ id: 'turn', by: 'e', q: 'Turn the long hand a quarter of the way around. Which number will it point to?', options: [{ t: '3', say: ['three'], node: C.marks[1] }, { t: '6', say: ['six'], node: C.marks[2] }, { t: '9', say: ['nine'], node: C.marks[3] }], right: 0, letters: false, hint: 'Cut the clock into 4 equal parts, like the lasagna. Go to the end of the first part.',
        wrong: async i => { await t.turn(C, 3, [0, 30, 45][i]); C.wedges.forEach((w, k) => w.a = k <= i ? .4 : 0); await t.say('e', i === 1 ? 'That is half of the way around. Two quarters.' : 'That is three quarters of the way around.'); C.wedges.forEach(w => w.a = 0); await t.turn(C, 3, 0); } });
      t.cheer(); C.wedges[0].a = .5; await t.turn(C, 3, 15); await t.say('e', 'Yes. One quarter of the clock.');
      await t.ask({ id: 'mins', by: 'e', q: 'A whole hour is 60 minutes. How many minutes is a quarter of an hour?', options: [{ t: '25', say: ['twenty five'] }, { t: '15', say: ['fifteen'] }, { t: '4', say: ['four'] }], right: 1, hint: 'Each number on the clock is 5 minutes. Count by 5: to the 1, to the 2, to the 3.',
        wrong: async i => { if (i === 0) await t.say('b', 'Correct. 25. As I said.'); for (const [k, f] of C.fives.entries()) { f.a = 1; t.sfx('tick'); await t.wait(330); } await t.say('e', i === 0 ? 'He means the coin. A quarter of a dollar is 25. A quarter of an hour is different. Count with me: 5, 10, 15.' : '4 is how many quarters there are. Count the minutes: 5, 10, 15.'); } });
      t.cheer(); C.fives.forEach(f => f.a = 1); await t.say('e', '5, 10, 15. A quarter of 60 minutes is 15 minutes.'); await t.say('k', 'Told him.');
      if (!L2) await t.ask({ id: 'time', by: 'e', q: 'So when is second lunch? What time is a quarter past 3?', options: [{ t: '3:25', say: ['three twenty five', '325'] }, { t: '3:04', say: ['three oh four', '304'] }, { t: '3:15', say: ['three fifteen', '315', 'fifteen'] }], right: 2, hint: 'It is 3 o’clock and 15 minutes more.', wrong: async i => t.say('e', i === 0 ? 'That is what he says. But a quarter of an hour is 15 minutes, not 25.' : '3:04 is only 4 minutes past 3.') });
      else { C.fives.forEach(f => f.a = 0); C.wedges[0].a = 0; await t.say('p', 'I have a meeting at a quarter TO 4. I am hoping to miss it.'); await t.ask({ id: 'time', by: 'e', q: 'What time is a quarter to 4?', options: [{ t: '4:15', say: ['four fifteen', '415'] }, { t: '3:45', say: ['three forty five', '345'] }, { t: '3:15', say: ['three fifteen', '315'] }], right: 1, hint: 'It is not 4 yet. A quarter of an hour is still missing.', wrong: async i => t.say('e', i === 0 ? 'That is a quarter past 4. “To” means it is not 4 yet.' : 'That is a quarter past 3. Keep going until one quarter is left.') }); }
      t.cheer(); if (L2) { await t.turn(C, 3, 45); C.wedges[3].a = .5; await t.say('e', 'Yes. 3:45. One quarter of an hour to go.'); }
      await t.say('b', L2 ? 'I have been late for everything. It was a good strategy.' : 'So I have been 10 minutes late, every day. Ten excellent minutes.'); await t.say('p', 'No missing quarter here. The clock has all four.'); await found(t, 'k', 'I was sitting on a piece of the picture. Swords cannot sit. I managed.', [.27, .47, -.2]);
    }

    /* ---------- 70: a quarter of a year ---------- */
    async function decide(t, L2) {
      await t.scene('decide'); const Y = node({ p: [-.06, .01, -.24], s: 1.06 }); t.add(Y); const grid = i => [(i % 6 - 2.5)*.122, .345 - (i/6 | 0)*.105, .01], M = MONTHS.map((m, i) => node({ geo: 'face', s: [.108, .081, 1], p: grid(i), tex: monthTile(i), lit: 0, pr: .055, pop: i*.03 })); Y.kids.push(...M);
      e.at(-.46, .06); b.at(.355, .02); p.at(.475, .14); t.enter(e, b, p); await t.wait(700);
      await t.say('p', 'Maybe we lost a quarter of a year. Companies have those.'); await t.say('b', 'A year has 12 months. It has 4 quarters. So a quarter is 4 months. Simple.', { act: 'point' });
      const groups = n => { M.forEach((m, i) => { const g = Math.floor(i/n), k = i % n; m.to = g < 4 ? [(g - 1.5)*.18 + (n > 3 ? (k % 2 - .5)*.085 : 0), n > 3 ? .33 - (k >> 1)*.075 : .375 - k*.082, .01] : m.p.slice(); m.s = n > 3 ? [.08, .06, 1] : [.108, .081, 1]; m.tex = monthTile(i, COL4[g]); }); };
      const reset = () => M.forEach((m, i) => { m.to = grid(i); m.s = [.108, .081, 1]; m.tex = monthTile(i); });
      await t.ask({ id: 'split', by: 'e', q: 'Share 12 months between 4 equal groups. How many months are in each group?', options: [{ t: '4', say: ['four', 'for'] }, { t: '3', say: ['three'] }, { t: '6', say: ['six'] }], right: 1, hint: 'Give each group one month at a time, until none are left.',
        wrong: async i => { if (i === 0) await t.say('b', 'Correct. 4.'); groups(i === 0 ? 4 : 6); t.sfx('whoosh'); await t.wait(700); await t.say('e', i === 0 ? 'With 4 in each group, the last group gets nothing. That is not fair, and not equal.' : 'With 6 in each group, there are only 2 groups. Those are halves.'); reset(); await t.wait(500); } });
      groups(3); t.sfx('whoosh'); t.cheer(); await t.wait(600); await t.say('e', 'Yes. 4 groups of 3. A quarter of a year is 3 months.'); await t.say('b', 'I said 3. In a way.'); reset(); await t.wait(500);
      const want = L2 ? [9, 10, 11] : [0, 1, 2], names = want.map(i => LONG[i]);
      await t.build({ id: 'first', by: 'e', q: `Pick the ${L2 ? 'last' : 'first'} quarter of the year. Then press Done.`, items: MONTHS.map((m, i) => ({ t: m, node: M[i] })), toggle: true, change: (i, on) => { M[i].tex = monthTile(i, on ? COL4[i/3 | 0] : ''); t.sfx('tick'); }, status: s => `${s.length} month${s.length === 1 ? '' : 's'}`, ok: s => s.length === 3 && want.every(i => s.includes(i)), hint: L2 ? 'The last 3 months. The year ends with December.' : 'The first 3 months. The year begins with January.',
        wrong: async s => t.say('e', s.length !== 3 ? 'A quarter of a year is 3 months. Count yours again.' : `3 months, good. But the ${L2 ? 'last' : 'first'} 3 are next to each other, at the ${L2 ? 'end' : 'start'}.`) });
      t.cheer(); await t.say('e', `${names[0]}, ${names[1]}, ${names[2]}. That is the ${L2 ? 'last' : 'first'} quarter of the year.`);
      if (!L2) await t.ask({ id: 'last', by: 'e', q: 'Which month is in the last quarter of the year?', options: [{ t: 'March', say: ['march'] }, { t: 'December', say: ['december'] }, { t: 'June', say: ['june'] }], right: 1, hint: 'Look at the very end of the year.', wrong: async i => t.say('e', i === 0 ? 'March is in the first quarter. Look at the end of the year.' : 'June is right before the middle of the year. Look at the end.') });
      else await t.ask({ id: 'last', by: 'e', q: 'How many months are three quarters of a year?', options: [{ t: '3', say: ['three'] }, { t: '6', say: ['six'] }, { t: '9', say: ['nine'] }], right: 2, hint: 'One quarter is 3 months. You need three of those.', wrong: async i => t.say('e', i === 0 ? '3 months is only one quarter.' : '6 months is two quarters. That is half a year.') });
      groups(3); t.cheer(); await t.wait(500); await t.say('p', 'Four quarters. All here. We did not lose any of the year.'); await t.say('b', 'I would have noticed. I notice everything. Later.'); await found(t, 'p', 'A piece of the picture was behind December. December hides everything.', [.3, .3, -.2]);
    }

    /* ---------- the four pieces make a whole ---------- */
    async function together(t) {
      await t.scene('lobby'); e.at(-.4, 0); b.at(.32, -.02); p.at(.45, .08); e.floor(1); t.enter(e, b, p); await t.photo.big(); t.sfx('star'); await t.wait(400);
      await t.say('e', 'Four quarters. One whole picture.', { act: 'nod' });
      await t.ask({ id: 'where', by: 'e', q: 'Look at the picture. Where is the missing quarter?', options: [{ t: 'In the clock', say: ['clock'] }, { t: 'In the lasagna', say: ['lasagna'] }, { t: 'In the vending machine', say: ['vending', 'machine', 'snack', 'snacks'] }], right: 2, hint: 'Look for the shiny coin at the bottom.', wrong: async () => t.say('e', 'Look again. There is a shiny coin at the bottom of something red.') });
      t.cheer(); await t.say('p', 'Oh. I bought chips. I remember now. They were very good chips.', { act: 'shrug' }); await t.say('b', 'So it was a quarter of a dollar. I said that first.'); await t.say('e', 'He did not. Level 2, everyone.'); t.photo.away();
    }

    /* ---------- 2: the vending machine ---------- */
    async function finale(t) {
      await t.scene('snack'); const V = vending(); t.add(V); t.guest('v', V); e.at(-.4, .06); e.floor(2); b.at(.24, .02); p.at(.41, .1); t.enter(e, b, p); await t.wait(600);
      await t.say('v', 'Hello. I do not take money. I only take kind words.'); await t.say('b', 'I do not give compliments. I receive them.'); await t.say('p', 'How much is a compliment? Is there a discount?', { act: 'shrug' });
      let kind = false; while (!kind) { const r = await t.ask({ by: 'e', q: t.hears ? 'Checker, say something kind to the machine. Out loud, or pick one.' : 'Checker, say something kind to the machine.', options: [{ t: 'You are very helpful', say: ['helpful'], }, { t: 'I like your buttons', say: ['buttons', 'like', 'love'] }, { t: 'Give it back now', say: ['give'] }], free: true });
        if (r.i === 2 || r.rude) { await t.say('v', 'That was not a compliment. That was a sentence.'); await t.say('e', 'Try again. Say something you would like to hear yourself.'); } else kind = true; }
      V.happy(); t.sfx('star'); await t.say('v', 'Oh. Nobody ever says that. Thank you.'); const Q = coin(25, { p: [-.09, .075, .02], s: .01 }); t.add(Q); t.sfx('clunk'); t.roll(Q, [-.02, .075, .2], 1.7); await t.wait(1300); t.cheer(true); await t.say('p', 'The missing quarter. A quarter of a dollar. Not of a lasagna, an hour or a year.', { act: 'cheer' });
      await t.ask({ id: 'big', by: 'e', q: 'One last check. A coin, a lasagna, a clock, a year. What makes something a quarter?', options: [{ t: 'It is small and round', say: ['small', 'round'] }, { t: 'It is one of 4 equal parts', say: ['equal', 'four', 'parts'] }, { t: 'It is worth 25 cents', say: ['cents', 'worth'] }], right: 1, hint: 'What was the same about all of them? How many parts, and how big?', wrong: async i => t.say('e', i === 0 ? 'A quarter of a year is not small, and not round.' : 'Only the coin is worth 25 cents. A quarter of a lasagna is worth more, to him.') });
      t.cheer(); await t.say('e', 'Yes. One of 4 equal parts. Of anything.', { act: 'nod' }); await t.say('b', 'That is what I have been saying all day.');
      const r = await t.ask({ by: 'e', q: 'You found the quarter, so you decide. Who gets it?', options: [{ t: 'Stephen Stubborn', say: ['stubborn'], node: Object.assign(b.root, { pr: .12 }) }, { t: 'Stephen Stupid', say: ['stupid'], node: Object.assign(p.root, { pr: .12 }) }, { t: 'Me, the Checker', say: ['me', 'checker', 'mine', 'i do'] }] });
      if (r.i === 0) { t.roll(Q, [.2, .1, .16], .8); await t.wait(700); await t.say('b', 'You said my name. Stū-born. That was a reminder.', { act: 'point' }); await t.say('b', 'A quarter. This can be improved.'); t.sfx('whoosh'); t.drop(Q); const bits = [0, 1, 2, 3].map(i => node({ p: [.14 + i*.05, .09, .17], s: .034, r: [0, 0, 0], kids: [node({ geo: 'wedge', tex: plain('#c9d0db'), s: [1, 1, 1], r: [0, 0, 0] })] })); t.add(...bits); await t.say('b', 'I have cut it into four equal parts. Now we have a quarter of a quarter. Four times.', { act: 'cheer' }); await t.say('e', 'They were equal, this time. He is learning. Do not tell him.'); }
      if (r.i === 1) { t.roll(Q, [.36, .1, .18], .9); await t.wait(700); await t.say('p', 'I will invest it at once.', { act: 'nod' }); t.roll(Q, [-.03, .11, .02], .8); await t.wait(800); t.drop(Q); t.sfx('clunk'); await t.say('v', 'Kind words only. But thank you.'); await t.say('p', 'It is gone again. I will write it down. “Missing: a quarter.”', { act: 'cheer' }); await t.say('e', 'Of what, Stephen? Of what?'); }
      if (r.i === 2) { t.roll(Q, [-.12, .14, .26], .8); await t.wait(700); Q.s = 1.6; await t.say('e', 'Your first pay, Checker. A quarter of a dollar. I checked.', { act: 'nod' }); await t.say('b', 'We are paying people now? Excellent. I decided that.'); await t.say('p', 'I will call it a loss. No. A deferred win.', { act: 'shrug' }); }
      t.cheer(true); await t.say('e', 'Thank you, Checker. I will remember you. I know who you are.', { act: 'hop' }); return { ending: r.i };
    }
  },
};
