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
