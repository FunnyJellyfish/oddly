/* =====================================================================
   STORY CAST — the paper actors of oStory: Stephen Stubborn, Stephen Stupid (no relation) and the Elevator.
   Each is drawn here with code. An actor is a stage node (story-stage.js) with a few moves:
     talk(on)     its mouth moves while it speaks         act(name)   a gesture: 'point', 'shrug', 'hop', 'nod', 'no', 'cheer', 'cross'
     to(x, z)     walks there, hopping like a puppet      tick(dt)    every frame
   ===================================================================== */
import { node, paper, card, shadow, round, oval, path, words, fade, FONT, ease } from './story-stage.js';

const SKIN = '#eeb48c', SKIN2 = '#d89468', HAIR = '#2f2019', HAIR2 = '#54392a', SUIT = '#2b2d3d', SUIT2 = '#1f2130', INK = '#2a1c1a';

/* ---------- a Stephen: 400 x 640, feet at the bottom ---------- */
function torso(c, tie, tie2, crossed) {
  round(c, 128, 470, 64, 150, 14, SUIT2); round(c, 208, 470, 64, 150, 14, SUIT2); oval(c, 150, 618, 46, 17, '#15161f'); oval(c, 250, 618, 46, 17, '#15161f');                 // trousers and shoes
  path(c, [[104, 345], [112, 300, 170, 292], [230, 292], [288, 300, 296, 345], [290, 510], [200, 526, 110, 510]], SUIT);
  path(c, [[160, 292], [200, 420], [240, 292]], '#fbfbff'); path(c, [[187, 304], [213, 304], [221, 326], [214, 336], [226, 412], [200, 440], [174, 412], [186, 336], [179, 326]], tie);
  path(c, [[186, 336], [214, 336]], null, tie2, 5); for (let i = 0; i < 4; i++) path(c, [[180 + i*3, 366 + i*18], [220 - i*3, 356 + i*18]], null, tie2, 3);
  path(c, [[160, 292], [138, 344], [162, 362], [152, 378], [200, 448], [160, 292]], SUIT2); path(c, [[240, 292], [262, 344], [238, 362], [248, 378], [200, 448], [240, 292]], SUIT2);
  oval(c, 200, 474, 6, 6, '#11121a'); oval(c, 200, 500, 6, 6, '#11121a');
  if (crossed) { c.save(); for (const [x0, x1, y0, y1] of [[298, 128, 396, 440], [102, 272, 398, 438]]) { path(c, [[x0, y0 - 56], [x0 + (x0 > 200 ? 12 : -12), y0 + 30, x0 > 200 ? 262 : 138, y0 + 38], [x1, y1]], null, SUIT2, 54); path(c, [[x0, y0 - 56], [x0 + (x0 > 200 ? 10 : -10), y0 + 28, x0 > 200 ? 262 : 138, y0 + 36], [x1, y1]], null, '#34374a', 44); }
    path(c, [[262, 442], [274, 434]], null, '#fbfbff', 40); oval(c, 292, 424, 24, 20, SKIN); for (let i = 0; i < 3; i++) path(c, [[282 + i*9, 414], [290 + i*8, 432]], null, SKIN2, 3); c.restore(); }
}
function arm(c, w, hold) {
  path(c, [[w/2, 34], [w/2 + 4, 110, w/2, 176]], null, SUIT2, 54); path(c, [[w/2, 34], [w/2 + 4, 110, w/2, 176]], null, '#34374a', 44); path(c, [[w/2 - 20, 186], [w/2 + 20, 186]], null, '#fbfbff', 14); oval(c, w/2, 212, 25, 26, SKIN); oval(c, w/2 - 20, 204, 9, 15, SKIN, null, 0, .5);
  if (hold === 'point') { path(c, [[w/2, 220], [w/2 + 2, 252]], null, SKIN, 14); }
}
// the arm that never puts the calculator down: elbow out, hand in front of the chest. 190 x 210, shoulder at the top right
function calcArm(c) {
  path(c, [[150, 34], [186, 78, 168, 128]], null, SUIT2, 54); path(c, [[168, 128], [120, 146, 92, 112]], null, SUIT2, 54); path(c, [[150, 34], [184, 78, 166, 126]], null, '#34374a', 44); path(c, [[166, 126], [120, 143, 94, 113]], null, '#34374a', 44); path(c, [[102, 96], [82, 122]], null, '#fbfbff', 14);
  c.save(); c.translate(62, 74); c.rotate(-.16); round(c, -40, -62, 80, 112, 10, '#17181f', '#4b4e60', 4); round(c, -31, -53, 62, 28, 4, '#b9c9a0'); words(c, '+0.25', 0, -38, FONT(21, 800), '#1c2416'); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) round(c, -31 + x*16, -17 + y*15, 13, 11, 3, x === 3 ? '#ff9d2e' : '#5a5e72'); c.restore();
  oval(c, 76, 118, 25, 21, SKIN); for (let i = 0; i < 3; i++) path(c, [[50, 104 + i*11], [68, 106 + i*11]], null, SKIN, 11); for (let i = 0; i < 2; i++) path(c, [[48, 110 + i*11], [64, 112 + i*11]], null, SKIN2, 2.5);
}
// who: 'b' Stubborn, 'p' Stupid. mouth 0 shut, 1 open, 2 wide. 320 x 360
function head(c, who, mouth, blink) {
  const B = who === 'b', x = 160;
  round(c, x - 32, 268, 64, 78, 20, SKIN2);
  oval(c, x - 100, 186, 20, 30, SKIN, SKIN2, 4); oval(c, x + 100, 186, 20, 30, SKIN, SKIN2, 4);
  path(c, [[62, 170], [58, 60, 160, 56], [262, 60, 258, 170], B ? [260, 250, 212, 292] : [262, 256, 206, 294], [160, 312, B ? 108 : 114, B ? 292 : 294], [60, 250, 62, 170]], SKIN);
  oval(c, x - 62, 232, 24, 14, 'rgba(240,110,90,.22)'); oval(c, x + 62, 232, 24, 14, 'rgba(240,110,90,.22)');
  // hair: swept back and a little too good
  path(c, B ? [[56, 178], [36, 90, 84, 44], [128, 6, 206, 18], [286, 28, 270, 178], [262, 150, 250, 122], [214, 92, 178, 104], [126, 118, 84, 104], [68, 134, 64, 178]] : [[56, 182], [34, 92, 92, 42], [150, 4, 224, 26], [288, 52, 268, 182], [262, 146, 246, 116], [170, 122, 112, 82], [84, 112, 66, 182]], HAIR);
  for (const l of B ? [[[92, 78], [150, 36, 222, 50]], [[88, 96], [150, 60, 244, 84]]] : [[[112, 66], [170, 34, 234, 62]], [[124, 84], [180, 70, 246, 96]]]) path(c, l, null, HAIR2, 7);
  // eyes
  const ey = 178; for (const s of [-1, 1]) { const ex = x + s*42;
    if (blink) path(c, [[ex - 17, ey + 2], [ex, ey + 12, ex + 17, ey + 2]], null, INK, 6); else { oval(c, ex, ey, 18, B ? 15 : 19, '#fff'); oval(c, ex + (B ? 0 : 1), ey + 1, 10, 11, '#5b3a24'); oval(c, ex + (B ? 0 : 1), ey + 1, 5.5, 6.5, '#120c0a'); oval(c, ex + 4, ey - 4, 3.4, 3.4, '#fff'); if (B) path(c, [[ex - 22, ey - 18], [ex + 22, ey - 18], [ex + 20, ey - 6], [ex - 20, ey - 6]], SKIN); path(c, [[ex - 18, ey - (B ? 6 : 12)], [ex, ey - (B ? 9 : 24), ex + 18, ey - (B ? 6 : 12)]], null, INK, 5); }
    if (B) path(c, [[ex - s*26, ey - 19], [ex + s*28, ey - 32], [ex + s*30, ey - 22], [ex - s*22, ey - 7]].map(p => p), HAIR); else path(c, [[ex - 22, ey - 32], [ex, ey - 48, ex + 22, ey - 32]], null, HAIR, 11); }
  if (!B) { for (const s of [-1, 1]) oval(c, x + s*42, ey + 2, 32, 32, 'rgba(255,255,255,.16)', '#6a5638', 5); path(c, [[x - 11, ey - 2], [x, ey - 9, x + 11, ey - 2]], null, '#6a5638', 5); path(c, [[x - 74, ey - 4], [x - 98, ey - 10]], null, '#6a5638', 5); path(c, [[x + 74, ey - 4], [x + 98, ey - 10]], null, '#6a5638', 5); }
  path(c, [[x - 3, 196], [x - 16, 226, x + 1, 230], [x + 12, 230, x + 14, 222]], null, SKIN2, 6);
  if (B) {
    if (mouth) { oval(c, x, 270, mouth === 1 ? 17 : 25, mouth === 1 ? 9 : 14, '#6b1f22'); oval(c, x, 277, mouth === 1 ? 9 : 15, 5, '#e2747a'); } else path(c, [[x - 20, 270], [x, 266, x + 20, 270]], null, '#8d4a3a', 6);
    path(c, [[x, 238], [x + 22, 230, x + 50, 250], [x + 70, 262, x + 82, 238], [x + 88, 268, x + 56, 272], [x + 20, 272, x, 256], [x - 20, 272, x - 56, 272], [x - 88, 268, x - 82, 238], [x - 70, 262, x - 50, 250], [x - 22, 230, x, 238]], HAIR); path(c, [[x + 10, 246], [x + 34, 248, x + 56, 262]], null, HAIR2, 4); path(c, [[x - 10, 246], [x - 34, 248, x - 56, 262]], null, HAIR2, 4);
  } else if (mouth) { path(c, [[x - (mouth === 1 ? 30 : 40), 250], [x, 258, x + (mouth === 1 ? 30 : 40), 250], [x + 30, 250 + mouth*20, x, 254 + mouth*17], [x - 30, 250 + mouth*20, x - (mouth === 1 ? 30 : 40), 250]], '#6b1f22', INK, 4); path(c, [[x - 24, 253], [x, 259, x + 24, 253], [x + 20, 261], [x - 20, 261]], '#fff'); }
  else path(c, [[x - 40, 248], [x, 280, x + 40, 248]], null, INK, 6);
}

