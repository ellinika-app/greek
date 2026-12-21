#!/usr/bin/env node
// Click-through test of the app in headless Chrome, with no dependencies (talks to Chrome over its debugging port).
//   node scripts/test-app.e2e.js            run the click-through and save screenshots
//   node scripts/test-app.e2e.js --content  play every written day, test and Athens scenario to the end (no screenshots)
//   node scripts/test-app.e2e.js --icons    only regenerate icons/*.png
// Screenshots go to the folder in SHOTS (default: ./.shots, which is not part of the site).
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const root = path.join(__dirname, '..');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SHOTS = process.env.SHOTS || path.join(root, '.shots');
const PORT = +process.env.E2E_PORT || 8137, DBG = +process.env.E2E_DBG || 9337; // set both to run two click-throughs at once
const BASE = `http://localhost:${PORT}/greek/`; // a subpath, as on GitHub Pages
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chrome, server, ws, profile, nextId = 1;
const pending = new Map(), errors = [];

function send(method, params) {
  return new Promise((res, rej) => { const id = nextId++; pending.set(id, { res, rej, method }); ws.send(JSON.stringify({ id, method, params: params || {} })); });
}
async function js(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('page error: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text) + '\n  in: ' + expr.slice(0, 200));
  return r.result.value;
}
async function waitFor(expr, what, ms) {
  const end = Date.now() + (ms || 8000);
  while (Date.now() < end) { if (await js(`!!(${expr})`)) return; await sleep(60); }
  throw new Error('timed out waiting for ' + (what || expr) + '\n  page says: ' + (await js('document.body.innerText.slice(0, 400)')));
}
async function shot(name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await sleep(350); // let the entrance animation finish
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(r.data, 'base64'));
}
const size = (w, hgt, scale) => send('Emulation.setDeviceMetricsOverride', { width: w, height: hgt, deviceScaleFactor: scale || 2, mobile: w < 600 });
const go = async (hash) => { await js(`(location.hash = ${JSON.stringify('#/' + hash)}, 1)`); await sleep(250); };

async function start() {
  server = spawn(process.execPath, [path.join(root, 'scripts', 'serve.js'), String(PORT), '/greek/'], { stdio: 'ignore' });
  profile = fs.mkdtempSync(path.join(os.tmpdir(), 'greek-e2e-'));
  chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${DBG}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
  let target;
  for (let i = 0; i < 60 && !target; i++) {
    await sleep(250);
    try { target = (await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json()).find((t) => t.type === 'page'); } catch (e) { /* not up yet */ }
  }
  if (!target) throw new Error('Chrome did not start');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(p.method + ': ' + d.error.message)) : p.res(d.result); }
    else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception ? d.params.exceptionDetails.exception.description : d.params.exceptionDetails.text);
    else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push('console.error: ' + d.params.args.map((a) => a.value || a.description).join(' '));
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
  await send('Browser.grantPermissions', { origin: `http://localhost:${PORT}`, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(() => {});
}
function stop() { try { ws && ws.close(); } catch (e) {} try { chrome && chrome.kill(); } catch (e) {} try { server && server.kill(); } catch (e) {}
  setTimeout(() => { try { profile && fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {} }, 300); }

// Headless Chrome has no Greek voice: make speech instant so the flow can be clicked through.
const STUB_SPEECH = `
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
    spoken: [], getVoices: () => [{ lang: 'el-GR', name: 'Test Greek', voiceURI: 'test-el', localService: true }],
    speak(u) { this.spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 5); }, cancel() {}, addEventListener() {} } });
  window.SpeechSynthesisUtterance = function (text) { this.text = text; };
  window.__act = function () {
    const q = (s) => [...document.querySelectorAll(s)].filter((e) => !e.disabled && e.offsetParent !== null);
    let e;
    if ((e = q('.dock [data-act="good"]')[0])) return e.click(), 'good';
    if ((e = q('.stage .toks [data-tok]')[0])) return e.click(), 'tok';
    if ((e = q('.dock [data-act="primary"]')[0])) return e.click(), 'primary';
    if ((e = q('.stage [data-opt]')[0])) return e.click(), 'opt';
    const l = q('.match [data-l]')[0];
    if (l) { l.click(); for (const r of q('.match [data-r]')) { r.click(); if (l.disabled) break; } return 'match'; }
    return null;
  };`;

// Press the next sensible button until the page shows `until`. Takes a screenshot the first time each step name appears.
async function play(until, prefix, max) {
  const seen = new Set();
  let idle = 0;
  for (let i = 0; i < (max || 600); i++) {
    if (await js(until)) return;
    const name = await js(`(document.querySelector('.subbar b') || {}).textContent || ''`);
    if (prefix && name && !seen.has(name)) { seen.add(name); await shot(`${prefix}-${String(seen.size).padStart(2, '0')}-${name.toLowerCase().replace(/[^a-z]+/g, '-')}`); }
    const did = await js('window.__act()');
    idle = did ? 0 : idle + 1;
    if (idle > 80) throw new Error('stuck: nothing to press.\n  page says: ' + (await js('document.body.innerText.slice(0, 500)')));
    await sleep(did ? 25 : 60);
  }
  throw new Error('did not reach: ' + until + '\n  page says: ' + (await js('document.body.innerText.slice(0, 500)')));
}

async function icons() {
  const page = (px, glyph, pad) => 'data:text/html;charset=utf-8,' + encodeURIComponent(`<!DOCTYPE html><html><body style="margin:0;width:${px}px;height:${px}px;overflow:hidden;
    background:linear-gradient(155deg,#2A5CE6 0%,#1746C7 45%,#0F2F8C 100%);display:grid;place-items:center">
    <div style="font:760 ${Math.round(px * glyph)}px/1 -apple-system,'Helvetica Neue',Arial,sans-serif;color:#fff;letter-spacing:-.03em;margin-top:-${Math.round(px * pad)}px">α</div></body></html>`);
  fs.mkdirSync(path.join(root, 'icons'), { recursive: true });
  for (const [file, px, glyph] of [['icon-512.png', 512, 0.66], ['icon-192.png', 192, 0.66], ['apple-touch-icon.png', 180, 0.66], ['icon-maskable-512.png', 512, 0.5]]) {
    await size(px, px, 1);
    await send('Page.navigate', { url: page(px, glyph, 0.13) });
    await sleep(400);
    const r = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: px, height: px, scale: 1 } });
    fs.writeFileSync(path.join(root, 'icons', file), Buffer.from(r.data, 'base64'));
  }
  console.log('icons written to icons/');
}

