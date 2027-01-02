(() => {
  'use strict';

  const { STORIES, VERSES, CedarBible: B, CedarText: T, CedarBook: Book, CedarSpeech: Speech } = window;
  const t = T.t;
  const { LABS, SUPPORT, appIcon, greeting } = window.VLIN;
  const byId = new Map(STORIES.map(s => [s.id, s]));
  // A short route through the whole story of the Bible for someone brand new.
  const PATH = ['ot-01','ot-02','ot-06','ot-13','ot-15','ot-23','nt-01','nt-02','nt-24','nt-04','nt-11','nt-15','nt-16','nt-29','nt-19'];

  // Today’s verse comes from stories whose key verse is encouraging on its own.
  const DAILY = ['ot-01','ot-06','ot-14','ot-22','ot-37','ot-39','nt-01','nt-24','nt-25','nt-04','nt-06','nt-07','nt-10','nt-12','nt-13','nt-21','nt-31'];

  // Which stories touch which chapter, so the Bible can point back to them.
  const storiesIn = new Map();
  for (const s of STORIES) for (const r of B.parse(s.ref)) for (let c = r.c; c <= r.c2; c++) {
    const k = r.b + '.' + c;
    storiesIn.set(k, [...new Set([...(storiesIn.get(k) || []), s.id])]);
  }

  const $ = (sel, el = document) => el.querySelector(sel);
  const app = $('#app');
  const dock = $('#dock');
  const rail = $('#rail');
  const sheet = $('#sheet');
  const esc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  /* ---------- storage ---------- */
  const read = (key, fallback) => {
    try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch (_) { return fallback; }
  };
  const write = (key, value) => {
    try { localStorage.setItem(key, value); return true; }
    catch (_) { toast(t('Could not save on this device')); return false; }
  };
  const readJson = (key, fallback) => { try { return JSON.parse(read(key, '')) ?? fallback; } catch (_) { return fallback; } };
  const pick = (value, options, fallback) => options.includes(value) ? value : fallback;
  const cleanIds = v => Array.isArray(v) ? [...new Set(v.filter(id => byId.has(id)))] : [];
  // A note belongs to a story, to verses (ref, such as "43.3.16-17"), or to nothing.
  const cleanNotes = v => Array.isArray(v) ? v.filter(n => n && typeof n.text === 'string' && typeof n.id === 'string').map(n => ({
    id: n.id, storyId: byId.has(n.storyId) ? n.storyId : null, ...(B.fromKey(n.ref) ? { ref: n.ref } : {}), text: n.text, updated: Number(n.updated) || Date.now()
  })) : [];
  // Highlights: { "43.3.16": ["yellow", time] }
  const COLORS = [['yellow', 'Yellow'], ['green', 'Green'], ['blue', 'Blue'], ['pink', 'Pink']];
  const cleanMarks = v => Object.fromEntries(Object.entries(v && typeof v === 'object' && !Array.isArray(v) ? v : {})
    .filter(([k, m]) => B.fromKey(k)?.vs.length === 1 && Array.isArray(m) && COLORS.some(c => c[0] === m[0])).map(([k, m]) => [k, [m[0], Number(m[1]) || 0]]));
  const cleanPlace = v => { const [b, c] = String(v).split('.').map(Number); return B.BOOKS[b - 1]?.counts[c - 1] ? { b, c } : null; };

  const VERSIONS = [['bsb', 'BSB', 'Berean Standard Bible'], ['cuv', '和合本', 'Chinese Union Version, Traditional']];
  const lang = pick(read('Cedar_lang', ''), ['en', 'zh'], /^zh/i.test(navigator.language || '') ? 'zh' : 'en');
  const state = {
    lang,
    trans: pick(read('Cedar_trans', '').replace('kjv', 'bsb'), VERSIONS.map(v => v[0]), lang === 'zh' ? 'cuv' : 'bsb'),
    theme: pick(read('Cedar_theme', ''), ['light', 'dark'], 'auto'),
    size: pick(read('Cedar_size', ''), ['s', 'm', 'l'], 'm'),
    place: cleanPlace(read('Cedar_place', '')),
    filter: 'all',
    query: '',
    notesTab: 'notes'
  };

  /* ---------- saving ---------- */
  // state is what the screens use; book is the same data with times and removals, ready to merge (see book.js).
  let book = Book.empty();
  let owner = '';                                   // The account this device's data belongs to.
  let signedIn = read('Cedar_signed', '') === '1';  // Remembered, so signed-in people sync from the start.

  function showBook() {
    const on = kind => cleanIds(Object.entries(book[kind]).filter(([, e]) => e[0]).sort((a, z) => a[1][1] - z[1][1]).map(([id]) => id));
    state.saved = on('saved');
    state.read = on('read');
    state.marks = cleanMarks(Object.fromEntries(Object.entries(book.marks).filter(([, m]) => m[0])));
    // A note that is open but still empty isn't in the book yet; keep it.
    const blank = (state.notes || []).filter(n => !n.text.trim() && (!book.notes[n.id] || book.notes[n.id].gone));
    state.notes = [...cleanNotes(Object.entries(book.notes).filter(([, n]) => !n.gone).map(([id, n]) => ({ id, ...n }))), ...blank];
  }
  function loadData() {
    owner = read('Cedar_owner', '');
    const stored = readJson('Cedar_book', null);
    if (stored) book = Book.clean(stored);
    else {
      // From before syncing. No times were kept for these, so anything newer wins.
      const all = v => Object.fromEntries(cleanIds(v).map(id => [id, [1, 1]]));
      book = Book.clean({
        saved: all(readJson('Cedar_saved', [])), read: all(readJson('Cedar_learned', [])), marks: cleanMarks(readJson('Cedar_marks', {})),
        notes: Object.fromEntries(cleanNotes(readJson('Cedar_notes', [])).map(({ id, ...n }) => [id, n]))
      });
      if (keepBook()) ['Cedar_saved', 'Cedar_learned', 'Cedar_marks', 'Cedar_notes'].forEach(forget);
    }
    showBook();
  }
  const forget = key => { try { localStorage.removeItem(key); } catch (_) {} };
  const keepBook = () => write('Cedar_book', JSON.stringify(book));
  function setOwner(uid) { owner = uid; if (uid) write('Cedar_owner', uid); else forget('Cedar_owner'); }

  // Writes what changed in state into the book, with the time it changed.
  function persist() {
    let changed = false;
    const stamp = last => Math.max(Date.now(), (last || 0) + 1);
    const put = (kind, id, e) => { book[kind][id] = e; changed = true; };
    for (const kind of ['saved', 'read']) {
      const now = new Set(state[kind]);
      for (const id of now) if (!book[kind][id]?.[0]) put(kind, id, [1, stamp(book[kind][id]?.[1])]);
      for (const [id, e] of Object.entries(book[kind])) if (e[0] && byId.has(id) && !now.has(id)) put(kind, id, [0, stamp(e[1])]);
    }
    const full = new Map(state.notes.filter(n => n.text.trim()).map(n => [n.id, n]));
    for (const n of full.values()) {
      const e = book.notes[n.id];
      if (e && !e.gone && e.text === n.text) continue;
      if (e && n.updated <= e.updated) n.updated = stamp(e.updated);
      put('notes', n.id, { text: n.text, ...(n.storyId ? { storyId: n.storyId } : {}), ...(n.ref ? { ref: n.ref } : {}), updated: n.updated });
    }
    for (const [id, e] of Object.entries(book.notes)) if (!e.gone && !full.has(id)) put('notes', id, { gone: 1, updated: stamp(e.updated) });
    for (const [k, m] of Object.entries(state.marks)) {
      const e = book.marks[k];
      if (e?.[0] === m[0]) continue;
      if (e && m[1] <= e[1]) m[1] = stamp(e[1]);
      put('marks', k, [m[0], m[1]]);
    }
    for (const [k, e] of Object.entries(book.marks)) if (e[0] && !state.marks[k]) put('marks', k, ['', stamp(e[1])]);
    if (!changed) return;
    keepBook();
    if (auth.user) setSync('busy');
    queueSync();
  }

  /* ---------- syncing ---------- */
  const auth = window.CedarAuth || { enabled: false };
  const sync = { status: '', busy: false, again: false, timer: 0, last: 0 };
  const LIMIT = 700000; // One record holds 1 MB, shared with the other vLin Labs apps.
  const SYNC_TEXT = { ok: 'Synced to your account', busy: 'Syncing…', waiting: 'Waiting for a connection. Your changes are safe on this device.', denied: 'Your account isn’t accepting changes yet. They are safe on this device.', full: 'There is too much to save to your account. Your changes are safe on this device.' };
  function setSync(status) {
    sync.status = status;
    const el = $('#syncState');
    if (el) el.innerHTML = syncLine();
  }
  const syncLine = () => VLock.status() ? `<span class="sub">${VLock.status()}</span>` : sync.status === 'ok' ? `<span class="ready">${icon('check')} ${VLock.done()}</span>` : `<span class="sub">${t(SYNC_TEXT[sync.status] || SYNC_TEXT.busy)}</span>`;
  function queueSync(wait = 1500) {
    if (!auth.user) return;
    clearTimeout(sync.timer);
    sync.timer = setTimeout(syncNow, wait);
  }

  async function syncNow() {
    if (!auth.user || !VLock.isOpen) return;
    clearTimeout(sync.timer);
    if (sync.busy) { sync.again = true; return; }
    sync.busy = true;
    sync.again = false;
    const { uid } = auth.user;
    const mine = () => auth.user?.uid === uid;
    let status = 'ok';
    let agreed = null;
    if (sync.status !== 'ok') setSync('busy');
    try {
      await auth.exchange(uid, stored => {
        let remote = null;
        if (stored?.book) { try { remote = Book.clean(JSON.parse(stored.book)); } catch (_) { throw new Error('unreadable'); } }
        remote ||= Book.empty();
        agreed = owner === uid ? Book.merge(book, remote) : Book.join(book, remote, Date.now());
        if (Book.same(agreed, remote)) return null;
        const text = JSON.stringify(agreed);
        if (new Blob([text]).size > LIMIT) throw Object.assign(new Error('full'), { code: 'full' });
        return { v: 1, book: text };
      });
      if (mine()) {
        if (owner !== uid) setOwner(uid);
        sync.last = Date.now();
        // Something may have been typed while this was on its way.
        const next = Book.merge(book, agreed);
        if (!Book.same(next, agreed)) sync.again = true;
        if (!Book.same(next, book)) { book = next; keepBook(); showBook(); refresh(); }
      }
    } catch (e) {
      status = e?.code === 'full' ? 'full' : /permission-denied/.test(e?.code) ? 'denied' : 'waiting';
      if (mine() && status === 'waiting') sync.timer = setTimeout(syncNow, 30000);
    } finally {
      sync.busy = false;
      if (mine()) setSync(status);
      if (auth.user && (!mine() || (sync.again && status === 'ok'))) queueSync(mine() ? 800 : 0);
    }
  }

  // Shows data from another device without interrupting typing or an open sheet.
  function refresh() {
    sync.stale = sheet.open || picked.size > 0 || /^(TEXTAREA|INPUT)$/.test(document.activeElement?.tagName);
    if (sync.stale) return;
    if (route.name === 'note' && !state.notes.some(n => n.id === route.arg)) { location.hash = '#/notes'; return; }
    if (route.name !== 'signin') render();
  }

  // Once they finish typing, catch up. The pause lets a tap on a button land first.
  document.addEventListener('focusout', () => { if (sync.stale) setTimeout(refresh, 400); });

  // Each account's data stays its own when people share a device.
  function switchOwner(uid) {
    if (!owner || owner === uid) return;
    write('Cedar_book_' + owner, JSON.stringify(book));
    book = Book.clean(readJson('Cedar_book_' + uid, null));
    state.notes = [];
    keepBook();
    setOwner(uid);
    forget('Cedar_book_' + uid);
    showBook();
    if (sheet.open) sheet.close();
  }

  loadData();

  document.addEventListener('visibilitychange', () => {
    if (!auth.user) return;
    if (document.hidden) syncNow(); else if (Date.now() - sync.last > 30000) syncNow();
  });
  window.addEventListener('online', () => syncNow());

  /* ---------- language ---------- */
  const zh = () => state.lang === 'zh';
  let zhStories = null;
  async function loadLanguage() {
    if (zh() && !window.STORIES_ZH) {
      zhStories ||= new Promise(resolve => {
        const el = document.createElement('script');
        el.src = document.body.dataset.zh;
        el.onload = resolve;
        el.onerror = () => { zhStories = null; el.remove(); resolve(); }; // Stories stay in English until it loads.
        document.head.append(el);
      });
      await zhStories;
    }
    T.lang = state.lang;
    document.documentElement.lang = zh() ? 'zh-Hant' : 'en';
    document.title = t('Cedar — Easy Bible Stories');
    dock.setAttribute('aria-label', t('Main'));
    rail.setAttribute('aria-label', t('Main'));
  }
  const local = s => Speech.local(s, zh());
  const refName = ref => B.label(ref, state.lang);

  /* ---------- icons ---------- */
  const PATHS = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 9.5V21h5v-6h4v6h5V9.5"/>',
    book: '<path d="M12 6c-2-1.6-5-2-9-1.5V19c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V4.500c-4-.5-7 0-9 1.5z"/><path d="M12 6v14"/>',
    stories: '<rect x="4" y="8" width="16" height="13" rx="3"/><path d="M6 4.500h12M9 13h6M9 16.500h4"/>',
    chat: '<path d="M4 5h16v11H11l-5 4v-4H4z"/>',
    link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2.500"/><path d="M15 5.500A2 2 0 0 0 13 4H6a2 2 0 0 0-2 2v7a2 2 0 0 0 1.500 2"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    out: '<path d="M8 16L18 6M9 6h9v9"/>',
    note: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.500 6.500l4 4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    chev: '<path d="M6 9l6 6 6-6"/>',
    next: '<path d="M9 5l7 7-7 7"/>',
    save: '<path d="M18 21l-6-4.500L6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
    pause: '<path d="M9 6v12M15 6v12" stroke-width="3.2"/>',
    share: '<path d="M12 15V3M8 7l4-4 4 4"/><path d="M5 11v9h14v-9"/>',
    shuffle: '<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.3-1 .9-1 1.700M12 17h.01"/>',
    sun: '<circle cx="12" cy="12" r="4.500"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500L19 19M5 19l1.500-1.500M17.500 6.500L19 5"/>',
    wave: '<path d="M2 9c2-2 4-2 6 0s4 2 6 0 4-2 8 0M2 16c2-2 4-2 6 0s4 2 6 0 4-2 8 0"/>',
    tent: '<path d="M12 4L3 20h18z"/><path d="M12 12l-4 8M12 12l4 8"/>',
    flame: '<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-6 2 1 3 2 3 4 2-2 2-5 1-9z"/>',
    mountain: '<path d="M3 19l6-12 4 7 2-3 6 8z"/>',
    flag: '<path d="M5 21V4M5 5h12l-2 4 2 4H5"/>',
    shield: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>',
    crown: '<path d="M4 18h16M4 18L3 7l5 4 4-6 4 6 5-4-1 11"/>',
    star: '<path d="M12 3l2.600 5.600 6 .700-4.500 4.200 1.200 6-5.300-3-5.300 3 1.200-6L3.400 9.300l6-.700z"/>',
    heart: '<path d="M12 20s-8-5-8-11a4.500 4.500 0 0 1 8-2.800A4.500 4.500 0 0 1 20 9c0 6-8 11-8 11z"/>',
    cross: '<path d="M12 3v18M6 8h12"/>',
    leaf: '<path d="M5 19C4 10 10 4 20 4c0 10-6 16-15 15z"/><path d="M5 19l8-8"/>'
  };
  const GOOGLE = '<svg class="g" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.500c3.540 0 6.710 1.220 9.210 3.600l6.850-6.850C35.900 2.380 30.470 0 24 0 14.620 0 6.510 5.380 2.560 13.220l7.980 6.190C12.430 13.720 17.740 9.500 24 9.500z"/><path fill="#4285F4" d="M46.980 24.550c0-1.570-.15-3.090-.38-4.550H24v9.020h12.940c-.58 2.960-2.260 5.480-4.780 7.180l7.730 6c4.510-4.180 7.090-10.360 7.090-17.650z"/><path fill="#FBBC05" d="M10.530 28.590c-.48-1.450-.76-2.990-.76-4.590s.27-3.140.76-4.590l-7.980-6.190C.92 16.460 0 20.120 0 24c0 3.880.92 7.540 2.560 10.780l7.970-6.190z"/><path fill="#34A853" d="M24 48c6.480 0 11.930-2.130 15.890-5.810l-7.730-6c-2.150 1.450-4.920 2.300-8.160 2.300-6.260 0-11.570-4.220-13.470-9.910l-7.980 6.190C6.510 42.620 14.620 48 24 48z"/></svg>';
  const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${PATHS[name]}</svg>`;
  const ERA = {
    Creation: ['sun','gold'], 'Early World': ['wave','blue'], 'Abraham’s Family': ['tent','gold'], Exodus: ['flame','gold'], Wilderness: ['mountain','gold'],
    Conquest: ['flag',''], Judges: ['shield','blue'], Kingdom: ['crown','gold'], Prophets: ['flame','blue'], Exile: ['shield',''],
    Birth: ['star','gold'], Ministry: ['user','blue'], Miracles: ['star','blue'], Teaching: ['book',''], Parables: ['leaf',''],
    Passion: ['cross','gold'], Resurrection: ['sun',''], 'Early Church': ['flame','blue'], Hope: ['heart','']
  };
  const badge = s => { const [i, c] = ERA[s.era] || ['book', '']; return `<span class="badge ${c}">${icon(i)}</span>`; };

  /* ---------- shared pieces ---------- */
  let toastTimer;
  function toast(message) {
    const el = $('#toast');
    // An open sheet sits above everything else, so the message has to live inside it.
    (sheet.open ? sheet : document.body).append(el);
    el.textContent = message;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 1900);
  }

  const storyRow = (raw, extra = '') => {
    const s = local(raw);
    return `
    <a class="row" href="#/story/${s.id}">
      ${badge(s)}
      <span class="grow"><b>${esc(s.title)}</b><span class="sub">${esc(refName(s.ref))}</span></span>
      ${extra}
      ${state.saved.includes(s.id) ? `<span class="mark" title="${t('Saved')}">${icon('save')}</span>` : ''}
      ${state.read.includes(s.id) ? `<span class="tick" title="${t('Read')}">${icon('check')}</span>` : ''}
    </a>`;
  };

  const version = () => VERSIONS.find(v => v[0] === state.trans);
  const verseText = ref => (VERSES[ref] || ['', ''])[VERSIONS.indexOf(version())].replace(B.NOTE, '');
  const verseLang = () => state.trans === 'cuv' ? 'lang="zh-Hant"' : 'lang="en"';
  const seg = (action, value, options) => `<span class="seg" role="group">${options.map(([v, label]) =>
    `<button type="button" data-action="${action}" data-value="${v}" aria-pressed="${v === value}">${label}</button>`).join('')}</span>`;
  const versionSeg = () => seg('trans', state.trans, zh() ? [VERSIONS[1], VERSIONS[0]] : VERSIONS);
  const savedHint = () => t(signedIn ? 'Saves automatically to your account.' : 'Saves automatically, only on this device.');
  const backButton = () => `<button type="button" class="round" data-action="back" aria-label="${t('Back')}">${icon('back')}</button>`;

  const bibleHash = (b, c, vs) => `#/bible/${b}/${c}${vs?.length ? '/' + B.runs(vs).map(([a, z]) => a === z ? a : `${a}-${z}`).join(',') : ''}`;
  // Link for a parsed reference, pointing at its first verses.
  const refHash = r => {
    const vs = [];
    if (r.v) for (let v = r.v; v <= (r.c === r.c2 ? r.v2 : r.v); v++) vs.push(v);
    return bibleHash(r.b, r.c, vs);
  };
  const refLink = ref => `<a class="ref" href="${refHash(B.parse(ref)[0])}">${esc(refName(ref))}${icon('next')}</a>`;

  const dayNumber = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
  const todaysStory = () => STORIES[(dayNumber() * 31) % STORIES.length];
  const nextOnPath = () => byId.get(PATH.find(id => !state.read.includes(id)));

  function applyLook() {
    const dark = state.theme === 'dark' || (state.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.style.fontSize = { s: '92%', m: '100%', l: '115%' }[state.size];
    $('#themeColor').content = dark ? '#0F1411' : '#F7F4EE';
  }

  /* ---------- account ---------- */
  const form = { mode: 'in', email: '' };

  const avatar = (name, photo) => {
    const letters = String(name || '?').trim().split(/\s+/).slice(0, 2).map(w => [...w][0] || '').join('').toUpperCase();
    return `<span class="avatar" aria-hidden="true">${esc(letters)}${/^https:\/\//.test(photo || '') ? `<img src="${esc(photo)}" alt="" referrerpolicy="no-referrer" />` : ''}</span>`;
  };
  // A photo that fails to load gives way to the initials underneath.
  document.addEventListener('error', e => { if (e.target.closest?.('.avatar')) e.target.remove(); }, true);

  function accountCard() {
    if (!auth.enabled) return '';
    const u = auth.user;
    const body = u ? `
        <div class="author">${avatar(u.name || u.email, u.photo)}<span><b class="clip">${esc(u.name || u.email)}</b>${u.name ? `<span class="sub clip">${esc(u.email)}</span>` : ''}</span></div>
        <p id="syncState" role="status">${syncLine()}</p>
        ${VLock.html()}<button type="button" class="btn wide" data-action="signOut">${t('Sign out')}</button>${VLock.removeHtml()}`
      : auth.status === 'loading' ? `<p class="sub">${t('Checking your account…')}</p>`
      : auth.status === 'offline' ? `<p class="sub">${t('Connect to the internet to sign in.')}</p><button type="button" class="btn wide" data-action="retryAuth">${t('Try again')}</button>`
      : `<p class="sub">${t('Keeps your notes, highlights and progress on all your devices. The same account works in the other vLin Labs apps.')}</p><a class="btn primary wide" href="#/signin">${t('Sign in or create account')}</a>`;
    return `<h2>${t('Account')}</h2><section class="card stack">${body}</section>`;
  }

  const FORM_TEXT = {
    in: ['Welcome back', 'Sign in'],
    up: ['Create your account', 'Create account'],
    reset: ['Reset your password', 'Email me a link']
  };

  function signin() {
    const m = form.mode;
    const [title, button] = FORM_TEXT[m];
    const swap = (v, label) => `<button type="button" class="link" data-action="authMode" data-value="${v}">${t(label)}</button>`;
    return `
      <header class="head">${backButton()}</header>
      <h1 style="margin-bottom:18px">${t(title)}</h1>
      ${m === 'reset' ? '' : `<button type="button" class="btn wide google" data-action="google">${GOOGLE} ${t('Continue with Google')}</button><p class="or">${t('or')}</p>`}
      <form id="authForm" class="card stack">
        <label class="field">${t('Email')}<input id="authEmail" type="email" autocomplete="email" autocapitalize="none" required value="${esc(form.email)}" /></label>
        ${m === 'reset' ? '' : `<label class="field">${t('Password')}<input id="authPassword" type="password" autocomplete="${m === 'up' ? 'new-password' : 'current-password'}"${m === 'up' ? ' minlength="6"' : ''} required /></label>`}
        <p id="authError" class="error" role="alert"></p>
        <button type="submit" class="btn primary wide">${t(button)}</button>
      </form>
      <p class="sub" style="text-align:center;margin-top:14px"><a href="privacy.html">${zh() ? '隱私權政策' : 'Privacy policy'}</a></p>
      <div class="swaps">${m === 'in' ? swap('up', 'New here? Create an account') + swap('reset', 'Forgot password?') : swap('in', 'Back to sign in')}</div>`;
  }

  // Runs one sign-in step at a time and shows any problem under the form.
  let authBusy = false;
  async function authStep(work, done) {
    if (authBusy) return;
    authBusy = true;
    const buttons = [...app.querySelectorAll('.google, #authForm [type=submit]')];
    const error = $('#authError');
    if (error) error.textContent = '';
    buttons.forEach(b => { b.disabled = true; });
    try { if (await work()) done?.(); }
    catch (e) { if (error?.isConnected) error.textContent = t(e.message); else toast(t(e.message)); }
    finally { authBusy = false; buttons.forEach(b => { b.disabled = false; }); }
  }

  /* ---------- screens ---------- */
  function today() {
    const raw = nextOnPath();
    const next = raw && local(raw);
    const done = PATH.filter(id => state.read.includes(id)).length;
    const daily = byId.get(DAILY[dayNumber() % DAILY.length]);
    const place = B.format([{ ...here(), v: 0, c2: here().c }], state.lang);
    return `
      <header class="head">
        <div><h1 id="hello">${t(greeting())}</h1><p class="sub">${t('One story at a time.')}</p></div>
        <div class="brand"><img class="logo" src="icons/icon.svg" alt="" width="46" height="46" />Cedar</div>
      </header>
      <div class="cols"><div>
      <a class="hero" href="#/${next ? 'story/' + next.id : 'stories'}">
        <small>${next ? t('START HERE · {n} OF {total}', { n: done + 1, total: PATH.length }) : t('PATH COMPLETE')}</small>
        <strong>${next ? esc(next.title) : t('You finished the big picture')}</strong>
        <span>${next ? esc(next.what) : t('Explore all {n} stories next.', { n: STORIES.length })}</span>
        <span class="bar"><i style="width:${Math.round(done / PATH.length * 100)}%"></i></span>
      </a>
      <h2>${t('Today’s verse')}</h2>
      <section class="card">
        <p class="verse" ${verseLang()}>${esc(verseText(daily.anchor))}</p>
        ${refLink(daily.anchor)}
      </section>
      </div><div>
      <h2>${t('Read the Bible')}</h2>
      <a class="row" href="#/bible">
        <span class="badge">${icon('book')}</span>
        <span class="grow"><b>${state.place ? t('Continue reading') : t('Start with {ref}', { ref: esc(place) })}</b><span class="sub">${state.place ? esc(place) + ' · ' : ''}${version()[1]}</span></span>
        ${icon('next')}
      </a>
      <h2>${t('Today’s story')}</h2>
      ${storyRow(todaysStory())}
      <div class="stack" style="margin-top:14px">
        <button type="button" class="btn wide" data-action="shuffle">${icon('shuffle')} ${t('Surprise me')}</button>
        <a class="btn wide" href="#/basics">${icon('help')} ${t('New to the Bible?')}</a>
      </div></div></div>`;
  }

  const FILTERS = [['all', 'All'], ['OT', 'Old Testament'], ['NT', 'New Testament'], ['path', 'Start Here'], ['unread', 'Unread'], ['saved', 'Saved']];

  function storyList() {
    const q = state.query.trim().toLowerCase();
    const f = state.filter;
    let list = f === 'path' ? PATH.map(id => byId.get(id)) : STORIES.filter(s =>
      f === 'all' || s.t === f || (f === 'unread' && !state.read.includes(s.id)) || (f === 'saved' && state.saved.includes(s.id)));
    if (q) list = list.filter(s => {
      const l = local(s);
      return [s.title, s.ref, s.who, s.what, s.era, s.takeaway, l.title, refName(s.ref), l.who, l.what, t(s.era), l.takeaway].join(' ').toLowerCase().includes(q);
    });
    if (!list.length) return `<div class="empty">${icon(f === 'saved' ? 'save' : 'search')}<p>${t(f === 'saved' && !q ? 'Tap the bookmark on any story to keep it here.' : 'No stories found.')}</p></div>`;
    let era = '';
    return list.map(s => {
      const heading = f !== 'path' && s.era !== era ? `<h2>${esc(t(s.era))}</h2>` : '';
      era = s.era;
      return heading + storyRow(s);
    }).join('');
  }

  function stories() {
    return `
      <header class="head"><div><h1>${t('Stories')}</h1><p class="sub">${t('{n} stories, in Bible order', { n: STORIES.length })}</p></div></header>
      <div class="search">${icon('search')}<input id="search" type="search" placeholder="${t('Name, book or topic')}" aria-label="${t('Search stories')}" value="${esc(state.query)}" /></div>
      <div class="chips">${FILTERS.map(([v, l]) => `<button type="button" class="chip" data-action="filter" data-value="${v}" aria-pressed="${v === state.filter}">${t(l)}</button>`).join('')}</div>
      <div id="list" class="rows"${state.filter === 'path' ? ' style="margin-top:12px"' : ''}>${storyList()}</div>`;
  }

  function story(raw) {
    const s = local(raw);
    const note = state.notes.find(n => n.storyId === s.id);
    const onPath = PATH.indexOf(s.id);
    const next = onPath >= 0 && onPath < PATH.length - 1 ? byId.get(PATH[onPath + 1]) : STORIES[(STORIES.indexOf(raw) + 1) % STORIES.length];
    const outside = v => `https://www.biblegateway.com/passage/?search=${encodeURIComponent(s.ref.replace(/–/g, '-').replace(/\bMatt\b/, 'Matthew'))}&version=${v}`;
    return `
      <header class="head">
        ${backButton()}
        <button type="button" class="round" data-action="shuffle" aria-label="${t('Random story')}">${icon('shuffle')}</button>
      </header>
      <span class="pill">${t(s.t === 'OT' ? 'Old Testament' : 'New Testament')}</span><span class="pill">${esc(t(s.era))}</span>
      <h1>${esc(s.title)}</h1>
      <p class="sub">${esc(refName(s.ref))}</p>
      <p class="lead" data-say="0">${esc(s.what)}</p>
      <button type="button" class="btn listen" data-action="listen">${listenLabel()}</button>

      <h2>${t('Key verse')}</h2>
      <section class="card">
        <div class="verse-head">${versionSeg()}</div>
        <p class="verse" data-say="1" ${verseLang()}>${esc(verseText(s.anchor))}</p>
        ${refLink(s.anchor)}
      </section>

      <h2>${t('The story')}</h2>
      <section class="card"><ol class="beats">${s.arc.map(([h, d], i) => `<li data-say="${i + 2}"><b>${esc(h)}</b>${esc(d)}</li>`).join('')}</ol></section>

      <h2>${t('For you')}</h2>
      <section class="card takeaway" data-say="5">
        <p class="label">${t('Takeaway')}</p><p>${esc(s.takeaway)}</p>
        <p>${esc(s.q)}</p>
      </section>

      <h2>${t('My note')}</h2>
      <section class="card">
        <textarea id="storyNote" data-story="${s.id}" placeholder="${t('Thoughts, questions or a prayer…')}" aria-label="${t('My note')}">${esc(note?.text || '')}</textarea>
        <p class="hint">${savedHint()}</p>
      </section>

      <h2>${t('Go deeper')}</h2>
      <section class="card">
        <p class="label">${t('Read the whole passage')}</p>
        <div class="stack">${B.parse(s.ref).map(r => `<a class="btn wide" href="${refHash(r)}">${icon('book')} ${t('Read {ref}', { ref: esc(B.format([r], state.lang)) })}</a>`).join('')}</div>
        ${zh() ? '' : `<p class="hint">${t('Also on Bible Gateway:')} ${['NIV', 'ESV'].map(v => `<a target="_blank" rel="noopener" href="${outside(v)}">${v}</a>`).join(' · ')}</p>`}
      </section>
      <details class="card">
        <summary>${t('Who, when and more verses')} ${icon('chev')}</summary>
        <div class="more">
          <dl>
            <dt>${t('Who')}</dt><dd>${esc(s.who)}</dd>
            <dt>${t('When')}</dt><dd>${esc(s.when)}</dd>
            <dt>${t('Why it matters')}</dt><dd>${esc(s.why)}</dd>
            <dt>${t('Where it fits')}</dt><dd>${esc(s.fits)}</dd>
          </dl>
          ${s.keys.map(r => `<div class="kv"><p ${verseLang()}>${esc(verseText(r))}</p>${refLink(r)}</div>`).join('')}
        </div>
      </details>
      <div class="family">${LINKS.map(a => `<a target="_blank" rel="noopener" href="${esc(a.url)}">${icon(a.icon)} ${t(a.story)}</a>`).join('')}</div>

      <h2>${t('Next')}</h2>
      ${storyRow(next, icon('next'))}`;
  }

  /* ---------- Bible ---------- */
  const LINKS = window.CEDAR_STORY_LINKS || [];
  const picked = new Set(); // Verses tapped on the open chapter.
  let flash = [];           // Verses to point out after opening a link.
  let failed = false;
  const here = () => state.place || { b: 43, c: 1 }; // Someone new starts with John.

  const markOf = v => state.marks[`${route.b}.${route.c}.${v}`]?.[0] || '';
  // Where a verse has a note, the marker sits on the last verse the note covers.
  const chapterNotes = () => state.notes.filter(n => n.ref && n.text.trim()).map(n => ({ n, at: B.fromKey(n.ref) })).filter(x => x.at.b === route.b && x.at.c === route.c);
  const markup = text => esc(text).replace(B.NOTE, m => `<small>${m}</small>`);

  function bible() {
    const { b, c } = route;
    const title = B.format([{ b, c, v: 0, c2: c }], state.lang);
    const bar = `
      <div class="readbar">
        <button type="button" class="btn" data-action="openPicker" aria-label="${esc(title)}. ${t('Choose a book, chapter and verse')}"><span class="clip">${esc(title)}</span> ${icon('chev')}</button>
        <span class="right"><button type="button" class="btn ear" data-action="listen" aria-label="${t('Listen to this chapter')}">${listenLabel()}</button>
        <button type="button" class="btn" data-action="openVersions" aria-label="${version()[1]}. ${t('Choose a Bible version')}">${version()[1]} ${icon('chev')}</button></span>
      </div>`;
    const book = B.ready(state.trans, b);
    if (!book) return bar + (failed ? `
      <div class="empty">${icon('book')}<p>${t('This book isn’t on your device yet. Connect to the internet and try again.')}</p></div>
      <button type="button" class="btn primary wide" data-action="retry">${t('Try again')}</button>`
      : `<div class="empty" role="status"><p>${t('Loading…')}</p></div>`);

    const list = B.verses(book[c - 1]);
    const notes = chapterNotes();
    const rows = list.map(x => {
      if (!x.text) return `<div class="vrow"><p class="v gone"><sup>${x.v}</sup>${t('Not in this translation. Some later manuscripts add it.')}</p></div>`;
      const all = []; for (let v = x.v; v <= x.end; v++) all.push(v);
      const color = all.map(markOf).find(Boolean) || '';
      const note = notes.filter(n => all.includes(n.at.vs[n.at.vs.length - 1]));
      return `${x.title ? `<p class="psalm" ${verseLang()}>${markup(x.title)}</p>` : ''}
        <div class="vrow"><p class="v ${color}" role="button" tabindex="0" data-v="${x.v}" data-end="${x.end}" aria-pressed="${picked.has(x.v)}" ${verseLang()}><sup>${x.v}${x.end > x.v ? '–' + x.end : ''}</sup><span>${markup(x.text)}</span></p>${note.map(n =>
          `<button type="button" class="notemark" data-action="openNote" data-value="${esc(n.n.id)}" aria-label="${t('Open note')}">${icon('note')}</button>`).join('')}</div>`;
    }).join('');
    const turn = (by, side) => {
      const s = B.step(b, c, by);
      return s ? `<a class="btn" href="${bibleHash(s.b, s.c)}">${side === 'l' ? icon('back') : ''}<span class="clip">${esc(B.format([{ ...s, v: 0, c2: s.c }], state.lang))}</span>${side === 'r' ? icon('next') : ''}</a>` : '<span></span>';
    };
    const related = storiesIn.get(b + '.' + c) || [];
    const fresh = !Object.keys(state.marks).length && !state.notes.some(n => n.ref);
    return `${bar}
      <h1 class="chapter">${esc(title)}</h1>
      ${fresh ? `<p class="tip">${t('Tap a verse to highlight it, write a note or see related verses.')}</p>` : ''}
      <section class="scripture">${rows}</section>
      <div class="turn">${turn(-1, 'l')}${turn(1, 'r')}</div>
      ${related.length ? `<h2>${t('Stories in this chapter')}</h2>${related.map(id => storyRow(byId.get(id))).join('')}` : ''}
      <p class="hint" style="text-align:center;margin-top:22px">${t(version()[2])} · ${t('Public domain')}</p>`;
  }

  // Loads the open book if needed, then draws it and moves to the right place.
  async function openChapter(y) {
    const { b, c } = route;
    state.place = { b, c };
    write('Cedar_place', `${b}.${c}`);
    const version = state.trans;
    const still = () => route.name === 'bible' && route.b === b && route.c === c && state.trans === version;
    if (!B.ready(version, b)) {
      try { await B.load(version, b); failed = false; }
      catch (_) { if (still()) { failed = true; render(false); voiceMoved(); } return; }
      if (!still()) return;
      render(false);
    }
    voiceMoved();
    const target = flash.length && y === undefined ? rowOf(flash[0]) : null;
    if (target) {
      window.scrollTo(0, target.getBoundingClientRect().top + window.scrollY - 110);
      app.querySelectorAll('.v[data-v]').forEach(el => { if (flash.some(v => v >= +el.dataset.v && v <= +el.dataset.end)) el.classList.add('flash'); });
    } else window.scrollTo(0, y || 0);
  }
  const rowOf = v => [...app.querySelectorAll('.v[data-v]')].find(el => v >= +el.dataset.v && v <= +el.dataset.end);

  function selectVerse(el) {
    const on = !picked.has(+el.dataset.v);
    for (let v = +el.dataset.v; v <= +el.dataset.end; v++) if (on) picked.add(v); else picked.delete(v);
    el.setAttribute('aria-pressed', on);
    if (picked.size) B.related(route.b).catch(() => {}); // Get related verses ready before they are asked for.
    renderDock();
    // Keep the tapped verse clear of the panel that just opened.
    const over = el.getBoundingClientRect().bottom - dock.getBoundingClientRect().top + 12;
    if (on && over > 0) window.scrollBy({ top: Math.min(over, el.getBoundingClientRect().top - 90), behavior: 'smooth' });
  }
  function clearPicked() {
    picked.clear();
    app.querySelectorAll('.v[aria-pressed="true"]').forEach(el => el.setAttribute('aria-pressed', 'false'));
    renderDock();
  }
  const pickedKey = () => B.toKey(route.b, route.c, [...picked]);

  function selectionBar() {
    const key = pickedKey();
    const colors = new Set([...picked].map(markOf));
    const only = colors.size === 1 ? [...colors][0] : '';
    const act = (action, i, label) => `<button type="button" data-action="${action}">${icon(i)}<span>${t(label)}</span></button>`;
    return `
      <div class="selhead"><b class="clip">${esc(B.keyLabel(key, state.lang))}</b>
        <span class="dots" role="group" aria-label="${t('Highlight')}">${COLORS.map(([v, l]) => `<button type="button" class="dot ${v}" data-action="mark" data-value="${v}" aria-label="${t(l)}" aria-pressed="${v === only}"></button>`).join('')}</span>
        <button type="button" class="x" data-action="unpick" aria-label="${t('Close')}">${icon('close')}</button></div>
      <div class="selacts">${act('listenHere', 'play', 'Listen')}${act('verseNote', 'note', 'Note')}${act('related', 'link', 'Related')}${act('copyVerse', 'copy', 'Copy')}${act('shareVerse', 'share', 'Share')}</div>`;
  }

  /* ---------- reading aloud ---------- */
  // Stories and some Bible books have recordings in a natural voice (audio/, listed in js/voice.js).
  // Everything else, or anything without internet, is read by the device's own voice.
  const RECORDED = window.VOICE || {};
  const PACES = ['1', '1.25', '1.5', '0.75'];
  const voice = { on: false, paused: false, parts: [], at: -1, run: 0, clip: null, title: '', zh: false, where: '' };
  const player = new Audio(); // One player for everything: phones let a player that was started by a tap go on by itself.
  player.preload = 'none';
  const canSpeak = 'speechSynthesis' in window;
  const pace = () => +pick(read('Cedar_pace', ''), PACES, '1');
  const place = () => location.hash.split('/').slice(0, 4).join('/');
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  // The recording for these words, if there is one and it still matches them.
  const clipFor = (name, parts) => { const r = RECORDED[name]; return r && r[0] === Speech.key(parts) ? { src: `audio/${name}.mp3?k=${r[0]}`, length: r[1], times: r[2] } : null; };
  function script() {
    if (route.name === 'story') {
      const s = byId.get(route.arg), cn = zh() && !!window.STORIES_ZH, parts = Speech.story(s, cn);
      return { parts, zh: cn, title: local(s).title, clip: clipFor(`${cn ? 'zh' : 'en'}/${s.id}`, parts) };
    }
    const book = route.name === 'bible' && B.ready(state.trans, route.b);
    if (!book) return null;
    const cn = state.trans === 'cuv', parts = Speech.chapter(route.b, route.c, book[route.c - 1], cn);
    return { parts, zh: cn, title: B.format([{ b: route.b, c: route.c, v: 0, c2: route.c }], state.lang), clip: clipFor(`${state.trans}/${route.b}.${route.c}`, parts) };
  }

  function listen(from = 0) {
    const s = script();
    if (!s) return;
    halt();
    Object.assign(voice, s, { on: true, paused: false, at: -1, where: place() });
    drawVoice();
    if (voice.clip) playClip(from); else playDevice(from);
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: s.title, artist: 'Cedar', artwork: [{ src: new URL('icons/home-512.png', document.baseURI).href, sizes: '512x512', type: 'image/png' }] });
      for (const [name, act] of [['play', resume], ['pause', pause], ['stop', hush]]) try { navigator.mediaSession.setActionHandler(name, act); } catch (_) {}
    }
  }
  function halt() { voice.run++; player.onended = player.onerror = null; player.pause(); if (canSpeak) speechSynthesis.cancel(); }
  function hush() {
    if (!voice.on) return;
    halt();
    Object.assign(voice, { on: false, paused: false, at: -1 });
    drawVoice();
    follow();
  }
  function playClip(from) {
    const run = voice.run, { src, times } = voice.clip;
    const fallBack = () => { if (run !== voice.run) return; const at = Math.max(voice.at, from, 0); halt(); voice.clip = null; playDevice(at); drawVoice(); };
    player.src = src;
    player.defaultPlaybackRate = player.playbackRate = pace();
    if (from) player.onloadedmetadata = () => { player.onloadedmetadata = null; if (run === voice.run) player.currentTime = times[from]; };
    else player.onloadedmetadata = null;
    player.onended = () => { if (run === voice.run) finished(); };
    player.onerror = fallBack;
    player.play().catch(e => { if (run !== voice.run) return; if (e.name === 'NotAllowedError') pause(); else if (e.name !== 'AbortError' && !player.error) fallBack(); });
    setPart(from);
  }
  player.addEventListener('timeupdate', () => {
    if (!voice.on || !voice.clip) return;
    const now = player.currentTime + .05;
    let i = 0;
    while (i + 1 < voice.clip.times.length && voice.clip.times[i + 1] <= now) i++;
    if (player.readyState && !player.seeking && !player.onloadedmetadata) setPart(i);
    drawProgress();
  });
  // Headphones, a phone call or the lock screen can also stop and start it.
  player.addEventListener('pause', () => { if (voice.on && voice.clip && !player.ended && !voice.paused) { voice.paused = true; drawVoice(); } });
  player.addEventListener('play', () => { if (voice.on && voice.paused) { voice.paused = false; drawVoice(); } });

  function deviceVoice() {
    const tag = v => v.lang.replace('_', '-'), want = voice.zh ? 'zh-TW' : 'en-US';
    const all = speechSynthesis.getVoices().filter(v => tag(v).toLowerCase().startsWith(voice.zh ? 'zh' : 'en'));
    return all.find(v => /natural|premium|enhanced|samantha|google/i.test(v.name) && tag(v) === want) || all.find(v => tag(v) === want) || all[0];
  }
  function playDevice(i) {
    const run = voice.run;
    const fail = () => { hush(); toast(t(navigator.onLine === false ? 'Connect to the internet to listen' : 'Reading aloud isn’t available on this device')); };
    if (!canSpeak || (voice.zh && speechSynthesis.getVoices().length && !deviceVoice())) return fail();
    while (i < voice.parts.length && !voice.parts[i]) i++;
    if (i >= voice.parts.length) return finished();
    setPart(i);
    // One sentence at a time, because some phones stop partway through long pieces.
    const bits = voice.parts[i].match(/[^.!?。！？；]+[.!?。！？；”’」』]*/g) || [voice.parts[i]];
    bits.forEach((text, n) => {
      const u = voice.said = new SpeechSynthesisUtterance(text.trim()), best = deviceVoice();
      u.lang = best?.lang || (voice.zh ? 'zh-TW' : 'en-US');
      if (best) u.voice = best;
      u.rate = pace();
      u.onerror = e => { if (run === voice.run && !/interrupted|canceled/.test(e.error)) fail(); };
      if (n === bits.length - 1) u.onend = () => { if (run === voice.run) playDevice(i + 1); };
      speechSynthesis.speak(u);
    });
  }

  function pause() { if (!voice.on || voice.paused) return; voice.paused = true; if (voice.clip) player.pause(); else halt(); drawVoice(); }
  function resume() { if (!voice.on || !voice.paused) return; voice.paused = false; if (voice.clip) player.play().catch(() => {}); else playDevice(Math.max(voice.at, 0)); drawVoice(); }
  // A chapter goes straight on to the next one.
  function finished() {
    const next = route.name === 'bible' && B.step(route.b, route.c, 1);
    if (!next) return hush();
    halt();
    voice.next = true;
    go(bibleHash(next.b, next.c));
  }
  function seek(x) {
    if (voice.clip) { player.currentTime = x * voice.clip.length; drawProgress(); return; }
    const i = Math.min(voice.parts.length - 1, Math.floor(x * voice.parts.length));
    halt();
    if (voice.paused) { setPart(i); drawProgress(); } else playDevice(i);
  }
  function setPart(i) { if (i === voice.at) return; voice.at = i; follow(); drawProgress(); }

  // Marks what is being read, and keeps it in view unless the reader has scrolled somewhere else.
  const partRow = i => route.name === 'story' ? $(`[data-say="${i}"]`, app) : i < 1 ? null : app.querySelectorAll('.scripture .vrow')[i - 1]?.firstElementChild;
  function follow() {
    const old = $('.saying', app), el = voice.on && voice.where === place() ? partRow(voice.at) : null;
    if (old === el) return;
    const seen = r => r.bottom > 60 && r.top < window.innerHeight;
    const keep = !old || seen(old.getBoundingClientRect());
    old?.classList.remove('saying');
    if (!el) return;
    el.classList.add('saying');
    const r = el.getBoundingClientRect(), low = (voiceBar.hidden ? dock : voiceBar).getBoundingClientRect().top - 16;
    if (keep && !picked.size && !sheet.open && (r.bottom > low || r.top < 70) && !/^(TEXTAREA|INPUT)$/.test(document.activeElement?.tagName)) window.scrollBy({ top: r.top - 110, behavior: 'smooth' });
  }

  const voiceBar = $('#voice');
  function drawProgress() {
    const bar = $('#voiceSeek');
    if (!bar) return;
    const share = voice.clip ? (player.onloadedmetadata ? voice.clip.times[Math.max(voice.at, 0)] : player.currentTime) / voice.clip.length : Math.max(voice.at, 0) / voice.parts.length;
    if (document.activeElement !== bar || !bar.dataset.held) bar.value = Math.round(share * 1000);
    bar.style.setProperty('--done', `${bar.value / 10}%`);
    $('.time', voiceBar).textContent = voice.clip ? clock(Math.max(0, voice.clip.length * (1 - share))) : '';
  }
  function drawVoice() {
    voiceBar.hidden = !voice.on;
    document.body.classList.toggle('listening', voice.on);
    const b = $('[data-action="listen"]', app);
    if (b) b.innerHTML = listenLabel();
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = !voice.on ? 'none' : voice.paused ? 'paused' : 'playing';
    if (!voice.on) { voiceBar.innerHTML = ''; return; }
    voiceBar.innerHTML = `<button type="button" class="go" data-action="playPause" aria-label="${t(voice.paused ? 'Play' : 'Pause')}">${icon(voice.paused ? 'play' : 'pause')}</button>
      <div class="grow"><div class="line"><b class="clip">${esc(voice.title)}</b><span class="time"></span></div><input id="voiceSeek" type="range" min="0" max="1000" value="0" aria-label="${t('Position')}" /></div>
      <button type="button" class="pace" data-action="pace" aria-label="${t('Reading speed')}">${pace()}×</button>
      <button type="button" data-action="hush" aria-label="${t('Stop')}">${icon('close')}</button>`;
    drawProgress();
  }
  voiceBar.addEventListener('input', e => { e.target.dataset.held = '1'; e.target.style.setProperty('--done', `${e.target.value / 10}%`); });
  voiceBar.addEventListener('change', e => { delete e.target.dataset.held; seek(e.target.value / 1000); });
  const listenLabel = () => {
    const mine = voice.on && voice.where === place();
    return route.name === 'bible' ? icon(mine && !voice.paused ? 'pause' : 'play') : `${icon(mine && !voice.paused ? 'pause' : 'play')} ${t(mine ? voice.paused ? 'Continue' : 'Pause' : 'Listen')}`;
  };
  // After the page changes: go on with the next chapter, or stop.
  function voiceMoved() {
    if (voice.next) {
      if (route.name === 'bible' && B.ready(state.trans, route.b)) { voice.next = false; const held = voice.paused; listen(); if (held) pause(); }
      else if (route.name !== 'bible' || failed) { voice.next = false; hush(); }
    } else if (voice.on && voice.where !== place()) hush();
  }

  /* ---------- sheets ---------- */
  function openSheet(title, body, tall) {
    sheet.className = tall ? 'tall' : '';
    sheet.innerHTML = `<div class="sheethead"><h2 id="sheetTitle">${title}</h2><button type="button" class="round" data-action="closeSheet" aria-label="${t('Close')}">${icon('close')}</button></div><div class="sheetbody">${body}</div>`;
    if (!sheet.open) sheet.showModal();
  }
  sheet.addEventListener('close', () => {
    document.body.append($('#toast'));
    // Closing a verse note shows its marker, or removes it if the note is empty.
    if ($('#verseNote', sheet)) {
      state.notes = state.notes.filter(n => n.text.trim());
      persist();
      picked.clear();
      if (route.name === 'bible') render();
    }
    sheet.innerHTML = '';
  });

  const finder = { step: 'book', b: 43, c: 1, side: 'NT' };
  const cells = (n, action, now) => `<div class="cells">${Array.from({ length: n }, (_, i) => `<button type="button" data-action="${action}" data-value="${i + 1}"${i + 1 === now ? ' aria-current="true"' : ''}>${i + 1}</button>`).join('')}</div>`;
  function bookList(query) {
    const q = query.trim().toLowerCase();
    const found = q ? B.parse(q) : [];
    const jump = found.length && /\d/.test(q) ? `<a class="btn primary wide" href="${refHash(found[0])}" data-action="jump">${t('Go to {ref}', { ref: esc(B.format(found.slice(0, 1), state.lang)) })}</a>` : '';
    const list = B.BOOKS.filter(b => q ? (b.en.toLowerCase().includes(q) || b.zh.includes(q) || b.short === q) : (b.n < 40) === (finder.side === 'OT'));
    return jump + (list.length ? `<div class="books">${list.map(b => `<button type="button" data-action="pickBook" data-value="${b.n}"${b.n === route.b ? ' aria-current="true"' : ''}>${esc(b[zh() ? 'zh' : 'en'])}</button>`).join('')}</div>`
      : jump ? '' : `<p class="sub">${t('No book found.')}</p>`);
  }
  function drawFinder() {
    const { step, b, c } = finder;
    const book = B.BOOKS[b - 1];
    const crumbs = `<div class="crumbs">${[['book', B.name(b, state.lang)], ['chapter', `${t('Chapter')} ${step === 'verse' ? c : ''}`], ['verse', t('Verse')]]
      .slice(0, { book: 0, chapter: 2, verse: 3 }[step]).map(([s, l]) => `<button type="button" class="chip" data-action="finderStep" data-value="${s}" aria-pressed="${s === step}">${esc(l.trim())}</button>`).join('')}</div>`;
    const body = step === 'book' ? `
        <div class="search">${icon('search')}<input id="finder" type="search" enterkeyhint="go" autocomplete="off" placeholder="${t('Try John 3:16')}" aria-label="${t('Find a book or verse')}" /></div>
        ${seg('side', finder.side, [['OT', t('Old Testament')], ['NT', t('New Testament')]])}
        <div id="books">${bookList('')}</div>`
      : step === 'chapter' ? cells(book.counts.length, 'pickChapter', b === route.b ? route.c : 0)
      : `<a class="btn primary wide" href="${bibleHash(b, c)}" data-action="jump">${t('Whole chapter')}</a>${cells(book.counts[c - 1], 'pickVerse', 0)}`;
    openSheet(t('Bible'), crumbs + body, true);
    $('.sheetbody', sheet).scrollTop = 0;
  }

  function noteSheet(n) {
    openSheet(esc(B.keyLabel(n.ref, state.lang)), `
      <textarea id="verseNote" class="big" data-id="${esc(n.id)}" data-ref="${esc(n.ref)}" placeholder="${t('What stands out to you?')}" aria-label="${t('Note')}">${esc(n.text)}</textarea>
      <p class="hint">${savedHint()}</p>
      <div class="pair"><button type="button" class="btn danger" data-action="deleteNote" data-value="${esc(n.id)}">${t('Delete')}</button><button type="button" class="btn primary" data-action="closeSheet">${t('Done')}</button></div>`);
  }

  async function relatedSheet() {
    const { b, c } = route;
    const vs = [...picked].sort((x, y) => x - y);
    openSheet(t('Related verses'), `<p class="sub" role="status">${t('Loading…')}</p>`, true);
    let data;
    try { data = await B.related(b); }
    catch (_) {
      if (sheet.open) $('.sheetbody', sheet).innerHTML = `<p class="sub">${t('This book isn’t on your device yet. Connect to the internet and try again.')}</p>`;
      return;
    }
    if (!sheet.open || !vs.length) return;
    const books = new Set();
    const html = vs.map(v => {
      const refs = (data[`${c}.${v}`] || []).map(k => B.fromKey(k)).filter(Boolean);
      const head = vs.length > 1 ? `<h2>${esc(B.keyLabel(`${b}.${c}.${v}`, state.lang))}</h2>` : '';
      return refs.length ? head + refs.map(r => {
        books.add(r.b);
        const key = B.toKey(r.b, r.c, r.vs);
        return `<a class="rel" data-action="jump" href="${bibleHash(r.b, r.c, r.vs)}"><b>${esc(B.keyLabel(key, state.lang))}</b><span data-fill="${key}" ${verseLang()}></span></a>`;
      }).join('') : head + `<p class="sub">${t('No related verses for this one.')}</p>`;
    }).join('');
    openSheet(vs.length > 1 ? t('Related verses') : esc(B.keyLabel(B.toKey(b, c, vs), state.lang)), html, true);
    fill(sheet, books);
  }

  // Puts verse text into [data-fill] elements as each book arrives.
  function fill(root, books) {
    const version = state.trans;
    for (const b of books) B.load(version, b).then(() => {
      if (state.trans !== version) return;
      root.querySelectorAll(`[data-fill^="${b}."]`).forEach(el => {
        const r = B.fromKey(el.dataset.fill);
        el.textContent = B.plain(version, r.b, r.c, r.vs);
      });
    }).catch(() => {});
  }

  /* ---------- notes ---------- */
  function markGroups() {
    const list = Object.entries(state.marks).map(([k, [color, time]]) => ({ ...B.fromKey(k), color, time })).sort((x, y) => x.b - y.b || x.c - y.c || x.vs[0] - y.vs[0]);
    const out = [];
    for (const m of list) {
      const last = out[out.length - 1];
      if (last && last.b === m.b && last.c === m.c && last.color === m.color && last.vs[last.vs.length - 1] === m.vs[0] - 1) { last.vs.push(m.vs[0]); last.time = Math.max(last.time, m.time); }
      else out.push({ ...m, vs: [...m.vs] });
    }
    return out.sort((x, y) => y.time - x.time);
  }

  function notes() {
    const tab = state.notesTab;
    const list = [...state.notes].filter(n => n.text.trim()).sort((a, b) => b.updated - a.updated);
    const day = n => new Date(n.updated).toLocaleDateString(zh() ? 'zh-TW' : undefined, { month: 'short', day: 'numeric' });
    const noteRows = list.map(n => {
      const s = byId.get(n.storyId) && local(byId.get(n.storyId));
      return `<a class="row" href="#/${s ? 'story/' + s.id : 'note/' + encodeURIComponent(n.id)}">
          ${s ? badge(s) : `<span class="badge${n.ref ? ' blue' : ''}">${icon(n.ref ? 'book' : 'note')}</span>`}
          <span class="grow"><b class="clip">${esc(s ? s.title : n.ref ? B.keyLabel(n.ref, state.lang) : n.text.trim().split('\n')[0])}</b>
          <span class="sub clip">${esc(s || n.ref ? n.text : day(n))}</span></span>
          ${icon('next')}</a>`;
    }).join('');
    const marks = tab === 'marks' ? markGroups() : [];
    const markRows = marks.map(m => {
      const key = B.toKey(m.b, m.c, m.vs);
      return `<a class="row marked ${m.color}" href="${bibleHash(m.b, m.c, m.vs)}"><span class="grow"><b>${esc(B.keyLabel(key, state.lang))}</b><span class="sub three" data-fill="${key}" ${verseLang()}></span></span></a>`;
    }).join('');
    if (marks.length) queueMicrotask(() => fill(document, new Set(marks.map(m => m.b))));
    return `
      <header class="head">
        <div><h1>${t('Notes')}</h1><p class="sub">${t('Your private journal')}</p></div>
        <button type="button" class="round" data-action="newNote" aria-label="${t('New note')}">${icon('plus')}</button>
      </header>
      <div style="margin-bottom:14px">${seg('notesTab', tab, [['notes', t('Notes')], ['marks', t('Highlights')]])}</div>
      <div class="rows">${tab === 'marks'
        ? markRows || `<div class="empty">${icon('book')}<p>${t('Tap a verse in the Bible and pick a color.')}</p></div><a class="btn primary wide" href="#/bible">${t('Open the Bible')}</a>`
        : noteRows || `<div class="empty">${icon('note')}<p>${t('Write a prayer, a question or something you learned.')}</p></div>
          <button type="button" class="btn primary wide" data-action="newNote">${icon('plus')} ${t('New note')}</button>`}</div>`;
  }

  function noteEditor(id) {
    const n = state.notes.find(x => x.id === id);
    const at = n?.ref && B.fromKey(n.ref);
    if (at) queueMicrotask(() => fill(app, new Set([at.b])));
    return `
      <header class="head">
        ${backButton()}
        <button type="button" class="btn small danger" data-action="deleteNote" data-value="${esc(id)}">${t('Delete')}</button>
      </header>
      ${at ? `<section class="card" style="margin-bottom:12px"><p class="label">${esc(B.keyLabel(n.ref, state.lang))}</p><p class="verse small" data-fill="${n.ref}" ${verseLang()}></p>
        <a class="ref" href="${bibleHash(at.b, at.c, at.vs)}">${t('Read in the Bible')}${icon('next')}</a></section>` : ''}
      <textarea id="freeNote" class="big" data-id="${esc(id)}" data-ref="${esc(n?.ref || '')}" placeholder="${t('Start writing…')}" aria-label="${t('Note')}">${esc(n?.text || '')}</textarea>
      <p class="hint">${savedHint()}</p>`;
  }

  /* ---------- me ---------- */
  const offline = { saved: new Set(), busy: '', percent: 0 };
  const DOWNLOADS = () => zh() ? [VERSIONS[1], VERSIONS[0]] : VERSIONS;
  const offlineRows = () => DOWNLOADS().map(([id, short, full]) => `<div class="setting"><div class="grow"><span>${id === 'cuv' ? zh() ? '和合本' : 'Chinese Bible (和合本)' : full}</span></div>${
    offline.saved.has(id) ? `<p class="ready">${icon('check')} ${t('Ready')}</p>`
    : `<button type="button" class="btn small" data-action="offline" data-value="${id}" aria-label="${t('Download the {name}', { name: short })}" ${offline.busy ? 'disabled' : ''}>${offline.busy === id ? t('Downloading… {n}%', { n: offline.percent }) : t('Download')}</button>`}</div>`).join('');
  const drawOffline = () => { const el = $('#offline'); if (el) el.innerHTML = offlineRows(); };
  async function checkOffline() {
    for (const [id] of VERSIONS) if (await B.isSaved(id).catch(() => false)) offline.saved.add(id); else offline.saved.delete(id);
    drawOffline();
  }

  function me() {
    const iphone = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
    return `
      <header class="head"><div><h1>${t('Me')}</h1><p class="sub">${t('Progress and settings')}</p></div></header>
      <div class="cols"><div>
      <div class="stats">
        <div><b>${state.read.length}</b><span>${t('Read')}</span></div>
        <div><b>${state.saved.length}</b><span>${t('Saved')}</span></div>
        <div><b>${Math.round(state.read.length / STORIES.length * 100)}%</b><span>${t('of all stories')}</span></div>
      </div>
      ${accountCard()}
      <h2>${t('Settings')}</h2>
      <section class="card">
        <div class="setting"><span>${zh() ? '語言 Language' : 'Language 語言'}</span>${seg('lang', state.lang, [['en', 'English'], ['zh', '繁體中文']])}</div>
        <div class="setting"><span>${t('Bible version')}</span>${versionSeg()}</div>
        <div class="setting"><span>${t('Appearance')}</span>${seg('theme', state.theme, [['auto', t('Auto')], ['light', t('Light')], ['dark', t('Dark')]])}</div>
        <div class="setting"><span>${t('Text size')}</span>${seg('size', state.size, [['s', t('Small')], ['m', t('Medium')], ['l', t('Large')]])}</div>
      </section>
      <div id="notify">${VNotify.html()}</div>
      ${'caches' in window ? `<h2>${t('Read offline')}</h2><section class="card"><p class="sub offline-note">${t('Download a Bible once, then read it anywhere without internet.')}</p><div id="offline">${offlineRows()}</div></section>` : ''}
      ${iphone ? `<h2>${t('Add to your Home Screen')}</h2><section class="card"><p class="sub">${t('In Safari, tap Share, then Add to Home Screen. Cedar opens full screen like an app.')}</p></section>` : ''}
      </div><div>
      <h2>${t('Help us improve')}</h2>
      <section class="card stack"><p class="sub">${t('Have ideas to make the app better? Share your feedback and contact us at')} <a href="mailto:${LABS.email}?subject=Cedar%20feedback">${LABS.email}</a></p><a class="btn wide" href="mailto:${LABS.email}?subject=Cedar%20feedback">${t('Share feedback')}</a></section>
      <h2>${t('More from vLin Labs')}</h2>
      <a class="row" target="_blank" rel="noopener" href="${LABS.url}">${appIcon(LABS)}<span class="grow"><b>vLin Labs</b><span class="sub">${t('See all our apps')}</span></span>${icon('out')}</a>
      <h2>${t('Your data')}</h2>
      <section class="card stack">
        <p class="sub">${signedIn ? VLock.isOpen ? zh() ? '你的進度、重點和筆記會先在這部裝置上加密，再存到你的帳號。在任何裝置登入都能看到。' : 'Your progress, highlights and notes are encrypted on this device, then saved to your account. They follow you to any device where you sign in.' : zh() ? '你的進度、重點和筆記都在這部裝置上。' : 'Your progress, highlights and notes are on this device.' : t(auth.enabled ? 'Your progress, highlights and notes stay on this device. Sign in to keep them in your account, or back them up so you don’t lose them.' : 'Your progress, highlights and notes stay on this device. Back them up so you don’t lose them.')}</p>
        <button type="button" class="btn wide" data-action="export">${t('Save a backup')}</button>
        ${VLock.privacyHtml()}
        <label class="btn wide">${t('Restore a backup')}<input id="import" type="file" accept="application/json,.json" hidden /></label>
        <button type="button" class="btn danger wide" data-action="reset">${t('Erase progress and notes')}</button>
      </section>
      <details class="card about">
        <summary>${t('About Cedar')} ${icon('chev')}</summary>
        <div class="more stack">
          <p class="sub">${t('Bible text: Berean Standard Bible and Chinese Union Version, both public domain.')}</p>
          <p class="sub">${t('The reading voice is computer-made, with Kokoro.')}</p>
          <p class="sub">${t('Related verses:')} <a target="_blank" rel="noopener" href="https://www.openbible.info/labs/cross-references/">OpenBible.info</a> (CC BY)</p>
        </div>
      </details>
      <section class="card support"><h2>${t('Support Cedar')}</h2><p>${t('Cedar is free to use. If it has helped you, a gift of any size helps us keep making it better.')}</p>
        <a class="btn primary" href="${SUPPORT.venmo}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/></svg> ${t('Support on Venmo')}</a><a class="btn" href="${SUPPORT.github}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 7-5 5 5 5M16 7l5 5-5 5"/></svg> GitHub Sponsors</a></section>
      </div></div>
      <p class="foot"><img class="logo" src="icons/icon.svg" alt="" width="26" height="26" />${t('Cedar by vLin Labs, © 2026')}</p>`;
  }

  const BASICS = [
    ['What is the Bible?', 'A library of 66 books written over many centuries. Christians believe God speaks through it. Together they tell one story: God made us, we turned away, and He came to bring us home.'],
    ['Old and New Testament', 'The Old Testament (39 books) is the story before Jesus. The New Testament (27 books) is about Jesus and the first Christians.'],
    ['How do I read “John 3:16”?', 'John is the book, 3 is the chapter and 16 is the verse.', '#/bible/43/3/16'],
    ['Where should I start?', 'Follow Start Here in this app. In the Bible tab, begin with the Gospel of John or Mark.', '#/bible/43/1'],
    ['Who is Jesus?', 'Christians believe He is God’s Son, who lived among us, died for our sins and rose again.'],
    ['How do I pray?', 'Talk to God honestly, in your own words. Thank Him, tell Him what is on your mind, and ask for help. Jesus gives a model in Matthew 6:9–13.', '#/bible/40/6/9-13'],
    ['Are the dates exact?', 'No. Dates in this app are approximate, and Christians and scholars differ on some of them.'],
    ['Do I have to do this alone?', 'No. Find a local church, and ask a Christian you trust your questions.']
  ];
  const basics = () => `
    <header class="head">${backButton()}</header>
    <h1 style="margin-bottom:18px">${t('New to the Bible?')}</h1>
    ${BASICS.map(([q, a, link]) => {
      const [, , b, c, v] = (link || '').split('/');
      const label = b && B.format(B.parse(`${B.name(+b, 'en')} ${c}${v ? ':' + v : ''}`), state.lang);
      return `<section class="card"><p><b>${esc(t(q))}</b></p><p>${esc(t(a))}</p>${link ? `<a class="ref" href="${link}">${t('Read {ref}', { ref: esc(label) })}${icon('next')}</a>` : ''}</section>`;
    }).join('')}`;

  /* ---------- router ---------- */
  const TABS = [['today', 'Today', 'home'], ['stories', 'Stories', 'stories'], ['bible', 'Bible', 'book'], ['notes', 'Notes', 'note'], ['me', 'Me', 'user']];
  let route = { name: 'today' };
  let depth = 0;
  const scrollMemory = {};

  function parse() {
    const [, name = 'today', raw = '', ...rest] = location.hash.split('/');
    let arg = '';
    try { arg = decodeURIComponent(raw); } catch (_) {}
    if (name === 'story' && byId.has(arg)) return { name, arg };
    if (name === 'note' && state.notes.some(n => n.id === arg)) return { name, arg };
    if (name === 'signin' && auth.enabled && !auth.user) return { name };
    if (name === 'bible') {
      const at = cleanPlace(`${raw}.${rest[0]}`) || here();
      const vs = raw && rest[1] ? B.fromKey(`${at.b}.${at.c}.${rest[1]}`)?.vs || [] : [];
      return { name, ...at, vs, arg: `${at.b}.${at.c}.${vs.join()}` };
    }
    if (name === 'basics' || TABS.some(x => x[0] === name)) return { name };
    return { name: 'today' };
  }

  function tabLinks() {
    const current = { note: 'notes', basics: 'today', signin: 'me', story: 'stories' }[route.name] || route.name;
    return TABS.map(([id, label, i]) => `<a href="${id === 'bible' && current === id ? esc(location.hash) : '#/' + id}"${id === current ? ' aria-current="page"' : ''}>${icon(i)}<span>${t(label)}</span></a>`).join('');
  }

  // On a wide screen, the list stays open beside what was picked from it.
  const pane = $('#pane'), roomy = matchMedia('(min-width: 1200px) and (min-height: 501px)');
  let paneHtml = '', paneAt = '';
  function drawPane() {
    const html = roomy.matches && { story: stories, note: notes }[route.name]?.() || '';
    document.body.classList.toggle('split', Boolean(html));
    if (html !== paneHtml) { const y = pane.scrollTop; pane.innerHTML = paneHtml = html; pane.scrollTop = y; }
    markPane();
  }
  function markPane() {
    pane.querySelectorAll('.row').forEach(a => a.hash === location.hash ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
    if (paneAt === location.hash) return;
    paneAt = location.hash;
    const row = $('.row[aria-current]', pane);
    if (!row) return;
    const r = row.getBoundingClientRect();
    if (r.top < 20 || r.bottom > innerHeight - 20) pane.scrollTop += r.top - innerHeight / 3;
  }
  roomy.addEventListener('change', () => drawPane());

  function renderDock() {
    const choosing = route.name === 'bible' && picked.size > 0;
    dock.classList.toggle('choosing', choosing);
    app.classList.toggle('choosing', choosing);
    if (choosing) dock.innerHTML = selectionBar();
    else if (route.name === 'story') {
      const saved = state.saved.includes(route.arg);
      const done = state.read.includes(route.arg);
      dock.innerHTML = `
        <button type="button" data-action="save" aria-label="${t('Save story')}" aria-pressed="${saved}">${icon('save')}</button>
        <button type="button" class="main" data-action="read" aria-pressed="${done}">${icon('check')} ${t(done ? 'Read' : 'Mark as read')}</button>
        <button type="button" data-action="share" aria-label="${t('Share verse')}">${icon('share')}</button>`;
    } else dock.innerHTML = tabLinks();
    dock.classList.toggle('tabs', Boolean($('a', dock)));
    rail.innerHTML = `<div class="who"><img class="logo" src="icons/icon.svg" alt="" width="40" height="40" />Cedar</div>${tabLinks()}`;
  }

  function render(keepScroll = true) {
    const y = window.scrollY;
    const open = keepScroll && $('details', app)?.open;
    const screens = { today, stories, bible, notes, me, basics, signin, story: () => story(byId.get(route.arg)), note: () => noteEditor(route.arg) };
    app.innerHTML = screens[route.name]();
    if (open && $('details', app)) $('details', app).open = true;
    app.classList.toggle('read', ['story', 'bible', 'note', 'basics', 'signin'].includes(route.name));
    renderDock();
    drawPane();
    if (keepScroll) window.scrollTo(0, y);
    if (voice.on && voice.where === place()) { const el = partRow(voice.at); el?.classList.add('saying'); }
  }

  // Work a screen needs once it is showing.
  function settle(y) {
    if (route.name === 'bible') openChapter(y);
    if (route.name === 'me') checkOffline();
    if (route.name === 'me' || route.name === 'signin') auth.load?.();
  }

  function navigate(back) {
    const key = r => r.name + (r.arg || '');
    scrollMemory[key(route)] = window.scrollY;
    if (sheet.open) sheet.close();
    // Drop notes that were left empty.
    if (route.name === 'note') { state.notes = state.notes.filter(n => n.text.trim()); persist(); }
    route = parse();
    picked.clear();
    failed = false;
    if (!voice.next || route.name !== 'bible') { voice.next = false; voice.where === place() || hush(); }
    flash = back ? [] : route.vs || [];
    render(false);
    app.classList.remove('enter');
    void app.offsetWidth;
    app.classList.add('enter');
    const seen = scrollMemory[key(route)];
    // A link into the Bible or a story opens at its place; going back, or returning by tab, keeps yours.
    const y = back || location.hash === '#/bible' || !['story', 'bible'].includes(route.name) ? seen || 0 : undefined;
    window.scrollTo(0, y || 0);
    settle(route.name === 'bible' ? y : undefined);
  }

  const go = hash => { location.hash = hash; };

  /* ---------- actions ---------- */
  const toggle = (list, id) => list.includes(id) ? list.filter(x => x !== id) : [...list, id];

  async function send(text, url, title) {
    try {
      if (navigator.share) await navigator.share({ title, text, url });
      else { await navigator.clipboard.writeText(`${text}\n${url}`); toast(t('Verse copied')); }
    } catch (e) { if (e.name !== 'AbortError') toast(t('Could not share')); }
  }
  // Verses that hold speech already have quotation marks of their own.
  const quote = (text, ref) => state.trans === 'cuv' ? `${/[「」]/.test(text) ? text : `「${text}」`}（${ref}，和合本）` : `${/[“”]/.test(text) ? text : `“${text}”`} — ${ref} (${state.trans.toUpperCase()})`;
  const pickedQuote = () => quote(B.plain(state.trans, route.b, route.c, [...picked]), B.keyLabel(pickedKey(), state.lang));

  function exportBackup() {
    const data = { app: 'cedar', saved: state.saved, read: state.read, notes: state.notes, marks: state.marks };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = 'cedar-backup.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // Restoring merges with what is here; for the same note or highlight, the newer copy wins.
  async function importBackup(file) {
    try {
      const data = JSON.parse(await file.text());
      if (data?.app !== 'cedar') throw new Error('not a backup');
      state.saved = cleanIds([...state.saved, ...(data.saved || [])]);
      state.read = cleanIds([...state.read, ...(data.read || [])]);
      const merged = new Map(state.notes.map(n => [n.id, n]));
      cleanNotes(data.notes).forEach(n => { if (!merged.has(n.id) || merged.get(n.id).updated < n.updated) merged.set(n.id, n); });
      state.notes = [...merged.values()];
      for (const [k, m] of Object.entries(cleanMarks(data.marks))) if (!state.marks[k] || state.marks[k][1] < m[1]) state.marks[k] = m;
      persist();
      render();
      toast(t('Backup restored'));
    } catch (_) { toast(t('That file is not a Cedar backup')); }
  }

  // Changing version keeps the verse at the top of the screen where it is.
  async function setVersion(v) {
    const top = route.name === 'bible' && [...app.querySelectorAll('.v[data-v]')].find(el => el.getBoundingClientRect().bottom > 80);
    const offset = top && top.getBoundingClientRect().top;
    const [b, c] = [route.b, route.c];
    if (v !== state.trans && route.name === 'bible') hush();
    if (route.name === 'bible') await B.load(v, b).catch(() => {});
    state.trans = v;
    write('Cedar_trans', v);
    picked.clear();
    if (sheet.open) sheet.close();
    render();
    if (route.name === 'me') checkOffline();
    if (route.name !== 'bible') return;
    if (!B.ready(v, route.b)) { openChapter(window.scrollY); return; }
    const same = top && route.b === b && route.c === c && rowOf(+top.dataset.v);
    if (same) window.scrollBy(0, same.getBoundingClientRect().top - offset);
  }

  const actions = {
    back: () => { if (depth > 0) history.back(); else go('#/today'); },
    shuffle: () => {
      let s;
      do { s = STORIES[Math.floor(Math.random() * STORIES.length)]; } while (s.id === route.arg);
      go('#/story/' + s.id);
    },
    listen: () => { if (!voice.on || voice.where !== place()) listen(); else if (voice.paused) resume(); else pause(); },
    listenHere: () => { const first = Math.min(...picked), i = [...app.querySelectorAll('.scripture .vrow')].findIndex(r => { const d = r.firstElementChild.dataset; return first >= +d.v && first <= +d.end; }); clearPicked(); listen(i + 1); },
    playPause: () => voice.paused ? resume() : pause(),
    pace: () => {
      write('Cedar_pace', PACES[(PACES.indexOf(String(pace())) + 1) % PACES.length]);
      if (voice.clip) player.defaultPlaybackRate = player.playbackRate = pace();
      else if (!voice.paused) { const at = voice.at; halt(); playDevice(Math.max(at, 0)); }
      $('.pace', voiceBar).textContent = pace() + '×';
    },
    hush,
    filter: v => { state.filter = v; const x = $('.chips').scrollLeft; render(); $('.chips').scrollLeft = x; },
    trans: setVersion,
    lang: async v => {
      if (v === state.lang) return;
      hush();
      state.lang = v;
      write('Cedar_lang', v);
      await loadLanguage();
      // The Bible follows the language; it can still be changed separately afterwards.
      if (v === 'zh') state.trans = 'cuv'; else if (state.trans === 'cuv') state.trans = 'bsb';
      write('Cedar_trans', state.trans);
      render();
      settle();
    },
    theme: v => { state.theme = v; write('Cedar_theme', v); applyLook(); render(); },
    size: v => { state.size = v; write('Cedar_size', v); applyLook(); render(); },
    notesTab: v => { state.notesTab = v; render(); },
    save: () => { state.saved = toggle(state.saved, route.arg); persist(); renderDock(); drawPane(); toast(t(state.saved.includes(route.arg) ? 'Saved' : 'Removed')); },
    read: () => { state.read = toggle(state.read, route.arg); persist(); renderDock(); drawPane(); toast(t(state.read.includes(route.arg) ? 'Nice work!' : 'Marked unread')); },
    share: () => { const s = byId.get(route.arg); return send(quote(verseText(s.anchor), refName(s.anchor)), location.href, local(s).title); },

    // Bible
    retry: () => { failed = false; render(); openChapter(); },
    unpick: clearPicked,
    mark: color => {
      const keys = [...picked].map(v => `${route.b}.${route.c}.${v}`);
      const off = keys.every(k => state.marks[k]?.[0] === color);
      keys.forEach(k => { if (off) delete state.marks[k]; else state.marks[k] = [color, Date.now()]; });
      persist();
      picked.clear();
      render();
    },
    verseNote: () => {
      const key = pickedKey();
      const single = picked.size === 1 ? [...picked][0] : 0;
      let n = state.notes.find(x => x.ref === key) || (single && chapterNotes().find(x => x.at.vs.includes(single))?.n);
      if (!n) { n = { id: 'v' + Date.now(), storyId: null, ref: key, text: '', updated: Date.now() }; state.notes.push(n); }
      noteSheet(n);
      $('#verseNote').focus();
    },
    openNote: id => { const n = state.notes.find(x => x.id === id); if (n) noteSheet(n); },
    related: relatedSheet,
    copyVerse: async () => {
      try { await navigator.clipboard.writeText(pickedQuote()); toast(t('Verse copied')); clearPicked(); }
      catch (_) { toast(t('Could not share')); }
    },
    shareVerse: () => send(pickedQuote(), location.href.split('#')[0] + bibleHash(route.b, route.c, [...picked]), B.keyLabel(pickedKey(), state.lang)),
    openPicker: () => { Object.assign(finder, { step: 'book', b: route.b, c: route.c, side: route.b < 40 ? 'OT' : 'NT' }); drawFinder(); $('.sheethead .round').focus(); $('.books [aria-current]')?.scrollIntoView({ block: 'center' }); },
    openVersions: () => openSheet(t('Bible version'), `<div class="stack">${VERSIONS.map(([v, short, name]) => `<button type="button" class="btn wide choice" data-action="trans" data-value="${v}" aria-pressed="${v === state.trans}"><span><b>${short}</b><span class="sub">${t(name)}</span></span>${v === state.trans ? icon('check') : ''}</button>`).join('')}</div>`),
    side: v => { finder.side = v; drawFinder(); },
    finderStep: v => { finder.step = v; if (v === 'book') finder.side = finder.b < 40 ? 'OT' : 'NT'; drawFinder(); },
    pickBook: v => { finder.b = +v; finder.step = 'chapter'; if (B.BOOKS[v - 1].counts.length === 1) { finder.c = 1; finder.step = 'verse'; } drawFinder(); },
    pickChapter: v => { finder.c = +v; finder.step = 'verse'; drawFinder(); },
    pickVerse: v => { const h = bibleHash(finder.b, finder.c, [+v]); sheet.close(); if (h === location.hash) navigate(); else go(h); },
    // The link itself moves the page. If it points where we already are, move there by hand.
    jump: (_, el) => { const h = el.getAttribute('href'); sheet.close(); if (h === location.hash) navigate(); },
    closeSheet: () => sheet.close(),
    offline: async id => {
      if (offline.busy) return;
      Object.assign(offline, { busy: id, percent: 0 });
      drawOffline();
      try {
        await B.save(id, n => { if (n !== offline.percent) { offline.percent = n; drawOffline(); } });
        offline.saved.add(id);
      } catch (_) { toast(t('Download stopped. Please try again.')); }
      offline.busy = '';
      drawOffline();
    },

    // Account
    authMode: v => { form.email = $('#authEmail').value; form.mode = v; render(false); },
    retryAuth: () => { auth.status = 'loading'; render(); auth.load(); },
    google: () => authStep(auth.google),
    signOut: async () => await VLock.leave() && authStep(async () => { await Promise.race([syncNow(), new Promise(r => setTimeout(r, 4000))]); return auth.signOut(); }, () => toast(t('Signed out. A copy stays on this device.'))),

    // Notes and data
    newNote: () => {
      const id = 'n' + Date.now();
      state.notes.push({ id, storyId: null, text: '', updated: Date.now() });
      go('#/note/' + id);
    },
    deleteNote: id => {
      const n = state.notes.find(x => x.id === id);
      if (n?.text.trim() && !confirm(t('Delete this note?'))) return;
      state.notes = state.notes.filter(x => x.id !== id);
      persist();
      if (sheet.open) sheet.close(); else actions.back();
    },
    export: exportBackup,
    reset: () => {
      if (!confirm(t(signedIn ? 'Erase all progress, bookmarks, highlights and notes from your account and all your devices?' : 'Erase all progress, bookmarks, highlights and notes on this device?'))) return;
      state.saved = []; state.read = []; state.notes = []; state.marks = {};
      if (signedIn) persist();
      else {
        // Signed out, this clears the device only. An account keeps its copy until its owner erases it.
        book = Book.empty();
        setOwner('');
        try { Object.keys(localStorage).filter(k => k.startsWith('Cedar_book_')).forEach(forget); } catch (_) {}
        keepBook();
      }
      render();
      toast(t('Erased'));
    }
  };

  document.addEventListener('click', e => {
    if (e.target === sheet) { sheet.close(); return; } // A tap outside the sheet.
    const el = e.target.closest('[data-action]');
    if (el) { actions[el.dataset.action]?.(el.dataset.value, el); return; }
    const verse = e.target.closest('.v[data-v]');
    if (verse && !String(getSelection())) { selectVerse(verse); return; }
    // Tapping the tab you are already on scrolls to the top.
    const tab = e.target.closest('.dock a[aria-current], .rail a[aria-current]');
    if (tab && tab.hash === location.hash) window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  document.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.v[data-v]')) { e.preventDefault(); selectVerse(e.target); }
    if (e.key === 'Escape' && picked.size && !sheet.open) clearPicked();
    if (e.key === 'Enter' && e.target.id === 'finder') { e.preventDefault(); ($('#books a.primary') || $('#books button'))?.click(); }
  });

  document.addEventListener('input', e => {
    const el = e.target;
    if (el.id === 'search') {
      state.query = el.value;
      $('#list').innerHTML = storyList();
      if ($('#list', pane)) markPane();
    } else if (el.id === 'finder') {
      $('.seg', sheet).hidden = Boolean(el.value.trim());
      $('#books').innerHTML = bookList(el.value);
    } else if (['storyNote', 'freeNote', 'verseNote'].includes(el.id)) {
      const storyId = el.dataset.story || null;
      const id = el.dataset.id || 's-' + storyId;
      let n = state.notes.find(x => storyId ? x.storyId === storyId : x.id === id);
      if (!n) { n = { id, storyId, ...(B.fromKey(el.dataset.ref) ? { ref: el.dataset.ref } : {}), text: '', updated: 0 }; state.notes.push(n); }
      n.text = el.value;
      n.updated = Date.now();
      if (storyId && !el.value.trim()) state.notes = state.notes.filter(x => x !== n);
      persist();
    }
  });

  document.addEventListener('submit', e => {
    if (e.target.id !== 'authForm') return;
    e.preventDefault();
    form.email = $('#authEmail').value.trim();
    const password = $('#authPassword')?.value;
    if (form.mode === 'reset') {
      authStep(() => auth.reset(form.email), () => {
        toast(t('Check your email for a link'));
        if (route.name === 'signin') { form.mode = 'in'; render(false); }
      });
    } else authStep(() => (form.mode === 'up' ? auth.signUp : auth.signIn)(form.email, password));
  });

  VLock.onchange = () => { if (auth.user) syncNow(); if (route.name === 'me') { const y = window.scrollY; render(); window.scrollTo(0, y); } };
  VLock.onleave = () => { clearTimeout(sync.timer); auth.user = null; };
  // Fires once Firebase knows who is signed in, and again on every sign-in or sign-out.
  window.addEventListener('cedar-auth', () => {
    if (auth.status === 'ready') {
      VNotify.user(auth.user && { uid: auth.user.uid, token: auth.token });
      VLock.user(auth.user && { uid: auth.user.uid, email: auth.user.email, name: auth.user.name, verified: auth.user.verified, token: auth.token });
      signedIn = Boolean(auth.user);
      if (signedIn) write('Cedar_signed', '1'); else { forget('Cedar_signed'); clearTimeout(sync.timer); sync.status = ''; }
      if (signedIn) { switchOwner(auth.user.uid); syncNow(); }
    }
    if (route.name === 'signin' && auth.user) {
      form.mode = 'in';
      form.email = '';
      toast(t('You’re signed in'));
      scrollMemory.me = 0; // Show the account, not where the page was left.
      if (depth > 0) history.back(); else go('#/me');
    } else if (route.name === 'me') render();
  });

  document.addEventListener('change', e => {
    if (e.target.id === 'import' && e.target.files[0]) importBackup(e.target.files[0]);
  });

  // Swipe left on a story for a random one, or in the Bible for the next chapter; right goes back.
  let touch = null;
  app.addEventListener('touchstart', e => {
    touch = ['story', 'bible'].includes(route.name) && !picked.size && e.touches.length === 1 && !e.target.closest('textarea')
      && e.touches[0].clientX > 30 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }, { passive: true });
  app.addEventListener('touchend', e => {
    if (!touch) return;
    const dx = e.changedTouches[0].clientX - touch.x;
    const dy = e.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.abs(dx) < 90 || Math.abs(dx) < Math.abs(dy) * 2 || String(getSelection())) return;
    if (route.name === 'bible') {
      const s = B.step(route.b, route.c, dx < 0 ? 1 : -1);
      if (s) go(bibleHash(s.b, s.c));
    } else if (dx < 0) actions.shuffle(); else actions.back();
  }, { passive: true });

  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyLook);
  // An app left open keeps up with the clock: a new greeting, and a new day’s verse and story.
  let shownDay = dayNumber();
  function tick() {
    if (route.name !== 'today' || document.hidden) return;
    if (dayNumber() !== shownDay) { shownDay = dayNumber(); render(); }
    const el = $('#hello');
    if (el) el.textContent = t(greeting());
  }
  setInterval(tick, 30000);
  document.addEventListener('visibilitychange', tick);
  // Keep two open tabs from overwriting each other.
  window.addEventListener('storage', e => {
    if (e.key && !e.key.startsWith('Cedar_')) return;
    loadData();
    if (!['note', 'signin'].includes(route.name) && !sheet.open && document.activeElement?.tagName !== 'TEXTAREA') render();
  });

  applyLook();
  loadLanguage().then(() => {
    // Count in-app steps so Back never leaves the app.
    history.scrollRestoration = 'manual';
    depth = history.state?.depth || 0;
    if (history.state?.depth === undefined) history.replaceState({ depth: 0 }, '');
    window.addEventListener('hashchange', () => {
      const back = history.state?.depth !== undefined;
      if (!back) history.replaceState({ depth: depth + 1 }, '');
      depth = history.state.depth;
      navigate(back);
    });
    route = parse();
    flash = route.vs || [];
    render(false);
    settle();
    if (signedIn) auth.load?.();
  });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
