// Speech: the phone's Greek voice (speechSynthesis), recording for shadowing (MediaRecorder),
// and an optional speech-recognition check. Each part degrades quietly when the phone lacks it.
(function () {
  const G = (window.G = window.G || {});
  const synth = window.speechSynthesis;
  const PITCH = { low: 0.78, mid: 1, high: 1.22 };
  const A = (G.audio = { voices: [], voice: null, supported: !!synth && typeof SpeechSynthesisUtterance !== 'undefined' });
  let seq = 0, current = null;

  function rank(v) {
    const n = (v.name || '').toLowerCase();
    return (/premium|enhanced|siri|neural|natural/.test(n) ? 4 : 0) + (v.localService ? 2 : 0) + (/^el[-_]gr$/i.test(v.lang) ? 1 : 0);
  }
  function refresh() {
    if (!A.supported) return;
    A.voices = synth.getVoices().filter((v) => /^el([-_]|$)/i.test(v.lang || '')).sort((a, b) => rank(b) - rank(a));
    const want = G.state.settings.voice;
    A.voice = A.voices.find((v) => v.voiceURI === want) || A.voices[0] || null;
  }
  A.refresh = refresh;
  if (A.supported) {
    refresh();
    if (synth.addEventListener) synth.addEventListener('voiceschanged', refresh);
    // Some phones fill the voice list late and never fire the event.
    let tries = 0; const poll = setInterval(() => { refresh(); if (A.voices.length || ++tries > 20) clearInterval(poll); }, 250);
  }
  A.hasGreek = () => A.voices.length > 0;

  // Long utterances can cut off, so speak one sentence at a time.
  function split(text) {
    const clean = String(text).replace(/_{2,}/g, ' ').replace(/\s+/g, ' ').trim();
    const parts = clean.match(/[^.;!?…·]+[.;!?…·]*["»)]*\s*/g) || [clean];
    return parts.map((p) => p.trim()).filter(Boolean);
  }
  function one(text, o, id) {
    return new Promise((res) => {
      if (id !== seq) return res();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'el-GR';
      if (A.voice) try { u.voice = A.voice; } catch (e) { /* the phone picks its own voice for el-GR */ }
      const slow = o.slow != null ? o.slow : G.state.settings.slow;
      u.rate = slow ? 0.68 : 0.94;
      u.pitch = PITCH[o.pitch] || 1;
      let done = false;
      const fin = () => { if (!done) { done = true; clearTimeout(guard); res(); } };
      // Safety net: some browsers never fire onend.
      const guard = setTimeout(fin, 2500 + text.length * (slow ? 260 : 170));
      A.log.asked++;
      u.onstart = () => { A.log.started++; };
      u.onend = () => { A.log.ended++; fin(); };
      u.onerror = (e) => { A.log.errors.push((e && e.error) || 'error'); fin(); };
      current = u; // keep a reference so it isn't collected mid-speech
      try { synth.speak(u); } catch (e) { A.log.errors.push('throw: ' + e.message); fin(); }
    });
  }
  // What the phone actually did with the last utterances; shown in Settings > Sound check.
  A.log = { asked: 0, started: 0, ended: 0, errors: [] };
  A.diag = function () {
    let all = [];
    try { all = synth ? synth.getVoices() : []; } catch (e) { /* ignore */ }
    const flag = (k) => { try { return String(synth[k]); } catch (e) { return '?'; } };
    return [
      'speech supported: ' + A.supported,
      'voices listed: ' + all.length,
      'Greek voices: ' + (A.voices.map((v) => `${v.name} [${v.lang}${v.localService ? ', on phone' : ', online'}]`).join('; ') || 'none'),
      'chosen: ' + (A.voice ? A.voice.name : 'none (phone decides)'),
      `asked ${A.log.asked}, started ${A.log.started}, ended ${A.log.ended}, errors: ${A.log.errors.slice(-3).join(', ') || 'none'}`,
      `speaking ${flag('speaking')}, pending ${flag('pending')}, paused ${flag('paused')}`,
      'standalone: ' + (!!navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches)),
      navigator.userAgent,
    ].join('\n');
  };
  // iPhones drop an utterance that is queued in the same instant as a cancel(), and only let a page speak if the
  // first utterance starts inside the tap itself. So: cancel only when something is really speaking, and when
  // nothing is, start the first sentence synchronously (no await before synth.speak).
  function begin() {
    let busy = false;
    try { busy = synth.speaking || synth.pending; if (busy) synth.cancel(); } catch (e) { /* ignore */ }
    try { if (synth.paused) synth.resume(); } catch (e) { /* ignore */ }
    return busy;
  }
  const beat = () => new Promise((r) => setTimeout(r, 80));
  // Speak Greek text. Resolves true when it finished, false when something else interrupted it.
  A.speak = function (text, o) {
    o = o || {};
    const id = ++seq;
    if (!A.supported || !text) return Promise.resolve(false);
    const parts = split(text);
    const busy = begin();
    const first = busy ? null : one(parts[0], o, id);
    return (async () => {
      if (busy) await beat(); else await first;
      for (let i = busy ? 0 : 1; i < parts.length; i++) { if (id !== seq) return false; await one(parts[i], o, id); }
      return id === seq;
    })();
  };
  // A plain test with the phone's own default voice and no language set: tells us whether speech works at all.
  A.speakPlain = function (text) {
    if (!A.supported) return;
    begin();
    const u = new SpeechSynthesisUtterance(text);
    A.log.asked++; u.onstart = () => A.log.started++; u.onend = () => A.log.ended++; u.onerror = (e) => A.log.errors.push(e.error || 'error');
    current = u;
    try { synth.speak(u); } catch (e) { A.log.errors.push('throw: ' + e.message); }
  };
  A.stop = function () { seq++; if (A.supported) try { if (synth.speaking || synth.pending) synth.cancel(); } catch (e) { /* ignore */ } };
  // Play dialogue lines in order. onLine(i) fires as each line starts; onLine(-1) at the end.
  A.playLines = function (lines, speakers, onLine, o) {
    const id = ++seq;
    if (!A.supported || !lines.length) return Promise.resolve(false);
    const opt = (i) => Object.assign({ pitch: speakers && speakers[lines[i].s] && speakers[lines[i].s].voice }, o || {});
    const busy = begin();
    let first = null;
    const firstParts = split(lines[0].el);
    if (!busy) { if (onLine) onLine(0); first = one(firstParts[0], opt(0), id); }
    return (async () => {
      if (busy) await beat();
      for (let i = 0; i < lines.length; i++) {
        if (id !== seq) return false;
        const parts = i === 0 ? firstParts : split(lines[i].el);
        let from = 0;
        if (i === 0 && first) { await first; from = 1; } else if (onLine) onLine(i);
        for (let k = from; k < parts.length; k++) { if (id !== seq) return false; await one(parts[k], opt(i), id); }
        await new Promise((r) => setTimeout(r, 280));
      }
      if (id === seq && onLine) onLine(-1);
      return id === seq;
    })();
  };

  // ---------- recording (memory only) ----------
  const R = (G.rec = { supported: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder), urls: [] });
  let stream = null, recorder = null, chunks = [];
  R.last = '';
  R.start = async function () {
    try { if (!stream) stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { R.last = (e && (e.name || e.message)) || 'error'; throw e; }
    const types = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'];
    const type = types.find((t) => { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } });
    chunks = [];
    recorder = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream);
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    recorder.start();
  };
  R.stop = function () {
    return new Promise((res) => {
      if (!recorder || recorder.state === 'inactive') return res(null);
      recorder.onstop = () => {
        const url = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType || 'audio/mp4' }));
        // An open microphone makes iPhones play speech quietly through the earpiece: close it after each take.
        if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
        R.urls.push(url); res(url);
      };
      recorder.stop();
    });
  };
  // Free the microphone and forget every recording.
  R.release = function () {
    try { if (recorder && recorder.state !== 'inactive') recorder.stop(); } catch (e) { /* ignore */ }
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null; recorder = null;
    R.urls.forEach((u) => URL.revokeObjectURL(u)); R.urls = [];
  };

  // ---------- optional speech recognition ----------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const S = (G.sr = { supported: !!SR });
  // Resolves with what was heard, or null. Any error switches the feature off for this visit.
  S.listen = function () {
    return new Promise((res) => {
      if (!S.supported) return res(null);
      let got = null, done = false;
      const fin = (v) => { if (!done) { done = true; clearTimeout(guard); res(v); } };
      let r;
      try {
        r = new SR(); r.lang = 'el-GR'; r.interimResults = false; r.maxAlternatives = 1;
        r.onresult = (e) => { got = e.results[0] && e.results[0][0] && e.results[0][0].transcript; };
        r.onerror = (e) => { if (e.error !== 'no-speech' && e.error !== 'aborted') S.supported = false; fin(null); };
        r.onend = () => fin(got);
        r.start();
      } catch (e) { S.supported = false; return fin(null); }
      const guard = setTimeout(() => { try { r.stop(); } catch (e) { /* ignore */ } fin(got); }, 9000);
    });
  };
  const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ς/g, 'σ').replace(/[^a-z0-9\u0370-\u03ff\s]/g, ' ').split(/\s+/).filter(Boolean);
  // Share of the model's words that were heard, 0..1.
  S.match = function (heard, model) {
    const a = norm(heard), b = norm(model);
    if (!b.length) return 0;
    let hit = 0; const pool = a.slice();
    for (const w of b) { const i = pool.indexOf(w); if (i >= 0) { hit++; pool.splice(i, 1); } }
    return hit / b.length;
  };
})();