/* ---------- Vincenzo: a friend, not an employee. His hair does this by itself ---------- */
const LINEN = '#e9dcc3', LINEN2 = '#cdbb9a', TAN = '#d9985f', TAN2 = '#b97842';
function torsoV(c) {
  round(c, 128, 470, 64, 150, 14, '#3a3f57'); round(c, 208, 470, 64, 150, 14, '#3a3f57'); oval(c, 150, 618, 46, 17, '#6b4326'); oval(c, 250, 618, 46, 17, '#6b4326');
  path(c, [[104, 345], [112, 300, 170, 292], [230, 292], [288, 300, 296, 345], [290, 510], [200, 526, 110, 510]], LINEN); path(c, [[160, 292], [196, 430], [204, 430], [240, 292]], '#fff'); path(c, [[172, 290], [200, 372], [228, 290]], TAN);
  path(c, [[158, 290], [142, 330], [182, 352], [178, 300]], '#fff', '#d9d3c6', 3); path(c, [[242, 290], [258, 330], [218, 352], [222, 300]], '#fff', '#d9d3c6', 3); path(c, [[150, 294], [130, 350], [156, 366], [146, 382], [196, 450], [158, 330]], LINEN2); path(c, [[250, 294], [270, 350], [244, 366], [254, 382], [204, 450], [242, 330]], LINEN2); oval(c, 200, 480, 6, 6, '#8b7a58');
}
function armV(c) { path(c, [[50, 34], [54, 110, 50, 176]], null, LINEN2, 54); path(c, [[50, 34], [54, 110, 50, 176]], null, LINEN, 44); path(c, [[30, 186], [70, 186]], null, '#fff', 14); oval(c, 50, 212, 25, 26, TAN); oval(c, 30, 204, 9, 15, TAN, null, 0, .5); }
function headV(c, mouth, blink) {
  const x = 160, ey = 184; path(c, [[58, 214], [22, 206, 34, 168], [10, 138, 34, 108], [28, 66, 74, 52], [104, 8, 164, 14], [226, 2, 254, 46], [300, 62, 290, 106], [312, 138, 288, 168], [298, 206, 262, 214]], HAIR); round(c, x - 32, 270, 64, 76, 20, TAN2);
  oval(c, x - 98, 192, 19, 29, TAN, TAN2, 4); oval(c, x + 98, 192, 19, 29, TAN, TAN2, 4); path(c, [[64, 176], [62, 76, 160, 72], [258, 76, 256, 176], [260, 252, 210, 294], [160, 314, 110, 294], [60, 252, 64, 176]], TAN); oval(c, x - 62, 238, 24, 13, 'rgba(235,100,80,.2)'); oval(c, x + 62, 238, 24, 13, 'rgba(235,100,80,.2)');
  path(c, [[60, 178], [44, 60, 160, 40], [276, 60, 262, 178], [254, 120, 214, 108], [160, 90, 108, 108], [66, 122, 60, 178]], HAIR);
  for (const l of [[[62, 104], [88, 44, 150, 30]], [[94, 88], [126, 54, 176, 48]], [[190, 30], [250, 44, 268, 116]], [[40, 126], [34, 150, 46, 176]], [[282, 126], [288, 150, 274, 176]]]) path(c, l, null, HAIR2, 8); path(c, [[104, 58], [140, 32, 186, 34]], null, 'rgba(255,255,255,.85)', 8); path(c, [[214, 46], [236, 56, 246, 74]], null, 'rgba(255,255,255,.6)', 6);
  for (const s of [-1, 1]) { const ex = x + s*42; if (blink) path(c, [[ex - 17, ey + 2], [ex, ey + 12, ex + 17, ey + 2]], null, INK, 6); else { oval(c, ex, ey, 17, 16, '#fff'); oval(c, ex, ey + 1, 10, 11, '#4a2f1c'); oval(c, ex, ey + 1, 5.5, 6.5, '#120c0a'); oval(c, ex + 4, ey - 4, 3.4, 3.4, '#fff'); path(c, [[ex - 18, ey - 9], [ex, ey - 19, ex + 18, ey - 9]], null, INK, 5); } path(c, [[ex - 24, ey - 28], [ex, ey - 42, ex + 24, ey - 28]], null, HAIR, 13); }
  path(c, [[x - 3, 200], [x - 16, 232, x + 1, 236], [x + 12, 236, x + 14, 228]], null, TAN2, 6);
  if (mouth) { const w = mouth === 1 ? 32 : 42; path(c, [[x - w, 254], [x, 264, x + w, 254], [x + 32, 254 + mouth*20, x, 258 + mouth*17], [x - 32, 254 + mouth*20, x - w, 254]], '#6b1f22', INK, 4); path(c, [[x - 26, 257], [x, 264, x + 26, 257], [x + 22, 266], [x - 22, 266]], '#fff'); } else { path(c, [[x - 42, 252], [x, 262, x + 42, 252], [x, 296, x - 42, 252]], '#fff', INK, 5); }
}
// a hat from the wanted poster
const hat = () => paper('st-hat', 420, 210, c => { path(c, [[118, 150], [112, 30, 168, 22], [210, 44, 252, 22], [308, 30, 302, 150]], '#7a4a26'); path(c, [[114, 120], [210, 146, 306, 120], [304, 150], [210, 174, 116, 150]], '#3a2212'); path(c, [[12, 128], [70, 196, 210, 188], [350, 196, 408, 128], [352, 158, 300, 148], [210, 172, 120, 148], [68, 158, 12, 128]], '#8d5930'); path(c, [[150, 60], [166, 40, 184, 46]], null, '#a87443', 7); }, { edge: 9 });

