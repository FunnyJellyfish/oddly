/* Did you mean that? Which hands are yours, and which closing fingers are a tap.
   Used for the front camera and the lap camera alike, by the page and by hand-worker.js.

   The hand model says how far apart the tips of thumb and first finger look, in palm lengths. One fixed limit on that number can't work: a hand
   that just lies in your lap often reads .25 to .45, and a real tap .05 to .25. With the limit at .4, letting your hand go limp was a press, and a
   tap from a limp hand was nothing new, so nothing happened. So a tap is a dip here: well under what this very hand just looked like, and quick.
     - quick and all the way closed: it counts at once
     - quick but not so clear (half closed, or the finger curls as in a fist): it counts when the fingers open again soon after
     - slow, or closed and staying closed: that's a hand settling down, and it means nothing until it has a new resting shape */

const med = a => { const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1]; }, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const STILL = 1.6;                                                    // palm lengths a second. A tap comes from a hand that's nearly still; one that's on its way somewhere is reaching, waving or going to rest

/** the numbers that matter about a hand, from its 21 joints (ax: picture width / height) */
export function handFacts(lm, ax) {
  const d = (a, b) => Math.hypot((lm[a].x - lm[b].x)*ax, lm[a].y - lm[b].y, ((lm[a].z || 0) - (lm[b].z || 0))*ax), palm = d(0, 9) || 1e-3;
  return { ratio: d(4, 8)/palm, tip: d(5, 8)/palm, size: palm, up: (lm[0].y - lm[9].y)/(Math.hypot((lm[0].x - lm[9].x)*ax, lm[0].y - lm[9].y) || 1e-3) };      // up: 1 the fingers point up in the picture, -1 down
}

