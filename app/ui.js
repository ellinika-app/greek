// Shared interface pieces: the one-card player shell, the Greek line, instruction text, checklists, countdown.
(function () {
  const G = window.G, h = G.h;

  // The player: progress segments on top, one card in the middle, the main action at the bottom.
  // o: { segments: n, onClose, tr }
  G.shell = function (o) {
    const segs = h('div', { class: 'segs', role: 'progressbar', 'aria-label': 'Progress' });
    for (let i = 0; i < Math.max(1, o.segments || 1); i++) segs.append(h('div', { class: 'seg' }, h('i')));
    const speed = h('button', { class: 'speed', type: 'button', 'aria-pressed': String(!!G.state.settings.slow), 'aria-label': 'Slow speech', onclick: () => {
      G.state.settings.slow = !G.state.settings.slow; G.save();
      speed.setAttribute('aria-pressed', String(G.state.settings.slow)); speed.textContent = G.state.settings.slow ? 'Slow' : 'Normal';
    } }, G.state.settings.slow ? 'Slow' : 'Normal');
    const name = h('b'), meta = h('span');
    const stage = h('main', { class: 'stage' });
    const dock = h('footer', { class: 'dock' });
    const el = h('div', { class: 'player' },
      h('header', { class: 'bar' },
        h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Close', onclick: () => ctx.close() }, G.icon('close')), segs, speed),
      h('div', { class: 'subbar' }, name, meta), stage, dock);
    el.addEventListener('pointerdown', G.tick, { passive: true });
    const ctx = {
      el, stage, tr: !!o.tr, exam: false,
      card(...nodes) {
        const c = h('div', { class: 'card' }, nodes);
        stage.replaceChildren(c); stage.scrollTop = 0;
        return c;
      },
      dock(...btns) { dock.replaceChildren(...btns.flat().filter(Boolean)); },
      // Fill segment i to frac (0..1); earlier segments are full, later ones empty.
      seg(i, frac) {
        [...segs.children].forEach((s, k) => { s.firstChild.style.width = (k < i ? 100 : k === i ? Math.round((frac || 0) * 100) : 0) + '%'; });
      },
      title(n, m) { name.textContent = n || ''; meta.textContent = m || ''; },
      close() { G.audio.stop(); G.rec.release(); G.tickStop(); (o.onClose || (() => G.go('')))(); },
      leave() { G.audio.stop(); G.rec.release(); G.tickStop(); },
    };
    document.getElementById('app').replaceChildren(el);
    G.tickStart();
    G.activeShell = ctx;
    return ctx;
  };

  // One line of Greek: tap the text or the speaker to hear it; small switches reveal English and the pronunciation.
  // o: { size: 'xl'|'l'|'s', en, tr, pitch, say, enOpen, noSay, copy }
  G.gr = function (el, o) {
    o = o || {};
    const play = () => G.audio.speak(o.say || el, { pitch: o.pitch });
    const wrap = h('div', { class: 'gr ' + (o.size || '') });
    wrap.append(h('div', { class: 'gr-main' },
      h('button', { class: 'gr-text', type: 'button', lang: 'el', onclick: play }, el),
      o.noSay ? null : h('button', { class: 'say', type: 'button', 'aria-label': 'Hear it', onclick: play }, G.icon('speaker'))));
    const tools = h('div', { class: 'gr-tools' });
    const toggle = (label, cls, text) => {
      const sub = h('div', { class: 'gr-sub ' + cls, hidden: true }, text);
      const b = h('button', { class: 'tool', type: 'button', 'aria-pressed': 'false', onclick: () => {
        const on = b.getAttribute('aria-pressed') !== 'true';
        b.setAttribute('aria-pressed', String(on)); sub.hidden = !on;
      } }, label);
      tools.append(b); return sub;
    };
    const subs = [];
    if (o.tr) subs.push(toggle('Sounds like', 'tr', G.translit(el)));
    if (o.en && !o.enOpen) subs.push(toggle('English', 'en', o.en));
    if (o.copy) tools.append(h('button', { class: 'tool', type: 'button', onclick: () => G.copy(el) }, 'Copy'));
    if (tools.children.length) wrap.append(tools);
    wrap.append(...subs);
    if (o.en && o.enOpen) wrap.append(h('div', { class: 'gr-sub en' }, o.en));
    wrap.play = play;
    return wrap;
  };

  // A sentence map: the sentence cut into blocks, each with its literal meaning underneath and a colour for its job
  // (who, action, what, when, where, how); the letters that matter are underlined; a line shows where it sits in time.
  const ROLE = { who: 'who', act: 'action', what: 'what', when: 'when', where: 'where', how: 'how' };
  const TIME = {
    past: ['once, and finished', [['t-dot', 26]]],
    'past-habit': ['again and again, back then', [['t-dot', 12], ['t-dot', 24], ['t-dot', 36]]],
    'past-ongoing': ['going on, back then', [['t-bar', 8, 34]]],
    now: ['now', [['t-dot', 50]]],
    always: ['in general', [['t-bar', 6, 88]]],
    future: ['later', [['t-dot', 76]]],
    'past-interrupted': ['going on, then something happened', [['t-bar', 8, 34], ['t-dot hit', 30]]],
    'up-to-now': ['at some point, up to now', [['t-bar soft', 6, 44], ['t-dot', 30]]],
  };
  const marked = G.marked = (el, mark) => { const i = mark ? el.lastIndexOf(mark) : -1; return i < 0 ? el : [el.slice(0, i), h('mark', null, mark), el.slice(i + mark.length)]; };
  G.timeline = function (time) {
    const t = TIME[time]; if (!t) return null;
    return h('div', { class: 'tline', role: 'img', 'aria-label': 'When: ' + t[0] },
      h('span', { lang: 'el' }, 'πριν'),
      h('div', { class: 'track' }, h('i', { class: 'tick' }), h('em', { lang: 'el' }, 'τώρα'),
        t[1].map((m) => h('i', { class: m[0], style: 'left:' + m[1] + '%' + (m[2] ? ';width:' + m[2] + '%' : '') }))),
      h('span', { lang: 'el' }, 'μετά'),
      h('small', null, t[0]));
  };
  G.smap = function (ex, o) {
    o = o || {};
    const row = [];
    for (const p of ex.parts) {
      if (p.br) row.push(h('i', { class: 'brk' }));
      row.push(h('button', { class: 'blk r-' + p.role, type: 'button', title: ROLE[p.role] || '', onclick: () => G.audio.speak(p.el) },
        h('b', { lang: 'el' }, marked(p.el, p.mark)), h('small', null, p.en.replace(/[.,]+$/, ''))));
    }
    return h('div', { class: 'smapbox' }, o.time ? G.timeline(ex.time) : null, h('div', { class: 'smap' },
        h('button', { class: 'say', type: 'button', 'aria-label': 'Hear the whole sentence', onclick: () => G.audio.speak(ex.el) }, G.icon('speaker')),
        h('div', { class: 'blks' }, row)), h('p', { class: 'smap-en' }, ex.en));
  };
  // One legend for the screen: every colour the examples use, in a fixed order.
  G.smapLegend = function (examples) {
    const used = new Set(); for (const e of examples) for (const p of e.parts || []) used.add(p.role);
    const list = Object.keys(ROLE).filter((r) => used.has(r));
    return list.length ? h('div', { class: 'legend' }, list.map((r) => h('span', { class: 'r-' + r }, ROLE[r]))) : null;
  };
  // The forms at a glance: six persons in two columns, or a few before-and-after pairs in rows.
  G.forms = function (forms) {
    const two = forms.length > 4 && !forms.some((f) => f.from);
    return h('div', { class: 'forms' + (two ? ' two' : ''), style: two ? 'grid-template-rows:repeat(' + Math.ceil(forms.length / 2) + ',auto)' : null }, forms.map((f) => h('button', { class: 'form', type: 'button', onclick: () => G.audio.speak(f.el) },
      G.pic(f.pic), h('b', { lang: 'el' }, f.from ? [h('span', { class: 'from' }, f.from), h('span', { class: 'arrow', 'aria-hidden': 'true' }, '→')] : null, h('span', null, marked(f.el, f.mark))),
      h('small', null, f.en))));
  };

  // Instruction text: a plain string is English. { el, en } shows the Greek with English behind a tap.
  G.text = function (t, cls) {
    if (t == null) return null;
    if (typeof t === 'string') return h('p', { class: cls || 'lead' }, t);
    const en = h('p', { class: 'gr-sub', hidden: true }, t.en);
    const b = h('button', { class: 'tool', type: 'button', 'aria-pressed': 'false', onclick: () => {
      const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); en.hidden = !on;
    } }, 'English');
    return h('div', { class: 'gr' }, h('p', { class: cls || 'lead', lang: 'el' }, t.el), h('div', { class: 'gr-tools' }, b), en);
  };

  // A tick list. Returns the element; el.count() gives how many are ticked.
  G.checks = function (list) {
    const box = h('div', { class: 'checks' });
    for (const t of list) {
      const b = h('button', { class: 'check', type: 'button', 'aria-pressed': 'false', onclick: () => b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')) },
        h('i', null, G.icon('check')), h('span', typeof t === 'object' ? { lang: 'el', title: t.en } : null, typeof t === 'object' ? t.el : t));
      box.append(b);
    }
    box.count = () => box.querySelectorAll('[aria-pressed="true"]').length;
    return box;
  };

  // A countdown with a choice of lengths. No feedback while it runs.
  G.countdown = function (choices, initial) {
    let left = initial || choices[0], timer = null;
    const num = h('div', { class: 'count', 'aria-live': 'off' }, String(left));
    const pick = h('div', { class: 'seg-ctl' });
    const go = G.btn('Start timer', 'slim block', () => {
      if (timer) { clearInterval(timer); timer = null; go.textContent = 'Start timer'; return; }
      if (left <= 0) left = current;
      num.textContent = String(left); go.textContent = 'Stop';
      timer = setInterval(() => {
        left--; num.textContent = String(Math.max(0, left));
        if (left <= 0) { clearInterval(timer); timer = null; go.textContent = 'Again'; }
      }, 1000);
    });
    let current = left;
    for (const c of choices) {
      const b = h('button', { type: 'button', 'aria-pressed': String(c === left), onclick: () => {
        if (timer) return;
        current = left = c; num.textContent = String(c);
        [...pick.children].forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      } }, c + ' s');
      pick.append(b);
    }
    const box = h('div', { class: 'box flat' }, num, pick, go);
    box.stop = () => { if (timer) clearInterval(timer); };
    return box;
  };

  // Simple page chrome for non-player screens.
  G.page = function (title, back, ...nodes) {
    const top = h('div', { class: 'top' },
      back != null ? h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Back', onclick: () => G.go(back) }, G.icon('back')) : null,
      h('h1', { class: 'pagetitle', style: 'flex:1' + (back != null ? ';margin-left:4px' : '') }, title));
    const p = h('div', { class: 'page' }, top, nodes);
    document.getElementById('app').replaceChildren(p);
    window.scrollTo(0, 0);
    return p;
  };
})();