/* ---------- moves every actor shares ---------- */
function actor(root, inner, bits) {
  const A = { root, talking: false, t: Math.random()*9, act0: null, k: 0, go: null, blinkT: 2, mouthT: 0, mouth: 0, blink: false };
  A.talk = on => { A.talking = on; if (!on) { A.mouth = 0; bits.face(0, A.blink); } };
  A.act = (name, hold = 0) => { A.act0 = name; A.k = 0; A.hold = hold; };
  A.at = (x, z = 0) => { root.p[0] = x; root.p[2] = z; A.go = null; };
  A.to = (x, z = root.p[2]) => { A.go = { x0: root.p[0], z0: root.p[2], x, z, t: 0, T: Math.max(.35, Math.abs(x - root.p[0])*2.1 + Math.abs(z - root.p[2])) }; };
  A.tick = dt => {
    A.t += dt; let y = 0, rz = Math.sin(A.t*1.3)*.012, ry = Math.sin(A.t*.7)*.06, sy = 1 + Math.sin(A.t*2.1)*.006;
    A.blinkT -= dt; if (A.blinkT < 0) { A.blink = !A.blink; A.blinkT = A.blink ? .12 : 1.6 + Math.random()*3.4; bits.face(A.mouth, A.blink); }
    if (A.talking) { A.mouthT -= dt; if (A.mouthT < 0) { const L = A.level; A.mouthT = L == null ? .075 + Math.random()*.08 : .055; const m = L == null ? (A.mouth + 1 + (Math.random()*2 | 0)) % 3 : L < .025 ? 0 : L < .11 ? 1 : 2; if (m !== A.mouth || L == null) { A.mouth = m; bits.face(m, A.blink); } } y += Math.abs(Math.sin(A.t*7.5))*.007; rz += Math.sin(A.t*3.7)*.03; }
    if (A.go) { const g = A.go; g.t = Math.min(1, g.t + dt/g.T); const e = ease.io(g.t); root.p[0] = g.x0 + (g.x - g.x0)*e; root.p[2] = g.z0 + (g.z - g.z0)*e; const n = Math.max(1, Math.round(g.T/.24)); y += Math.abs(Math.sin(g.t*n*Math.PI))*.026; rz += Math.sin(g.t*n*Math.PI)*.08; if (g.t >= 1) A.go = null; }
    let arms = null; if (A.act0) { A.k += dt; const k = A.k, a = A.act0, D = { point: 1.6, shrug: 1.2, hop: .5, nod: .8, no: .9, cheer: 1.7, cross: 1e9 }[a] || 1, in1 = Math.min(1, k/.18), out = Math.min(1, Math.max(0, (D + A.hold - k)/.2)), e = ease.io(Math.min(in1, out));
      if (a === 'point') arms = [0, 1.75*e]; if (a === 'shrug') { arms = [-.9*e, .9*e]; y += .008*e; } if (a === 'hop') y += Math.sin(Math.min(1, k/D)*Math.PI)*.05; if (a === 'cheer') { arms = [-2.6*e, 2.6*e]; y += Math.abs(Math.sin(k*9))*.03*e; }
      if (a === 'nod') bits.tilt(Math.sin(k*14)*.07*e); if (a === 'no') ry += Math.sin(k*16)*.3*e; if (k > D + A.hold) { A.act0 = null; bits.tilt(0); } }
    bits.arms(arms, A.t, A.act0); inner.p[1] = y; inner.r[2] = rz; inner.r[1] = ry; inner.s = [1, sy, 1];
  };
  return A;
}