// Smoke test of the content: play every written day (both sessions), every test and every Athens scenario to the end.
// --patterns: opens the grammar screen of every lesson at phone width, presses everything on it, and fails if anything
// runs off the screen, is cut off, or if a visible block of text is over three lines. Takes a picture of each one.
async function patterns(ok) {
  await size(375, 812, 2);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await send('Page.navigate', { url: BASE });
  await waitFor(`document.querySelector('.hero')`, 'home screen');
  await js(`(G.resetAll(), G.audio.speak = () => {}, 1)`);
  const days = await js(`G.dayList.filter((d) => d.ready).map((d) => d.id)`);
  const bad = []; let seen = 0, visual = 0; const kinds = {};
  for (const id of days) {
    const info = await js(`(async () => { const d = await G.loadDay('${id}'); const p = (d.sessionA || {}).pattern; return p ? { i: G.sessionSteps(d, 'A').indexOf('pattern'), rule: !!p.rule, kinds: (p.show || []).map((b) => b.type).concat(p.examples.some((e) => e.parts) ? ['map'] : [], p.examples.some((e) => e.time) ? ['time'] : []) } : null; })()`);
    if (!info) continue;
    seen++;
    if (!info.rule) { bad.push(id + ': no rule line'); continue; }
    visual++; for (const k of info.kinds) kinds[k] = (kinds[k] || 0) + 1;
    await js(`(G.dayState('${id}').A = { i: ${info.i}, done: false }, 1)`);
    await go(''); await go(`day/${id}/A`); await waitFor(`document.querySelector('.stage .rule')`, id + ' grammar screen');
    const tall = await js(`Math.max(812, ...[...document.querySelectorAll('.stage, main, .player')].map((e) => e.scrollHeight + 160))`);
    await size(375, Math.min(4200, tall), 2); await sleep(200);
    const m = await js(`(() => {
      const out = [], W = innerWidth, stage = document.querySelector('.stage');
      for (const e of stage.querySelectorAll('*')) {
        if (!e.offsetParent || e.closest('details:not([open])') || e.closest('svg')) continue;
        const r = e.getBoundingClientRect();
        if (r.right > W + 1 || r.left < -1) out.push('off the screen: ' + (e.className || e.tagName) + ' "' + e.textContent.trim().slice(0, 40) + '"');
        else if (e.matches('button, .v-tc, .v-opt, p, b, small') && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline') out.push('cut off: ' + (e.className || e.tagName) + ' "' + e.textContent.trim().slice(0, 40) + '"');
      }
      for (const p of stage.querySelectorAll('p, .v-when, small')) {
        if (!p.offsetParent || p.closest('details:not([open])')) continue;
        const lines = Math.round(p.getBoundingClientRect().height / parseFloat(getComputedStyle(p).lineHeight));
        if (lines > 3) out.push(lines + ' lines of text: "' + p.textContent.trim().slice(0, 50) + '"');
      }
      for (const b of stage.querySelectorAll('button')) if (!b.closest('details') && !b.disabled) b.click();
      return out;
    })()`);
    for (const x of m) bad.push(id + ': ' + x);
    await shot('pattern-' + id);
    await size(375, 812, 2);
  }
  if (errors.length) throw new Error('page errors:\n  ' + [...new Set(errors)].join('\n  '));
  if (bad.length) throw new Error('grammar screens:\n  ' + bad.join('\n  '));
  ok(`${visual} of ${seen} grammar screens checked at phone width: nothing off the screen, cut off or over three lines; every button pressed. Used: ${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + ' ' + n).join(', ')}`);
}

