/* ═══════════════════════════════════════════════════════════════════════════
   Oddly ID: one sign-in for oddly-inc.com that keeps your saves in the Oddly Cloud.

   Put it on a page with:
     <script src="/oddly-account.js" data-app="ovision"></script>
   data-app says which app's saves live on that page (see APPS below). Leave it
   off on pages that only show the sign-in button. Load it before the page's own
   scripts, without defer, so window.OddlyAccount exists when they run.

   How saving works: every app keeps saving to the browser exactly as before.
   This script notices those saves and copies them to the visitor's account
   when they are signed in and online. When a page opens and the account holds
   newer saves (from another device), it copies them back and reloads once.

   Until CONFIG below has the project's URL and key, Oddly ID stays switched
   off and nothing leaves the browser. The Supabase library only downloads for
   visitors who are signed in or signing in.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.OddlyAccount) return;

  // ── Paste these from Supabase: Project Settings → API (or Data API). ──
  // The publishable ("anon") key is meant to sit in public pages: row-level
  // security in supabase/schema.sql is what keeps each person's rows private.
  // Never put the service_role or secret key here.
  const CONFIG = {
    url: 'https://xpcxdqvnnuqcocjjyjor.supabase.co', // the "Oddly" project
    key: 'sb_publishable_8eC--O-eSe-N6PJk99IKrQ_uF8FWTQJ', // publishable key (public by design)
    google: false, // switch to true once Google is turned on in Supabase (Authentication → Sign In / Providers)
  };
  const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/dist/umd/supabase.js';
  const ACCOUNT_PAGE = '/account.html';

  const cfg = Object.assign({}, CONFIG, window.ODDLY_ACCOUNT_CONFIG || {});
  const configured = /^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(cfg.url || '') && !!cfg.key;

  /* ── Which saves belong to which app ──
     keys: exact names, prefixes: names that start with these.
     Device setup (cameras, calibration, screen locks) stays on each device,
     and secrets are never copied anywhere. */
  const APPS = {
    ovision: {
      label: 'oVision UnPro', page: '/vision/',
      keys: ['airdraw', 'bp-best', 'bp-tut', 'build-best', 'build-desk', 'balloonstd', 'build-tut', 'coinquake-best', 'coinquake-tut', 'couchcannon', 'dino', 'egghop',
        'escape-best', 'findkeys', 'focus', 'gesture-says', 'moneycraft-best', 'moneycraft-tut', 'ocube', 'ocube-real',
        'ocube-tut', 'opet', 'osiri', 'ostory', 'ostory-best', 'otheater', 'otheater-pos', 'otheater-recent', 'otranslate', 'ovision-apps',
        'ovision-dd-best', 'ovision-dd-tut', 'ovision-notes', 'ovision-states', 'oweb-bk', 'rd-best', 'rd-tut',
        'states-tut', 'stickynotes', 'talkrecap', 'war-vr'],
      // the moneycraft- names are Coinquake's old saves; oVision turns them into coinquake- ones when it opens
      // oVision can have several people on one headset; this backs up the headset's first oVision user
      // (their saves have plain names; other users' are filed under u:<id>:). Photos, videos and music
      // live in the headset's database, not here, and stay on the device.
      prefixes: ['ovapp:', 'ovwar:'],
    },
    oos: { label: 'oOS 2.0', page: '/oos.html', prefixes: ['oOS_'] },
    oddlyos: {
      label: 'Oddly OS', page: '/oddlyos.html',
      keys: ['oddly_notes', 'oddly_wp', 'oddly_installed', 'oddly_inst_sys', 'bp_hi', 'g2048_hi', 'sj_hi', 'sn_hi'],
      prefixes: ['oddly_inst_usr_'],
    },
    war: { label: 'Pending Victory', page: '/war.html', prefixes: ['tw.'] },
  };
  // Never copied to the cloud, even if an app above would match them.
  const NEVER = new Set(['oOS_passcode', 'oOS_cloud', 'oOS_account', 'oddly_api', 'oddly_users', 'otheater-ytkey',
    'ovision-lock', 'friendmasks', 'bp-cal', 'ovision', 'ovision-autovr', 'ovision-cam-chosen', 'ovision-hw-done',
    'ovision-setup-done', 'ovision-finder', 'ovision-brains', 'ollm', 'ov-users']);
  const SECRETISH = /(^|[_.:-])(api|api-?key|key|token|secret|password|passcode|pin|lock)$|ytkey$/i;
  const MAX_VALUE = 200 * 1024;  // one save bigger than this stays on the device
  const MAX_APP = 480 * 1024;    // the database refuses a row over 512 KB
  const META = 'oddly-id-sync:';
  const STORAGE_KEY = 'oddly-id';

  const belongs = (app, k) => {
    const a = APPS[app]; if (!a || NEVER.has(k) || SECRETISH.test(k)) return false;
    return (a.keys || []).includes(k) || (a.prefixes || []).some(p => k.startsWith(p));
  };

  /* ── Storage helpers (the originals, so our own writes don't count as app saves) ── */
  const LS = (() => { try { const s = window.localStorage; s.getItem('x'); return s; } catch (e) { return null; } })();
  const SP = typeof Storage !== 'undefined' ? Storage.prototype : null;
  // Captured now, before any page script wraps them: oVision files a second user's saves under
  // u:<id>:<name> by wrapping these, and Oddly ID must always read and write the real names.
  const rawGet = SP && SP.getItem, rawSet = SP && SP.setItem, rawRemove = SP && SP.removeItem, rawClear = SP && SP.clear;
  const lsGet = k => { try { return LS ? rawGet.call(LS, k) : null; } catch (e) { return null; } };
  const lsSet = (k, v) => { try { if (LS) rawSet.call(LS, k, v); return true; } catch (e) { return false; } };
  const lsDel = k => { try { if (LS) rawRemove.call(LS, k); } catch (e) {} };
  const lsKeys = () => { const out = []; try { if (LS) for (let i = 0; i < LS.length; i++) out.push(LS.key(i)); } catch (e) {} return out; };

  const getMeta = app => { try { return JSON.parse(lsGet(META + app) || 'null') || {}; } catch (e) { return {}; } };
  const setMeta = (app, m) => lsSet(META + app, JSON.stringify(m));

  /* ── Where the sign-in lives: one cookie for all of oddly-inc.com, so signing in
     on www also signs you in on war.oddly-inc.com. Split into pieces because a
     cookie holds about 4 KB. Elsewhere (previews, your own computer) it uses
     this browser's storage. ── */
  const cookieDomain = /(^|\.)oddly-inc\.com$/i.test(location.hostname) ? '.oddly-inc.com' : null;
  const CHUNK = 3000;
  const readCookies = () => {
    const out = {};
    (document.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) out[p.slice(0, i).trim()] = p.slice(i + 1).trim(); });
    return out;
  };
  const writeCookie = (name, val, maxAge) => {
    document.cookie = name + '=' + val + '; Path=/; Max-Age=' + maxAge + '; SameSite=Lax' +
      (location.protocol === 'https:' ? '; Secure' : '') + (cookieDomain ? '; Domain=' + cookieDomain : '');
  };
  const cookieStore = {
    getItem(k) {
      const all = readCookies(), n = parseInt(all[k + '.n'], 10);
      if (!(n > 0)) return null;
      let s = '';
      for (let i = 0; i < n; i++) { if (all[k + '.' + i] == null) return null; s += all[k + '.' + i]; }
      try { return decodeURIComponent(s); } catch (e) { return null; }
    },
    setItem(k, v) {
      const enc = encodeURIComponent(v), parts = [];
      let i = 0;
      while (i < enc.length) {
        let end = Math.min(i + CHUNK, enc.length);
        if (end < enc.length) { if (enc[end - 1] === '%') end -= 1; else if (enc[end - 2] === '%') end -= 2; } // never split a %XX
        parts.push(enc.slice(i, end)); i = end;
      }
      this.removeItem(k);
      parts.forEach((p, i) => writeCookie(k + '.' + i, p, 34560000));
      writeCookie(k + '.n', String(parts.length), 34560000);
    },
    removeItem(k) {
      Object.keys(readCookies()).forEach(name => { if (name === k + '.n' || name.indexOf(k + '.') === 0) writeCookie(name, '', 0); });
    },
  };
  const sessionStore = cookieDomain && navigator.cookieEnabled !== false ? cookieStore : {
    getItem: k => lsGet(k), setItem: (k, v) => { lsSet(k, v); }, removeItem: k => lsDel(k),
  };

  /* ── State and listeners ── */
  const state = { configured, ready: false, user: null, profile: null, busy: false, error: '', skipped: {}, last: {} };
  const listeners = new Set();
  const emit = () => { listeners.forEach(fn => { try { fn(api.state()); } catch (e) { console.warn(e); } }); paintButtons(); };
  let readyResolve; const readyP = new Promise(r => { readyResolve = r; });
  const markReady = () => { if (!state.ready) { state.ready = true; readyResolve(); } emit(); };

  /* ── The Supabase client, made only when needed ── */
  let client = null, clientP = null;
  function loadLib() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve(window.supabase);
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = window.ODDLY_SUPABASE_LIB || LIB; s.async = true; s.crossOrigin = 'anonymous';
      s.onload = () => window.supabase && window.supabase.createClient ? res(window.supabase) : rej(new Error('Oddly ID could not start'));
      s.onerror = () => rej(new Error('Oddly ID could not load. Check the internet connection.'));
      (document.head || document.documentElement).appendChild(s);
    });
  }
  function getClient() {
    if (!configured) return Promise.reject(new Error('Oddly ID is not switched on yet.'));
    if (!clientP) {
      clientP = loadLib().then(lib => {
        client = lib.createClient(cfg.url, cfg.key, {
          auth: { storage: sessionStore, storageKey: STORAGE_KEY, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
        });
        client.auth.onAuthStateChange((event, session) => {
          const u = session ? session.user : null;
          const changed = (u && u.id) !== (state.user && state.user.id);
          state.user = u;
          if (changed) notes = null;
          if (!u) { state.profile = null; emit(); return; }
          if (changed) setTimeout(() => afterSignIn(), 0); // outside the auth callback, as Supabase asks
          else emit();
        });
        return client;
      });
      clientP.catch(() => { clientP = null; });
    }
    return clientP;
  }
  const cleanHref = () => location.href.split('#')[0];
  const hasAuthInUrl = () => /(^|[#&])(access_token|error_description)=/.test(location.hash || '');

  /* ── Profiles ── */
  async function loadProfile() {
    if (!state.user) return null;
    const { data, error } = await client.from('profiles').select('display_name,avatar,color,created_at').eq('id', state.user.id).maybeSingle();
    if (error) throw error;
    state.profile = data || { display_name: null, avatar: '🙂', color: '#7B4FFF', created_at: state.user.created_at };
    return state.profile;
  }
  const displayName = () => {
    const p = state.profile, u = state.user;
    if (p && p.display_name) return p.display_name;
    if (!u || !u.email) return 'Oddly User';
    return u.email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).trim() || 'Oddly User';
  };

  /* ── Snapshots and merging ── */
  function snapshot(app) {
    const data = {}, skipped = [];
    lsKeys().forEach(k => {
      if (!belongs(app, k)) return;
      const v = lsGet(k); if (v == null) return;
      if (v.length > MAX_VALUE) { skipped.push(k); return; }
      data[k] = v;
    });
    state.skipped[app] = skipped;
    return data;
  }
  const same = (a, b) => {
    const ka = Object.keys(a || {}), kb = Object.keys(b || {});
    return ka.length === kb.length && ka.every(k => (b || {})[k] === a[k]);
  };
  /* Where two copies of a save differ, the newer one wins, except for high
     scores, which never go down. These are the scores, and which way is better. */
  const SCORES = {
    'build-best': 'max', 'ovision-dd-best': 'max', 'rd-best': 'max',
    'bp_hi': 'max', 'g2048_hi': 'max', 'sj_hi': 'max', 'sn_hi': 'max',
    'coinquake-best': 'max-each', 'ostory-best': 'max-each', 'moneycraft-best': 'max-each', 'escape-best': 'min-each', 'bp-best': 'max-each-score',
    'tw.record': 'max-fields',
  };
  const isNum = v => typeof v === 'number' && isFinite(v);
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  function pickValue(k, win, lose) {
    const rule = SCORES[k];
    if (!rule) return win;
    try {
      const w = JSON.parse(win), l = JSON.parse(lose);
      if (rule === 'max') return isNum(w) && isNum(l) ? String(Math.max(w, l)) : win;
      if (!isObj(w) || !isObj(l)) return win;
      const out = Object.assign({}, w);
      for (const f of Object.keys(l)) {
        const a = out[f], b = l[f];
        if (rule === 'max-each' && isNum(b) && (!isNum(a) || b > a)) out[f] = b;
        else if (rule === 'min-each' && isNum(b) && (!isNum(a) || b < a)) out[f] = b;
        else if (rule === 'max-each-score' && isObj(b) && isNum(b.score) && (!isObj(a) || !isNum(a.score) || b.score > a.score)) out[f] = b;
        else if (rule === 'max-fields' && isNum(b) && (!isNum(a) || b > a)) out[f] = b;
      }
      const s = JSON.stringify(out);
      return s === JSON.stringify(w) ? win : s;
    } catch (e) { return win; }
  }
  // Both copies together: anything only one side has is kept; where they differ, the newer side wins but high scores never go down.
  function mergeData(remote, local, remoteWins) {
    const out = {};
    new Set([...Object.keys(remote || {}), ...Object.keys(local || {})]).forEach(k => {
      const r = remote ? remote[k] : undefined, l = local ? local[k] : undefined;
      if (typeof r !== 'string') { if (typeof l === 'string') out[k] = l; return; }
      if (typeof l !== 'string' || l === r) { out[k] = r; return; }
      out[k] = remoteWins ? pickValue(k, r, l) : pickValue(k, l, r);
    });
    return out;
  }

  /* ── Writing cloud saves back into the browser ── */
  let applying = false;
  function applyLocal(app, next, prev) {
    applying = true;
    try {
      Object.keys(prev).forEach(k => { if (!(k in next)) lsDel(k); });
      Object.keys(next).forEach(k => { if (prev[k] !== next[k]) lsSet(k, next[k]); });
    } finally { applying = false; }
  }

  /* ── Syncing one app ── */
  const watched = new Set();
  const inflight = {};
  function syncApp(app, opts) {
    if (inflight[app]) return inflight[app].then(() => syncApp(app, opts));
    const p = doSync(app, opts || {}).finally(() => { delete inflight[app]; });
    inflight[app] = p;
    return p;
  }
  async function doSync(app, opts) {
    if (!state.user || !APPS[app]) return { changedLocal: false };
    const uid = state.user.id;
    const meta = getMeta(app);
    const dirtyBefore = meta.dirty || 0, seqBefore = seq[app] || 0;
    const local = snapshot(app);
    const { data: row, error } = await client.from('saves').select('data,updated_at').eq('user_id', uid).eq('app', app).maybeSingle();
    if (error) throw error;
    const remote = row && row.data && typeof row.data === 'object' ? row.data : null;

    let merged = local, upload = false;
    if (opts.restore) {
      if (!remote) return { changedLocal: false, nothing: true };
      merged = Object.assign({}, remote);
    } else if (meta.u && meta.u !== uid) {
      // Someone else's account used this device last.
      if (dirtyBefore) { state.error = 'Saves on this device from another Oddly ID have not backed up yet, so ' + APPS[app].label + ' is not syncing.'; return { changedLocal: false }; }
      merged = remote ? Object.assign({}, remote) : {};
    } else if (!meta.u) {
      // First time this device meets this account: bring the old saves along.
      if (remote) { merged = mergeData(remote, local, true); upload = !same(merged, remote); }
      else upload = Object.keys(local).length > 0;
    } else if (remote && row.updated_at !== meta.at) {
      // Another device saved since we last looked.
      if (dirtyBefore) { merged = mergeData(remote, local, Date.parse(row.updated_at) > dirtyBefore); upload = !same(merged, remote); }
      else merged = Object.assign({}, remote);
    } else if (!remote) {
      upload = Object.keys(local).length > 0;
    } else {
      upload = !!dirtyBefore && !same(local, remote);
    }

    const changedLocal = !same(merged, local);
    if (changedLocal) applyLocal(app, merged, local);

    let at = row ? row.updated_at : meta.at || null;
    if (upload) {
      const size = JSON.stringify(merged).length;
      if (size > MAX_APP) { state.error = APPS[app].label + ' saves are too big for the Oddly Cloud (' + Math.round(size / 1024) + ' KB). They stay on this device.'; setMeta(app, { u: uid, at, dirty: dirtyBefore || Date.now() }); return { changedLocal }; }
      const { data: up, error: e2 } = await client.from('saves').upsert({ user_id: uid, app, data: merged }, { onConflict: 'user_id,app' }).select('updated_at').single();
      if (e2) throw e2;
      at = up.updated_at;
    }
    // the app may have saved again while we were busy
    const stillDirty = (seq[app] || 0) !== seqBefore ? (getMeta(app).dirty || Date.now()) : 0;
    setMeta(app, { u: uid, at, dirty: stillDirty });
    marked[app] = 0; // the next save marks the app as changed again
    state.last[app] = at;
    if (stillDirty) schedule(app);
    return { changedLocal, uploaded: upload };
  }

    async function syncWatched(opts) {
    if (!state.user) return false;
    let reload = false;
    state.busy = true; emit();
    try {
      state.error = '';
      for (const app of watched) {
        try { const r = await syncApp(app, opts); if (r.changedLocal) reload = true; }
        catch (e) { state.error = friendly(e); }
      }
    } finally { state.busy = false; emit(); }
    return reload;
  }

  /* ── Noticing the apps' own saves ── */
  const timers = {}, seq = {}, marked = {};
  // At most one backup every few seconds per app, however often the app saves.
  function schedule(app, ms) {
    if (timers[app]) return;
    timers[app] = setTimeout(() => { timers[app] = null; flush(app); }, ms == null ? 4000 : ms);
  }
  function flush(app) {
    if (!state.user || !client || (navigator.onLine === false)) return Promise.resolve();
    clearTimeout(timers[app]); timers[app] = null;
    return syncApp(app).then(() => { if (state.error && /could not reach|offline/i.test(state.error)) state.error = ''; emit(); })
      .catch(e => { state.error = friendly(e); emit(); });
  }
  function noteChange(k) {
    if (applying || k == null) return;
    k = String(k);
    for (const app of watched) {
      if (!belongs(app, k)) continue;
      seq[app] = (seq[app] || 0) + 1;
      const now = Date.now();
      if (!marked[app] || now - marked[app] > 1000) { const m = getMeta(app); m.dirty = now; setMeta(app, m); marked[app] = now; }
      if (state.user) schedule(app);
    }
  }
  if (SP && LS) {
    SP.setItem = function (k, v) { rawSet.call(this, k, v); if (this === LS) noteChange(k); };
    SP.removeItem = function (k) { rawRemove.call(this, k); if (this === LS) noteChange(k); };
    SP.clear = function () { const ks = this === LS ? lsKeys() : []; rawClear.call(this); ks.forEach(noteChange); };
  }
  const flushAll = () => { watched.forEach(app => { if ((getMeta(app).dirty || 0) && state.user) flush(app); }); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAll(); });
  window.addEventListener('pagehide', flushAll);
  window.addEventListener('online', () => { if (state.user) syncWatched(); });

  /* ── After signing in, and when a page opens signed in ── */
  let afterP = null;
  function afterSignIn() {
    if (afterP) return afterP;
    afterP = (async () => {
      try { await loadProfile(); } catch (e) { state.error = friendly(e); }
      emit();
      if (document.querySelector('[data-oddly-bell]')) loadNotes(true).catch(e => console.warn('Notifications did not load', e));
      const reload = await syncWatched();
      if (reload && api.reloadOnRestore !== false) {
        const guard = 'oddly-id-reloaded';
        let again = false; try { again = sessionStorage.getItem(guard) === location.pathname; sessionStorage.setItem(guard, location.pathname); } catch (e) {}
        if (!again) { toast('Your saves came back from the Oddly Cloud'); setTimeout(() => location.reload(), 900); }
      } else { try { sessionStorage.removeItem('oddly-id-reloaded'); } catch (e) {} }
    })().finally(() => { afterP = null; });
    return afterP;
  }

  async function start() {
    if (!configured) { markReady(); return; }
    const hasSession = sessionStore.getItem(STORAGE_KEY) != null;
    if (!hasSession && !hasAuthInUrl()) { markReady(); return; }
    try {
      const c = await getClient();
      const { data, error } = await c.auth.getSession();
      if (hasAuthInUrl()) { try { history.replaceState(history.state, '', cleanHref()); } catch (e) {} }
      if (error) state.error = friendly(error);
      state.user = data && data.session ? data.session.user : null;
      markReady();
      if (state.user) await afterSignIn();
    } catch (e) {
      state.error = friendly(e); markReady();
    }
  }

  function friendly(e) {
    const m = String((e && (e.message || e.error_description)) || e || '');
    if (/fetch|network|load failed|could not load/i.test(m)) return 'Could not reach the Oddly Cloud. Your saves are safe on this device and will back up when you are online.';
    if (/rate limit|too many/i.test(m)) return 'Too many tries. Wait a minute, then try again.';
    if (/expired|invalid.*(otp|token)|otp.*(invalid|expired)/i.test(m)) return 'That code did not work or has expired. Ask for a new one.';
    return m || 'Something went wrong.';
  }

  const friendlyRead = e => /fetch|network|load failed/i.test(String((e && e.message) || e)) ? 'Could not reach the Oddly Cloud. Check the internet connection and try again.' : friendly(e);

  /* ── Small toast, for pages that don't have their own ── */
  function toast(msg) {
    try {
      const d = document.createElement('div');
      d.textContent = msg;
      d.setAttribute('role', 'status');
      d.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483647;background:#12152B;color:#EDEDF7;border:1px solid #323865;border-radius:999px;padding:10px 18px;font:500 14px/1.3 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.45);pointer-events:none';
      (document.body || document.documentElement).appendChild(d);
      setTimeout(() => d.remove(), 2600);
    } catch (e) {}
  }

  /* ── Notifications: the same list for everyone, with each person's own read marks ── */
  let notes = null, notesP = null;
  function loadNotes(fresh) {
    if (!state.user || !client) return Promise.resolve([]);
    if (notes && !fresh) return Promise.resolve(notes);
    if (notesP) return notesP;
    const uid = state.user.id;
    notesP = Promise.all([
      client.from('notifications').select('id,title,body,link,publish_at').order('publish_at', { ascending: false }).limit(30),
      client.from('notification_reads').select('notification_id').eq('user_id', uid),
    ]).then(([list, marks]) => {
      if (list.error) throw list.error;
      if (marks.error) throw marks.error;
      if (!state.user || state.user.id !== uid) return []; // signed out, or someone else signed in, while this loaded
      const read = new Set(marks.data.map(r => r.notification_id));
      notes = list.data.map(n => ({ id: n.id, title: n.title, body: n.body, link: n.link, at: n.publish_at, read: read.has(n.id) }));
      paintBells();
      return notes;
    }).finally(() => { notesP = null; });
    return notesP;
  }
  async function markRead(pick) {
    const list = await loadNotes(), ids = list.filter(n => !n.read && pick(n)).map(n => n.id);
    if (!ids.length || !state.user) return;
    const { error } = await client.from('notification_reads')
      .upsert(ids.map(id => ({ user_id: state.user.id, notification_id: id })), { onConflict: 'user_id,notification_id', ignoreDuplicates: true });
    if (error) throw error;
    list.forEach(n => { if (ids.includes(n.id)) n.read = true; });
    paintBells();
  }

  /* ── Any link with data-oddly-bell becomes the Notifications bell, shown when signed in ── */
  function paintBells() {
    document.querySelectorAll('[data-oddly-bell]').forEach(el => {
      el.hidden = !state.user;
      if (!state.user) return;
      const n = (notes || []).filter(x => !x.read).length;
      const badge = el.querySelector('b');
      if (badge) { badge.hidden = !n; badge.textContent = n > 9 ? '9+' : String(n); }
      el.setAttribute('aria-label', n ? 'Notifications, ' + n + ' unread' : 'Notifications');
    });
  }

  /* ── Any element with data-oddly-id becomes a sign-in / account button ── */
  function paintButtons() {
    document.querySelectorAll('[data-oddly-id]').forEach(el => {
      if (!configured) { el.hidden = el.dataset.oddlyId === 'hide-off'; el.textContent = 'Oddly ID'; }
      else if (state.user) el.textContent = ((state.profile && state.profile.avatar) || '🙂') + ' ' + displayName().split(' ')[0];
      else el.textContent = 'Sign in';
      if (el.tagName === 'A' && !el.getAttribute('href')) el.setAttribute('href', ACCOUNT_PAGE);
      el.title = state.user ? 'Your Oddly ID' : 'Sign in with Oddly ID';
    });
    paintBells();
  }

  /* ── What pages can call ── */
  const need = () => { if (!configured) throw new Error('Oddly ID is not switched on yet.'); };
  const api = {
    apps: Object.fromEntries(Object.entries(APPS).map(([k, v]) => [k, { label: v.label, page: v.page }])),
    accountPage: ACCOUNT_PAGE,
    reloadOnRestore: true,
    get configured() { return configured; },
    get googleEnabled() { return configured && cfg.google !== false; },
    state: () => ({
      configured, ready: state.ready, signedIn: !!state.user, busy: state.busy, error: state.error,
      email: state.user ? state.user.email : null, id: state.user ? state.user.id : null,
      name: state.user ? displayName() : null,
      avatar: state.profile ? state.profile.avatar || '🙂' : '🙂',
      color: state.profile ? state.profile.color || '#7B4FFF' : '#7B4FFF',
      since: state.profile && state.profile.created_at ? String(state.profile.created_at).slice(0, 10) : (state.user && state.user.created_at ? String(state.user.created_at).slice(0, 10) : null),
    }),
    ready: () => readyP,
    onChange(fn) { listeners.add(fn); try { fn(api.state()); } catch (e) {} return () => listeners.delete(fn); },
    watch(app) { if (APPS[app] && !watched.has(app)) { watched.add(app); if (state.user && client) syncApp(app).catch(e => { state.error = friendly(e); emit(); }); } },
    watching: () => [...watched],

    async sendCode(email) {
      need(); email = String(email || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('That is not an email. It is a feeling.');
      const c = await getClient();
      const { error } = await c.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: cleanHref() } });
      if (error) throw new Error(friendly(error));
      return true;
    },
    async verifyCode(email, code) {
      need(); const token = String(code || '').replace(/\D/g, '');
      if (token.length < 6) throw new Error('The code is the number in the email.');
      const c = await getClient();
      const { data, error } = await c.auth.verifyOtp({ email: String(email || '').trim(), token, type: 'email' });
      if (error) throw new Error(friendly(error));
      state.user = data.user || (data.session && data.session.user) || state.user;
      await afterSignIn();
      return true;
    },
    async signInWithGoogle() {
      need(); const c = await getClient();
      const { error } = await c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: cleanHref() } });
      if (error) throw new Error(friendly(error));
    },
    async signOut() {
      if (!client) { state.user = null; emit(); return; }
      try { await Promise.all([...watched].filter(a => getMeta(a).dirty).map(a => syncApp(a))); } catch (e) {}
      await client.auth.signOut({ scope: 'local' }).catch(() => {});
      sessionStore.removeItem(STORAGE_KEY);
      state.user = null; state.profile = null; state.error = ''; notes = null; emit();
    },
    async updateProfile(p) {
      need(); if (!state.user) throw new Error('Sign in first.');
      const row = { id: state.user.id };
      if (p.name != null) row.display_name = String(p.name).trim().slice(0, 40) || null;
      if (p.avatar != null) row.avatar = String(p.avatar).slice(0, 16);
      if (p.color != null && /^#[0-9a-f]{6}$/i.test(p.color)) row.color = p.color;
      const { data, error } = await client.from('profiles').upsert(row).select('display_name,avatar,color,created_at').single();
      if (error) throw new Error(friendly(error));
      state.profile = data; emit(); return data;
    },
    async syncNow(app) {
      need(); if (!state.user) throw new Error('Sign in first.');
      state.error = '';
      if (app) { await syncApp(app); emit(); return true; }
      return syncWatched();
    },
    async restore(app) {
      need(); if (!state.user) throw new Error('Sign in first.');
      const r = await syncApp(app, { restore: true });
      if (r.nothing) throw new Error('There is no ' + APPS[app].label + ' backup in your Oddly Cloud yet.');
      if (r.changedLocal && api.reloadOnRestore !== false) setTimeout(() => location.reload(), 900);
      return r.changedLocal;
    },
    lastSync: app => state.last[app] || getMeta(app).at || null,
    skipped: app => state.skipped[app] || [],
    localSize: app => JSON.stringify(snapshot(app)).length,
    async listSaves() {
      need(); if (!state.user) return [];
      const { data, error } = await client.from('saves').select('app,updated_at,data').eq('user_id', state.user.id);
      if (error) throw new Error(friendly(error));
      return (data || []).map(r => ({ app: r.app, label: APPS[r.app] ? APPS[r.app].label : r.app, updated_at: r.updated_at, size: JSON.stringify(r.data || {}).length, data: r.data }));
    },
    async deleteCloudSaves() {
      need(); if (!state.user) throw new Error('Sign in first.');
      const { error } = await client.from('saves').delete().eq('user_id', state.user.id);
      if (error) throw new Error(friendly(error));
      Object.keys(APPS).forEach(a => lsDel(META + a));
      await api.signOut();
    },
    async deleteAccount() {
      need(); if (!state.user) throw new Error('Sign in first.');
      const { error } = await client.rpc('delete_my_account');
      if (error) throw new Error(friendly(error));
      Object.keys(APPS).forEach(a => lsDel(META + a));
      await client.auth.signOut({ scope: 'local' }).catch(() => {});
      sessionStore.removeItem(STORAGE_KEY);
      state.user = null; state.profile = null; notes = null; emit();
    },
    async notifications() {
      need(); if (!state.user) return [];
      try { return await loadNotes(true); } catch (e) { throw new Error(friendlyRead(e)); }
    },
    // link: mark the one that opens this address. Nothing: mark them all.
    async markNotificationsRead(link) {
      need(); if (!state.user) return;
      try { await markRead(n => !link || n.link === link); } catch (e) { throw new Error(friendlyRead(e)); }
    },
    // The newsletter. The database only answers people who are signed in.
    async issues() {
      need(); if (!state.user) return [];
      const { data, error } = await client.from('newsletter_issues').select('number,headline,publish_at').order('number', { ascending: false });
      if (error) throw new Error(friendlyRead(error));
      return data;
    },
    async issue(number) {
      need(); if (!state.user) return null;
      const { data, error } = await client.from('newsletter_issues').select('number,headline,body,publish_at').eq('number', number).maybeSingle();
      if (error) throw new Error(friendlyRead(error));
      return data;
    },
    toast,
  };
  if (window.ODDLY_ACCOUNT_TEST) api._test = { mergeData, pickValue, belongs, snapshot, cookieStore, getMeta, APPS };
  window.OddlyAccount = api;

  const startScript = document.currentScript;
  const own = startScript && startScript.dataset ? (startScript.dataset.app || '') : '';
  own.split(/[\s,]+/).filter(Boolean).forEach(a => { if (APPS[a]) watched.add(a); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { paintButtons(); start(); });
  else { paintButtons(); start(); }
})();
