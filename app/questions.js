// Every question and drill type. Used by Listen, Build, Read and all tests.
// G.question(ctx, q, done) renders one question; done({ score, max }) is called when the learner moves on.
(function () {
  const G = window.G, h = G.h;
  const Q = {};

  const pre = (ctx) => (ctx.context ? ctx.context() : null);
  const label = (t) => h('div', { class: 'label' }, t);
  const result = (ok) => ({ score: ok ? 1 : 0, max: 1 });
  function feedback(ok, why, shown) {
    return h('div', { class: 'fb ' + (ok ? 'ok' : shown ? 'shown' : 'bad'), role: 'status' }, G.icon(ok ? 'check' : shown ? 'speaker' : 'cross'),
      h('div', null, ok ? 'Σωστά! Correct.' : shown ? 'Here it is.' : 'Not quite.', why ? h('small', null, why) : null));
  }
  // "I don't know": always there, so a guess is never forced. It counts as not known and shows the answer.
  const dunno = (fn) => G.btn("I don't know", 'quiet', fn, { 'data-act': 'dunno' });
  // Record yourself, then play your take next to the model. Nothing is kept; the microphone closes after each take.
  function recRow() {
    if (!G.rec.supported) return null;
    let mine = null;
    const mineBtn = G.btn([G.icon('play'), 'My take'], '', () => { if (mine) { G.audio.stop(); new Audio(mine).play().catch(() => G.toast('Could not play the recording.')); } }, { disabled: true });
    const recBtn = G.btn([G.icon('record'), 'Record'], '', async () => {
      if (recBtn.classList.contains('live')) {
        mine = await G.rec.stop();
        recBtn.classList.remove('live'); recBtn.lastChild.textContent = 'Redo'; mineBtn.disabled = !mine;
        return;
      }
      try { G.audio.stop(); await G.rec.start(); recBtn.classList.add('live'); recBtn.lastChild.textContent = 'Stop'; }
      catch (e) { row.replaceWith(h('p', { class: 'note' }, 'The microphone is not available here. Say it aloud, then compare with the model.')); }
    });
    const row = h('div', { class: 'rec' }, recBtn, mineBtn);
    row.finish = async () => { if (recBtn.classList.contains('live')) { mine = await G.rec.stop(); recBtn.classList.remove('live'); recBtn.lastChild.textContent = 'Redo'; mineBtn.disabled = !mine; } };
    return row;
  }
  function next(ctx, done, r, text) {
    ctx.dock(G.btn(text || 'Continue', 'primary', () => done(r), { 'data-act': 'primary' }));
  }
  function grade(ctx, done) {
    ctx.dock(
      G.btn('Missed it', 'bad', () => done(result(false)), { 'data-act': 'again' }),
      G.btn('Got it', 'ok', () => done(result(true)), { 'data-act': 'good' }));
  }
  function show(card, node) { card.append(node); node.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  // A play button for text that is heard, not shown. In the mock exam it plays twice at most.
  function listenBtn(ctx, text, pitch) {
    let plays = 0;
    const b = G.btn([G.icon('speaker'), ctx.exam ? 'Listen' : 'Listen again'], 'slim block', async () => {
      if (ctx.exam && plays >= 2) return;
      plays++;
      if (ctx.exam && plays >= 2) { b.disabled = true; b.lastChild.textContent = 'Played twice'; }
      await G.audio.speak(text, { pitch });
    });
    if (!ctx.exam) G.audio.speak(text, { pitch }); // plays by itself; the button repeats it
    return b;
  }
  // Auto-marked answers: outside the mock exam the learner sees right or wrong at once.
  function settle(ctx, card, ok, why, done, speak, shown) {
    if (ctx.exam) return next(ctx, done, result(ok));
    show(card, feedback(ok, why, shown));
    if (speak) G.audio.speak(speak);
    if (!ctx.fast) return next(ctx, done, result(ok));
    // The starting check moves on by itself: quickly when right, a little slower when the answer is being shown.
    let gone = false;
    const go = () => { if (!gone) { gone = true; clearTimeout(t); if (G.activeShell === ctx) done(result(ok)); } };
    const t = setTimeout(go, ok ? 650 : 1500);
    ctx.dock(G.btn('Continue', 'primary', go, { 'data-act': 'primary' }));
  }

  Q.mc = function (ctx, q, done) {
    const opts = h('div', { class: 'opts' });
    const card = ctx.card(pre(ctx), label(q.audio ? 'Listen and choose' : 'Choose'), q.audio ? listenBtn(ctx, q.audio) : null, G.text(q.q, 'cue'), opts);
    q.options.forEach((o, i) => opts.append(h('button', { class: 'opt', type: 'button', 'data-opt': i, lang: G.hasGreek(o) ? 'el' : null, onclick: () => pick(i) }, o)));
    function pick(i) {
      const ok = i === q.answer, kids = [...opts.children];
      if (ctx.exam) { kids.forEach((b, k) => b.classList.toggle('sel', k === i)); return next(ctx, done, result(ok)); }
      kids.forEach((b) => (b.disabled = true));
      if (i >= 0) kids[i].classList.add(ok ? 'ok' : 'bad');
      if (!ok) kids[q.answer].classList.add('ok');
      const right = q.options[q.answer];
      settle(ctx, card, ok, q.why, done, G.hasGreek(right) ? right : null, i < 0);
    }
    ctx.dock(dunno(() => pick(-1)));
  };

  Q.tf = function (ctx, q, done) {
    const opts = h('div', { class: 'opts two' });
    const card = ctx.card(pre(ctx), label('Σωστό ή λάθος; True or false?'), q.audio ? listenBtn(ctx, q.audio) : null, G.text(q.q, 'cue'), opts);
    [[true, 'Σωστό', 'True'], [false, 'Λάθος', 'False']].forEach(([val, el, en], i) => {
      opts.append(h('button', { class: 'opt', type: 'button', 'data-opt': i, onclick: () => pick(val, i) }, h('span', { lang: 'el' }, el), h('div', { class: 'small muted' }, en)));
    });
    function pick(val, i) {
      const ok = val === q.answer, kids = [...opts.children];
      if (ctx.exam) { kids.forEach((b, k) => b.classList.toggle('sel', k === i)); return next(ctx, done, result(ok)); }
      kids.forEach((b) => (b.disabled = true));
      if (i >= 0) kids[i].classList.add(ok ? 'ok' : 'bad');
      if (!ok) kids[q.answer ? 0 : 1].classList.add('ok');
      settle(ctx, card, ok, q.why, done, null, i < 0);
    }
    ctx.dock(dunno(() => pick(null, -1)));
  };

  Q.gap = function (ctx, q, done) {
    const parts = q.el.split(/_{3,}/);
    const blank = h('span', { class: 'blank' }, '\u00a0');
    const line = h('p', { class: 'gapline', lang: 'el' }, parts[0], blank, parts.slice(1).join(' '));
    const opts = h('div', { class: 'opts two', style: 'flex-wrap:wrap' });
    const card = ctx.card(pre(ctx), label('Fill the gap'), G.text(q.q, 'lead'), line, q.en ? h('p', { class: 'muted' }, q.en) : null, opts);
    q.options.forEach((o, i) => opts.append(h('button', { class: 'opt', type: 'button', 'data-opt': i, lang: 'el', onclick: () => pick(i) }, o)));
    function pick(i) {
      const ok = i === q.answer, kids = [...opts.children];
      if (ctx.exam) { kids.forEach((b, k) => b.classList.toggle('sel', k === i)); blank.textContent = q.options[i]; return next(ctx, done, result(ok)); }
      kids.forEach((b) => (b.disabled = true));
      if (i >= 0) kids[i].classList.add(ok ? 'ok' : 'bad');
      if (!ok) kids[q.answer].classList.add('ok');
      blank.textContent = q.options[q.answer];
      settle(ctx, card, ok, q.why, done, q.el.replace(/_{3,}/, q.options[q.answer]), i < 0);
    }
    ctx.dock(dunno(() => pick(-1)));
  };

  Q.order = function (ctx, q, done) {
    const want = q.tokens.join(' ');
    let pool = G.shuffle(q.tokens.concat(q.extra || []).map((t, i) => ({ t, i })));
    if (pool.length > 1 && pool.map((p) => p.t).join(' ') === want) pool.reverse();
    const picked = [];
    const line = h('div', { class: 'answerline', lang: 'el', 'aria-label': 'Your sentence' });
    const tray = h('div', { class: 'toks', lang: 'el' });
    const check = G.btn('Check', 'primary', verify, { 'data-act': 'primary', disabled: true });
    const card = ctx.card(pre(ctx), label('Build the sentence'), h('p', { class: 'cue' }, q.en), line, tray);
    function draw() {
      line.replaceChildren(...picked.map((p) => h('button', { class: 'tok', type: 'button', onclick: () => { picked.splice(picked.indexOf(p), 1); draw(); } }, p.t)));
      tray.replaceChildren(...pool.map((p) => h('button', { class: 'tok' + (picked.includes(p) ? ' used' : ''), type: 'button', 'data-tok': p.i, disabled: picked.includes(p), onclick: () => { picked.push(p); draw(); } }, p.t)));
      check.disabled = picked.length === 0;
    }
    function verify(giveUp) {
      const ok = giveUp !== true && picked.map((p) => p.t).join(' ') === want;
      [...line.children, ...tray.children].forEach((b) => (b.disabled = true));
      line.classList.add(ok ? 'ok' : 'bad');
      if (ctx.exam) return done(result(ok));
      show(card, feedback(ok, null, giveUp === true));
      show(card, G.gr(want, { size: 'l', tr: ctx.tr }));
      G.audio.speak(want);
      next(ctx, done, result(ok));
    }
    draw();
    ctx.dock(dunno(() => verify(true)), check);
  };

  Q.match = function (ctx, q, done) {
    const grid = h('div', { class: 'match' });
    const rights = G.shuffle(q.pairs.map((p, i) => i));
    const card = ctx.card(pre(ctx), label('Match'), G.text(q.q, 'lead'), grid);
    let sel = null, mistakes = 0, left = q.pairs.length;
    const L = [], R = [];
    q.pairs.forEach((p, i) => {
      L[i] = h('button', { type: 'button', 'data-l': i, lang: G.hasGreek(p[0]) ? 'el' : null, onclick: () => { if (sel != null) L[sel].classList.remove('sel'); sel = i; L[i].classList.add('sel'); } }, p[0]);
      const j = rights[i];
      R[j] = h('button', { type: 'button', 'data-r': j, class: q.pics ? 'picbtn' : null, lang: G.hasGreek(q.pairs[j][1]) ? 'el' : null, onclick: () => tryPair(j) }, q.pics ? G.pic(q.pairs[j][1]) : q.pairs[j][1]);
    });
    q.pairs.forEach((p, i) => grid.append(L[i], R[rights[i]]));
    function tryPair(j) {
      if (sel == null) return;
      if (sel === j) {
        L[sel].className = 'ok'; R[j].classList.add('ok'); L[sel].disabled = R[j].disabled = true;
        if (G.hasGreek(q.pairs[j][0]) && !ctx.exam) G.audio.speak(q.pairs[j][0]);
        sel = null;
        if (--left === 0) { if (!ctx.exam) show(card, feedback(mistakes === 0, mistakes ? 'All matched, after ' + mistakes + (mistakes === 1 ? ' slip.' : ' slips.') : null)); next(ctx, done, result(mistakes === 0)); }
      } else {
        mistakes++;
        const b = R[j]; b.classList.add('bad'); setTimeout(() => b.classList.remove('bad'), 350);
      }
    }
    ctx.dock();
  };

  // Say the Greek for an English cue, then hear the model and mark yourself.
  Q.say = function (ctx, q, done) {
    // Pictures of the words this line practises, so the cue is seen as well as read.
    const pics = [...new Set((q.items || []).map(G.picOf).filter(Boolean))].slice(0, 3);
    const card = ctx.card(pre(ctx), label('Say it in Greek'), pics.length ? h('div', { class: 'cuepics' }, pics.map((p) => G.pic(p))) : null, h('p', { class: 'cue' }, q.en), q.note ? h('p', { class: 'note' }, q.note) : null);
    const heard = h('p', { class: 'note', hidden: true });
    const rec = recRow();
    if (rec) card.append(rec);
    card.append(heard);
    const reveal = async (gaveUp) => {
      if (rec) await rec.finish();
      show(card, h('div', { class: 'box tint' }, G.gr(q.el, { size: 'l', tr: ctx.tr })));
      G.audio.speak(q.el);
      if (gaveUp === true) return next(ctx, done, result(false));
      grade(ctx, done);
    };
    const mic = G.sr.supported && G.state.settings.speechCheck ? G.btn([G.icon('mic'), 'Check me'], 'quiet', async () => {
      mic.disabled = true; mic.lastChild.textContent = 'Listening…';
      const said = await G.sr.listen();
      mic.disabled = false; mic.lastChild.textContent = 'Check me';
      heard.hidden = false;
      if (!said) { heard.textContent = 'I could not hear that. Just compare with the model.'; if (!G.sr.supported) mic.remove(); return; }
      const m = G.sr.match(said, q.el);
      heard.replaceChildren(h('b', null, m >= 0.99 ? 'Heard it right: ' : 'Heard: '), h('span', { lang: 'el' }, said));
    }) : null;
    ctx.dock(dunno(() => reveal(true)), mic, G.btn('Show answer', 'primary', () => reveal(), { 'data-act': 'primary' }));
  };

  Q.transform = function (ctx, q, done) {
    const card = ctx.card(pre(ctx), label('Change it, aloud'), G.text(q.q, 'cue'), h('div', { class: 'box flat' }, G.gr(q.from, { size: 'l', tr: ctx.tr })));
    ctx.dock(G.btn('Show answer', 'primary', () => {
      show(card, h('div', { class: 'box tint' }, G.gr(q.el, { size: 'l', tr: ctx.tr, en: q.en, enOpen: true })));
      G.audio.speak(q.el);
      grade(ctx, done);
    }, { 'data-act': 'primary' }));
  };

  Q.readAloud = function (ctx, q, done) {
    const rec = recRow();
    const card = ctx.card(pre(ctx), label('Read it aloud'), h('p', { class: 'gapline', lang: 'el', style: 'font-size:38px' }, q.el), rec);
    const reveal = async (gaveUp) => {
      if (rec) await rec.finish();
      show(card, h('div', { class: 'box tint' }, G.gr(q.el, { tr: ctx.tr, en: q.en, enOpen: true })));
      G.audio.speak(q.el);
      if (gaveUp === true) return next(ctx, done, result(false));
      grade(ctx, done);
    };
    ctx.dock(dunno(() => reveal(true)), G.btn('Hear it', 'primary', () => reveal(), { 'data-act': 'primary' }));
  };

  // Listen and note short answers, then mark each one against the key.
  Q.notes = function (ctx, q, done) {
    const rows = q.prompts.map((p) => {
      const inp = h('input', { type: 'text', 'aria-label': G.plain(p.q), placeholder: 'Your note', autocomplete: 'off', autocapitalize: 'off' });
      return { p, inp, row: h('div', { class: 'gr' }, G.text(p.q, 'small'), inp) };
    });
    const card = ctx.card(pre(ctx), label('Listen and take notes'), G.text(q.q, 'lead'), q.audio ? listenBtn(ctx, q.audio) : null, rows.map((r) => r.row));
    ctx.dock(G.btn('Check my notes', 'primary', () => {
      const ticks = G.checks(rows.map((r) => ({ el: r.p.a, en: G.plain(r.p.q) })));
      [...ticks.children].forEach((b, i) => b.lastChild.replaceChildren(h('b', { lang: 'el' }, rows[i].p.a), h('div', { class: 'small muted' }, 'You wrote: ' + (rows[i].inp.value.trim() || 'nothing'))));
      card.replaceChildren(label('Tick the ones you had right'), ticks);
      next(ctx, () => done({ score: ticks.count(), max: rows.length }), null);
    }, { 'data-act': 'primary' }));
  };

  // points: scale the ticked share to the marks the task is worth.
  const marks = (q, got, of) => (q.points ? { score: Math.round((q.points * got) / of), max: q.points } : { score: got, max: of });

  Q.write = function (ctx, q, done) {
    const ta = h('textarea', { class: 'el', lang: 'el', placeholder: 'Γράψε εδώ…', 'aria-label': 'Your text', autocapitalize: 'sentences' });
    if (ctx.draft) { ta.value = ctx.draft.get(); ta.addEventListener('input', () => ctx.draft.set(ta.value)); }
    const card = ctx.card(pre(ctx), label('Write'), G.text(q.task, 'cue'), q.words ? h('p', { class: 'muted small' }, q.words) : null, ta);
    ctx.dock(G.btn('Compare with the model', 'primary', () => {
      ta.readOnly = true;
      const ticks = G.checks(q.checklist);
      show(card, h('div', { class: 'box tint' }, label('Model answer'), G.gr(q.model.el, { tr: ctx.tr, en: q.model.en })));
      card.append(label('Check your own text'), ticks);
      next(ctx, () => done(marks(q, ticks.count(), q.checklist.length)), null);
    }, { 'data-act': 'primary' }));
  };

  Q.speak = function (ctx, q, done) {
    const timer = q.seconds ? G.countdown([q.seconds]) : null;
    const card = ctx.card(pre(ctx), label('Speak'), G.text(q.task, 'cue'), timer);
    ctx.dock(G.btn('I have finished speaking', 'primary', () => {
      if (timer) timer.stop();
      const ticks = G.checks(q.rubric);
      if (q.model) show(card, h('div', { class: 'box tint' }, label('One way to say it'), G.gr(q.model.el, { tr: ctx.tr, en: q.model.en })));
      card.append(label('Mark yourself honestly'), ticks);
      next(ctx, () => done(marks(q, ticks.count(), q.rubric.length)), null);
    }, { 'data-act': 'primary' }));
  };

  G.question = function (ctx, q, done) {
    const fn = Q[q.type];
    if (!fn) { ctx.card(h('p', { class: 'note' }, 'This question type is not supported yet: ' + q.type)); return next(ctx, done, { score: 0, max: 0 }); }
    ctx.dock(); // clear the previous card's buttons; each type adds its own
    fn(ctx, q, (r) => { if (q.items) G.feed(q.items, r.max > 0 && r.score >= r.max); done(r); });
  };

  // Run a list of questions one after another. onProgress(fraction); onEnd({ score, max }).
  // key (optional): remembers the position, so leaving in the middle and coming back continues from there.
  G.questions = function (ctx, list, onProgress, onEnd, key) {
    const mem = G.state.resume;
    let i = key && mem[key] > 0 && mem[key] < list.length ? mem[key] : 0; const total = { score: 0, max: 0 };
    const step = () => {
      if (onProgress) onProgress(i / list.length);
      if (i >= list.length) { if (key) { delete mem[key]; G.save(); } return onEnd(total); }
      G.question(ctx, list[i], (r) => { total.score += r.score; total.max += r.max; i++; if (key) { mem[key] = i; G.save(); } step(); });
    };
    step();
  };
})();