/* ---------- things to put on ----------
   drawn on a picture as large as the head (320 x 360, eyes at 118 and 202, 184), or as the body for the ones on the chest (400 x 640) */
const WEAR = {
  disguise: c => { for (const s of [-1, 1]) { oval(c, 160 + s*46, 186, 40, 36, 'rgba(255,255,255,.28)', '#14162b', 10); path(c, [[160 + s*14, 140], [160 + s*50, 116, 160 + s*92, 142], [160 + s*90, 158], [160 + s*50, 138, 160 + s*14, 158]], '#14162b'); } path(c, [[126, 184], [160, 172, 194, 184]], null, '#14162b', 9); path(c, [[146, 178], [130, 226, 124, 236], [160, 262, 196, 236], [190, 226, 174, 178]], '#ffb08a', '#d9825c', 4); },
  shades: c => { for (const s of [-1, 1]) path(c, [[160 + s*8, 160], [160 + s*88, 160], [160 + s*84, 214, 160 + s*46, 216], [160 + s*12, 214, 160 + s*8, 160]], '#14162b'); path(c, [[80, 166], [240, 166]], null, '#14162b', 10); for (const s of [0, 1]) path(c, [[92 + s*92, 176], [112 + s*92, 200]], null, 'rgba(255,255,255,.5)', 7); },
  mask: c => { path(c, [[56, 158], [160, 140, 264, 158], [262, 214, 212, 214], [176, 214, 160, 196], [144, 214, 108, 214], [58, 214, 56, 158]], '#7b4fff', '#4d2bb8', 5); for (const s of [-1, 1]) path(c, [[160 + s*70, 184], [160 + s*48, 198, 160 + s*26, 184]], null, '#fff', 6); },
  chef: c => { round(c, 78, 62, 164, 50, 8, '#fff', '#cfd4e2', 5); for (const [x, y, r] of [[100, 40, 36], [160, 26, 38], [220, 40, 36]]) oval(c, x, y, r, r - 6, '#fff', '#cfd4e2', 5); round(c, 84, 48, 152, 34, 8, '#fff'); },
  helmet: c => { path(c, [[44, 150], [44, 20, 160, 14], [276, 20, 276, 150], [160, 124, 44, 150]], '#ffd54a', '#b8862a', 5); path(c, [[160, 16], [160, 126]], null, '#ff9d2e', 16); path(c, [[34, 146], [160, 112, 286, 146], [286, 162], [160, 130, 34, 162]], '#e0a92a'); },
  crown: c => { path(c, [[70, 104], [60, 22], [108, 64], [160, 8], [212, 64], [260, 22], [250, 104], [160, 88, 70, 104]], '#ffd54a', '#b8862a', 5); for (const [x, k] of [[112, '#ff5e7e'], [160, '#7b4fff'], [208, '#2ee9a5']]) oval(c, x, 82, 9, 9, k); },
  cap: c => { path(c, [[60, 116], [56, 34, 160, 28], [264, 34, 260, 116], [160, 92, 60, 116]], '#23264a'); path(c, [[52, 122], [160, 92, 268, 122], [250, 146, 160, 120], [70, 146, 52, 122]], '#14162b'); oval(c, 160, 72, 17, 17, '#ffd54a', '#b8862a', 3); },
  star: [c => { const q = []; for (let i = 0; i < 10; i++) { const a = i*Math.PI/5 - Math.PI/2, r = i % 2 ? 17 : 38; q.push([266 + Math.cos(a)*r, 384 + Math.sin(a)*r]); } path(c, q, '#ffd54a', '#b8862a', 5); }],
  medal: [c => { path(c, [[118, 330], [134, 384], [150, 330]], '#ff5e7e'); oval(c, 134, 404, 24, 24, '#ffd54a', '#b8862a', 5); }],
  tag: [c => { round(c, 226, 350, 84, 50, 8, '#fff', '#7b4fff', 6); path(c, [[240, 368], [296, 368]], null, '#59607b', 6); path(c, [[240, 384], [280, 384]], null, '#59607b', 6); }],
};
// on: A.wear('shades'), off: A.wear('shades', false), everything off: A.wear()
function dresser(A, hd, body) { const on = {}; A.wear = (k, v = true) => { if (!k) { for (const q in on) on[q].vis = false; return; } if (!on[k]) { if (!v) return; const B = Array.isArray(WEAR[k]), n = card(paper('wear-' + k, B ? 400 : 320, B ? 640 : 360, B ? WEAR[k][0] : WEAR[k], { edge: B ? 0 : 5 }), 1, 0, 0, B ? .006 : .009); n.s = [1, 1, 1]; on[k] = n; (B ? body : hd).kids.push(n); } on[k].vis = v; if (v) { on[k].pop = 0; on[k].popT = 0; } }; }