async function content(ok) {
  await size(375, 812, 2);
  await send('Page.navigate', { url: BASE });
  await waitFor(`document.querySelector('.hero')`, 'home screen');
  await js(`(G.resetAll(), 1)`);
  const days = await js(`G.dayList.filter((d) => d.ready).map((d) => d.id)`);
  for (const id of days) {
    for (const s of ['A', 'B']) {
      const n = await js(`(async () => G.sessionSteps(await G.loadDay('${id}'), '${s}').length)()`);
      if (!n) continue;
      await go(`day/${id}/${s}`);
      await waitFor(`document.querySelector('.player')`, `${id} session ${s}`);
      try { await play(`G.state.days['${id}'] && G.state.days['${id}']['${s}'].done`, null, 1500); } catch (e) { throw new Error(`${id} session ${s}: ${e.message}`); }
    }
    if (!(await js(`G.state.days['${id}'].done`))) throw new Error(id + ' did not complete');
    await js(`(Object.values(G.state.srs).forEach((c) => (c.due -= 1)), 1)`); // the next day
  }
  ok(`${days.length} days played to the end, both sessions`);
  const tests = await js(`G.index.tests.map((t) => t.id)`);
  for (const id of tests) {
    await js(`(delete G.state.tests['${id}'], 1)`);
    await go('test/' + id); await waitFor(`document.querySelector('.player')`, 'test ' + id);
    try { await play(`G.state.tests['${id}']`, null, 1500); } catch (e) { throw new Error(`test ${id}: ${e.message}`); }
    await go('tests');
  }
  ok(`${tests.length} tests played to the end: ${tests.join(', ')}`);
  const scenes = await js(`G.index.athens.map((a) => a.id)`);
  for (const id of scenes) {
    await go('athens/' + id); await waitFor(`document.querySelector('.player')`, 'scenario ' + id);
    try { await play(`G.state.athens['${id}']`, null, 600); } catch (e) { throw new Error(`scenario ${id}: ${e.message}`); }
    await go('athens');
  }
  ok(`${scenes.length} Athens scenarios played to the end`);
  if (errors.length) throw new Error('page errors:\n  ' + [...new Set(errors)].join('\n  '));
  ok('no page errors');
  console.log('content smoke test passed');
}

