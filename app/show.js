/* The visuals of the Pattern step. Each grammar point is shown with the device that fits it:
   forms, table, choice, frame, steps, place, clock, talk, signs, letter, pick. Data: pattern.show in the day file. */
(function () {
  'use strict';
  const G = window.G, h = G.h;
  const say = (t) => () => G.audio.speak(t);
  const gr = (el, mark) => h('b', { lang: 'el' }, G.marked(el, mark));
  const S = {};

  // The forms at a glance: a paradigm in two columns, or a few before-and-after pairs in rows.
  S.forms = (b) => G.forms(b.items);

  // Columns that belong together (ο / η / το, man / woman, two verbs), rows that change (one / several, is / I want).
  S.table = (b) => h('div', { class: 'v-tbl' },
    h('div', { class: 'v-tr v-th', style: 'grid-template-columns:repeat(' + b.cols.length + ',1fr)' }, b.cols.map((c) => h('div', { class: 'v-tc tone-' + (c.tone || 'none') },
      h('b', { lang: G.hasGreek(c.h) ? 'el' : null }, c.h), c.sub ? h('small', null, c.sub) : null))),
    b.rows.map((r) => [r.label ? h('p', { class: 'v-tl' }, r.label) : null,
      h('div', { class: 'v-tr', style: 'grid-template-columns:repeat(' + b.cols.length + ',1fr)' }, r.cells.map((c, i) => (c && c.el
        ? h('button', { class: 'v-tc tone-' + (b.cols[i].tone || 'none'), type: 'button', onclick: say(c.el) }, G.pic(c.pic), gr(c.el, c.mark), c.en ? h('small', null, c.en) : null)
        : h('div', { class: 'v-tc v-none', 'aria-hidden': 'true' }))))]));

  // This or that: two or three forms side by side, each with the moment it belongs to.
  S.choice = (b) => {
    const side = b.items.length === 2 && b.items.every((c) => c.el.length <= 12 && !c.ex);
    return h('div', { class: 'v-choice' + (side ? ' side' : '') }, b.items.map((c) => h('div', { class: 'v-opt' },
      h('button', { class: 'v-opt-head', type: 'button', onclick: say(c.el) }, G.pic(c.pic), gr(c.el, c.mark), c.en ? h('small', null, c.en) : null),
      h('p', { class: 'v-when' }, c.when),
      c.ex ? h('div', { class: 'v-chips' }, c.ex.map((x) => h('button', { class: 'v-chip', type: 'button', onclick: say(x.el) }, gr(x.el, x.mark), h('small', null, x.en)))) : null)));
  };

  // A fixed frame with one word to swap: tap a word, see and hear the whole sentence.
  S.frame = (b) => {
    let cur = 0;
    const whole = (o) => [b.before, o.el, b.after].filter(Boolean).join(' ').replace(/ ([.,;!])/g, '$1');
    const slot = h('b', { class: 'v-slot', lang: 'el' }), en = h('p', { class: 'v-frame-en' });
    const opts = b.options.map((o, i) => h('button', { class: 'v-chip', type: 'button', 'aria-pressed': 'false', onclick: () => { pick(i); G.audio.speak(whole(o)); } }, G.pic(o.pic), h('b', { lang: 'el' }, o.el)));
    function pick(i) {
      cur = i; const o = b.options[i];
      slot.textContent = o.el; en.textContent = b.en.replace('…', o.en);
      opts.forEach((n, j) => n.setAttribute('aria-pressed', String(j === i)));
      slot.classList.remove('pop'); void slot.offsetWidth; slot.classList.add('pop');
    }
    pick(0);
    return h('div', { class: 'v-frame' },
      h('button', { class: 'v-frame-line', type: 'button', 'aria-label': 'Hear the sentence', onclick: () => G.audio.speak(whole(b.options[cur])) },
        h('span', { class: 'say' }, G.icon('speaker')),
        h('span', { class: 'v-frame-el', lang: 'el' }, b.before ? b.before + ' ' : null, slot, b.after ? (/^[.,;!]/.test(b.after) ? '' : ' ') + b.after : null)),
      en, h('div', { class: 'v-chips' }, opts));
  };

  // Things in order (a path), or things by strength (a scale with a meter).
  S.steps = (b) => h('ol', { class: 'v-steps ' + (b.style === 'scale' ? 'scale' : 'path') }, b.items.map((s, i) => h('li', null,
    b.style === 'scale' ? h('span', { class: 'v-meter', 'aria-hidden': 'true' }, [0, 1, 2, 3].map((k) => h('i', { class: k < s.level ? 'on' : null })))
      : h('span', { class: 'v-num', 'aria-hidden': 'true' }, String(i + 1)),
    h('button', { class: 'v-step', type: 'button', onclick: say(s.el) }, s.label ? h('em', null, s.label) : null, gr(s.el, s.mark), h('small', null, s.en)))));

  // Where things are: a square is the place, the dot is you.
  const head = { r: (x, y) => `M${x - 6} ${y - 5}L${x} ${y}L${x - 6} ${y + 5}`, l: (x, y) => `M${x + 6} ${y - 5}L${x} ${y}L${x + 6} ${y + 5}`, u: (x, y) => `M${x - 5} ${y + 6}L${x} ${y}L${x + 5} ${y + 6}` };
  const sq = (x, y, w, hh) => `<rect class="b" x="${x}" y="${y}" width="${w}" height="${hh}" rx="4"/>`;
  const dot = (x, y) => `<circle class="d" cx="${x}" cy="${y}" r="5"/>`;
  const arr = (d) => `<path class="a" d="${d}"/>`;
  const PLACE = {
    in: sq(10, 10, 28, 28) + dot(24, 24),
    next: sq(6, 13, 22, 22) + dot(39, 24),
    front: sq(13, 6, 22, 22) + dot(24, 39),
    behind: dot(24, 12) + sq(11, 16, 26, 24),
    opposite: sq(13, 3, 22, 15) + '<path class="road" d="M4 26h40"/>' + dot(24, 39),
    to: sq(27, 13, 17, 22) + arr('M4 24h18' + head.r(22, 24)),
    from: sq(4, 13, 17, 22) + arr('M25 24h18' + head.r(43, 24)),
    until: '<path class="b" d="M38 10v28"/>' + arr('M6 24h26' + head.r(32, 24)),
    corner: '<path class="b" d="M14 44V16h30" fill="none"/>' + dot(14, 16),
    straight: arr('M24 42V8' + head.u(24, 8)),
    left: arr('M32 42V24a4 4 0 0 0-4-4H9' + head.l(9, 20)),
    right: arr('M16 42V24a4 4 0 0 1 4-4h19' + head.r(39, 20)),
  };
  S.place = (b) => h('div', { class: 'v-place' }, b.items.map((p) => h('button', { class: 'v-pl', type: 'button', onclick: say(p.el) },
    h('span', { class: 'v-pl-pic', 'aria-hidden': 'true', html: `<svg viewBox="0 0 48 48" width="48" height="48">${PLACE[p.pos] || ''}</svg>` }),
    h('span', { class: 'v-pl-text' }, gr(p.el, p.mark), h('small', null, p.en)))));

  // Clock faces for telling the time.
  const face = (hr, min) => {
    const pt = (deg, r) => { const a = deg * Math.PI / 180; return (32 + r * Math.sin(a)).toFixed(1) + ' ' + (32 - r * Math.cos(a)).toFixed(1); };
    let ticks = ''; for (let i = 0; i < 12; i++) ticks += `<path class="${i % 3 ? 't' : 'T'}" d="M${pt(i * 30, i % 3 ? 25 : 23)}L${pt(i * 30, 27)}"/>`;
    return `<svg viewBox="0 0 64 64" width="64" height="64"><circle class="f" cx="32" cy="32" r="29"/>${ticks}<path class="m" d="M32 32L${pt(min * 6, 21)}"/><path class="h" d="M32 32L${pt((hr % 12 + min / 60) * 30, 14)}"/><circle class="c" cx="32" cy="32" r="2.5"/></svg>`;
  };
  S.clock = (b) => h('div', { class: 'v-clocks', style: b.items.length === 4 || b.items.length === 2 ? 'grid-template-columns:1fr 1fr' : null }, b.items.map((c) => h('button', { class: 'v-clock', type: 'button', onclick: say(c.el) },
    h('span', { 'aria-hidden': 'true', html: face(c.h, c.m || 0) }), gr(c.el, c.mark), h('small', null, c.en))));

  // A short exchange: what you hear and what you say back. A note names the moment.
  S.talk = (b) => h('div', { class: 'v-talk' }, b.lines.map((l) => [l.note ? h('p', { class: 'v-talk-note' }, G.pic(l.pic), l.note) : null,
    h('button', { class: 'v-bub ' + (l.who === 'b' ? 'b' : 'a'), type: 'button', onclick: say(l.el) }, gr(l.el, l.mark), h('small', null, l.en))]));

  // Notices as they look on a wall or a door.
  S.signs = (b) => h('div', { class: 'v-signs' }, b.items.map((s) => h('button', { class: 'v-sign-row', type: 'button', onclick: say(s.el) },
    h('span', { class: 'v-sign t-' + (s.tone || 'info'), lang: 'el' }, G.marked(s.el, s.mark)), h('small', null, s.en))));

  // A model text on a sheet of paper, each part named in the margin.
  S.letter = (b) => h('div', { class: 'v-letter' }, b.parts.map((p) => h('button', { class: 'v-lpart', type: 'button', onclick: say(p.el) },
    h('em', null, p.label), h('b', { lang: 'el' }, p.el), h('small', null, p.en))));

  // Which is it? The form alone decides the meaning. One tap per line, answered on the spot.
  S.pick = (b) => h('div', { class: 'v-pick' }, h('p', { class: 'v-q' }, b.q), b.items.map((it) => {
    const row = h('div', { class: 'v-pk' });
    const btns = b.options.map((o, i) => h('button', { class: 'v-ans', type: 'button', onclick: () => {
      if (row.dataset.done) return;
      row.dataset.done = '1'; row.classList.add(i === it.a ? 'right' : 'wrong');
      btns[it.a].classList.add('ok'); if (i !== it.a) btns[i].classList.add('no');
      btns.forEach((n) => { n.disabled = true; });
    } }, o));
    row.append(h('button', { class: 'v-pk-el', type: 'button', onclick: say(it.el) }, h('span', { class: 'say' }, G.icon('speaker')), gr(it.el, it.mark)), h('div', { class: 'v-answers' }, btns));
    return row;
  }));

  G.show = (blocks) => (blocks || []).map((b) => (S[b.type] ? S[b.type](b) : null));
  G.showTypes = Object.keys(S);
})();
