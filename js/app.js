(() => {
  'use strict';

  const STORIES = window.STORIES;
  const VERSES = window.VERSES;
  const byId = new Map(STORIES.map(s => [s.id, s]));
  // A short route through the whole story of the Bible for someone brand new.
  const PATH = ['ot-01','ot-02','ot-06','ot-13','ot-15','ot-23','nt-01','nt-02','nt-24','nt-04','nt-11','nt-15','nt-16','nt-29','nt-19'];

  // Today’s verse comes from stories whose key verse is encouraging on its own.
  const DAILY = ['ot-01','ot-06','ot-14','ot-22','ot-37','ot-39','nt-01','nt-24','nt-25','nt-04','nt-06','nt-07','nt-10','nt-12','nt-13','nt-21','nt-31'];

  const $ = (sel, el = document) => el.querySelector(sel);
  const app = $('#app');
  const dock = $('#dock');
  const esc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  /* ---------- storage ---------- */
  const read = (key, fallback) => {
    try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch (_) { return fallback; }
  };
  const write = (key, value) => {
    try { localStorage.setItem(key, value); return true; }
    catch (_) { toast('Could not save on this device'); return false; }
  };
  const readJson = (key, fallback) => { try { return JSON.parse(read(key, '')) ?? fallback; } catch (_) { return fallback; } };
  const cleanIds = v => Array.isArray(v) ? [...new Set(v.filter(id => byId.has(id)))] : [];
  const cleanNotes = v => Array.isArray(v) ? v.filter(n => n && typeof n.text === 'string' && typeof n.id === 'string').map(n => ({
    id: n.id, storyId: byId.has(n.storyId) ? n.storyId : null, text: n.text, updated: Number(n.updated) || Date.now()
  })) : [];

  const state = {
    saved: cleanIds(readJson('Cedar_saved', [])),
    read: cleanIds(readJson('Cedar_learned', [])),
    notes: cleanNotes(readJson('Cedar_notes', [])),
    trans: read('Cedar_trans', 'bsb') === 'kjv' ? 'kjv' : 'bsb',
    theme: ['light', 'dark'].includes(read('Cedar_theme', '')) ? read('Cedar_theme', '') : 'auto',
    size: ['s', 'm', 'l'].includes(read('Cedar_size', '')) ? read('Cedar_size', '') : 'm',
    filter: 'all',
    query: ''
  };
  const saveSaved = () => write('Cedar_saved', JSON.stringify(state.saved));
  const saveRead = () => write('Cedar_learned', JSON.stringify(state.read));
  const saveNotes = () => write('Cedar_notes', JSON.stringify(state.notes));

  /* ---------- icons ---------- */
  const PATHS = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 9.5V21h5v-6h4v6h5V9.5"/>',
    book: '<path d="M12 6c-2-1.6-5-2-9-1.5V19c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V4.500c-4-.5-7 0-9 1.5z"/><path d="M12 6v14"/>',
    note: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.500 6.500l4 4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    chev: '<path d="M6 9l6 6 6-6"/>',
    next: '<path d="M9 5l7 7-7 7"/>',
    save: '<path d="M18 21l-6-4.500L6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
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
    el.textContent = message;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 1900);
  }

  const storyRow = (s, extra = '') => `
    <a class="row" href="#/story/${s.id}">
      ${badge(s)}
      <span class="grow"><b>${esc(s.title)}</b><span class="sub">${esc(s.ref)}</span></span>
      ${extra}
      ${state.saved.includes(s.id) ? `<span class="mark" title="Saved">${icon('save')}</span>` : ''}
      ${state.read.includes(s.id) ? `<span class="tick" title="Read">${icon('check')}</span>` : ''}
    </a>`;

  const verseText = ref => (VERSES[ref] || ['', ''])[state.trans === 'kjv' ? 1 : 0];
  const transName = () => state.trans === 'kjv' ? 'King James Version' : 'Berean Standard Bible';
  const seg = (action, value, options) => `<span class="seg" role="group">${options.map(([v, label]) =>
    `<button type="button" data-action="${action}" data-value="${v}" aria-pressed="${v === value}">${label}</button>`).join('')}</span>`;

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
  const auth = window.CedarAuth || { enabled: false };
  const form = { mode: 'in', email: '' };

  function accountCard() {
    if (!auth.enabled) return '';
    const u = auth.user;
    const body = u ? `
        <p><b class="clip" style="display:block">${esc(u.name || u.email)}</b>${u.name ? `<span class="sub clip" style="display:block">${esc(u.email)}</span>` : ''}</p>
        <button type="button" class="btn wide" data-action="signOut">Sign out</button>`
      : auth.status === 'loading' ? '<p class="sub">Checking your account…</p>'
      : auth.status === 'offline' ? '<p class="sub">Connect to the internet to sign in.</p>'
      : '<a class="btn primary wide" href="#/signin">Sign in or create account</a>';
    return `<h2>Account</h2><section class="card stack">${body}</section>`;
  }

  const FORM_TEXT = {
    in: ['Welcome back', 'Sign in'],
    up: ['Create your account', 'Create account'],
    reset: ['Reset your password', 'Email me a link']
  };

  function signin() {
    const m = form.mode;
    const [title, button] = FORM_TEXT[m];
    const swap = (v, label) => `<button type="button" class="link" data-action="authMode" data-value="${v}">${label}</button>`;
    return `
      <header class="head"><button type="button" class="round" data-action="back" aria-label="Back">${icon('back')}</button></header>
      <h1 style="margin-bottom:18px">${title}</h1>
      ${m === 'reset' ? '' : `<button type="button" class="btn wide google" data-action="google">${GOOGLE} Continue with Google</button><p class="or">or</p>`}
      <form id="authForm" class="card stack">
        <label class="field">Email<input id="authEmail" type="email" autocomplete="email" autocapitalize="none" required value="${esc(form.email)}" /></label>
        ${m === 'reset' ? '' : `<label class="field">Password<input id="authPassword" type="password" autocomplete="${m === 'up' ? 'new-password' : 'current-password'}"${m === 'up' ? ' minlength="6"' : ''} required /></label>`}
        <p id="authError" class="error" role="alert"></p>
        <button type="submit" class="btn primary wide">${button}</button>
      </form>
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
    catch (e) { if (error?.isConnected) error.textContent = e.message; else toast(e.message); }
    finally { authBusy = false; buttons.forEach(b => { b.disabled = false; }); }
  }

  /* ---------- screens ---------- */
  function today() {
    const h = new Date().getHours();
    const hello = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    const next = nextOnPath();
    const done = PATH.filter(id => state.read.includes(id)).length;
    const story = todaysStory();
    const daily = byId.get(DAILY[dayNumber() % DAILY.length]);
    return `
      <header class="head">
        <div><h1>${hello}</h1><p class="sub">One story at a time.</p></div>
        <img class="logo" src="icons/icon.svg" alt="Cedar" width="46" height="46" />
      </header>
      <a class="hero" href="#/${next ? 'story/' + next.id : 'stories'}">
        <small>${next ? `START HERE · ${done + 1} OF ${PATH.length}` : 'PATH COMPLETE'}</small>
        <strong>${next ? esc(next.title) : 'You finished the big picture'}</strong>
        <span>${next ? esc(next.what) : `Explore all ${STORIES.length} stories next.`}</span>
        <span class="bar"><i style="width:${Math.round(done / PATH.length * 100)}%"></i></span>
      </a>
      <h2>Today’s verse</h2>
      <section class="card">
        <p class="verse">${esc(verseText(daily.anchor))}</p>
        <p class="ref">${esc(daily.anchor)} · ${state.trans.toUpperCase()}</p>
      </section>
      <h2>Today’s story</h2>
      ${storyRow(story)}
      <div class="stack" style="margin-top:14px">
        <button type="button" class="btn wide" data-action="shuffle">${icon('shuffle')} Surprise me</button>
        <a class="btn wide" href="#/basics">${icon('help')} New to the Bible?</a>
      </div>`;
  }

  const FILTERS = [['all', 'All'], ['OT', 'Old Testament'], ['NT', 'New Testament'], ['path', 'Start Here'], ['unread', 'Unread'], ['saved', 'Saved']];

  function storyList() {
    const q = state.query.trim().toLowerCase();
    const f = state.filter;
    let list = f === 'path' ? PATH.map(id => byId.get(id)) : STORIES.filter(s =>
      f === 'all' || s.t === f || (f === 'unread' && !state.read.includes(s.id)) || (f === 'saved' && state.saved.includes(s.id)));
    if (q) list = list.filter(s => [s.title, s.ref, s.who, s.what, s.era, s.takeaway].join(' ').toLowerCase().includes(q));
    if (!list.length) return `<div class="empty">${icon(f === 'saved' ? 'save' : 'search')}<p>${f === 'saved' && !q ? 'Tap the bookmark on any story to keep it here.' : 'No stories found.'}</p></div>`;
    let era = '';
    return list.map(s => {
      const heading = f !== 'path' && s.era !== era ? `<h2>${esc(s.era)}</h2>` : '';
      era = s.era;
      return heading + storyRow(s);
    }).join('');
  }

  function stories() {
    return `
      <header class="head"><div><h1>Stories</h1><p class="sub">${STORIES.length} stories, in Bible order</p></div></header>
      <div class="search">${icon('search')}<input id="search" type="search" placeholder="Name, book or topic" aria-label="Search stories" value="${esc(state.query)}" /></div>
      <div class="chips">${FILTERS.map(([v, l]) => `<button type="button" class="chip" data-action="filter" data-value="${v}" aria-pressed="${v === state.filter}">${l}</button>`).join('')}</div>
      <div id="list"${state.filter === 'path' ? ' style="margin-top:12px"' : ''}>${storyList()}</div>`;
  }

  function story(s) {
    const note = state.notes.find(n => n.storyId === s.id);
    const onPath = PATH.indexOf(s.id);
    const next = onPath >= 0 && onPath < PATH.length - 1 ? byId.get(PATH[onPath + 1]) : STORIES[(STORIES.indexOf(s) + 1) % STORIES.length];
    const passage = v => `https://www.biblegateway.com/passage/?search=${encodeURIComponent(s.ref.replace(/–/g, '-').replace(/\bMatt\b/, 'Matthew'))}&version=${v}`;
    return `
      <header class="head">
        <button type="button" class="round" data-action="back" aria-label="Back">${icon('back')}</button>
        <button type="button" class="round" data-action="shuffle" aria-label="Random story">${icon('shuffle')}</button>
      </header>
      <span class="pill">${s.t === 'OT' ? 'Old Testament' : 'New Testament'}</span><span class="pill">${esc(s.era)}</span>
      <h1>${esc(s.title)}</h1>
      <p class="sub">${esc(s.ref)}</p>
      <p class="lead">${esc(s.what)}</p>

      <h2>Key verse</h2>
      <section class="card">
        <div class="verse-head"><p class="label">${esc(s.anchor)}</p>${seg('trans', state.trans, [['bsb', 'BSB'], ['kjv', 'KJV']])}</div>
        <p class="verse">${esc(verseText(s.anchor))}</p>
        <p class="ref">${transName()}</p>
      </section>

      <h2>The story</h2>
      <section class="card"><ol class="beats">${s.arc.map(([t, d]) => `<li><b>${esc(t)}</b>${esc(d)}</li>`).join('')}</ol></section>

      <h2>For you</h2>
      <section class="card takeaway">
        <p class="label">Takeaway</p><p>${esc(s.takeaway)}</p>
        <p>${esc(s.q)}</p>
      </section>

      <h2>My note</h2>
      <section class="card">
        <textarea id="storyNote" data-story="${s.id}" placeholder="Thoughts, questions or a prayer…" aria-label="My note">${esc(note?.text || '')}</textarea>
        <p class="saved-hint">Saves automatically, only on this device.</p>
      </section>

      <h2>Go deeper</h2>
      <details class="card">
        <summary>Who, when and more verses ${icon('chev')}</summary>
        <div class="more">
          <dl>
            <dt>Who</dt><dd>${esc(s.who)}</dd>
            <dt>When</dt><dd>${esc(s.when)}</dd>
            <dt>Why it matters</dt><dd>${esc(s.why)}</dd>
            <dt>Where it fits</dt><dd>${esc(s.fits)}</dd>
          </dl>
          ${s.keys.map(r => `<div class="kv"><p>${esc(verseText(r))}</p><div class="ref">${esc(r)}</div></div>`).join('')}
        </div>
      </details>
      <section class="card">
        <p class="label">Read the whole passage</p>
        <div class="links">${['NIV', 'ESV', 'KJV'].map(v => `<a class="btn" target="_blank" rel="noopener" href="${passage(v)}">${v}</a>`).join('')}</div>
      </section>

      <h2>Next</h2>
      ${storyRow(next, icon('next'))}`;
  }

  function notes() {
    const list = [...state.notes].filter(n => n.text.trim()).sort((a, b) => b.updated - a.updated);
    return `
      <header class="head">
        <div><h1>Notes</h1><p class="sub">Your private journal</p></div>
        <button type="button" class="round" data-action="newNote" aria-label="New note">${icon('plus')}</button>
      </header>
      ${list.length ? list.map(n => {
        const s = byId.get(n.storyId);
        return `<a class="row" href="#/${s ? 'story/' + s.id : 'note/' + encodeURIComponent(n.id)}">
          ${s ? badge(s) : `<span class="badge">${icon('note')}</span>`}
          <span class="grow"><b class="clip">${esc(s ? s.title : n.text.trim().split('\n')[0])}</b>
          <span class="sub clip">${esc(s ? n.text : new Date(n.updated).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))}</span></span>
          ${icon('next')}</a>`;
      }).join('') : `<div class="empty">${icon('note')}<p>Write a prayer, a question or something you learned.</p></div>
        <button type="button" class="btn primary wide" data-action="newNote">${icon('plus')} New note</button>`}`;
  }

  function noteEditor(id) {
    const n = state.notes.find(x => x.id === id);
    return `
      <header class="head">
        <button type="button" class="round" data-action="back" aria-label="Back">${icon('back')}</button>
        <button type="button" class="btn danger" data-action="deleteNote" data-value="${esc(id)}">Delete</button>
      </header>
      <textarea id="freeNote" class="big" data-id="${esc(id)}" placeholder="Start writing…" aria-label="Note">${esc(n?.text || '')}</textarea>
      <p class="saved-hint">Saves automatically, only on this device.</p>`;
  }

  function me() {
    return `
      <header class="head"><div><h1>Me</h1><p class="sub">Progress and settings</p></div></header>
      <div class="stats">
        <div><b>${state.read.length}</b><span>Read</span></div>
        <div><b>${state.saved.length}</b><span>Saved</span></div>
        <div><b>${Math.round(state.read.length / STORIES.length * 100)}%</b><span>of all stories</span></div>
      </div>
      ${accountCard()}
      <h2>Settings</h2>
      <section class="card">
        <div class="setting"><span>Appearance</span>${seg('theme', state.theme, [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']])}</div>
        <div class="setting"><span>Bible version</span>${seg('trans', state.trans, [['bsb', 'BSB'], ['kjv', 'KJV']])}</div>
        <div class="setting"><span>Text size</span>${seg('size', state.size, [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']])}</div>
      </section>
      <h2>Your data</h2>
      <section class="card stack">
        <p class="sub">Your progress and notes stay on this device${auth.enabled ? ', even when you sign in' : ''}. Back them up so you don’t lose your notes.</p>
        <button type="button" class="btn wide" data-action="export">Save a backup</button>
        <label class="btn wide">Restore a backup<input id="import" type="file" accept="application/json,.json" hidden /></label>
        <button type="button" class="btn danger wide" data-action="reset">Erase progress and notes</button>
      </section>`;
  }

  const BASICS = [
    ['What is the Bible?', 'A library of 66 books written over many centuries. Christians believe God speaks through it. Together they tell one story: God made us, we turned away, and He came to bring us home.'],
    ['Old and New Testament', 'The Old Testament (39 books) is the story before Jesus. The New Testament (27 books) is about Jesus and the first Christians.'],
    ['How do I read “John 3:16”?', 'John is the book, 3 is the chapter and 16 is the verse.'],
    ['Where should I start?', 'Follow Start Here in this app. In a Bible, begin with the Gospel of John or Mark.'],
    ['Who is Jesus?', 'Christians believe He is God’s Son, who lived among us, died for our sins and rose again.'],
    ['How do I pray?', 'Talk to God honestly, in your own words. Thank Him, tell Him what is on your mind, and ask for help. Jesus gives a model in Matthew 6:9–13.'],
    ['Are the dates exact?', 'No. Dates in this app are approximate, and Christians and scholars differ on some of them.'],
    ['Do I have to do this alone?', 'No. Find a local church, and ask a Christian you trust your questions.']
  ];
  const basics = () => `
    <header class="head"><button type="button" class="round" data-action="back" aria-label="Back">${icon('back')}</button></header>
    <h1 style="margin-bottom:18px">New to the Bible?</h1>
    ${BASICS.map(([q, a]) => `<section class="card"><p><b>${esc(q)}</b></p><p>${esc(a)}</p></section>`).join('')}`;

  /* ---------- router ---------- */
  const TABS = [['today', 'Today', 'home'], ['stories', 'Stories', 'book'], ['notes', 'Notes', 'note'], ['me', 'Me', 'user']];
  let route = { name: 'today' };
  let depth = 0;
  const scrollMemory = {};

  function parse() {
    const [, name = 'today', raw = ''] = location.hash.split('/');
    let arg = '';
    try { arg = decodeURIComponent(raw); } catch (_) {}
    if (name === 'story' && byId.has(arg)) return { name, arg };
    if (name === 'note' && state.notes.some(n => n.id === arg)) return { name, arg };
    if (name === 'signin' && auth.enabled && !auth.user) return { name };
    if (name === 'basics' || TABS.some(t => t[0] === name)) return { name };
    return { name: 'today' };
  }

  function renderDock() {
    if (route.name === 'story') {
      const s = byId.get(route.arg);
      const saved = state.saved.includes(s.id);
      const done = state.read.includes(s.id);
      dock.innerHTML = `
        <button type="button" data-action="save" aria-label="Save story" aria-pressed="${saved}">${icon('save')}</button>
        <button type="button" class="main" data-action="read" aria-pressed="${done}">${icon('check')} ${done ? 'Read' : 'Mark as read'}</button>
        <button type="button" data-action="share" aria-label="Share verse">${icon('share')}</button>`;
    } else {
      const current = { note: 'notes', basics: 'today', signin: 'me' }[route.name] || route.name;
      dock.innerHTML = TABS.map(([id, label, i]) => `<a href="#/${id}"${id === current ? ' aria-current="page"' : ''}>${icon(i)}<span>${label}</span></a>`).join('');
    }
  }

  function render(keepScroll = true) {
    const y = window.scrollY;
    const open = keepScroll && $('details')?.open;
    const screens = { today, stories, notes, me, basics, signin, story: () => story(byId.get(route.arg)), note: () => noteEditor(route.arg) };
    app.innerHTML = screens[route.name]();
    if (open) $('details').open = true;
    renderDock();
    if (keepScroll) window.scrollTo(0, y);
  }

  function navigate() {
    const key = r => r.name + (r.arg || '');
    scrollMemory[key(route)] = window.scrollY;
    // Drop notes that were left empty.
    if (route.name === 'note') { state.notes = state.notes.filter(n => n.text.trim()); saveNotes(); }
    route = parse();
    render(false);
    app.classList.remove('enter');
    void app.offsetWidth;
    app.classList.add('enter');
    window.scrollTo(0, route.name === 'story' ? 0 : scrollMemory[key(route)] || 0);
  }

  const go = hash => { location.hash = hash; };

  /* ---------- actions ---------- */
  const toggle = (list, id) => list.includes(id) ? list.filter(x => x !== id) : [...list, id];

  async function share() {
    const s = byId.get(route.arg);
    const text = `“${verseText(s.anchor)}” — ${s.anchor} (${state.trans.toUpperCase()})`;
    const url = location.href;
    try {
      if (navigator.share) await navigator.share({ title: s.title, text, url });
      else { await navigator.clipboard.writeText(`${text}\n${url}`); toast('Verse copied'); }
    } catch (e) { if (e.name !== 'AbortError') toast('Could not share'); }
  }

  function exportBackup() {
    const data = { app: 'cedar', saved: state.saved, read: state.read, notes: state.notes };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = 'cedar-backup.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // Restoring merges with what is here; for the same note, the newer copy wins.
  async function importBackup(file) {
    try {
      const data = JSON.parse(await file.text());
      if (data?.app !== 'cedar') throw new Error('not a backup');
      state.saved = cleanIds([...state.saved, ...(data.saved || [])]);
      state.read = cleanIds([...state.read, ...(data.read || [])]);
      const merged = new Map(state.notes.map(n => [n.id, n]));
      cleanNotes(data.notes).forEach(n => { if (!merged.has(n.id) || merged.get(n.id).updated < n.updated) merged.set(n.id, n); });
      state.notes = [...merged.values()];
      saveSaved(); saveRead(); saveNotes();
      render();
      toast('Backup restored');
    } catch (_) { toast('That file is not a Cedar backup'); }
  }

  const actions = {
    back: () => { if (depth > 0) history.back(); else go('#/today'); },
    shuffle: () => {
      let s;
      do { s = STORIES[Math.floor(Math.random() * STORIES.length)]; } while (s.id === route.arg);
      go('#/story/' + s.id);
    },
    filter: v => { state.filter = v; const x = $('.chips').scrollLeft; render(); $('.chips').scrollLeft = x; },
    trans: v => { state.trans = v; write('Cedar_trans', v); render(); },
    theme: v => { state.theme = v; write('Cedar_theme', v); applyLook(); render(); },
    size: v => { state.size = v; write('Cedar_size', v); applyLook(); render(); },
    save: () => { state.saved = toggle(state.saved, route.arg); saveSaved(); renderDock(); toast(state.saved.includes(route.arg) ? 'Saved' : 'Removed'); },
    read: () => { state.read = toggle(state.read, route.arg); saveRead(); renderDock(); toast(state.read.includes(route.arg) ? 'Nice work!' : 'Marked unread'); },
    share,
    authMode: v => { form.email = $('#authEmail').value; form.mode = v; render(false); },
    google: () => authStep(auth.google),
    signOut: () => authStep(auth.signOut, () => toast('Signed out')),
    newNote: () => {
      const id = 'n' + Date.now();
      state.notes.push({ id, storyId: null, text: '', updated: Date.now() });
      go('#/note/' + id);
    },
    deleteNote: id => {
      if (!confirm('Delete this note?')) return;
      state.notes = state.notes.filter(n => n.id !== id);
      saveNotes();
      actions.back();
    },
    export: exportBackup,
    reset: () => {
      if (!confirm('Erase all progress, bookmarks and notes on this device?')) return;
      state.saved = []; state.read = []; state.notes = [];
      saveSaved(); saveRead(); saveNotes();
      render();
      toast('Erased');
    }
  };

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-action]');
    if (el) actions[el.dataset.action]?.(el.dataset.value);
    // Tapping the tab you are already on scrolls to the top.
    const tab = e.target.closest('.dock a[aria-current]');
    if (tab && tab.hash === location.hash) window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  document.addEventListener('input', e => {
    const el = e.target;
    if (el.id === 'search') {
      state.query = el.value;
      $('#list').innerHTML = storyList();
    } else if (el.id === 'storyNote' || el.id === 'freeNote') {
      const storyId = el.dataset.story || null;
      const id = el.dataset.id || 's-' + storyId;
      let n = state.notes.find(x => storyId ? x.storyId === storyId : x.id === id);
      if (!n) { n = { id, storyId, text: '', updated: 0 }; state.notes.push(n); }
      n.text = el.value;
      n.updated = Date.now();
      if (storyId && !el.value.trim()) state.notes = state.notes.filter(x => x !== n);
      saveNotes();
    }
  });

  document.addEventListener('submit', e => {
    if (e.target.id !== 'authForm') return;
    e.preventDefault();
    form.email = $('#authEmail').value.trim();
    const password = $('#authPassword')?.value;
    if (form.mode === 'reset') {
      authStep(() => auth.reset(form.email), () => {
        toast('Check your email for a link');
        if (route.name === 'signin') { form.mode = 'in'; render(false); }
      });
    } else authStep(() => (form.mode === 'up' ? auth.signUp : auth.signIn)(form.email, password));
  });

  // Fires once Firebase knows who is signed in, and again on every sign-in or sign-out.
  window.addEventListener('cedar-auth', () => {
    if (route.name === 'signin' && auth.user) {
      form.mode = 'in';
      form.email = '';
      toast('You’re signed in');
      if (depth > 0) history.back(); else go('#/me');
    } else if (route.name === 'me') render();
  });

  document.addEventListener('change', e => {
    if (e.target.id === 'import' && e.target.files[0]) importBackup(e.target.files[0]);
  });

  // Swipe on a story: left for a random one, right to go back.
  let touch = null;
  app.addEventListener('touchstart', e => {
    touch = route.name === 'story' && e.touches.length === 1 && !e.target.closest('textarea')
      && e.touches[0].clientX > 30 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }, { passive: true });
  app.addEventListener('touchend', e => {
    if (!touch) return;
    const dx = e.changedTouches[0].clientX - touch.x;
    const dy = e.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.abs(dx) < 90 || Math.abs(dx) < Math.abs(dy) * 2 || String(getSelection())) return;
    if (dx < 0) actions.shuffle(); else actions.back();
  }, { passive: true });

  // Count in-app steps so Back never leaves the app.
  history.scrollRestoration = 'manual';
  depth = history.state?.depth || 0;
  window.addEventListener('hashchange', () => {
    if (history.state?.depth === undefined) history.replaceState({ depth: depth + 1 }, '');
    depth = history.state.depth;
    navigate();
  });
  if (history.state?.depth === undefined) history.replaceState({ depth: 0 }, '');

  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyLook);
  // Keep two open tabs from overwriting each other.
  window.addEventListener('storage', e => {
    if (e.key && !e.key.startsWith('Cedar_')) return;
    state.saved = cleanIds(readJson('Cedar_saved', []));
    state.read = cleanIds(readJson('Cedar_learned', []));
    state.notes = cleanNotes(readJson('Cedar_notes', []));
    if (!['note', 'signin'].includes(route.name) && document.activeElement?.tagName !== 'TEXTAREA') render();
  });

  applyLook();
  route = parse();
  render(false);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
