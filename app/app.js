// Screens (home, day, course map, tests, Athens, settings), routing and start-up.
(function () {
  const G = window.G, h = G.h;
  const label = (t) => h('div', { class: 'label' }, t);
  const root = () => document.getElementById('app');
  const row = (o) => h('button', { class: 'row ' + (o.cls || ''), type: 'button', disabled: o.off, onclick: o.go },
    o.dot != null ? h('span', { class: 'dot' }, o.dot) : o.icon ? h('span', { class: 'dot' }, G.icon(o.icon)) : null,
    h('span', { class: 'grow' }, h('b', o.el ? { lang: 'el' } : null, o.title), o.meta ? h('span', { class: 'meta' }, o.meta) : null),
    o.off ? null : h('span', { class: 'chev' }, G.icon('chev')));

  G.go = function (path) {
    const want = '#/' + path;
    if (location.hash === want || (!path && !location.hash)) render(); else location.hash = want;
  };

  function loading() { root().replaceChildren(h('div', { class: 'loading' }, h('div', null, h('div', { class: 'spin' })))); }

  // The card for one day with its two sessions.
  // big: the day's own page, where the illustration leads; on Home it sits small beside the title.
  function dayHero(meta, day, big) {
    const art = day ? G.art(day.art) : null;
    const st = G.dayState(meta.id);
    const sess = (s, name) => {
      const mine = st[s], mins = day ? G.sessionMinutes(day, s) : 45;
      const state = mine.done ? 'Again' : mine.i > 0 ? 'Continue' : 'Start';
      return h('button', { class: 'sess-row' + (mine.done ? ' done' : ''), type: 'button', 'data-sess': s, onclick: () => G.go(`day/${meta.id}/${s}`) },
        h('span', { class: 'badge' }, mine.done ? G.icon('check') : s),
        h('span', { class: 'grow' }, h('b', null, 'Session ' + s), h('span', { class: 'meta' }, `${name} · ${mins} min`)),
        h('span', { class: 'go' }, state));
    };
    return h('section', { class: 'hero' + (art && big ? ' big' : '') },
      h('div', { class: 'hero-head' }, art,
        h('div', { class: 'grow' },
          h('div', { class: 'label' }, `Week ${meta.week} · Day ${parseInt(meta.id.slice(4), 10)}` + (meta.kind === 'review' ? ' · Review day' : '')),
          h('h2', { class: 'hero-title' }, G.duo(day ? day.title : meta.title)))),
      day ? h('p', { class: 'hero-sub' }, G.duo(day.canDo)) : null,
      meta.ready
        ? h('div', { class: 'sess' }, !day || G.sessionSteps(day, 'A').length ? sess('A', 'Listen and learn') : null, !day || G.sessionSteps(day, 'B').length ? sess('B', 'Speak and use') : null)
        : h('p', { class: 'hero-sub' }, 'This day is still being written.'));
  }

  function banners() {
    const out = [];
    if (G.updateReady) out.push(h('div', { class: 'banner' }, h('span', { class: 'grow' }, 'A new version of the course is ready.'), h('button', { type: 'button', onclick: G.applyUpdate }, 'Update')));
    if (!G.state.settings.soundOk && G.audio.supported) out.push(h('div', { class: 'banner' }, h('span', { class: 'grow' }, 'Before you start: check that you can hear the Greek voice.'), h('button', { type: 'button', onclick: () => G.go('settings') }, 'Sound check')));
    if (G.saveFailed) out.push(h('div', { class: 'banner' }, h('span', { class: 'grow' }, 'This phone is not saving your progress. Make a backup now.'), h('button', { type: 'button', onclick: () => G.go('settings') }, 'Backup')));
    else if (G.state.daysDone - G.state.exportAt >= 7) out.push(h('div', { class: 'banner' }, h('span', { class: 'grow' }, 'Seven study days since your last backup. Phones sometimes clear saved data.'), h('button', { type: 'button', onclick: () => G.go('settings') }, 'Back up')));
    return out;
  }

  async function home() {
    const cur = G.currentDay();
    if (!cur) return athens(true);
    let day = null;
    if (cur.ready) { try { day = await G.loadDay(cur.id); } catch (e) { day = null; } }
    const deck = G.state.srs, due = G.srs.dueCount(deck, G.today());
    const idx = G.dayList.findIndex((d) => d.id === cur.id), prev = G.dayList[idx - 1];
    const st = G.dayState(cur.id);
    const fresh = !st.A.done && !st.B.done && !st.A.i && !st.B.i;
    const rest = prev && prev.id.endsWith('d6') && G.dayDone(prev.id) && fresh;
    const p = h('div', { class: 'page' },
      h('div', { class: 'top' }, h('div', { class: 'wordmark', lang: 'el' }, 'Ελληνικά', h('small', { lang: 'en' }, `${G.state.daysDone} of ${G.dayList.length} days done`)),
        h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Settings', onclick: () => G.go('settings') }, G.icon('gear'))),
      banners(),
      rest ? h('section', { class: 'panel tint' }, h('h3', null, `Week ${prev.week} is done. Rest day.`), h('p', { class: 'small muted' }, 'Nothing is required today. If you want to keep the words warm, ten minutes is enough.'),
        G.btn('Optional 10-minute review', 'slim', () => G.go('rest'))) : null,
      dayHero(cur, day),
      h('div', { class: 'tiles' },
        h('div', { class: 'tile' }, h('b', null, G.currentRun()), h('span', null, 'days in a row')),
        h('div', { class: 'tile' }, h('b', null, Math.round(G.state.ms / 60000)), h('span', null, 'minutes studied')),
        h('div', { class: 'tile' }, h('b', null, Object.keys(deck).length), h('span', null, 'items learning'))),
      due ? h('section', { class: 'panel' }, h('h3', null, `${due} ${due === 1 ? 'card is' : 'cards are'} due`), h('p', { class: 'small muted' }, 'Session A starts with them. You can also clear them now.'),
        G.btn([G.icon('cards'), 'Review now'], 'slim', () => G.go('review'))) : null,
      h('nav', { class: 'list', 'aria-label': 'More' },
        row({ icon: 'flag', title: 'Where this takes you', meta: 'Hear the conversation you will hold in week 12', go: () => G.go('goal') }),
        row({ icon: 'map', title: 'Course map', meta: '12 weeks, 72 days', go: () => G.go('map') }),
        row({ icon: 'test', title: 'Tests', meta: 'Starting check, checkpoints, mock exam', go: () => G.go('tests') }),
        row({ icon: 'pin', title: 'Athens mode', meta: 'Real-life scenarios in Greece', go: () => G.go('athens') })));
    root().replaceChildren(p);
    window.scrollTo(0, 0);
  }

  // Where the course ends: the week 12 conversation to listen to now, and what he can do after weeks 4, 8 and 12.
  async function goal() {
    let call = null; const stops = [];
    try {
      call = (await G.loadDay('w12d4')).sessionA.listen;
      for (const [id, when] of [['w04d6', 'After week 4'], ['w08d6', 'After week 8'], ['w12d6', 'After week 12']]) stops.push([when, (await G.loadDay(id)).canDo]);
    } catch (e) { call = null; }
    const words = G.items.filter((it) => /^w\d\dd\d$/.test(it.day)).length;
    const lines = call ? h('div', { class: 'lines' }, call.lines.map((l) => h('div', { class: 'ln' + (l.s === 'B' ? ' b' : '') },
      h('span', { class: 'sp', lang: 'el' }, call.speakers[l.s].name.split(' ').pop()[0]),
      G.gr(l.el, { en: l.en, pitch: call.speakers[l.s].voice })))) : null;
    const playBtn = call ? G.btn([G.icon('play'), 'Play the conversation'], 'primary slim', () => G.audio.playLines(call.lines, call.speakers), { 'data-act': 'goal-play' }) : null;
    G.page('Where this takes you', '',
      h('section', { class: 'hero' },
        h('div', { class: 'label' }, 'The finish line · week 12'),
        h('h2', { class: 'hero-title' }, 'A 15-minute family call in Greek, with no script.'),
        h('p', { class: 'hero-sub' }, 'Beside it, a full mock exam at level A2: simple, real conversation about everyday, familiar things.')),
      h('div', { class: 'tiles' },
        h('div', { class: 'tile' }, h('b', null, words), h('span', null, 'words and phrases')),
        h('div', { class: 'tile' }, h('b', null, '72'), h('span', null, 'days, 90 min each')),
        h('div', { class: 'tile' }, h('b', null, '20'), h('span', null, 'real-life scenarios'))),
      call ? h('section', { class: 'panel' }, h('h3', null, 'Listen to week 12 now'),
        h('p', { class: 'small muted' }, 'This is a lesson conversation from week 12. Today it will sound fast and you may catch a few words. By then you follow it without the text, and you hold your half of it.'),
        playBtn, h('details', null, h('summary', null, 'Read it line by line'), h('div', { class: 'box flat' }, lines))) : null,
      stops.length ? h('section', { class: 'panel' }, h('h3', null, 'What you can do, and when'),
        stops.map(([when, can]) => h('div', { class: 'stop' }, h('div', { class: 'label' }, when), h('p', null, G.duo(can))))) : null,
      h('section', { class: 'panel tint' }, h('h3', null, 'What it will not do'),
        h('p', { class: 'small' }, 'Twelve weeks do not make anyone fluent. You will speak simply and a little slowly about family, food, work, plans, the past and travel, and people will need to speak clearly to you. Fast group talk and television come later. The quickest way past this level is the family call each day asks of you.')),
      h('nav', { class: 'list', 'aria-label': 'More' }, row({ icon: 'map', title: 'Look inside any week', meta: 'Every day is open to browse', go: () => G.go('map') })));
  }

  async function dayPage(id) {
    const meta = G.dayList.find((d) => d.id === id);
    if (!meta) return G.go('map');
    let day = null;
    if (meta.ready) { try { day = await G.loadDay(id); } catch (e) { day = null; } }
    G.page(`Week ${meta.week}, Day ${parseInt(id.slice(4), 10)}`, 'map', dayHero(meta, day, true),
      day && day.items.length ? h('section', { class: 'panel' }, label(`New today · ${day.items.length}`), h('div', { class: 'chips' }, day.items.map((it) => h('button', { class: 'chip', type: 'button', lang: 'el', title: it.en, onclick: () => { G.audio.speak(it.say || it.el); G.toast(it.en); } }, G.pic(G.picOf(it.id), 'in'), it.el)))) : null);
  }

  function map() {
    const cur = G.currentDay();
    G.page('Course map', '', G.index.weeks.map((w) => [
      h('div', { class: 'weekhead' }, h('b', null, 'Week ' + w.week), h('span', { class: 'muted', lang: 'el' }, w.title), h('span', { class: 'muted small' }, w.en ? '· ' + w.en : '')),
      h('div', { class: 'list' }, w.days.map((d, i) => row({
        dot: G.dayDone(d.id) ? G.icon('check') : i + 1,
        cls: (G.dayDone(d.id) ? 'done ' : '') + (cur && cur.id === d.id ? 'now ' : '') + (d.ready ? '' : 'off'),
        title: G.plain(d.title), meta: d.ready ? (d.kind === 'review' ? 'Review and mini-test' : null) : 'Not written yet', off: !d.ready,
        go: () => G.go('day/' + d.id),
      }))),
    ]));
  }

  const WHEN = { diagnostic: 'Day 1', 'checkpoint-1': 'After week 4', 'checkpoint-2': 'After week 8', 'mock-a2': 'Week 12' };
  function tests() {
    const list = G.index.tests;
    G.page('Tests', '',
      h('p', { class: 'muted' }, 'Each one appears inside the course at the right moment. You can also take any of them here.'),
      list.length ? h('div', { class: 'list' }, list.map((t) => {
        const r = G.state.tests[t.id];
        const score = r ? (t.kind === 'diagnostic' ? `Done · ${r.known || 0} basics known` : `${r.pass ? 'Passed' : 'Not yet'} · ${r.pct}%`) : null;
        return row({ icon: 'test', cls: r && (r.pass || t.kind === 'diagnostic') ? 'done' : '', title: G.plain(t.title), meta: [WHEN[t.id], t.minutes ? `about ${t.minutes} min` : null, score].filter(Boolean).join(' · '), go: () => G.go('test/' + t.id) });
      })) : h('p', { class: 'note' }, 'No tests are available yet.'));
  }

  function athens(isHome) {
    const list = G.index.athens, groups = {};
    list.forEach((a) => (groups[a.group || 'Scenarios'] = groups[a.group || 'Scenarios'] || []).push(a));
    const done = list.filter((a) => G.state.athens[a.id]).length;
    const due = G.srs.dueCount(G.state.srs, G.today());
    const body = [
      isHome ? banners() : null,
      h('section', { class: 'hero' }, label(isHome ? 'The 12 weeks are done' : 'For after week 12'), h('h2', { class: 'hero-title' }, 'Athens mode'),
        h('p', { class: 'hero-sub' }, 'Keep everything alive with a short daily review, and rehearse real situations before you need them.'),
        h('div', { class: 'sess' }, h('button', { class: 'sess-row', type: 'button', onclick: () => G.go('review') },
          h('span', { class: 'badge' }, G.icon('cards')), h('span', { class: 'grow' }, h('b', null, 'Daily review'), h('span', { class: 'meta' }, due ? `${due} cards due` : 'Nothing due right now')), h('span', { class: 'go' }, 'Start')))),
      list.length ? null : h('p', { class: 'note' }, 'The scenarios are still being written.'),
      Object.keys(groups).map((g) => [h('div', { class: 'weekhead' }, h('b', null, g)),
        h('div', { class: 'list' }, groups[g].map((a) => row({ dot: G.state.athens[a.id] ? G.icon('check') : '', cls: G.state.athens[a.id] ? 'done' : '', title: G.plain(a.title), go: () => G.go('athens/' + a.id) })))]),
      list.length ? h('p', { class: 'muted small center-text' }, `${done} of ${list.length} scenarios rehearsed`) : null,
      isHome ? h('nav', { class: 'list' }, row({ icon: 'map', title: 'Course map', go: () => G.go('map') }), row({ icon: 'test', title: 'Tests', go: () => G.go('tests') })) : null,
    ];
    if (isHome) {
      root().replaceChildren(h('div', { class: 'page' }, h('div', { class: 'top' }, h('div', { class: 'wordmark', lang: 'el' }, 'Ελληνικά'),
        h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Settings', onclick: () => G.go('settings') }, G.icon('gear'))), body));
      window.scrollTo(0, 0);
    } else G.page('Athens mode', '', body);
  }

  function settings() {
    const s = G.state.settings;
    const seg = (opts, cur, set) => {
      const box = h('div', { class: 'seg-ctl' });
      for (const [val, text] of opts) box.append(h('button', { type: 'button', 'aria-pressed': String(val === cur), onclick: (e) => {
        set(val); G.saveNow(); [...box.children].forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      } }, text));
      return box;
    };
    const A = G.audio;
    A.refresh();
    // Sound check: play a line, ask if it was heard, and if not show what to try and what the phone reports.
    const soundCheck = () => {
      const facts = h('textarea', { class: 'report', readonly: true, rows: 9, 'aria-label': 'What this phone reports' });
      const help = h('div', { hidden: true },
        h('p', { class: 'note' }, 'Try these in order, pressing Play after each:'),
        h('ol', { class: 'small' },
          h('li', null, 'Take the phone off silent and turn the volume up.'),
          h('li', null, 'Close other apps that are playing sound, then reload this page.'),
          h('li', null, 'Open this same address in Safari and press Play there.')),
        h('p', { class: 'note' }, 'Still silent? Press the two buttons below, then copy the report and send it to Claude.'),
        h('div', { class: 'btnrow' },
          G.btn('Play in English', 'slim', () => { A.speakPlain('Hello. This is a sound test.'); setTimeout(() => (facts.value = A.diag()), 2500); }),
          G.btn([G.icon('copy'), 'Copy the report'], 'slim', () => { facts.value = A.diag(); G.copy(facts.value); G.toast('Report copied'); })),
        facts);
      const asked = h('div', { hidden: true },
        h('p', { class: 'note' }, 'Did you hear a voice say it in Greek?'),
        h('div', { class: 'btnrow' },
          G.btn('Yes', 'slim', () => { s.soundOk = true; G.saveNow(); G.toast('Sound works'); settings(); }),
          G.btn('No', 'slim', () => { s.soundOk = false; G.saveNow(); help.hidden = false; facts.value = A.diag(); })));
      return h('div', { id: 'soundcheck' },
        h('p', { class: 'note' }, s.soundOk ? 'Sound check passed on this phone.' : 'Check the sound once before you start.'),
        G.btn([G.icon('speaker'), 'Play «Γεια σου! Τι κάνεις;»'], 'slim', () => { A.speak('Γεια σου! Τι κάνεις;'); asked.hidden = false; }),
        asked, help);
    };
    // Microphone check: record three seconds, play them back, and if that fails show what the phone reports.
    const micCheck = () => {
      const R = G.rec;
      if (!R.supported) return h('p', { class: 'note' }, 'This browser cannot record here. Nothing is lost: say every line aloud and compare it with the model by ear. Recording yourself is an extra.');
      const facts = h('textarea', { class: 'report', readonly: true, rows: 5, 'aria-label': 'What this phone reports about the microphone' });
      const report = () => ['recording supported: ' + R.supported, 'last error: ' + (R.last || 'none'), 'standalone: ' + (!!navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches)), navigator.userAgent].join('\n');
      const help = h('div', { hidden: true },
        h('p', { class: 'note' }, 'If the phone asked to use the microphone and you tapped "Don\'t Allow", reload this page, press the button again and allow it. If it still fails, copy the report and send it to Claude.'),
        G.btn([G.icon('copy'), 'Copy the report'], 'slim', () => { facts.value = report(); G.copy(facts.value); G.toast('Report copied'); }), facts);
      const asked = h('div', { hidden: true },
        h('p', { class: 'note' }, 'Did you hear your own voice played back?'),
        h('div', { class: 'btnrow' },
          G.btn('Yes', 'slim', () => { s.micOk = true; G.saveNow(); G.toast('Microphone works'); settings(); }),
          G.btn('No', 'slim', () => { s.micOk = false; G.saveNow(); help.hidden = false; facts.value = report(); })));
      const go = G.btn([G.icon('record'), 'Record 3 seconds'], 'slim', async () => {
        go.disabled = true;
        try {
          A.stop(); await R.start(); go.lastChild.textContent = 'Recording… say «Γεια σου!»';
          await new Promise((r) => setTimeout(r, 3000));
          const url = await R.stop(); go.lastChild.textContent = 'Record 3 seconds';
          if (url) await new Audio(url).play();
        } catch (e) { R.last = R.last || (e && (e.name || e.message)) || 'error'; help.hidden = false; facts.value = report(); go.lastChild.textContent = 'Record 3 seconds'; }
        go.disabled = false; asked.hidden = false;
      }, { 'data-act': 'mic-check' });
      return h('div', { id: 'miccheck' },
        h('p', { class: 'note' }, s.micOk ? 'Microphone check passed on this phone.' : 'In speaking steps you can record yourself and play it back next to the model. Check once that it works here.'),
        go, asked, help);
    };
    const mic = h('section', { class: 'panel' }, h('h3', null, 'Your voice'), micCheck(),
      G.sr.supported ? [label('Speech check (experimental)'), seg([[false, 'Off'], [true, 'On']], !!s.speechCheck, (v) => (s.speechCheck = v)),
        h('p', { class: 'small muted' }, 'The phone tries to write down what you said. On iPhones it is often slow or wrong, so it is off unless you switch it on.')] : null);
    const voiceSel = h('select', { 'aria-label': 'Greek voice', onchange: (e) => { s.voice = e.target.value; G.saveNow(); A.refresh(); } },
      A.voices.map((v) => h('option', { value: v.voiceURI, selected: A.voice && v.voiceURI === A.voice.voiceURI }, `${v.name} (${v.lang})`)));
    const voice = h('section', { class: 'panel' }, h('h3', null, 'Greek voice'),
      !A.supported ? h('p', { class: 'note' }, 'This browser cannot speak aloud, so there is no audio. Open the course in Safari or Chrome on your phone.')
        : A.hasGreek() ? voiceSel
          : h('p', { class: 'note' }, 'The phone has not listed a Greek voice for this browser. Press Test: most phones still answer in Greek. If you hear nothing, or an English accent, add a Greek voice in the phone\'s speech settings and reopen the app.'),
      A.supported ? soundCheck() : null,
      label('Speed'), seg([[false, 'Normal'], [true, 'Slow']], s.slow, (v) => (s.slow = v)));

    const out = h('textarea', { class: 'mono', readonly: true, hidden: true, 'aria-label': 'Backup text' });
    const paste = h('textarea', { class: 'mono', placeholder: 'Paste backup text here', 'aria-label': 'Paste backup text' });
    const file = h('input', { type: 'file', accept: '.json,application/json,text/plain', hidden: true, onchange: async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { G.importText(await f.text()); G.toast('Progress restored'); G.applyTheme(); settings(); } catch (err) { G.toast('That file is not a backup from this app.'); }
    } });
    const exported = () => { G.state.exportAt = G.state.daysDone; G.saveNow(); };
    const backup = h('section', { class: 'panel' }, h('h3', null, 'Backup'),
      h('p', { class: 'small muted' }, 'Your progress lives only on this phone. A backup lets you restore it if the phone clears its saved data, or move to another phone.'),
      G.btn('Save a backup file', 'slim', async () => {
        // On phones the share sheet (Save to Files, AirDrop, Notes) is more dependable than a download.
        try {
          const f = new File([G.exportText()], 'ellinika-progress.json', { type: 'application/json' });
          if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: 'Ελληνικά backup' }); exported(); return G.toast('Backup saved'); }
        } catch (e) { if (e && e.name === 'AbortError') return; }
        const url = URL.createObjectURL(new Blob([G.exportText()], { type: 'application/json' }));
        const a = h('a', { href: url, download: 'ellinika-progress.json' }); document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000); exported(); G.toast('Backup file saved');
      }, { 'data-act': 'export' }),
      G.btn([G.icon('copy'), 'Copy backup as text'], 'slim', async () => { const t = G.exportText(); out.value = t; out.hidden = false; if (await G.copy(t, 'Backup copied. Paste it into Notes.')) exported(); }, { 'data-act': 'export-copy' }),
      out, label('Restore'), file,
      G.btn('Restore from a file', 'slim', () => file.click()),
      paste,
      G.btn('Restore from pasted text', 'slim', () => {
        try { G.importText(paste.value.trim()); G.toast('Progress restored'); G.applyTheme(); settings(); } catch (err) { G.toast('That text is not a backup from this app.'); }
      }, { 'data-act': 'import' }));

    let armed = false;
    const reset = G.btn('Erase all progress', 'slim bad', () => {
      if (!armed) { armed = true; reset.textContent = 'Tap again to erase everything'; return; }
      G.resetAll(); G.applyTheme(); G.toast('Progress erased'); G.go('');
    });
    const ver = h('span', null, '…');
    fetch('precache.json').then((r) => r.json()).then((p) => (ver.textContent = p.version)).catch(() => (ver.textContent = 'unknown'));

    G.page('Settings', '',
      h('section', { class: 'panel' }, h('h3', null, 'Appearance'), seg([['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], s.theme, (v) => { s.theme = v; G.applyTheme(); })),
      voice,
      mic,
      h('section', { class: 'panel' }, h('h3', null, 'Speaking partner'), h('p', { class: 'small muted' }, 'The voice AI you paste the Talk prompt into.'),
        seg([['claude', 'Claude'], ['chatgpt', 'ChatGPT'], ['gemini', 'Gemini']], s.ai, (v) => (s.ai = v))),
      h('section', { class: 'panel' }, h('h3', null, 'About me (stays on this phone)'),
        h('p', { class: 'small muted' }, 'Anything you want your speaking partner to know: your work, your plans, who is in your family. It is added to the Talk prompt you copy, and is never uploaded or stored anywhere else.'),
        h('textarea', { 'aria-label': 'About me', 'data-act': 'about', placeholder: 'Write in English or Greek. Leave empty if you prefer.', oninput: (e) => { s.about = e.target.value; G.save(); } }, s.about || '')),
      h('section', { class: 'panel' }, h('h3', null, 'Letters drill'), h('p', { class: 'small muted' }, 'Weeks 1 and 2. Short skips the single letters and keeps the word reading.'),
        seg([[false, 'Full'], [true, 'Short']], s.lettersShort, (v) => (s.lettersShort = v))),
      backup,
      h('section', { class: 'panel' }, h('h3', null, 'Start over'), reset),
      h('p', { class: 'muted small center-text' }, 'Version ', ver, ' · ',
        h('button', { type: 'button', style: 'text-decoration:underline;min-height:44px', onclick: async () => { if (G.swReg) { await G.swReg.update(); G.toast(G.updateReady ? 'Update ready' : 'Checked. You have the latest.'); } else G.toast('Updates need the installed app.'); } }, 'Check for update')));
  }

  let token = 0;
  async function render() {
    const mine = ++token;
    if (G.activeShell) { G.activeShell.leave(); G.activeShell = null; } else if (G.audio) G.audio.stop();
    const p = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    try {
      if (p[0] === 'day' && p[2]) { loading(); await G.runSession(p[1], p[2] === 'B' ? 'B' : 'A'); }
      else if (p[0] === 'day' && p[1]) await dayPage(p[1]);
      else if (p[0] === 'map') map();
      else if (p[0] === 'goal') await goal();
      else if (p[0] === 'tests') tests();
      else if (p[0] === 'test' && p[1]) { loading(); await G.runTest(p[1]); }
      else if (p[0] === 'athens' && p[1]) { loading(); await G.runAthens(p[1]); }
      else if (p[0] === 'athens') athens(false);
      else if (p[0] === 'settings') settings();
      else if (p[0] === 'review') G.runReview(false);
      else if (p[0] === 'rest') G.runReview(true);
      else await home();
    } catch (e) {
      if (mine !== token) return;
      console.error(e);
      root().replaceChildren(h('div', { class: 'page' }, h('div', { class: 'loading' }, h('div', { class: 'center-text' },
        h('h2', { class: 'h-mid' }, 'That did not load'), h('p', { class: 'muted', style: 'margin:8px 0 16px' }, 'Check the connection once; after the first full load the course works offline.'),
        G.btn('Try again', 'primary slim', render), ' ', G.btn('Home', 'slim', () => G.go(''))))));
    }
  }
  G.render = render;

  // ---------- offline and updates ----------
  function serviceWorker() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('sw.js').then((reg) => {
      G.swReg = reg;
      const waiting = () => { if (reg.waiting && navigator.serviceWorker.controller) { G.updateReady = true; if (!G.activeShell) render(); } };
      waiting();
      reg.addEventListener('updatefound', () => { const w = reg.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') waiting(); }); });
    }).catch(() => {});
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (G.updating && !reloaded) { reloaded = true; location.reload(); } });
  }
  G.applyUpdate = function () {
    if (G.swReg && G.swReg.waiting) { G.updating = true; G.saveNow(); G.swReg.waiting.postMessage('skipWaiting'); }
  };

  async function boot() {
    G.applyTheme();
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', G.applyTheme);
    loading();
    try { await G.loadCourse(); } catch (e) {
      root().replaceChildren(h('div', { class: 'page' }, h('div', { class: 'loading' }, h('div', { class: 'center-text' },
        h('h2', { class: 'h-mid' }, 'The course could not load'), h('p', { class: 'muted', style: 'margin:8px 0 16px' }, 'The first visit needs a connection. After that it works offline.'),
        G.btn('Try again', 'primary slim', () => location.reload())))));
      return;
    }
    window.addEventListener('hashchange', render);
    serviceWorker();
    render();
  }
  boot();
})();