export function vincenzo() {
  const o = { edge: 9 }, H = (m, b) => paper(`st-headi${m}${b ? 'b' : ''}`, 320, 360, c => headV(c, m, b), o), T = paper('st-torsoi', 400, 640, torsoV, o), Z = paper('st-armi', 100, 260, armV, o), root = node(), inner = node();
  const hd = card(H(0, false), 330*U, 0, 318*U, .012), al = node({ geo: 'arm', s: [100*U, 260*U, 1], p: [-92*U, 312*U, -.006], tex: Z }), ar = node({ geo: 'arm', s: [100*U, 260*U, 1], p: [92*U, 312*U, .008], tex: Z }); inner.kids.push(al, card(T, 400*U), ar, hd); root.kids.push(shadow(.24, .11), inner);
  const A = actor(root, inner, { face: (m, b) => { hd.tex = H(m, b); }, tilt: v => { hd.r[2] = v*.5; hd.r[0] = v; }, arms: (a, t) => { al.r[2] = a ? a[0] : -.08 + Math.sin(t*1.1)*.03; ar.r[2] = a ? a[1] : .08 + Math.sin(t*.9)*.03; } }); dresser(A, hd, inner.kids[1]); A.who = 'i'; for (const m of [0, 1, 2]) { H(m, false); H(m, true); } return A;
}
const U = .44/640;                                         // one of a Stephen's pixels on the stage: they stand .44 tall
export function stephen(who) {
  const B = who === 'b', tie = B ? ['#7b3ff2', '#5a22c9'] : ['#ff9d2e', '#d97706'], o = { edge: 9 };
  const T = k => k ? paper('st-torso2' + who, 400, 640, c => torso(c, ...tie, true), o) : paper('st-torso' + who, 400, 640, c => torso(c, ...tie, false), o);
  const H = (m, b) => paper(`st-head${who}${m}${b ? 'b' : ''}`, 320, 360, c => head(c, who, m, b), o);
  const root = node(), inner = node(), body = card(T(B), 400*U), hd = card(H(0, false), 320*U, 0, 322*U, .012), al = node({ geo: 'arm', s: [100*U, 260*U, 1], p: [-92*U, 312*U, -.006], tex: paper('st-arm', 100, 260, c => arm(c, 100), o) }), ar = node({ geo: 'arm', s: [100*U, 260*U, 1], p: [92*U, 312*U, .008], tex: paper(B ? 'st-armp' : 'st-arm', 100, 260, c => arm(c, 100, B && 'point'), o) }), hold = card(paper('st-calc', 200, 210, calcArm, o), 200*U, 34*U, 132*U, .014);
  inner.kids.push(al, body, ar, hold, hd); hold.vis = !B; root.kids.push(shadow(.24, .11), inner);
  const A = actor(root, inner, { face: (m, b) => { hd.tex = H(m, b); }, tilt: v => { hd.r[2] = v*.5; hd.r[0] = v; },
    arms: (a, t) => { const cross = B && !a; body.tex = T(cross); al.vis = !cross; ar.vis = !cross && (B || !!a); hold.vis = !B && !a; if (a) { al.r[2] = a[0]; ar.r[2] = a[1]; } else if (!B) { al.r[2] = -.08 + Math.sin(t*1.1)*.03; hold.r[2] = Math.sin(t*.9)*.04; } } });
  // hair oil: 0 none to 1 like Vincenzo
  A.gloss = v => { if (!A.shine) { A.shine = card(paper('st-shine', 320, 360, c => { path(c, [[84, 74], [140, 30, 216, 42]], null, '#fff', 13); path(c, [[78, 104], [92, 82, 112, 68]], null, '#fff', 9); path(c, [[230, 58], [252, 72, 258, 104]], null, '#fff', 9); for (const [x, y, r] of [[118, 22, 17], [262, 34, 13]]) path(c, [[x, y - r], [x + r*.25, y - r*.25], [x + r, y], [x + r*.25, y + r*.25], [x, y + r], [x - r*.25, y + r*.25], [x - r, y], [x - r*.25, y - r*.25]], '#fff7c8'); }), 1, 0, 0, .01, { lit: 0 }); A.shine.s = [1, 1, 1]; hd.kids.push(A.shine); } A.shine.a = v; };
  A.hat = on => { if (on && !A.brim) { A.brim = card(hat(), 400*U, 0, 232*U, .01, { p: [0, 232*U, .01] }); hd.kids.push(A.brim); A.brim.s = [400/320, 200/360, 1]; A.brim.p = [0, .69, .01]; } if (A.brim) A.brim.vis = on; };
  dresser(A, hd, body);
  A.who = who; for (const m of [0, 1, 2]) { H(m, false); H(m, true); } T(false); return A;
}