/** One hand's fingers over time. mem: what's learned about how closed this user's fingers get, shared by all hands one camera sees */
export function makeTap(mem = {}) {
  let sl = 0, st = 'new', lv = 0, r0 = 0, t0 = 0, rv = 0, mn = 9, at = 0, hi = 0, hiT = 0, px = 0, py = 0, slow = false, pl = 0, mt = 0, firm = 0, sp = 0, qx = 0, qy = 0, jit = 0, rq = 0, calm = 0, low = 0, almost = mem.almost || (mem.almost = []); const deep = mem.deep || (mem.deep = []);
  const learn = k => { if (mn < .32*k) { deep.push(mn/k); if (deep.length > 7) deep.shift(); } };
  const reset = () => { st = 'new'; lv = 0; t0 = 0; rv = 0; };
  /* t: when the picture was taken, r: tip gap, tip: how far the fingertip is from its own knuckle, x, y, size: the palm's place and length in the picture,
     o.k: your own setting for how closed is closed (1 = normal), o.late: how old the answer is, o.fold: this user's pinches look folded,
     o.calm: only count a tap when the fingers part again. A hand that goes to rest or picks something up closes too, but it stays closed.
     o.grain: the picture is grainy, and then a finger can seem to jump for one picture: only a dip that lasts counts.
     Answers on: pressing; quick: that was a tap, already over; hold: the fingers met and stay together, for whatever can be held; at: when they closed */
  function see(t, r, tip, x, y, size, o = {}) {
    const k = o.k || 1, dt = t0 ? t - t0 : 0; if (!t0 || dt > 420 || dt < 0) { reset(); lv = r; hi = r; hiT = t; at = t; px = x; py = y; }
    const v = dt > 0 && dt < 200 ? (r - r0)/dt : 0; rv = dt && dt < 200 ? rv*.4 + v*.6 : 0; sp = dt > 0 && dt < 200 ? sp*.4 + Math.hypot(x - qx, y - qy)/size/dt*600 : 0; qx = x; qy = y; const rp = r0; r0 = r; t0 = t; const soon = r + rv*((o.late || 0) + 15);
    const sure = (deep.length >= 3 ? clamp(med(deep) + .07, .24, .32) : .24)*k, out = (on, hold = false, quick = false) => ({ on, hold, quick, at, lv, st });
    if (st === 'new') { lv += (r - lv)*.5; if (t - at > 160) { st = 'open'; hi = r; hiT = t; } return out(false); }                       // just came into view: first see what it looks like at rest

    if (st === 'on') { mn = Math.min(mn, r); const go = clamp(mn + (lv - mn)*.5, .19*k, .58*k); if (r > go || rv > 0 && soon > go*1.25 && r > go*.9) { learn(k); st = 'open'; hi = r; hiT = t; return out(false); } return out(true); }

    // settled half closed, and now the fingers really meet: a new tap, from this new resting shape
    if ((st === 'wait' && t - at > 330 || st === 'shut') && r < pl*.62 && pl - r > .09) { lv = pl; at = t; mn = r; mt = tip; firm = t; pl = r; low = 1; sl = sp; st = 'wait'; return out(false); }
    if (st === 'wait' || st === 'shut') pl += (r - pl)*Math.min(1, dt/200);
    if (st === 'wait') { if (r < mn + (lv - mn)*.45) { low++; sl = Math.min(sl, sp); mt = Math.max(mt, tip); } mn = Math.min(mn, r); const go = mn + (lv - mn)*.45;
      if (r > go) { const quick = t - at < 560 && (!o.grain || low > 1 && lv - mn > .2) && (low > 1 || dt > 50) && sl < 2.6, real = lv - mn > Math.max(low > 1 ? .12 : .16, Math.min(low > 1 ? .17 : .2, jit*(low > 1 ? 3 : 4))) && (mt > .43 || o.fold); st = 'open'; hi = r; hiT = t; if (!quick || !real) return out(false);
        if (mn < sure*1.08 || mn < .36*k && lv - mn > (low > 1 ? .3 : .45) && mn < lv*.5) { learn(k); return out(true, false, true); }
        while (almost.length && Math.abs(t - almost[0][0]) > 6000) almost.shift(); almost.push([t, mn/k]); if (mn < .36*k && almost.length >= 2) { for (const q of almost) deep.push(q[1]); almost.length = 0; return out(true, false, true); } return out(false); }      // your closed fingers may just never look all the way closed: the second try teaches it that
      const clear = r < sure && (tip > .62 || o.fold) && lv - r > Math.max(.12, jit*3); if (!clear) firm = t;
      if (clear && !o.calm && sp < STILL) { st = 'on'; return out(true); }                                                       // now it's clear
      const half = !o.calm && t - at >= 110 && r < .36*k && lv - mn > .3 && mn < lv*.5 && (mt > .5 || o.fold);
      if (t - at > 560) { st = 'shut'; hiT = t; } return out(false, half || clear && t - firm > (o.calm ? 230 : 110)); }

    if (st === 'shut') { lv += (r - lv)*Math.min(1, dt/260); if (r > mn*1.7 + .1) { st = 'open'; lv = Math.max(lv, r*.9); hi = r; hiT = t; } else if (t - hiT > 260) { st = 'open'; lv = r; hi = r; hiT = t; } return out(false); }

    // open: at rest, or on the way
    const lim = Math.min(.33*k, lv*.62), closed = r < lim && lv - r > Math.max(.07, jit*1.5) || rv < 0 && soon < .2*k && r < .46*k && r < lv*.7;
    if (r > lv*.82) { hiT = t; px = x; py = y; }
    if (!closed) { if (dt && calm > 1) jit += (Math.min(.2, Math.abs(rp - (rq + r)/2)*1.15) - jit)*.1; calm = Math.abs(r - lv) < .25*lv ? calm + 1 : 0; rq = rp; lv += (r - lv)*Math.min(1, dt/(r > lv ? 110 : 210)); return out(false); }
    slow = t - hiT > 340 || Math.hypot(x - px, y - py) > size*.9; at = t; mn = pl = r; low = 1;
    if (slow) { st = 'shut'; hiT = t; return out(false); }
    if (!o.calm && sp < STILL && r < lv*.55 && lv - r > Math.max(.12, jit*3) && (r < sure || soon < .12*k && r < sure*1.3) && (tip > .62 || o.fold)) { st = 'on'; return out(true); }
    st = 'wait'; mt = tip; firm = t; sl = sp; return out(false);
  }
  return { see, reset, get st() { return st; }, get lv() { return lv; }, set(on, t) { if (on) { st = 'on'; mn = r0; at = t || at; } else if (st === 'on') { st = 'shut'; hiT = t0; } } };
}

/* Your own hands are within arm's reach of the headset. A palm (wrist to knuckles) is about 8.8 cm, and nobody reaches further than about 95 cm from
   their own eyes: a hand that looks smaller than that is someone else's. So is one much smaller than another hand in view, and one that hangs
   down into the picture with its fingers towards you, unless it's really close. */
export const OWN_REACH = .088/.95;
/** list: hands (21 joints each), far: the size of a hand at arm's length, in picture heights, keep: wrists of hands that are pressing now,
    near: how much bigger a hand with its fingers towards you has to look to be yours after all. The two that can be yours come first */
export function sortHands(list, ax, far, keep = [], near = 1.7) {
  const H = (list || []).map(lm => ({ lm, F: handFacts(lm, ax), kept: keep.some(p => p && Math.hypot((p.x - lm[0].x)*ax, p.y - lm[0].y) < .12) })), top = Math.max(0, ...H.map(h => h.F.size));
  const ok = H.filter(({ F, kept }) => kept ? F.size > far*.6 : F.size >= far && F.size > top*.55 && !(F.up < -.35 && F.size < far*near)).sort((a, b) => b.kept - a.kept || b.F.size - a.F.size);
  return { mine: ok.slice(0, 2).map(h => h.lm), others: H.length - Math.min(2, ok.length) };
}
