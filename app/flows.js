// Two flows used in several places: spaced review, and tests (diagnostic, mini-tests, checkpoints, mock exam).
(function () {
  const G = window.G, h = G.h;
  const label = (t) => h('div', { class: 'label' }, t);
  const SKILL = { listening: 'Listening', speaking: 'Speaking', reading: 'Reading', writing: 'Writing', letters: 'Letters' };

  // ---------- review ----------
  // o: { cap, progress(frac), extraWeak }  onEnd({ n, missed })
  G.reviewFlow = function (ctx, o, onEnd) {
    const today = G.today(), deck = G.state.srs;
    let ids = G.srs.due(deck, today, o.cap || 40).filter((id) => G.itemById[id]);
    if (o.extraWeak && ids.length < o.extraWeak) {
      for (const id of G.srs.weak(deck, o.extraWeak)) if (!ids.includes(id) && G.itemById[id] && ids.length < o.extraWeak) ids.push(id);
    }
    const prog = o.progress || (() => {});
    if (!ids.length) {
      ctx.card(h('div', { class: 'spacer' }), h('div', { class: 'bigmark' }, G.icon('check')),
        h('h2', { class: 'h-big center-text' }, 'Nothing to review'),
        h('p', { class: 'lead muted center-text' }, Object.keys(deck).length ? 'Every card is resting until its next day.' : 'Cards appear here the day after you learn them.'),
        h('div', { class: 'spacer' }));
      prog(1);
      return ctx.dock(G.btn('Continue', 'primary', () => onEnd({ n: 0, missed: 0 }), { 'data-act': 'primary' }));
    }
    const queue = ids.map((id) => ({ id, first: true }));
    const total = ids.length; let cleared = 0, missed = 0;
    ctx.card(h('div', { class: 'spacer' }), h('h2', { class: 'h-big' }, total + (total === 1 ? ' card to review' : ' cards to review')),
      h('p', { class: 'lead muted' }, 'Sound first. Answer aloud, then check yourself. A card you miss comes back before you finish.'), h('div', { class: 'spacer' }));
    ctx.dock(G.btn('Start', 'primary', step, { 'data-act': 'primary' }));
    prog(0);

    function step() {
      prog(cleared / total);
      const e = queue.shift();
      if (!e) return onEnd({ n: total, missed });
      const it = G.itemById[e.id], c = deck[e.id];
      const say = it.say || it.el;
      const answer = (g) => {
        if (e.first) { G.srs.grade(c, g, today, { passive: it.passive }); G.save(); if (g === 0) missed++; }
        if (g === 0) queue.splice(Math.min(queue.length, 3), 0, { id: e.id, first: false }); else cleared++;
        step();
      };
      const gradeDock = (easy) => ctx.dock(
        G.btn('Missed it', 'bad', () => answer(0), { 'data-act': 'again' }),
        G.btn('Got it', 'ok', () => answer(1), { 'data-act': 'good' }),
        easy ? G.btn('Easy', 'quiet', () => answer(2)) : null);
      const lvl = it.passive ? 0 : c.l;
      // Three other pictures he has met, each different from this one, for a hear-it-and-tap-the-picture card.
      const others = () => {
        const seenPic = new Set([it.pic]), out = [];
        // Words from the same day first (the hardest to tell apart, so the most useful), then the same week, then the rest of the deck.
        const pool = G.items.filter((x) => x.pic && (deck[x.id] || x.day === it.day));
        const near = (x) => (x.day === it.day ? 0 : x.day.slice(0, 3) === it.day.slice(0, 3) ? 1 : 2);
        for (const x of G.shuffle(pool).sort((a, b) => near(a) - near(b))) { if (!seenPic.has(x.pic)) { seenPic.add(x.pic); out.push(x); } if (out.length === 3) break; }
        return out;
      };
      const wrong = lvl === 0 && it.pic ? others() : [];
      if (lvl === 0 && wrong.length === 3) {
        const tiles = G.shuffle([it].concat(wrong));
        const grid = h('div', { class: 'picgrid' });
        const again = h('button', { class: 'say', type: 'button', style: 'width:72px;height:72px;align-self:center', 'aria-label': 'Play again', onclick: () => G.audio.speak(say) }, G.icon('speaker'));
        const card = ctx.card(label('Recognise · hear it, tap the picture'), again, grid);
        const settle = (ok, chosen) => {
          [...grid.children].forEach((b, k) => { b.disabled = true; if (tiles[k] === it) b.classList.add('ok'); else if (b === chosen) b.classList.add('bad'); });
          card.append(h('div', { class: 'box' }, G.gr(it.el, { size: 'l', tr: ctx.tr, say }), h('p', { class: 'lead' }, it.en)));
          ctx.dock(G.btn('Continue', 'primary', () => answer(ok ? 1 : 0), { 'data-act': 'primary', 'data-ok': String(ok) }));
        };
        tiles.forEach((x, k) => grid.append(h('button', { class: 'pictile choice', type: 'button', 'data-opt': k, 'data-pic': x === it ? 'right' : 'wrong', onclick: (e) => settle(x === it, e.currentTarget) }, G.pic(x.pic))));
        G.audio.speak(say);
        ctx.dock(G.btn("I don't know", 'quiet', () => settle(false, null), { 'data-act': 'dunno' }));
      } else if (lvl === 0) {
        const big = h('button', { class: 'say', type: 'button', style: 'width:112px;height:112px', 'aria-label': 'Play again', onclick: () => G.audio.speak(say) }, G.icon('speaker'));
        big.firstChild.style.cssText = 'width:48px;height:48px';
        const card = ctx.card(label('Recognise · what does it mean?'), h('div', { class: 'spacer' }), h('div', { class: 'stagebig' }, big, h('p', { class: 'muted' }, 'Say the meaning aloud.')), h('div', { class: 'spacer' }));
        G.audio.speak(say);
        ctx.dock(G.btn('Show answer', 'primary', () => {
          card.replaceChildren(label('Recognise'), h('div', { class: 'spacer' }), h('div', { class: 'box' }, G.gr(it.el, { size: 'xl', tr: ctx.tr, say }), h('p', { class: 'lead' }, it.en)), h('div', { class: 'spacer' }));
          gradeDock(true);
        }, { 'data-act': 'primary' }));
      } else if (lvl === 1) {
        const card = ctx.card(label('Recall · say it in Greek'), h('div', { class: 'spacer' }), it.pic ? h('div', { class: 'cuepics' }, G.pic(it.pic)) : null, h('p', { class: 'h-big' }, it.en), h('div', { class: 'spacer' }));
        ctx.dock(G.btn('Show answer', 'primary', () => {
          card.replaceChildren(label('Recall'), h('div', { class: 'spacer' }), h('p', { class: 'lead muted' }, it.en), h('div', { class: 'box' }, G.gr(it.el, { size: 'xl', tr: ctx.tr, say })), h('div', { class: 'spacer' }));
          G.audio.speak(say);
          gradeDock(true);
        }, { 'data-act': 'primary' }));
      } else {
        ctx.card(label('Use · make your own sentence'), h('div', { class: 'spacer' }),
          h('div', { class: 'box' }, G.gr(it.el, { size: 'xl', tr: ctx.tr, say }), h('p', { class: 'lead' }, it.en)),
          h('p', { class: 'lead muted' }, 'Say a full sentence of your own with it, aloud, to someone you can picture.'), h('div', { class: 'spacer' }));
        ctx.dock(
          G.btn('Could not', 'bad', () => answer(0), { 'data-act': 'again' }),
          G.btn('Said one', 'ok', () => answer(1), { 'data-act': 'good' }));
      }
    }
  };

  // ---------- tests ----------
  // test: { id, kind, title, intro, minutes, passPercent, sections }  o: { progress(frac), only: [skills] }  onEnd(result)
  // With `only`, just those sections run and their scores are merged into the result saved for the same test.
  G.testFlow = function (ctx, test, o, onEnd) {
    const prog = (o && o.progress) || (() => {});
    const wasExam = ctx.exam, wasContext = ctx.context, wasFast = ctx.fast;
    const diag = test.kind === 'diagnostic';
    ctx.exam = test.kind === 'mock';
    let skills = {}, known = new Set();
    const only = o && o.only && o.only.length ? o.only : null;
    const allSkills = [...new Set(test.sections.map((s) => s.skill))];
    if (only) test = Object.assign({}, test, { sections: test.sections.filter((s) => only.includes(s.skill)) });
    const count = test.sections.reduce((n, s) => n + s.questions.length, 0);
    let seen = 0, si = 0, qi0 = 0;
    // Where he stopped last time, saved after every question.
    const key = 't:' + test.id + (only ? ':' + only.join('+') : '');
    const mem = G.state.resume, saved = mem[key];
    const remember = (qi) => { mem[key] = { si, qi, seen, skills, known: [...known] }; G.save(); };
    const restore = () => { si = saved.si; qi0 = saved.qi; seen = saved.seen; skills = saved.skills || {}; known = new Set(saved.known || []); section(); };
    const canResume = saved && saved.si < test.sections.length && (saved.si > 0 || saved.qi > 0);

    ctx.card(h('div', { class: 'spacer' }), label(test.kind === 'mock' ? 'Mock exam' : test.kind === 'diagnostic' ? 'Where you are now' : 'Test'),
      h('h2', { class: 'h-big' }, G.duo(test.title)), G.text(test.intro, 'lead muted'),
      test.minutes && !only ? h('p', { class: 'note' }, 'About ' + test.minutes + ' minutes. ' + (test.kind === 'mock' ? 'Recordings play twice at most and answers are marked only at the end, as in the real exam.' : diag ? 'Less if a part ends early, which it does once you are past what you know. This is not the level of the course: open "Where this takes you" on the home screen to hear week 12.' : 'No help, no looking back.')) : null,
      canResume ? h('p', { class: 'note' }, `You stopped at question ${saved.seen + 1} of ${count}. Your answers so far are saved.`) : null,
      h('div', { class: 'spacer' }));
    if (canResume) ctx.dock(G.btn('Start again', 'quiet', () => { delete mem[key]; G.save(); section(); }, { 'data-act': 'restart' }), G.btn('Continue', 'primary', restore, { 'data-act': 'primary' }));
    else ctx.dock(G.btn('Begin', 'primary', section, { 'data-act': 'primary' }));
    prog(canResume ? saved.seen / count : 0);

    function context(sec, plays) {
      return () => {
        const out = [];
        if (sec.audio && sec.audio.length) {
          const b = G.btn([G.icon('speaker'), ctx.exam ? `Play the recording (${2 - plays.n} left)` : 'Play the recording'], 'slim block', async () => {
            if (ctx.exam && plays.n >= 2) return;
            plays.n++;
            if (ctx.exam) { b.lastChild.textContent = `Play the recording (${2 - plays.n} left)`; if (plays.n >= 2) b.disabled = true; }
            await G.audio.playLines(sec.audio, sec.speakers);
          }, ctx.exam && plays.n >= 2 ? { disabled: true } : null);
          out.push(b);
        }
        if (sec.text && sec.text.length) out.push(h('div', { class: 'box flat', lang: 'el' }, sec.text.map((t) => h('p', { class: 'lead' }, t.el))));
        return out;
      };
    }
    function section() {
      const sec = test.sections[si];
      if (!sec) return finish();
      ctx.card(h('div', { class: 'spacer' }), label(`Part ${si + 1} of ${test.sections.length} · ${SKILL[sec.skill] || sec.skill}`),
        h('h2', { class: 'h-big' }, G.duo(sec.title)), G.text(sec.intro, 'lead muted'), h('div', { class: 'spacer' }));
      const from = qi0; qi0 = 0;
      ctx.dock(G.btn(from ? 'Continue this part' : 'Start this part', 'primary', () => {
        ctx.context = context(sec, { n: 0 });
        ctx.fast = diag;
        const tally = (skills[sec.skill] = skills[sec.skill] || [0, 0]);
        let qi = from, misses = 0;
        const endPart = () => { ctx.context = null; ctx.fast = wasFast; G.audio.stop(); si++; remember(0); section(); };
        const one = () => {
          prog(seen / count);
          const q = sec.questions[qi];
          if (!q) return endPart();
          // The starting check stops a part after six misses in a row: the rest would only be guessing.
          if (diag && misses >= 6 && sec.questions.length - qi > 1) {
            const left = sec.questions.length - qi;
            for (let k = qi; k < sec.questions.length; k++) tally[1] += 1;
            seen += left; prog(seen / count);
            ctx.fast = wasFast;
            ctx.card(h('div', { class: 'spacer' }), label('Enough for this part'), h('h2', { class: 'h-big' }, 'That is all this part needs.'),
              h('p', { class: 'lead muted' }, 'The rest of it is taught from the start in week 1, so there is nothing to gain from guessing.'), h('div', { class: 'spacer' }));
            return ctx.dock(G.btn('Next part', 'primary', endPart, { 'data-act': 'primary' }));
          }
          G.question(ctx, q, (r) => {
            tally[0] += r.score; tally[1] += r.max;
            const right = r.max > 0 && r.score >= r.max;
            misses = right ? 0 : misses + 1;
            if (diag && q.items && right) q.items.forEach((id) => known.add(id));
            qi++; seen++; remember(qi); one();
          });
        };
        one();
      }, { 'data-act': 'primary' }));
    }
    function finish() {
      ctx.exam = wasExam; ctx.context = wasContext; ctx.fast = wasFast;
      delete mem[key];
      prog(1);
      const prev = G.state.tests[test.id];
      const all = only ? Object.assign({}, prev && prev.skills, skills) : skills;
      const complete = allSkills.every((k) => all[k]);
      let s = 0, m = 0, lowest = 100;
      for (const k in all) { s += all[k][0]; m += all[k][1]; if (all[k][1]) lowest = Math.min(lowest, (100 * all[k][0]) / all[k][1]); }
      const pct = m ? Math.round((100 * s) / m) : 0;
      const pass = test.kind === 'diagnostic' || !complete ? null : test.kind === 'mock' ? lowest >= 60 : pct >= (test.passPercent || 60);
      if (test.kind === 'diagnostic') G.markKnown([...known]);
      const res = { skills: all, pct, pass, complete, n: ((prev && prev.n) || 0) + (only && prev && !prev.complete ? 0 : 1), known: known.size };
      G.state.tests[test.id] = res; G.saveNow();

      const bars = h('div', { class: 'bars' });
      for (const k in all) {
        const [a, b] = all[k], p = b ? (100 * a) / b : 0;
        bars.append(h('div', { class: 'barrow' + (test.kind !== 'diagnostic' && p < 60 ? ' low' : '') }, h('span', null, SKILL[k] || k),
          h('div', { class: 'track' }, h('i', { style: `width:${Math.round(p)}%` })),
          h('span', null, test.kind === 'mock' ? `${Math.round((25 * a) / (b || 1))} / 25` : `${a} / ${b}`)));
      }
      const nodes = [label('Result')];
      if (test.kind === 'diagnostic') {
        nodes.push(h('h2', { class: 'h-big' }, known.size ? `You already know ${known.size} of the basics.` : 'A clean start.'),
          h('p', { class: 'lead muted' }, known.size ? 'Those skip the beginner cards and come back less often.' : 'Everything will be taught from the first sound. That is exactly what the course expects.'));
        const lt = skills.letters;
        if (lt && lt[1]) {
          const strong = lt[0] / lt[1] >= 0.8;
          G.state.settings.lettersShort = strong; G.save();
          nodes.push(h('p', { class: 'note' }, strong
            ? h('span', null, h('b', null, 'Letters: '), 'you read most of them already, so the daily letters drill is set to the short version. You can change this in Settings.')
            : h('span', null, h('b', null, 'Letters: '), 'the daily letters drill stays at full length for the first two weeks.')));
        }
      } else if (!complete) {
        nodes.push(h('h2', { class: 'h-big' }, 'This part is done.'), h('p', { class: 'lead muted' }, 'The remaining papers come next. The verdict is given when all of them are in.'));
      } else {
        nodes.push(h('h2', { class: 'h-big' }, pass ? 'Passed.' : 'Not yet.'),
          h('p', { class: 'lead muted' }, test.kind === 'mock'
            ? (pass ? 'At least 60% in every skill, which is the bar this course sets for A2.' : 'The exam needs every skill to pass. The red bars are under 60%.')
            : `${pct}% overall. ` + (pass ? 'Carry on.' : 'Give the weak parts another day before moving on.')));
      }
      nodes.push(h('div', { class: 'box flat' }, bars));
      const audioSecs = test.sections.filter((x) => x.audio && x.audio.length);
      if (audioSecs.length) nodes.push(h('details', null, h('summary', null, 'What the recordings said'),
        audioSecs.map((x) => h('div', { class: 'lines' }, x.audio.map((l) => h('div', { class: 'ln' + (l.s === 'B' ? ' b' : '') }, h('span', { class: 'sp' }, l.s), G.gr(l.el, { size: 's', en: l.en, pitch: x.speakers && x.speakers[l.s] && x.speakers[l.s].voice })))))));
      ctx.card(nodes);
      ctx.dock(G.btn('Continue', 'primary', () => onEnd(res), { 'data-act': 'primary' }));
    }
  };
})();