/* ---------- the Elevator: polite, honest, and it knows who you are ---------- */
export function elevator() {
  const W = 260, Hh = 470, u = .40/Hh; let num = '1';
  const front = paper('el-front', W, Hh, c => { round(c, 6, 6, W - 12, Hh - 12, 26, fade(c, 0, 0, W, Hh, '#e9ecf6', '#b3bad0')); round(c, 6, 6, W - 12, Hh - 12, 26, null, '#8b93ad', 5); round(c, 26, 176, W - 52, Hh - 200, 8, '#59607b');
    for (const x of [30, W/2 + 2]) round(c, x, 180, W/2 - 32, Hh - 208, 4, fade(c, x, 0, x + W/2, 0, '#f7f8fd', '#c3c9dd')); path(c, [[W/2, 180], [W/2, Hh - 28]], null, '#59607b', 5); for (const y of [230, 330]) { path(c, [[48, y], [92, y + 60]], null, 'rgba(255,255,255,.8)', 8); path(c, [[W/2 + 24, y], [W/2 + 68, y + 60]], null, 'rgba(255,255,255,.8)', 8); }
    round(c, W - 34, 280, 18, 52, 8, '#3a3f57'); oval(c, W - 25, 295, 5, 5, '#2ee9a5'); oval(c, W - 25, 316, 5, 5, '#ffd54a'); }, { edge: 8 });
  const F = (m, b) => paper(`el-face${m}${b ? 'b' : ''}`, 216, 150, c => { round(c, 4, 4, 208, 142, 26, '#14162b', '#3d4470', 6); for (const s of [-1, 1]) if (b) path(c, [[108 + s*46 - 16, 58], [108 + s*46 + 16, 58]], null, '#2ee9a5', 8); else { oval(c, 108 + s*46, 56, 15, 19, '#2ee9a5'); oval(c, 108 + s*46 + 5, 49, 5, 6, '#eafff7'); }
    if (m) oval(c, 108, 102, m === 1 ? 17 : 24, m === 1 ? 9 : 16, '#2ee9a5'); else path(c, [[78, 94], [108, 120, 138, 94]], null, '#2ee9a5', 8); });
  const root = node(), inner = node(), fr = card(front, W*u, 0, 0, .045), back = card(front, W*u, 0, 0, -.045, { r: [0, Math.PI, 0] }), side = paper('el-side', 32, 64, c => { c.fillStyle = fade(c, 0, 0, 0, 64, '#c7cde0', '#8a92ae'); c.fillRect(0, 0, 32, 64); }), face = card(F(0, false), 206*u, 0, 318*u, .049, { lit: 0 });
  const sign = node({ geo: 'face', s: [.058, .036, 1], p: [0, .405, .05], lit: 0 }); const S = n => paper('el-num' + n, 128, 80, c => { round(c, 3, 3, 122, 74, 16, '#14162b', '#59607b', 5); words(c, n, 64, 43, FONT(50, 800), '#ffd54a'); });
  sign.tex = S(num);
  inner.kids.push(node({ geo: 'sides', tex: side, s: [W*u*.94, .388, .088], p: [0, .004, 0] }), back, fr, face, sign); root.kids.push(shadow(.26, .16), inner);
  const A = actor(root, inner, { face: (m, b) => { face.tex = F(m, b); }, tilt: v => { inner.r[0] = v*.5; }, arms: () => {} });
  A.who = 'e'; A.floor = n => { num = String(n); sign.tex = S(num); }; return A;
}

// a face on a picture: who is b, p, i or e; x, y is its middle
export function portrait(c, who, x, y, k = 1, mouth = 0, blink = false, turn = 0) {
  c.save(); c.translate(x, y); c.rotate(turn); c.scale(k, k); if (who === 'e') { round(c, -90, -120, 180, 260, 20, '#d9deec', '#8b93ad', 6); round(c, -76, -104, 152, 106, 22, '#14162b', '#3d4470', 5); for (const s of [-1, 1]) if (blink) path(c, [[s*32 - 12, -62], [s*32 + 12, -62]], null, '#2ee9a5', 7); else oval(c, s*32, -64, 11, 14, '#2ee9a5'); if (mouth) oval(c, 0, -28, 14, 9, '#2ee9a5'); else path(c, [[-20, -34], [0, -16, 20, -34]], null, '#2ee9a5', 6); path(c, [[0, 14], [0, 136]], null, '#59607b', 5); }
  else { c.translate(-160, -180); if (who === 'i') headV(c, mouth, blink); else head(c, who, mouth, blink); } c.restore();
}
