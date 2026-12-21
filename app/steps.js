// The steps of a day, in the order they are played, and the runner that walks through a session.
(function () {
  const G = window.G, h = G.h;
  const label = (t) => h('div', { class: 'label' }, t);
  const ORDER = { A: ['diagnostic', 'review', 'letters', 'listen', 'pattern', 'sayIt', 'build', 'test', 'exam'], B: ['talk', 'mission', 'write', 'read', 'exam'] };
  const NAME = { diagnostic: 'Where you are now', review: 'Review', letters: 'Letters', listen: 'Listen', pattern: 'Pattern', sayIt: 'Say it', build: 'Build', test: 'Mini-test', exam: 'Exam', talk: 'Talk', mission: 'Family mission', write: 'Write', read: 'Read', phrases: 'Phrases' };
  const AI = { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini' };
  const STEP = {};
  const primary = (text, fn, attrs) => G.btn(text, 'primary', fn, Object.assign({ 'data-act': 'primary' }, attrs || {}));

  G.sessionSteps = (day, s) => { const d = day['session' + s] || {}; return ORDER[s].filter((k) => d[k] && !(k === 'review' && !d[k].minutes)); };
  G.sessionMinutes = (day, s) => G.sessionSteps(day, s).reduce((n, k) => n + (day['session' + s][k].minutes || 0), 0);
  G.dayState = (id) => (G.state.days[id] = G.state.days[id] || { A: { i: 0, done: false }, B: { i: 0, done: false }, done: false });

  // ---------- steps ----------
  STEP.diagnostic = async function (ctx, d, api) {
    let test;
    try { test = await G.loadTest(d.test); } catch (e) {
      ctx.card(h('div', { class: 'spacer' }), h('h2', { class: 'h-big' }, 'This check is not available yet'), h('p', { class: 'lead muted' }, 'You can carry on with the lesson and take it later from Tests.'), h('div', { class: 'spacer' }));
      return ctx.dock(primary('Carry on', api.done));
    }
    G.testFlow(ctx, test, { progress: api.progress, only: d.skills }, api.done);
  };
  // The mock exam inside a day; `skills` limits it to some papers (it is split over two days).
  STEP.exam = STEP.diagnostic;

  STEP.review = function (ctx, d, api) {
    G.reviewFlow(ctx, { cap: Math.max(10, Math.min(80, Math.round(d.minutes * 5))), progress: api.progress }, api.done);
  };

  STEP.letters = function (ctx, d, api) {
    const short = G.state.settings.lettersShort;
    const cards = short ? [] : d.cards, words = d.readAloud;
    const total = cards.length + words.length;
    let n = 0;
    const grid = h('div', { class: 'match' }, d.cards.map((c) => h('div', { class: 'box flat', style: 'padding:12px;gap:2px' }, h('b', { lang: 'el', style: 'font-size:26px' }, c.g), h('span', { class: 'small muted' }, c.sound))));
    ctx.card(G.text(d.intro, 'lead'), short ? grid : h('p', { class: 'note' }, 'See the letter, say its sound aloud, then check. After the letters you read whole words.'));
    ctx.dock(primary('Start', next));
    function next() {
      api.progress(n / total);
      if (n >= total) return api.done();
      if (n < cards.length) return letter(cards[n]);
      G.question(ctx, { type: 'readAloud', el: words[n - cards.length].el, en: words[n - cards.length].en }, () => { n++; next(); });
    }
    function letter(c) {
      const card = ctx.card(label('What sound is it?'), h('div', { class: 'glyph', lang: 'el' }, c.g));
      ctx.dock(primary('Show', () => {
        card.append(h('div', { class: 'box' }, h('p', { class: 'h-mid' }, c.sound),
          c.hint ? h('p', { class: 'note' }, c.hint) : null,
          G.gr(c.word.el, { size: 'l', tr: true, en: c.word.en, enOpen: true })));
        G.audio.speak(c.word.el);
        ctx.dock(
          G.btn('Did not know', 'bad', () => { n++; next(); }, { 'data-act': 'again' }),
          G.btn('Knew it', 'ok', () => { n++; next(); }, { 'data-act': 'good' }));
      }));
    }
  };

  STEP.listen = function (ctx, d, api) {
    const pitch = (l) => d.speakers[l.s] && d.speakers[l.s].voice;
    playCard();
    function playCard() {
      const who = {};
      for (const k of ['A', 'B']) who[k] = h('div', { class: 'who' }, h('i', { lang: 'el' }, d.speakers[k].name.split(' ').pop()[0]), h('span', { lang: 'el' }, d.speakers[k].name));
      const status = h('p', { class: 'muted', 'aria-live': 'polite' }, 'No text yet. Just listen.');
      ctx.card(h('h2', { class: 'h-big' }, G.duo(d.title)), G.text(d.setting, 'lead muted'),
        h('div', { class: 'spacer' }), h('div', { class: 'stagebig' }, h('div', { class: 'voices' }, who.A, who.B), status), h('div', { class: 'spacer' }));
      let heard = false;
      const idle = () => ctx.dock(heard ? G.btn([G.icon('play'), 'Again'], 'quiet', play) : null, heard ? primary('Questions', questions) : primary([G.icon('play'), 'Play'], play));
      async function play() {
        ctx.dock(G.btn([G.icon('stop'), 'Stop'], '', () => { G.audio.stop(); mark(-1); idle(); }));
        const ok = await G.audio.playLines(d.lines, d.speakers, mark);
        if (ok) { heard = true; status.textContent = 'Once more, or go to the questions.'; idle(); }
      }
      function mark(i) {
        who.A.classList.toggle('on', i >= 0 && d.lines[i].s === 'A');
        who.B.classList.toggle('on', i >= 0 && d.lines[i].s === 'B');
        if (i >= 0) status.textContent = `Line ${i + 1} of ${d.lines.length}`;
      }
      idle();
      api.progress(0);
    }
    function questions() {
      G.audio.stop();
      G.questions(ctx, d.questions, (f) => api.progress(0.25 + 0.3 * f), transcript);
    }
    function transcript() {
      api.progress(0.6);
      const lines = h('div', { class: 'lines' }, d.lines.map((l) => h('div', { class: 'ln' + (l.s === 'B' ? ' b' : '') },
        h('span', { class: 'sp', lang: 'el', title: d.speakers[l.s].name }, d.speakers[l.s].name.split(' ').pop()[0]), G.gr(l.el, { tr: ctx.tr, en: l.en, pitch: pitch(l) }))));
      ctx.card(label('Transcript · tap a line to hear it'), h('div', { class: 'box flat' }, lines),
        d.gloss && d.gloss.length ? h('div', { class: 'note' }, d.gloss.map((g) => h('div', null, h('b', { lang: 'el' }, g.el), ' · ' + g.en))) : null);
      ctx.dock(G.btn([G.icon('play'), 'Play all'], 'quiet', () => G.audio.playLines(d.lines, d.speakers)), primary(pictured().length >= 3 ? 'Continue' : 'Shadow', pictures));
    }
    // Today's new words that have a picture: see it, tap it, hear it. No English needed to follow.
    function pictured() { return ((ctx.day && ctx.day.items) || []).filter((it) => G.picOf(it.id)); }
    function pictures() {
      const list = pictured();
      if (list.length < 3) return shadow(0);
      G.audio.stop(); api.progress(0.65);
      ctx.card(label('Today in pictures · tap to hear'), h('div', { class: 'picgrid' }, list.map((it) => h('button', { class: 'pictile', type: 'button', onclick: () => G.audio.speak(it.say || it.el) },
        G.pic(G.picOf(it.id)), h('b', { lang: 'el' }, it.el), h('small', null, it.en)))));
      ctx.dock(primary('Shadow', () => shadow(0)));
    }
    function shadow(k) {
      const idx = d.shadow.filter((i) => d.lines[i]);
      api.progress(0.7 + 0.3 * (k / Math.max(1, idx.length)));
      if (k >= idx.length) { G.audio.stop(); G.rec.release(); return api.done(); }
      const l = d.lines[idx[k]];
      const model = () => G.audio.speak(l.el, { pitch: pitch(l) });
      let mine = null;
      const mineBtn = G.btn([G.icon('play'), 'My take'], '', () => { if (mine) { G.audio.stop(); new Audio(mine).play().catch(() => G.toast('Could not play the recording.')); } }, { disabled: true });
      const recBtn = G.btn([G.icon('record'), 'Record'], '', async () => {
        if (recBtn.classList.contains('live')) {
          mine = await G.rec.stop();
          recBtn.classList.remove('live'); recBtn.lastChild.textContent = 'Redo'; mineBtn.disabled = !mine;
          return;
        }
        try { G.audio.stop(); await G.rec.start(); recBtn.classList.add('live'); recBtn.lastChild.textContent = 'Stop'; }
        catch (e) { row.replaceWith(h('p', { class: 'note' }, 'The microphone is not available here. Shadow without recording: listen, then say it aloud.')); }
      });
      const row = h('div', { class: 'rec' }, recBtn, mineBtn);
      ctx.card(label(`Shadow · ${k + 1} of ${idx.length}`), h('p', { class: 'lead muted' }, 'Listen, then say it with the same rhythm and melody. Compare your take with the model.'),
        h('div', { class: 'box' }, G.gr(l.el, { size: 'l', tr: ctx.tr, en: l.en, pitch: pitch(l) })), G.rec.supported ? row : null);
      model();
      ctx.dock(G.btn([G.icon('speaker'), 'Model'], 'quiet', model), G.btn('Close enough', 'ok', () => shadow(k + 1), { 'data-act': 'good' }));
    }
  };

  STEP.pattern = function (ctx, d, api) {
    const plain = (e) => d.rule ? h('div', { class: 'box flat ex' }, G.gr(e.el, { tr: ctx.tr, en: e.en, enOpen: true })) : h('div', { class: 'box flat' }, G.gr(e.el, { size: 'l', tr: ctx.tr, en: e.en, enOpen: true }));
    if (d.rule) { // one rule line, the visual that fits the point, the examples, a quick check; the long explanation waits behind a tap
      const show = (d.show || []).filter((b) => b.type !== 'pick'), pick = (d.show || []).filter((b) => b.type === 'pick');
      // an example that a visual already shows (a letter's lines, a dialogue) is not shown twice
      const flat = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), els = [];
      (function grab(v) { if (Array.isArray(v)) v.forEach(grab); else if (v && typeof v === 'object') { if (typeof v.el === 'string') els.push(flat(v.el)); Object.values(v).forEach(grab); } })(show);
      const shown = els.join(''), ex = d.examples.filter((e) => e.parts || !shown.includes(flat(e.el)));
      const times = new Set(ex.map((e) => e.time || '')), shared = ex.length > 1 && times.size === 1 && !times.has('');
      ctx.card(G.text(d.title, 'h-big'), h('p', { class: 'rule' }, d.rule),
        G.show(show),
        G.smapLegend(ex),
        shared ? h('div', { class: 'tline-one' }, G.timeline(ex[0].time)) : null,
        ex.map((e) => (e.parts ? G.smap(e, { time: !shared }) : e.time && !shared ? h('div', { class: 'smapbox' }, G.timeline(e.time), plain(e)) : plain(e))),
        G.show(pick),
        h('details', { class: 'more' }, h('summary', null, 'The full explanation'), h('p', { class: 'note' }, d.explain), d.link ? h('p', { class: 'note' }, d.link) : null));
    } else {
      ctx.card(G.text(d.title, 'h-big'), h('p', { class: 'lead' }, d.explain), d.link ? h('p', { class: 'note' }, d.link) : null, d.examples.map(plain));
    }
    api.progress(0.5);
    ctx.dock(primary('Got it', api.done));
  };

  STEP.sayIt = function (ctx, d, api) {
    G.questions(ctx, d.cues.map((c) => Object.assign({ type: 'say' }, c)), api.progress, api.done, ctx.day.id + ':sayIt');
  };
  STEP.build = function (ctx, d, api) {
    // Starts with matching today's words to their pictures, when at least four of them have one.
    const seen = new Set(), pic = ((ctx.day && ctx.day.items) || []).filter((it) => { const p = G.picOf(it.id); if (!p || seen.has(p)) return false; seen.add(p); return true; }).slice(0, 5);
    const first = pic.length >= 4 ? [{ type: 'match', q: 'Match each word to its picture.', pics: true, pairs: pic.map((it) => [it.el, G.picOf(it.id)]), items: pic.map((it) => it.id) }] : [];
    G.questions(ctx, first.concat(d.drills), api.progress, api.done, ctx.day.id + ':build');
  };
  STEP.test = function (ctx, d, api) {
    G.testFlow(ctx, { id: ctx.day.id + '-test', kind: 'mini', title: d.title, minutes: d.minutes, passPercent: d.passPercent, sections: d.sections }, { progress: api.progress }, api.done);
  };

  STEP.talk = function (ctx, d, api) {
    const s = G.state.settings, day = ctx.day;
    const upTo = /^w\d\dd\d$/.test(day.id) ? day.id : 'w12d6'; // Athens scenarios come after the whole course
    if (d.voiceTest && !s.ai) voiceTest(); else main();

    function voiceTest() {
      let pick = null;
      const opts = h('div', { class: 'opts' }, Object.keys(AI).map((k) => h('button', { class: 'opt', type: 'button', 'data-opt': k, onclick: (e) => {
        pick = k; [...opts.children].forEach((b) => b.classList.toggle('sel', b === e.currentTarget)); use.disabled = false; use.textContent = 'Use ' + AI[k];
      } }, AI[k])));
      const use = primary('Choose one', () => { s.ai = pick; G.save(); main(); }, { disabled: true });
      ctx.card(label('Choose your speaking partner'), h('h2', { class: 'h-big' }, 'Two minutes in each app'),
        h('p', { class: 'lead' }, 'Paste the test into Claude, ChatGPT and Gemini in turn, switch each to voice, and listen to its Greek.'),
        h('ol', { class: 'steps' }, h('li', null, 'Copy the test below.'), h('li', null, 'Open the app, paste it, send it, then start voice mode.'), h('li', null, 'Keep the one whose Greek sounds most natural and that understands you best.')),
        G.btn([G.icon('copy'), 'Copy the test'], 'slim block', () => G.copy(G.prompt.voiceTest(), 'Test copied')),
        label('Which one will you use?'), opts);
      ctx.dock(use);
      api.progress(0);
    }
    function main() {
      const known = G.knownUpTo(upTo).filter((i) => !i.passive);
      const extra = (day.items || []).filter((i) => !i.passive && !known.some((k) => k.id === i.id));
      const text = G.prompt.build({ talk: d, week: day.week || 12, newItems: (day.items || []).filter((i) => !i.passive), known: known.concat(extra), about: s.about });
      const ai = AI[s.ai] || 'your voice AI';
      ctx.card(label('Talk with ' + ai), h('h2', { class: 'h-big', lang: 'el' }, d.character.name), h('p', { class: 'lead muted' }, d.character.who),
        h('div', { class: 'box flat' }, h('p', null, d.setting), h('ul', { class: 'goals' }, d.goals.map((g) => h('li', null, G.duo(g))))),
        h('ol', { class: 'steps' }, h('li', null, 'Copy the prompt.'), h('li', null, `Open ${ai}, paste it, send it, then switch to voice.`), h('li', null, h('span', null, `Talk for about ${d.minutes} minutes. Say `, h('b', { lang: 'el' }, '«τέλος»'), ' to stop and hear your corrections.'))),
        h('details', null, h('summary', null, 'See the prompt'), h('pre', { class: 'prompt' }, text)),
        s.ai ? h('button', { class: 'tool', type: 'button', style: 'align-self:flex-start', onclick: () => { s.ai = null; G.save(); voiceTest(); } }, 'Change app') : null);
      api.progress(0.3);
      const copyIt = () => G.copy(text, 'Prompt copied. Paste it into ' + ai + '.');
      ctx.dock(primary([G.icon('copy'), 'Copy the prompt'], () => {
        copyIt();
        ctx.dock(G.btn([G.icon('copy'), 'Copy again'], 'quiet', copyIt), primary('I have finished talking', after));
      }));
    }
    function after() {
      api.progress(0.8);
      const today = (day.items || []).filter((i) => !i.passive);
      const before = G.knownUpTo(upTo).filter((i) => !i.passive && !today.some((t) => t.id === i.id)).slice(-16).reverse();
      const picked = new Set();
      const chip = (it) => h('button', { class: 'chip', type: 'button', lang: 'el', 'aria-pressed': 'false', title: it.en, onclick: (e) => {
        const on = !picked.has(it.id); on ? picked.add(it.id) : picked.delete(it.id); e.currentTarget.setAttribute('aria-pressed', String(on));
      } }, it.el);
      ctx.card(label('After the talk'), h('h2', { class: 'h-big' }, 'What did you struggle with?'), h('p', { class: 'lead muted' }, 'Tap them. They come back in tomorrow\'s review.'),
        today.length ? h('div', { class: 'chips' }, today.map(chip)) : null,
        before.length ? [label('From earlier days'), h('div', { class: 'chips' }, before.map(chip))] : null);
      ctx.dock(primary('Done', () => {
        const t = G.today();
        for (const id of picked) { const c = G.state.srs[id]; if (c) G.srs.struggled(c, t); else G.state.miss[id] = 1; }
        G.save(); api.done();
      }));
    }
  };

  STEP.mission = function (ctx, d, api) {
    const ticks = G.checks(d.selfCheck);
    ctx.card(G.text(d.task, 'lead'),
      h('div', { class: 'box flat' }, label('Phrases you need'), d.phrases.map((p) => G.gr(p.el, { tr: ctx.tr, en: p.en, copy: p.el.split(/\s+/).length >= 5 }))),
      h('div', { class: 'box tint' }, label('Show or send this to your relative'), G.gr(d.relativeNote.el, { tr: ctx.tr, en: d.relativeNote.en, copy: true })),
      label('When you have done it'), ticks);
    api.progress(0.5);
    ctx.dock(primary('Mission done', api.done));
  };

  STEP.write = function (ctx, d, api) {
    const id = ctx.day.id;
    ctx.draft = { get: () => G.state.writing[id] || '', set: (v) => { G.state.writing[id] = v; G.save(); } };
    api.progress(0.3);
    G.question(ctx, { type: 'write', task: d.task, model: d.model, checklist: d.checklist }, () => { ctx.draft = null; api.done(); });
  };

  STEP.read = function (ctx, d, api) {
    ctx.card(G.text(d.title, 'h-big'),
      h('div', { class: 'box flat' }, d.text.map((t) => G.gr(t.el, { tr: ctx.tr, en: t.en }))),
      d.gloss && d.gloss.length ? h('div', { class: 'note' }, d.gloss.map((g) => h('div', null, h('b', { lang: 'el' }, g.el), ' · ' + g.en))) : null);
    api.progress(0);
    ctx.dock(primary('Questions', () => {
      const text = () => [h('div', { class: 'box flat', lang: 'el' }, d.text.map((t) => h('p', null, t.el)))];
      ctx.context = text;
      G.questions(ctx, d.questions, (f) => api.progress(0.3 + 0.4 * f), () => { ctx.context = null; retell(); });
    }));
    function retell() {
      api.progress(0.8);
      const timer = G.countdown([60, 45, 30, 20], 30);
      ctx.card(label('Retell · from memory, aloud'), G.text(d.retell, 'lead'), timer, h('p', { class: 'muted small' }, 'Nobody is marking this one. Speed and flow are the point.'));
      ctx.dock(primary('Done', () => { timer.stop(); api.done(); }));
    }
  };

  // Athens scenarios open with their phrase list.
  STEP.phrases = function (ctx, d, api) {
    ctx.card(label('Phrases for this situation'), G.text(ctx.day.canDo, 'lead muted'),
      h('div', { class: 'box flat' }, d.map((it) => G.gr(it.el, { en: it.en, enOpen: true, say: it.say }))));
    api.progress(0.5);
    ctx.dock(primary('Continue', api.done));
  };

  // ---------- running a session ----------
  function walk(ctx, steps, data, startAt, onStep, onEnd) {
    let i = startAt;
    const run = () => {
      G.audio.stop();
      if (i >= steps.length) return onEnd();
      onStep(i);
      const k = steps[i], d = data[k];
      ctx.title(NAME[k], d && d.minutes ? `about ${d.minutes} min` : '');
      ctx.seg(i, 0);
      ctx.dock();
      STEP[k](ctx, d, { progress: (f) => ctx.seg(i, f), done: () => { i++; run(); } });
    };
    run();
  }

  G.runSession = async function (dayId, s) {
    const day = await G.loadDay(dayId), week = G.weekOf(dayId);
    const steps = G.sessionSteps(day, s), st = G.dayState(dayId), mine = st[s];
    const ctx = G.shell({ segments: steps.length, tr: !!week.translit, onClose: () => G.go('') });
    ctx.day = day; ctx.week = week;
    const start = mine.done ? 0 : Math.min(mine.i || 0, steps.length - 1);
    walk(ctx, steps, day['session' + s], start, (i) => { if (!mine.done) { mine.i = i; G.save(); } }, () => {
      const first = !mine.done;
      mine.done = true; mine.i = 0;
      if (s === 'A') G.addToDeck(day.items);
      // A day may have only one session with steps (exam days): the empty one counts as done.
      for (const o of ['A', 'B']) if (!G.sessionSteps(day, o).length) { st[o].done = true; if (o === 'A') G.addToDeck(day.items); }
      let dayJustDone = false;
      if (st.A.done && st.B.done && !st.done) {
        st.done = true; dayJustDone = true;
        const t = G.today();
        G.state.run = G.state.lastDone && t - G.state.lastDone <= 3 ? G.state.run + 1 : 1;
        G.state.lastDone = t; G.state.daysDone = Object.values(G.state.days).filter((d) => d.done).length;
      }
      G.saveNow();
      doneScreen(ctx, day, s, first, dayJustDone || st.done);
    });
  };

  function doneScreen(ctx, day, s, first, dayDone) {
    const deck = G.state.srs, t = G.today();
    ctx.seg(999, 1); ctx.title('', '');
    const dueTomorrow = G.srs.dueCount(deck, t + 1);
    const weak = G.srs.weak(deck, 8).filter((id) => deck[id].due <= t + 1 && G.itemById[id]);
    const tiles = h('div', { class: 'tiles' },
      h('div', { class: 'tile' }, h('b', null, G.currentRun()), h('span', null, 'days in a row')),
      h('div', { class: 'tile' }, h('b', null, G.minutesToday()), h('span', null, 'minutes today')),
      h('div', { class: 'tile' }, h('b', null, dueTomorrow), h('span', null, 'cards tomorrow')));
    if (!dayDone) {
      ctx.card(h('div', { class: 'spacer' }), h('div', { class: 'bigmark' }, G.icon('check')), h('h2', { class: 'h-big center-text' }, 'Session ' + s + ' done'),
        h('p', { class: 'lead muted center-text' }, s === 'A' ? `${day.items.length} new ${day.items.length === 1 ? 'item joins' : 'items join'} your review tomorrow. Session B is the speaking half: take a break first if you like.` : 'Session A is still open for this day.'),
        tiles, h('div', { class: 'spacer' }));
      const other = s === 'A' ? 'B' : 'A';
      if (!G.sessionSteps(day, other).length) return ctx.dock(primary('Home', () => { ctx.leave(); G.go(''); }));
      ctx.dock(G.btn('Home', 'quiet', () => { ctx.leave(); G.go(''); }), primary('Start Session ' + other, () => { ctx.leave(); G.go(`day/${day.id}/${other}`); }));
      return;
    }
    const weekEnd = day.day === 6;
    const art = G.art(day.art);
    ctx.card(h('div', { class: 'spacer' }),
      art ? h('div', { class: 'doneart' }, art, h('span', { class: 'tick' }, G.icon('check'))) : h('div', { class: 'bigmark' }, G.icon('check')),
      h('h2', { class: 'h-big center-text' }, weekEnd ? `Week ${day.week} complete` : `Day ${day.day} complete`),
      h('p', { class: 'lead muted center-text' }, weekEnd ? 'Take your rest day. A 10-minute review is there if you feel like it.' : G.duo(day.canDo)),
      tiles,
      weak.length ? h('div', { class: 'box flat' }, label('Coming back tomorrow'), h('div', { class: 'chips' }, weak.map((id) => h('span', { class: 'chip', lang: 'el', style: 'display:inline-flex;align-items:center' }, G.itemById[id].el)))) : null,
      h('div', { class: 'spacer' }));
    ctx.dock(primary('Home', () => { ctx.leave(); G.go(''); }));
  }

  // One Athens scenario: phrases, dialogue, say it, talk.
  G.runAthens = async function (id) {
    const sc = await G.loadAthens(id);
    const data = { phrases: sc.items, listen: sc.listen, sayIt: sc.sayIt, talk: sc.talk };
    const steps = ['phrases', 'listen', 'sayIt', 'talk'].filter((k) => data[k] && (k !== 'phrases' || data[k].length));
    const ctx = G.shell({ segments: steps.length, tr: false, onClose: () => G.go('athens') });
    ctx.day = Object.assign({ week: 12, items: sc.items || [] }, sc);
    walk(ctx, steps, data, 0, () => {}, () => {
      G.addToDeck(sc.items || []); G.state.athens[id] = true; G.saveNow();
      ctx.seg(999, 1); ctx.title('', '');
      ctx.card(h('div', { class: 'spacer' }), h('div', { class: 'bigmark' }, G.icon('check')), h('h2', { class: 'h-big center-text' }, 'Ready for it'),
        h('p', { class: 'lead muted center-text' }, G.duo(sc.canDo)), h('div', { class: 'spacer' }));
      ctx.dock(primary('Back to Athens', () => { ctx.leave(); G.go('athens'); }));
    });
  };

  // Review on its own: from the home screen, or the optional rest-day review.
  G.runReview = function (rest) {
    const ctx = G.shell({ segments: 1, tr: !!(G.index.weeks[G.currentWeek() - 1] || {}).translit, onClose: () => G.go('') });
    ctx.title(rest ? 'Rest-day review' : 'Review', rest ? 'about 10 min' : '');
    G.reviewFlow(ctx, { cap: rest ? 50 : 40, extraWeak: rest ? 20 : 0, progress: (f) => ctx.seg(0, f) }, (r) => {
      if (!r.n) { ctx.leave(); return G.go(''); }
      ctx.seg(0, 1);
      ctx.card(h('div', { class: 'spacer' }), h('div', { class: 'bigmark' }, G.icon('check')), h('h2', { class: 'h-big center-text' }, 'Review done'),
        h('p', { class: 'lead muted center-text' }, `${r.n} ${r.n === 1 ? 'card' : 'cards'}, ${r.missed} missed. ` + (r.missed ? 'The missed ones return tomorrow.' : 'Clean sweep.')), h('div', { class: 'spacer' }));
      ctx.dock(primary('Home', () => { ctx.leave(); G.go(''); }));
    });
  };

  // A test opened from the Tests page.
  G.runTest = async function (id) {
    let test;
    try { test = await G.loadTest(id); } catch (e) { G.toast('That test is not available yet.'); return G.go('tests'); }
    const ctx = G.shell({ segments: 1, tr: false, onClose: () => G.go('tests') });
    ctx.title(G.plain(test.title), test.minutes ? `about ${test.minutes} min` : '');
    G.testFlow(ctx, test, { progress: (f) => ctx.seg(0, f) }, () => { ctx.leave(); G.go('tests'); });
  };
})();