async function main() {
  await start();
  if (process.argv.includes('--icons')) { await icons(); return; }
  await send('Page.addScriptToEvaluateOnNewDocument', { source: STUB_SPEECH });
  const steps = [];
  const ok = (s) => { steps.push(s); console.log('  ok  ' + s); };
  if (process.argv.includes('--content')) return content(ok);
  if (process.argv.includes('--patterns')) return patterns(ok);
  if (process.argv.includes('--look')) { // screenshots of the given routes at phone width: --look day/w09d1,day/w09d1/B,map
    await size(375, 812, 2);
    const routes = (process.argv[process.argv.indexOf('--look') + 1] || '').split(',').filter(Boolean);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
    await send('Page.navigate', { url: BASE }); await waitFor(`document.querySelector('.hero')`, 'home screen');
    // day/w08d3/A@2 opens that session at step 2 (0 Review, 1 Listen, 2 Pattern...); a route ending in ! is taken in the dark theme
    for (const [i, r0] of routes.entries()) {
      const dark = r0.endsWith('!'), r1 = dark ? r0.slice(0, -1) : r0, at = r1.split('@'), r = at[0], m = r.match(/^day\/(w\d\dd\d)\/([AB])$/);
      await js(`(G.state.settings.theme = '${dark ? 'dark' : 'light'}', G.applyTheme(), 1)`);
      if (m && at[1]) await js(`(G.dayState('${m[1]}').${m[2]} = { i: ${+at[1]}, done: false }, 1)`);
      await go(''); await sleep(200); await go(r); await sleep(1200);
      const tall = await js(`Math.max(812, ...[...document.querySelectorAll('.stage, main, .player')].map((e) => e.scrollHeight + 160))`);
      await size(375, Math.min(2600, tall), 2); await sleep(300);
      await shot('look-' + (i + 1) + '-' + r0.replace(/\W+/g, '-'));
      await size(375, 812, 2);
    }
    return;
  }

  // --- home, phone width, light ---
  await size(375, 812, 2);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await send('Page.navigate', { url: BASE });
  await waitFor(`document.querySelector('.hero')`, 'home screen');
  await js(`(G.resetAll(), G.render(), 1)`); await sleep(300);
  await shot('01-home-375-light');
  ok('home screen renders at 375px');

  // --- illustrations ---
  const artNames = JSON.parse(fs.readFileSync(path.join(root, 'course', 'schema.json'), 'utf8')).properties.art.enum;
  const artBad = await js(`(() => {
    const box = document.createElement('div'); box.style.cssText = 'position:absolute;left:-999px;top:0'; document.body.append(box);
    const bad = [];
    for (const n of ${JSON.stringify(artNames)}) {
      const s = G.art(n);
      if (!s || s.tagName !== 'svg' || s.getAttribute('aria-hidden') !== 'true' || !s.querySelector('path,circle,rect,ellipse') || s.querySelector('text,image,script,a')) { bad.push(n); continue; }
      box.append(s);
      const b = s.getBBox();
      if (Math.max(b.width, b.height) < 60 || Math.min(b.width, b.height) < 30 || b.x < 2 || b.y < 2 || b.x + b.width > 94 || b.y + b.height > 94) bad.push(n + ' ' + [b.x, b.y, b.width, b.height].map(Math.round).join(','));
    }
    box.remove();
    if (G.art('nope') !== null || G.art() !== null) bad.push('unknown name is not null');
    return JSON.stringify(bad);
  })()`);
  if (artBad !== '[]') throw new Error('illustrations: ' + artBad);
  if (!(await js(`(() => { const a = document.querySelector('.hero .art[data-art="door"]'); return a && a.getBoundingClientRect().width > 60; })()`))) throw new Error('Home does not show the Day 1 illustration');
  await go('day/w01d1'); await waitFor(`document.querySelector('.hero.big .art[data-art="door"]')`, 'the Day 1 illustration on its page'); await shot('art-day-375');
  await js(`(async () => { const d = await G.loadDay('w01d1'); const keep = d.art; d.art = 'not-a-drawing'; G.render(); await new Promise((r) => setTimeout(r, 200)); const okNoArt = !document.querySelector('.hero .art') && !!document.querySelector('.hero .hero-title'); d.art = keep; if (!okNoArt) throw new Error('a day with an unknown illustration name does not render cleanly'); })()`);
  await go(''); await waitFor(`document.querySelector('.hero .art')`, 'home again');
  ok(`all ${artNames.length} illustrations draw inside their box; Day 1 shows its own on Home and on its page; an unknown name shows none`);

  // --- Day 1, Session A, every step ---
  await js(`document.querySelector('[data-sess="A"]').click()`);
  await waitFor(`document.querySelector('.player')`, 'the session player');
  const stepsA = await js(`(async () => G.sessionSteps(await G.loadDay('w01d1'), 'A'))()`);
  await play(`document.body.innerText.includes('Session A done')`, 'A');
  await shot('A-99-session-done');
  ok('Session A played to the end: ' + stepsA.join(', '));
  let st = await js(`JSON.stringify({ deck: Object.keys(G.state.srs).length, a: G.state.days.w01d1.A.done, tests: Object.keys(G.state.tests) })`);
  if (!JSON.parse(st).a || JSON.parse(st).deck < 14) throw new Error('Session A did not save: ' + st);
  ok('new items entered the review deck: ' + st);

  // --- Session B ---
  await js(`document.querySelector('.dock [data-act="primary"]').click()`);
  await waitFor(`document.querySelector('.subbar b') && document.querySelector('.subbar b').textContent === 'Talk'`, 'Talk step');
  await play(`document.body.innerText.includes('Day 1 complete')`, 'B');
  await shot('B-99-day-done');
  if (!(await js(`!!document.querySelector('.doneart .art[data-art="door"]')`))) throw new Error('the Done screen does not show the day illustration');
  st = JSON.parse(await js(`JSON.stringify({ done: G.state.days.w01d1.done, days: G.state.daysDone, run: G.currentRun(), ai: G.state.settings.ai })`));
  if (!st.done || st.days !== 1 || st.run !== 1 || !st.ai) throw new Error('day not complete: ' + JSON.stringify(st));
  ok('Session B played to the end; day complete, run 1, speaking partner chosen: ' + st.ai);
  const prompt = await js(`(async () => { const d = await G.loadDay('w01d1'); return G.prompt.build({ talk: d.sessionB.talk, week: 1, newItems: d.items, known: G.knownUpTo('w01d1') }); })()`);
  if (!prompt.includes('θεία Ελένη') || !prompt.includes('ευχαριστώ') || !prompt.includes('«τέλος»')) throw new Error('prompt incomplete');
  ok(`talk prompt built (${prompt.length} characters)`);
  const clip = await js(`(async () => { await G.copy('δοκιμή αντιγραφής'); try { return await navigator.clipboard.readText(); } catch (e) { return 'unreadable: ' + e.message; } })()`);
  ok(clip === 'δοκιμή αντιγραφής' ? 'copy to clipboard works' : 'copy could not be verified in headless Chrome (' + clip + ')');

  // --- recording in the shadow step ---
  await js(`(async () => { const d = await G.loadDay('w01d1'); G.state.days.w01d1.A = { i: G.sessionSteps(d, 'A').indexOf('listen'), done: false }; })()`);
  await go('day/w01d1/A');
  await waitFor(`document.querySelector('.subbar b') && document.querySelector('.subbar b').textContent === 'Listen'`, 'resume at Listen');
  await play(`document.querySelector('.rec') || document.body.innerText.includes('microphone is not available')`, null, 80);
  if (await js(`!!document.querySelector('.rec')`)) {
    await js(`document.querySelector('.rec .btn').click()`);
    await waitFor(`!!document.querySelector('.rec .btn.live')`, 'recording to start', 15000); await sleep(700);
    await js(`document.querySelector('.rec .btn').click()`);
    await waitFor(`!document.querySelectorAll('.rec .btn')[1].disabled`, 'a recording to play back', 5000);
    await shot('A-shadow-recorded');
    ok('shadowing: recorded and got a playable take (fake microphone)');
  } else ok('shadowing: no microphone here, fell back to listen-and-repeat');
  await js(`(G.state.days.w01d1.A = { i: 0, done: true }, G.save(), 1)`);

  // --- starting check: "I don't know", and leaving in the middle continues where he stopped ---
  await js(`(delete G.state.resume['t:diagnostic'], 1)`);
  await go('test/diagnostic'); await waitFor(`document.querySelector('.dock [data-act="primary"]')`, 'starting check intro');
  await js(`document.querySelector('.dock [data-act="primary"]').click()`); await sleep(150);
  await js(`document.querySelector('.dock [data-act="primary"]').click()`);
  await waitFor(`document.querySelector('.dock [data-act="dunno"]')`, "the I don't know button");
  await js(`document.querySelector('.dock [data-act="dunno"]').click()`);
  await waitFor(`document.body.innerText.includes('Here it is.')`, 'the answer shown without a guess'); await shot('diag-dont-know');
  await waitFor(`(G.state.resume['t:diagnostic'] || {}).seen >= 1`, 'the position to be saved (it moves on by itself)', 5000);
  await waitFor(`document.querySelector('.stage [data-opt]:not([disabled])')`, 'the second question');
  await js(`document.querySelector('.stage [data-opt]').click()`);
  await waitFor(`(G.state.resume['t:diagnostic'] || {}).seen >= 2`, 'the second answer to be saved', 5000);
  const before = await js(`G.state.resume['t:diagnostic'].seen`);
  await go(''); await waitFor(`document.querySelector('.hero')`, 'home'); await go('test/diagnostic');
  await waitFor(`document.body.innerText.includes('You stopped at question ' + (${before} + 1))`, 'the offer to continue'); await shot('diag-continue');
  await js(`document.querySelector('.dock [data-act="primary"]').click()`); await sleep(150);
  await js(`document.querySelector('.dock [data-act="primary"]').click()`);
  await waitFor(`document.querySelector('.stage [data-opt]:not([disabled])')`, 'the question he stopped at');
  if ((await js(`G.state.resume['t:diagnostic'].seen`)) !== before) throw new Error('the starting check did not continue from where it stopped');
  await js(`(delete G.state.resume['t:diagnostic'], G.saveNow(), 1)`); await go('');
  ok("starting check: I don't know shows the answer, and leaving then returning continues at question " + (before + 1));

  // --- where this takes you ---
  await go('goal'); await waitFor(`document.querySelectorAll('.lines .ln').length >= 10 && document.querySelectorAll('.stop').length === 3`, 'goal page'); await shot('goal-375');
  ok('goal page shows the week 12 conversation and the three milestones');

  // --- next day: review ---
  await js(`(Object.values(G.state.srs).forEach((c) => (c.due -= 1)), G.saveNow(), 1)`);
  await go('');
  await waitFor(`document.body.innerText.includes('due')`, 'cards due on the home screen');
  await shot('02-home-next-day-375');
  await go('review');
  await play(`document.body.innerText.includes('Review done')`, 'review', 400);
  await shot('review-99-done');
  ok('review deck played through the day after');

  // --- every question type, in a checkpoint and in the mock exam ---
  const ALL = `[{ skill: 'listening', title: 'Listening', intro: 'Listen.', speakers: { A: { name: 'Α', voice: 'high' }, B: { name: 'Β', voice: 'low' } },
      audio: [{ s: 'A', el: 'Γεια σου!', en: 'Hi!' }, { s: 'B', el: 'Καλημέρα.', en: 'Good morning.' }],
      questions: [{ type: 'mc', q: 'Who speaks first?', options: ['A', 'B'], answer: 0 }, { type: 'tf', q: 'It is night.', answer: false }, { type: 'mc', audio: 'Καλησπέρα', options: ['good evening', 'good night'], answer: 0 },
        { type: 'notes', q: 'Note the greetings.', audio: 'Γεια σου. Καλημέρα.', prompts: [{ q: 'First greeting', a: 'γεια σου' }, { q: 'Second', a: 'καλημέρα' }] }] },
    { skill: 'reading', title: { el: 'Ανάγνωση', en: 'Reading' }, text: [{ el: 'Καλημέρα, γιαγιά!', en: 'Good morning, grandma!' }],
      questions: [{ type: 'gap', el: 'Γεια ___, γιαγιά!', options: ['σου', 'σας'], answer: 0 }, { type: 'match', pairs: [['ναι', 'yes'], ['όχι', 'no'], ['και', 'and']] }, { type: 'readAloud', el: 'ευχαριστώ', en: 'thank you' },
        { type: 'order', en: 'Yes, please.', tokens: ['Ναι,', 'παρακαλώ.'], extra: ['όχι'] }] },
    { skill: 'speaking', title: 'Speaking', questions: [{ type: 'say', en: 'Hi!', el: 'Γεια σου!' }, { type: 'transform', q: 'Make it polite.', from: 'Γεια σου!', el: 'Γεια σας!' },
        { type: 'speak', task: 'Introduce yourself.', seconds: 30, model: { el: 'Είμαι ο Κρις.', en: "I'm Chris." }, rubric: ['I said my name.', 'I greeted.'], points: 5 }] },
    { skill: 'writing', title: 'Writing', questions: [{ type: 'write', task: { el: 'Γράψε ένα μήνυμα.', en: 'Write a message.' }, words: '20 words', model: { el: 'Καλημέρα!', en: 'Good morning!' }, checklist: ['Stress marks.', 'Greek letters.'], points: 12 }] }]`;
  for (const kind of ['checkpoint', 'mock']) {
    await js(`(G.loadTest = async (id) => ({ id, kind: '${kind}', title: 'All question types', intro: 'A test of the test.', minutes: 5, sections: ${ALL} }), 1)`);
    await go('test/e2e-' + kind);
    await waitFor(`document.querySelector('.player')`, 'the test player');
    await play(`document.querySelector('.bars')`, null, 200);
    await shot(`test-${kind}-result`);
    const res = JSON.parse(await js(`JSON.stringify(G.state.tests['e2e-${kind}'])`));
    if (Object.keys(res.skills).length !== 4) throw new Error('test result incomplete: ' + JSON.stringify(res));
    await js(`document.querySelector('.dock [data-act="primary"]').click()`);
    await waitFor(`document.querySelector('.pagetitle') && document.querySelector('.pagetitle').textContent === 'Tests'`, 'back on the Tests page');
    await js(`(delete G.state.tests['e2e-${kind}'], G.save(), 1)`);
    ok(`all 11 question types work in a ${kind} test (score ${res.pct}%)`);
  }

  // --- a day whose only step is part of the mock exam (Session B empty), then the second part ---
  await js(`(async () => { const d = JSON.parse(JSON.stringify(await G.loadDay('w01d1')));
    G.loadTest = async (id) => ({ id, kind: 'mock', title: 'Mock', intro: 'Split exam.', minutes: 5, sections: ${ALL} });
    const real = G.loadDay; G.loadDay = async (id) => id === 'w01d1' ? Object.assign({}, d, { sessionA: { review: { minutes: 0 }, exam: { minutes: 5, test: 'e2e-split', skills: window.__skills } }, sessionB: {} }) : real(id);
    window.__skills = ['listening', 'reading'];
    G.state.days.w01d1 = { A: { i: 0, done: false }, B: { i: 0, done: false }, done: false }; window.__realLoadDay = real; })()`);
  await go('day/w01d1/A'); await waitFor(`document.querySelector('.subbar b') && document.querySelector('.subbar b').textContent === 'Exam'`, 'the exam step');
  await play(`document.querySelector('.bars')`, null, 200);
  let part = JSON.parse(await js(`JSON.stringify(G.state.tests['e2e-split'])`));
  if (part.complete || part.pass !== null || Object.keys(part.skills).length !== 2) throw new Error('split exam, part 1: ' + JSON.stringify(part));
  await play(`document.body.innerText.includes('Day 1 complete')`, null, 20);
  await js(`(async () => { window.__skills = ['speaking', 'writing']; G.state.days.w01d1 = { A: { i: 0, done: false }, B: { i: 0, done: true }, done: false }; })()`);
  await go(''); await go('day/w01d1/A'); await waitFor(`document.querySelector('.subbar b') && document.querySelector('.subbar b').textContent === 'Exam'`, 'the exam step again');
  await play(`document.querySelector('.bars')`, null, 200);
  part = JSON.parse(await js(`JSON.stringify(G.state.tests['e2e-split'])`));
  if (!part.complete || part.pass === null || Object.keys(part.skills).length !== 4) throw new Error('split exam, part 2: ' + JSON.stringify(part));
  await shot('exam-split-result');
  await js(`(G.loadDay = window.__realLoadDay, delete G.state.tests['e2e-split'], G.state.days.w01d1 = { A: { i: 0, done: true }, B: { i: 0, done: true }, done: true }, G.save(), 1)`);
  ok('exam step: mock exam split over two sittings merges into one result; a day with an empty Session B completes');

  // --- an Athens scenario built from day 1 ---
  await js(`(async () => { const d = await G.loadDay('w01d1'); G.index.athens = [{ id: 'a01', group: 'Arriving', title: 'At the airport' }];
    G.loadAthens = async () => ({ id: 'a01', group: 'Arriving', title: 'At the airport', canDo: 'I can get through arrivals.', items: d.items.slice(0, 3).map((x, i) => Object.assign({}, x, { id: 'a01-0' + (i + 1) })), listen: d.sessionA.listen, sayIt: d.sessionA.sayIt, talk: d.sessionB.talk }); })()`);
  await go('athens'); await waitFor(`document.body.innerText.includes('At the airport')`, 'Athens list'); await shot('athens-375');
  await go('athens/a01'); await waitFor(`document.querySelector('.player')`, 'scenario player');
  await play(`document.body.innerText.includes('Ready for it')`, null, 300);
  if (!(await js(`G.state.athens.a01 === true`))) throw new Error('Athens scenario not saved');
  ok('Athens scenario plays through and is saved');

  // --- settings, export, import ---
  await go('settings'); await waitFor(`document.querySelector('[data-act="export-copy"]')`, 'settings'); await shot('settings-375-light');
  await js(`(() => { const t = document.querySelector('[data-act="about"]'); t.value = 'I like sailing.'; t.dispatchEvent(new Event('input')); })()`);
  const withAbout = await js(`(async () => { const d = await G.loadDay('w01d1'); return G.prompt.build({ talk: d.sessionB.talk, week: 1, newItems: [], known: [], about: G.state.settings.about }); })()`);
  if (!withAbout.includes('I like sailing.')) throw new Error('About me is not in the prompt');
  ok('About me is kept on the device and added to the Talk prompt');
  await js(`document.querySelector('[data-act="export-copy"]').click()`);
  await waitFor(`document.querySelector('textarea[aria-label="Backup text"]').value.length > 50`, 'backup text');
  const backup = await js(`document.querySelector('textarea[aria-label="Backup text"]').value`);
  await js(`(G.resetAll(), 1)`);
  if ((await js(`G.state.daysDone`)) !== 0) throw new Error('reset failed');
  await go(''); await go('settings'); await waitFor(`document.querySelector('[data-act="import"]')`, 'settings again');
  await js(`(document.querySelector('textarea[aria-label="Paste backup text"]').value = ${JSON.stringify(backup)}, document.querySelector('[data-act="import"]').click(), 1)`);
  await sleep(200);
  st = JSON.parse(await js(`JSON.stringify({ days: G.state.daysDone, deck: Object.keys(G.state.srs).length, saved: JSON.parse(localStorage.getItem('greek.v1')).daysDone })`));
  if (st.days !== 1 || st.saved !== 1 || st.deck < 14) throw new Error('import failed: ' + JSON.stringify(st));
  ok('export, erase, import: progress came back ' + JSON.stringify(st));

  // --- pictures: day page, Listen, Say it, Build, Review (week 3 day 1 has pictures) ---
  if (await js(`G.items.some((it) => it.id.startsWith('w03d1-') && it.pic)`)) {
    const snap = await js(`G.exportText()`);
    await go('day/w03d1'); await waitFor(`document.querySelectorAll('.chip .pic').length >= 4`, 'pictures on the day page'); await shot('pic-1-day');
    await js(`(async () => { const d = await G.loadDay('w03d1'); G.state.days.w03d1 = { A: { i: G.sessionSteps(d, 'A').indexOf('listen'), done: false }, B: { i: 0, done: false }, done: false }; })()`);
    await go('day/w03d1/A'); await waitFor(`document.querySelector('.subbar b') && document.querySelector('.subbar b').textContent === 'Listen'`, 'Listen step');
    await play(`document.querySelectorAll('.picgrid .pictile').length >= 3`, null, 120); await shot('pic-2-listen-words');
    await js(`(async () => { const d = await G.loadDay('w03d1'); const k = d.sessionA.sayIt.cues.findIndex((c) => (c.items || []).some((id) => G.picOf(id))); G.state.resume['w03d1:sayIt'] = Math.max(0, k); G.state.days.w03d1.A.i = G.sessionSteps(d, 'A').indexOf('sayIt'); })()`);
    await go(''); await go('day/w03d1/A'); await waitFor(`document.querySelector('.cuepics .pic')`, 'a picture cue in Say it'); await shot('pic-3-say-it');
    await js(`(async () => { const d = await G.loadDay('w03d1'); delete G.state.resume['w03d1:build']; G.state.days.w03d1.A.i = G.sessionSteps(d, 'A').indexOf('build'); })()`);
    await go(''); await go('day/w03d1/A'); await waitFor(`document.querySelectorAll('.match .picbtn').length >= 4`, 'picture matching in Build'); await shot('pic-4-build-match');
    await js(`(async () => { const d = await G.loadDay('w03d1'); G.addToDeck(d.items); for (const it of d.items) G.state.srs[it.id].due = G.today(); for (const id in G.state.srs) if (!id.startsWith('w03d1-')) G.state.srs[id].due = G.today() + 5; G.saveNow(); })()`);
    await go(''); await go('review'); await waitFor(`document.querySelector('.dock [data-act="primary"]')`, 'review start');
    await play(`document.querySelectorAll('.pictile.choice').length === 4`, null, 80); await shot('pic-5-review-choice');
    await js(`document.querySelector('.pictile.choice[data-pic="right"]').click()`);
    await waitFor(`document.querySelector('.pictile.choice.ok') && document.querySelector('.dock [data-ok="true"]')`, 'the right picture accepted'); await shot('pic-6-review-right');
    await go('');
    await js(`(G.importText(${JSON.stringify('__SNAP__')}), 1)`.replace(JSON.stringify('__SNAP__'), JSON.stringify(snap)));
    ok('pictures: day page, Listen word grid, Say-it cue, Build matching and Review picture choice all show');
  }

  // --- sentence maps: a pattern whose examples are cut into blocks shows them, with the ending marked and a timeline ---
  {
    const day = await js(`fetch('course/days/w08d3.json').then((r) => r.json()).then((d) => d.sessionA.pattern.examples.filter((e) => e.parts).length)`);
    if (day) {
      const snap = await js(`G.exportText()`);
      await js(`(G.dayState('w08d3').A = { i: 2, done: false }, 1)`);
      await go('day/w08d3/A'); await waitFor(`document.querySelector('.smap .blk')`, 'a sentence map in the Pattern step');
      const m = await js(`({ maps: document.querySelectorAll('.smapbox').length, marks: document.querySelectorAll('.smap mark').length, lines: document.querySelectorAll('.tline').length,
        wide: [...document.querySelectorAll('.blk, .form')].some((b) => b.getBoundingClientRect().right > innerWidth), legend: document.querySelectorAll('.legend').length,
        forms: document.querySelectorAll('.form').length, folded: !!document.querySelector('details.more:not([open])'),
        longest: Math.max(0, ...[...document.querySelectorAll('.stage p')].filter((p) => p.offsetParent && !p.closest('details:not([open])')).map((p) => Math.round(p.getBoundingClientRect().height / parseFloat(getComputedStyle(p).lineHeight)))) })`);
      if (m.maps !== day || !m.marks || !m.lines || m.wide || m.legend !== 1 || !m.forms || !m.folded || m.longest > 3) throw new Error('sentence maps: ' + JSON.stringify(m) + ' for ' + day + ' mapped examples');
      await js(`document.querySelector('.smap .blk').click()`);
      await shot('smap-375-light');
      await go('');
      await js(`(G.importText(${JSON.stringify('__SNAP__')}), 1)`.replace(JSON.stringify('__SNAP__'), JSON.stringify(snap)));
      ok('sentence maps: one rule line, forms, legend, blocks with marked letters and a timeline; the long explanation is folded; no text block over three lines');
    }
  }

  // --- course map, tests, dark theme ---
  await js(`(async () => { G.index.athens = []; await 0; })()`);
  await go('map'); await waitFor(`document.querySelector('.weekhead')`, 'course map'); await shot('map-375-light');
  await go('tests'); await waitFor(`document.querySelector('.pagetitle')`, 'tests'); await shot('tests-375-light');
  await js(`(G.state.settings.theme = 'dark', G.applyTheme(), G.saveNow(), 1)`);
  await go(''); await waitFor(`document.querySelector('.hero')`, 'home'); await shot('03-home-375-dark');
  await js(`(G.state.days.w01d1.A = { i: 0, done: false }, 1)`);
  await go('day/w01d1/A'); await waitFor(`document.querySelector('.player')`, 'player');
  await play(`document.querySelector('.subbar b').textContent === 'Pattern'`, null, 300); await shot('pattern-375-dark');
  await play(`document.querySelector('.subbar b').textContent === 'Say it'`, null, 20); await js('window.__act()'); await shot('sayit-375-dark');
  ok('dark theme screens captured');

  // --- desktop width ---
  await js(`(G.state.settings.theme = 'light', G.applyTheme(), G.saveNow(), 1)`);
  await size(1280, 860, 1);
  await go(''); await waitFor(`document.querySelector('.hero')`, 'home'); await shot('04-home-desktop-light');
  await js(`(G.state.days.w01d1.A = { i: 0, done: false }, 1)`);
  await go('day/w01d1/A'); await waitFor(`document.querySelector('.player')`, 'player');
  await play(`document.querySelector('.subbar b').textContent === 'Listen'`, null, 300); await shot('listen-desktop-light');
  ok('desktop width screens captured');
  await size(375, 812, 2);
  await js(`(G.state.days.w01d1.A = { i: 0, done: true }, G.saveNow(), 1)`);

  // --- offline: stop the server, reload, open a lesson ---
  await go('');
  await waitFor(`navigator.serviceWorker && navigator.serviceWorker.controller`, 'the service worker to take control', 15000);
  const cached = await js(`(async () => { const p = await (await fetch('precache.json')).json(); const keys = await caches.keys(); const c = await caches.open(keys.find((k) => k.startsWith('greek-'))); const have = (await c.keys()).length; return have + ' of ' + (p.files.length + 2); })()`);
  server.kill(); await sleep(300);
  await send('Page.reload'); await sleep(600);
  await waitFor(`document.querySelector('.hero')`, 'home screen while offline', 10000);
  await go('day/w01d1/B');
  await waitFor(`document.querySelector('.subbar b') && document.querySelector('.subbar b').textContent === 'Talk'`, 'a lesson while offline');
  await go('test/diagnostic'); await waitFor(`document.body.innerText.includes('Begin')`, 'the diagnostic while offline');
  await shot('offline-diagnostic-375');
  ok(`works offline with the server stopped (cache holds ${cached} files)`);

  if (errors.length) throw new Error('page errors:\n  ' + [...new Set(errors)].join('\n  '));
  ok('no page errors');
  console.log(`e2e: ${steps.length} checks passed. Screenshots: ${SHOTS}`);
}

const end = (code) => { stop(); setTimeout(() => process.exit(code), 600); };
main().then(() => end(0), (e) => { console.error('E2E FAILED: ' + e.message); if (errors.length) console.error('page errors:\n  ' + errors.join('\n  ')); end(1); });
