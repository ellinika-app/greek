// Helpers, icons, saved progress, course data loading.
(function () {
  const G = (window.G = window.G || {});

  // ---------- DOM ----------
  G.h = function (tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return e;
  };
  const h = G.h;

  const ICONS = {
    speaker: '<path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4z" fill="currentColor" stroke="none"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    gear: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    cross: '<path d="M7 7l10 10M17 7L7 17"/>',
    chev: '<path d="M9 5l7 7-7 7"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>',
    play: '<path d="M8 5.5v13l11-6.5-11-6.5z" fill="currentColor" stroke="none"/>',
    stop: '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6.5a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2"/>',
    record: '<circle cx="12" cy="12" r="6" fill="currentColor" stroke="none"/>',
    map: '<path d="M9 4L3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4zM9 4v14M15 6v14"/>',
    test: '<rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M9 8.5h6M9 12h6M9 15.5h3.5"/>',
    pin: '<path d="M12 21s6.5-5.8 6.5-11a6.5 6.5 0 1 0-13 0c0 5.200 6.5 11 6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    flag: '<path d="M6 21V4M6 5h11l-2 3.500 2 3.500H6"/>',
    cards: '<rect x="4" y="7" width="13" height="13" rx="2.5"/><path d="M8 7V5.500A1.500 1.500 0 0 1 9.500 4H18.500A1.500 1.500 0 0 1 20 5.500V15"/>',
  };
  G.icon = function (name) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '2'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONS[name] || '';
    return s;
  };
  G.btn = (label, cls, onclick, attrs) => h('button', Object.assign({ class: 'btn ' + (cls || ''), type: 'button', onclick }, attrs || {}), label);
  G.plain = (t) => (t && typeof t === 'object' ? t.en : t) || '';
  // A title or goal: a plain string is English. { el, en } shows the Greek with the English small beneath it.
  G.duo = (t) => (t && typeof t === 'object' ? G.h('span', { class: 'duo' }, G.h('span', { lang: 'el' }, t.el), G.h('span', { class: 'duo-en' }, t.en)) : t || '');
  // Pictures: an item may carry one (items.json, from course/pics). Shown as a large emoji on a tile.
  const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter() : null;
  const count = (p) => (seg ? [...seg.segment(p)].length : Math.max(1, [...p.replace(/[\uFE0F\u200D\u20E3]/g, '')].length));
  G.picOf = (id) => (G.itemById && G.itemById[id] && G.itemById[id].pic) || null;
  G.pic = (p, cls) => (p ? G.h('span', { class: 'pic ' + (cls || ''), 'aria-hidden': 'true', 'data-n': Math.min(3, count(p)) }, p) : null);
  G.hasGreek = (s) => /[\u0370-\u03ff]/.test(String(s || ''));
  G.shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  let toastT;
  G.toast = function (msg) {
    document.querySelectorAll('.toast').forEach((n) => n.remove());
    const t = h('div', { class: 'toast', role: 'status' }, msg);
    document.body.append(t);
    clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 2200);
  };
  G.copy = async function (text, okMsg) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
      const ta = h('textarea', { style: 'position:fixed;opacity:0;top:0;left:0' }); ta.value = text; document.body.append(ta);
      ta.focus(); ta.select();
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      ta.remove();
    }
    G.toast(ok ? okMsg || 'Copied' : 'Could not copy. Press and hold the text to copy it.');
    return ok;
  };

  // ---------- saved progress ----------
  const KEY = 'greek.v1';
  const blank = () => ({
    v: 1,
    settings: { theme: 'auto', voice: null, slow: false, ai: null, lettersShort: false, about: '', speechCheck: false },
    days: {},      // dayId -> { A: {i, done}, B: {i, done}, done }
    athens: {},    // scenario id -> true
    tests: {},     // test id -> { skills, pct, pass, n }
    srs: {},       // item id -> card (see srs.js)
    miss: {},      // item ids missed in a lesson before they entered the deck
    writing: {},   // day id -> what he typed
    log: {},       // calendar day number -> ms studied
    resume: {},    // where he stopped inside a test or a long step: key -> position
    ms: 0, run: 0, lastDone: 0, daysDone: 0, exportAt: 0,
  });
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && s.v === 1) { const b = blank(); return Object.assign(b, s, { settings: Object.assign(b.settings, s.settings) }); }
    } catch (e) { /* fall through to a fresh state */ }
    return blank();
  }
  G.state = load();
  let saveT;
  G.saveNow = function () {
    clearTimeout(saveT);
    try { localStorage.setItem(KEY, JSON.stringify(G.state)); G.saveFailed = false; } catch (e) { G.saveFailed = true; }
  };
  G.save = function () { clearTimeout(saveT); saveT = setTimeout(G.saveNow, 250); };
  window.addEventListener('pagehide', G.saveNow);
  document.addEventListener('visibilitychange', () => { if (document.hidden) G.saveNow(); });
  G.exportText = () => JSON.stringify(Object.assign({ app: 'ellinika', exported: G.today() }, G.state));
  G.importText = function (text) {
    const s = JSON.parse(text);
    if (!s || s.v !== 1 || typeof s.srs !== 'object' || typeof s.days !== 'object') throw new Error('not a progress file');
    delete s.app; delete s.exported;
    const b = blank();
    G.state = Object.assign(b, s, { settings: Object.assign(b.settings, s.settings) });
    G.saveNow();
  };
  G.resetAll = function () { G.state = blank(); G.saveNow(); };
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // Whole calendar days in local time. Used only for scheduling; never shown.
  G.today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
  G.applyTheme = function () {
    const t = G.state.settings.theme;
    if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t);
    const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', dark ? '#0E1014' : '#F5F2EC');
  };

  // ---------- study time ----------
  let lastTick = 0;
  G.tick = function () {
    const now = Date.now();
    if (lastTick) {
      const d = Math.min(now - lastTick, 90000); // pauses longer than 90 s don't count
      G.state.ms += d;
      const day = G.today(); G.state.log[day] = (G.state.log[day] || 0) + d;
    }
    lastTick = now;
  };
  G.tickStart = () => { lastTick = Date.now(); };
  G.tickStop = () => { G.tick(); lastTick = 0; G.save(); };
  G.minutesToday = () => Math.round((G.state.log[G.today()] || 0) / 60000);
  G.currentRun = () => (G.state.lastDone && G.today() - G.state.lastDone <= 3 ? G.state.run : 0);

  // ---------- course data ----------
  const cache = {};
  G.fetchJSON = async function (url) {
    if (cache[url]) return cache[url];
    const r = await fetch(url);
    if (!r.ok) throw new Error(url + ' ' + r.status);
    return (cache[url] = await r.json());
  };
  G.loadCourse = async function () {
    const [index, items] = await Promise.all([G.fetchJSON('course/index.json'), G.fetchJSON('course/items.json')]);
    G.index = index; G.items = items; G.itemById = {};
    items.forEach((it, i) => { it.n = i; G.itemById[it.id] = it; });
    G.dayList = []; index.weeks.forEach((w) => w.days.forEach((d) => G.dayList.push(Object.assign({ week: w.week }, d))));
  };
  G.loadDay = (id) => G.fetchJSON(`course/days/${id}.json`);
  G.loadTest = (id) => G.fetchJSON(`course/tests/${id}.json`);
  G.loadAthens = (id) => G.fetchJSON(`course/athens/${id}.json`);
  G.weekOf = (dayId) => G.index.weeks[parseInt(dayId.slice(1, 3), 10) - 1];
  G.dayDone = (id) => !!(G.state.days[id] && G.state.days[id].done);
  G.currentDay = () => G.dayList.find((d) => !G.dayDone(d.id)) || null;
  G.courseDone = () => G.dayList.every((d) => G.dayDone(d.id));
  G.currentWeek = () => { const d = G.currentDay(); return d ? d.week : 12; };

  // ---------- review deck ----------
  // Items of a day (or Athens scenario) enter the deck, due tomorrow, at the recognise level.
  G.addToDeck = function (items) {
    const t = G.today();
    for (const it of items) {
      if (G.state.srs[it.id]) continue;
      const c = G.srs.newCard(t);
      if (G.state.miss[it.id]) { c.x = 1; delete G.state.miss[it.id]; }
      G.state.srs[it.id] = c;
    }
    G.save();
  };
  // Result of a lesson question for the items it practises.
  G.feed = function (ids, ok) {
    if (!ids) return;
    const t = G.today();
    for (const id of ids) {
      const c = G.state.srs[id], it = G.itemById[id];
      if (!c) { if (!ok) G.state.miss[id] = 1; continue; }
      if (!ok) G.srs.grade(c, 0, t);
      else if (c.due <= t) G.srs.grade(c, 1, t, { passive: it && it.passive });
      else c.st[c.l][0]++;
    }
    G.save();
  };
  G.markKnown = function (ids) {
    const t = G.today();
    for (const id of ids || []) if (!G.state.srs[id]) G.state.srs[id] = G.srs.known(t);
    G.save();
  };
  // Everything taught up to and including a day, in teaching order, plus finished Athens scenarios.
  G.knownUpTo = function (dayId) {
    return G.items.filter((it) => (/^w\d\dd\d$/.test(it.day) ? it.day <= dayId : !!G.state.athens[it.day]));
  };
})();
