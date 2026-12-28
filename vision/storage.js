/* =====================================================================
   STORAGE — Settings, Storage: every AI brain on this phone, how much room it takes, which apps use it, and a button to
   remove it. Sizes are measured from the files themselves, not guessed. The list is BRAINS (in ovision.html), and the files
   are found and deleted by brains.js, which can only see model files: nobody's photos, notes, apps or saves are in its reach.
   ===================================================================== */
// the window itself. The page builds every window at the start, before anything in it is needed
export function storageHTML(k, WCTL) {
  return `<div class="win vuw stow"><div class="vuhead"><h2>Storage</h2><span class="vuwho" data-b="stowho"></span></div>
    <div class="vubody"><div class="scroller" ${k('sto:scroll', 'data-scroll')}><div class="inner" data-b="stobody"></div></div></div></div>${WCTL('storage')}`;
}

export function makeStorage(o) {
  const { APPLE, BRAINS, STORE, k, esc, bindHTML, bind, toast } = o;
  const G = { open: false, looked: null, looking: false, arm: null, armT: 0, busy: null, iv: 0, used: 0, sig: '' };
  const B = STORE.bytes, MB = n => n >= 950 ? (n/1000).toFixed(1) + ' GB' : n + ' MB';

  async function look() {
    if (G.looking) return; G.looking = true;
    try { G.looked = await BRAINS.look(); try { G.used = (await navigator.storage.estimate()).usage || 0; } catch { G.used = 0; } }
    catch (e) { console.warn('storage', e); } finally { G.looking = false; }
    render();
  }
  function row(it) {
    const L = G.looked, size = L.sizes[it.id] || 0, here = it.has(), dl = BRAINS.progress(it), armed = G.arm === it.id, off = !it.can();
    const st = dl != null ? `Downloading… ${Math.round(dl*100)}%` : here ? B(size) : off ? size ? B(size) : `Not for ${APPLE ? 'an ' + APPLE : 'this browser'}` : size ? `${B(size)} of ${MB(it.mb())}` : 'Not downloaded', why = off ? size ? `${APPLE ? 'An ' + APPLE : 'This browser'} can’t use this one. Remove it to free the room` : '' : o.whyNot(it);
    const rm = `<div class="pill hit ${armed ? 'armed' : ''}" ${k('sto:rm:' + it.id, `data-act="sto:rm:${it.id}"`)}>${G.busy === it.id ? 'Removing…' : armed ? 'Pinch again to remove' : 'Remove'}</div>`;
    const get = `<div class="pill hit pri" ${k('sto:get:' + it.id, `data-act="sto:get:${it.id}"`)}>Get · ${MB(it.mb())}</div>`;
    return `<div class="vu sto ${here ? 'me' : ''}"><i>${it.ic}</i><div class="vun"><b>${esc(it.title)}</b><small>${esc(it.uses)}</small>${why ? `<small class="stowhy">${esc(why)}</small>` : ''}${dl != null ? `<span class="ubar"><i style="width:${Math.round(dl*100)}%"></i></span>` : ''}</div>
      <span class="vuin">${st}</span>${dl != null || (off && !size) ? '' : off ? rm : it.fixed ? '<span class="stokeep">Always on</span>' : (here || size ? rm : '') + (here ? '' : get)}</div>`;
  }
  function render() {
    if (!G.open) return; const L = G.looked;
    if (!L) return bindHTML('stobody', '<p class="vusub">Measuring what’s on this phone…</p>');
    const ai = L.total, rest = Math.max(0, G.used - ai), list = BRAINS.ITEMS.filter(i => !i.rare || (L.sizes[i.id] || 0) > 0 || i.has()), miss = BRAINS.need(), S = BRAINS.S;
    bind('stowho', B(ai) + ' of AI brains');
    const old = L.old ? `<div class="vu sto"><i>🗑</i><div class="vun"><b>Old brains</b><small>From before one brain did everything. Nothing uses them now.</small></div><span class="vuin">${B(L.old)}</span>
      <div class="pill hit ${G.arm === 'old' ? 'armed' : ''}" ${k('sto:rm:old', 'data-act="sto:rm:old"')}>${G.busy === 'old' ? 'Removing…' : G.arm === 'old' ? 'Pinch again to remove' : 'Remove'}</div></div>` : '';
    const h = `<div class="stobar"><i style="width:${G.used ? Math.max(ai ? 2 : 0, Math.round(ai/(ai + rest)*100)) : 0}%"></i></div>
      <div class="stokey"><span><i class="a"></i>AI brains <b>${B(ai)}</b></span>${G.used ? `<span><i></i>Everything else in oVision <b>${B(rest)}</b></span>` : ''}</div>
      <div class="vulist">${old}${list.map(row).join('')}</div>
      ${BRAINS.running ? `<div class="vubrain">🧠 Downloading everything that’s missing… ${Math.round(S.p*100)}%</div>` : miss.length > 1 ? `<div class="vuadd hit" ${k('sto:all', 'data-act="sto:all"')}>Get everything that’s missing · ${MB(BRAINS.mb(miss))}</div>` : ''}
      <p class="vusub">Everyone who uses oVision on this phone shares these, so removing one removes it for all of them. Photos, videos, notes, apps, scores and settings are never touched. You can get a brain back any time by downloading it again.</p>`;
    if (h === G.sig) return; G.sig = h; bindHTML('stobody', h);
  }
  function arm(id) {                 // removing takes a second pinch within a few seconds
    if (G.arm === id) { G.arm = null; clearTimeout(G.armT); return true; }
    G.arm = id; clearTimeout(G.armT); G.armT = setTimeout(() => { G.arm = null; render(); }, 4000); render(); return false;
  }
  async function remove(id) {
    if (G.busy) return; const it = BRAINS.ITEMS.find(i => i.id === id); if (!it && id !== 'old') return;
    const why = it && BRAINS.inUse(it); if (why) { G.arm = null; render(); return toast(why, 3000); }
    if (!arm(id)) return;
    G.busy = id; render();
    try { const n = id === 'old' ? await BRAINS.tidy() : await BRAINS.remove(it); toast(n ? `Removed. ${B(n)} freed` : 'Removed', 2600); }
    catch (e) { console.warn('storage: remove', id, e); toast('Couldn’t remove all of it. Close other oVision tabs and try again.', 3400); }
    G.busy = null; await look();
  }
  function get(id) {
    const it = BRAINS.ITEMS.find(i => i.id === id); if (!it || BRAINS.progress(it) != null) return;
    if (navigator.onLine === false) return toast('You’re offline. Connect to Wi-Fi to download it');
    BRAINS.fetch(it).then(() => { toast(`${it.title}: ready`); look(); }, e => { console.warn('storage: get', id, e); toast('The download stopped. Check the Wi-Fi and try again.', 3000); look(); }); render();
  }
  function act(v) { const i = v.indexOf(':'), a = i < 0 ? v : v.slice(0, i), id = v.slice(i + 1);
    if (a === 'rm') return remove(id); if (a === 'get') return get(id); if (a === 'all') { o.getAll(); return render(); } }
  function opened() { G.open = true; G.sig = ''; G.arm = null; render(); look(); clearInterval(G.iv); let was = false;
    G.iv = setInterval(() => { const on = BRAINS.running || BRAINS.ITEMS.some(i => BRAINS.progress(i) != null); if (on) render(); else if (was) look(); was = on; }, 500); }
  function closed() { G.open = false; clearInterval(G.iv); }
  return { act, opened, closed, look, G };
}
