#!/usr/bin/env node
// Checks all course content. Run:  node scripts/validate.js            (everything)
//                                   node scripts/validate.js w03 w04   (only these weeks' day files)
// Exit code 0 = no errors. Warnings do not fail the run.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const P = (...a) => path.join(root, ...a);
const readJSON = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const only = process.argv.slice(2).filter((a) => /^w\d\d$/.test(a));
const errors = [], warnings = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);

// ---------- 1. a small JSON Schema checker (the subset used by course/schema.json) ----------
const schema = readJSON(P('course', 'schema.json'));
const deref = (s) => (s && s.$ref ? schema.$defs[s.$ref.replace('#/$defs/', '')] : s);
function check(v, s, at, out) {
  s = deref(s);
  if (!s) return;
  if (s.oneOf) {
    // pick the branch by its `type` const when there is one, so messages point at the real problem
    let branches = s.oneOf.map(deref);
    if (v && typeof v === 'object' && !Array.isArray(v) && 'type' in v) {
      const byType = branches.filter((b) => b.properties && b.properties.type && b.properties.type.const === v.type);
      if (byType.length === 1) return check(v, byType[0], at, out);
      if (branches.some((b) => b.properties && b.properties.type && 'const' in b.properties.type)) return out.push(`${at}: unknown type "${v.type}"`);
    }
    const ok = branches.some((b) => { const o = []; check(v, b, at, o); return o.length === 0; });
    if (!ok) out.push(`${at}: matches none of the allowed shapes`);
    return;
  }
  if ('const' in s && v !== s.const) return out.push(`${at}: must be ${JSON.stringify(s.const)}`);
  if (s.enum && !s.enum.includes(v)) return out.push(`${at}: must be one of ${s.enum.join(', ')}`);
  const t = s.type;
  if (t === 'string') {
    if (typeof v !== 'string') return out.push(`${at}: must be text`);
    if (s.minLength && v.trim().length < s.minLength) out.push(`${at}: empty`);
    if (s.pattern && !new RegExp(s.pattern).test(v)) out.push(`${at}: "${v}" does not match ${s.pattern}`);
  } else if (t === 'integer') {
    if (!Number.isInteger(v)) return out.push(`${at}: must be a whole number`);
    if ('minimum' in s && v < s.minimum) out.push(`${at}: below ${s.minimum}`);
    if ('maximum' in s && v > s.maximum) out.push(`${at}: above ${s.maximum}`);
  } else if (t === 'boolean') {
    if (typeof v !== 'boolean') out.push(`${at}: must be true or false`);
  } else if (t === 'array') {
    if (!Array.isArray(v)) return out.push(`${at}: must be a list`);
    if (s.minItems && v.length < s.minItems) out.push(`${at}: needs at least ${s.minItems} (has ${v.length})`);
    if (s.maxItems && v.length > s.maxItems) out.push(`${at}: at most ${s.maxItems} (has ${v.length})`);
    if (s.items) v.forEach((x, i) => check(x, s.items, `${at}[${i}]`, out));
  } else if (t === 'object') {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return out.push(`${at}: must be an object`);
    for (const r of s.required || []) if (!(r in v)) out.push(`${at}: missing "${r}"`);
    for (const k of Object.keys(v)) {
      if (s.properties && s.properties[k]) check(v[k], s.properties[k], `${at}.${k}`, out);
      else if (s.additionalProperties === false) out.push(`${at}: unknown key "${k}"`);
    }
  }
}

// ---------- 2. Greek spelling checks ----------
const GREEK = /[\u0370-\u03FF\u1F00-\u1FFF]/;
const ACCENTED = /[άέήίόύώΐΰΆΈΉΊΌΎΏ]/;
const VOWELS = 'αεηιουωάέήίόύώϊϋΐΰ';
const DIGRAPH = new Set(['αι', 'ει', 'οι', 'ου', 'υι', 'αυ', 'ευ', 'ηυ', 'αί', 'εί', 'οί', 'ού', 'υί', 'αύ', 'εύ', 'ηύ']);
// Words written without a stress mark because they are pronounced as one syllable.
const ONE_SYLLABLE = new Set(['για', 'γεια', 'πια', 'πιο', 'μια', 'μιας', 'δυο', 'ποιος', 'ποια', 'ποιο', 'ποιοι', 'ποιες', 'ποιον', 'ποιους', 'ποιου', 'ποιας', 'ποιων', 'ποιαν', 'γιος', 'γιο', 'γιου', 'πιω', 'πιεις', 'πιει', 'πιουν', 'πιες', 'πιείτε', 'νιος', 'νια', 'βιος', 'γυιος', 'χια', 'φτιαξ', 'θεια']);
function syllables(w) {
  let n = 0;
  for (let i = 0; i < w.length; i++) {
    if (!VOWELS.includes(w[i])) continue;
    n++;
    if (i + 1 < w.length && DIGRAPH.has(w[i] + w[i + 1])) i++;
  }
  return n;
}
function checkGreek(str, at) {
  if (!GREEK.test(str)) return;
  if (/[\u1F00-\u1FFF]/.test(str)) err(at, `polytonic letter in "${str}"`);
  if (/[\u0300-\u036F]/.test(str)) err(at, `combining accent in "${str}" (use the single accented letter)`);
  const greekLetters = (str.match(/[\u0370-\u03FF]/g) || []).length;
  const latinLetters = (str.match(/[A-Za-z]/g) || []).length;
  if (str.includes('?') && greekLetters > 0 && latinLetters === 0) err(at, `"?" in Greek text (the Greek question mark is ;): "${str}"`);
  // Endings quoted in grammar notes (-ουμε, -θηκα) and English possessives (Ελένη's) are not words to check.
  str = str.replace(/(^|[\s(\/,:;→])-[\u0370-\u03FF]+/g, '$1 ').replace(/([\u0370-\u03FF])['’]s\b/g, '$1');
  for (const raw of str.split(/[\s,.;:!·«»"“”()\[\]{}<>\/—–\-…→=+*_|0-9€%]+/)) {
    if (!raw || !GREEK.test(raw)) continue;
    if (/[A-Za-z]/.test(raw)) { err(at, `Latin and Greek letters mixed in "${raw}"`); continue; }
    if (/['’΄᾽]$/.test(raw) || /^['’]/.test(raw)) continue; // elided: γι', απ', σ', 'ρθω
    const w = raw.replace(/['’]/g, '');
    if (w === w.toUpperCase() && w.length > 1) continue; // all capitals: signs
    const lower = w.toLowerCase();
    if (lower.length === 1 || ONE_SYLLABLE.has(lower)) continue;
    if (![...lower].some((c) => VOWELS.includes(c))) continue; // letter pairs quoted in the letters drill: τσ, μπ, ντ
    const accents = (lower.match(/[άέήίόύώΐΰ]/g) || []).length;
    const syl = syllables(lower);
    if (syl >= 2 && accents === 0) err(at, `no stress mark on "${raw}"`);
    if (syl === 1 && accents > 0 && !['πού', 'πώς', 'ή', 'γιού', 'πιά'].includes(lower)) warn(at, `stress mark on one-syllable word "${raw}"`);
    if (accents > 2) err(at, `too many stress marks on "${raw}"`);
    if (/σ$/.test(lower) && lower.length > 1) err(at, `final σ should be ς in "${raw}"`);
    if (/ς./.test(lower)) err(at, `ς inside a word in "${raw}"`);
  }
}
const privateTerms = fs.existsSync(P('.private-terms')) ? fs.readFileSync(P('.private-terms'), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => new RegExp(l, 'i')) : [];
function walkStrings(v, at, skipKeys = new Set(['id', 'test', 'grammarId', 'voice', 'type', 'kind', 'skill', 'g', 'mark', 'role', 'time', 'pos', 'tone', 'style', 'pic'])) {
  if (typeof v === 'string') {
    // Course text is Greek and Latin script only. Extra terms that must never appear can be listed, one pattern per line, in the local file .private-terms (not published).
    if (/[\u0400-\u052F\u0590-\u08FF\u3040-\u30FF\u4E00-\u9FFF]/.test(v)) err(at, 'text in a script the course does not use');
    for (const re of privateTerms) if (re.test(v)) err(at, 'contains a term listed in .private-terms');
    return checkGreek(v, at);
  }
  if (Array.isArray(v)) return v.forEach((x, i) => walkStrings(x, `${at}[${i}]`, skipKeys));
  if (v && typeof v === 'object') for (const k of Object.keys(v)) if (!skipKeys.has(k) && k !== 'items' || (k === 'items' && Array.isArray(v[k]) && typeof v[k][0] === 'object')) walkStrings(v[k], `${at}.${k}`, skipKeys);
}

// ---------- the visuals of a pattern: every block has the fields its type needs, and nothing is too long for a phone ----------
function checkShow(f, p) {
  if (!p) return;
  const mapped = (p.examples || []).some((e) => e.parts || e.time), show = p.show || [];
  if (p.rule && !show.length && !mapped) err(f, 'pattern has a rule line but no visual');
  if ((show.length || mapped) && !p.rule) err(f, 'pattern with a visual needs a rule line');
  if (show.filter((b) => b.type === 'pick').length > 1) err(f, 'pattern: one quick check at most');
  const POS = ['in', 'next', 'front', 'behind', 'opposite', 'to', 'from', 'until', 'corner', 'straight', 'left', 'right'];
  show.forEach((b, i) => {
    const bad = (m) => err(f, `pattern visual ${i + 1} (${b.type}): ${m}`);
    const str = (o, k, max, need = true) => { const v = o == null ? undefined : o[k]; if (v == null) { if (need) bad(`"${k}" is missing`); return; } if (typeof v !== 'string' || !v.trim()) bad(`"${k}" must be text`); else if (v.length > max) bad(`"${k}" is longer than ${max} characters: ${v}`); };
    const mark = (o) => { if (o && o.mark != null && !(typeof o.el === 'string' && o.el.includes(o.mark))) bad(`"${o.mark}" is not inside "${o.el}"`); };
    const pic = (o) => { if (o && o.pic != null && (typeof o.pic !== 'string' || /[\p{L}\p{N}]/u.test(o.pic.replace(/\uFE0F|\u20E3/g, '').replace(/[0-9#*]/g, '')))) bad(`"pic" must be emoji only`); };
    const list = (k, min, max) => { const v = b[k]; if (!Array.isArray(v) || v.length < min || v.length > max) { bad(`"${k}" needs ${min} to ${max} entries`); return []; } return v; };
    const one = (v, set, k) => { if (!set.includes(v)) bad(`"${k}" must be one of: ${set.join(', ')}`); };
    const only = (o, keys) => { for (const k of Object.keys(o || {})) if (!keys.includes(k)) bad(`unknown field "${k}"`); };
    if (b.type === 'forms') { only(b, ['type', 'items']); for (const o of list('items', 2, 8)) { only(o, ['from', 'el', 'en', 'mark', 'pic']); str(o, 'el', 22); str(o, 'en', 24); str(o, 'from', 16, false); mark(o); pic(o); } }
    else if (b.type === 'table') {
      only(b, ['type', 'cols', 'rows']);
      const cols = list('cols', 2, 3); for (const c of cols) { only(c, ['h', 'sub', 'tone']); str(c, 'h', 12); str(c, 'sub', 14, false); if (c.tone != null) one(c.tone, ['m', 'f', 'n', 'none'], 'tone'); }
      for (const r of list('rows', 1, 5)) { only(r, ['label', 'cells']); str(r, 'label', 28, false); if (!Array.isArray(r.cells) || r.cells.length !== cols.length) { bad('each row needs one cell per column (null for an empty cell)'); continue; }
        for (const c of r.cells) if (c != null) { only(c, ['el', 'en', 'mark', 'pic']); str(c, 'el', cols.length === 3 ? 13 : 20); str(c, 'en', cols.length === 3 ? 14 : 22, false); mark(c); pic(c); } }
    } else if (b.type === 'choice') { only(b, ['type', 'items']); for (const o of list('items', 2, 3)) { only(o, ['el', 'en', 'mark', 'pic', 'when', 'ex']); str(o, 'el', 22); str(o, 'en', 28, false); str(o, 'when', 64); mark(o); pic(o);
      if (o.ex != null) { if (!Array.isArray(o.ex) || o.ex.length < 1 || o.ex.length > 2) bad('"ex" needs 1 or 2 entries'); else for (const x of o.ex) { only(x, ['el', 'en', 'mark']); str(x, 'el', 28); str(x, 'en', 34); mark(x); } } } }
    else if (b.type === 'frame') { only(b, ['type', 'before', 'after', 'en', 'options']); str(b, 'before', 22, false); str(b, 'after', 22, false); str(b, 'en', 30);
      if (!b.before && !b.after) bad('needs "before" or "after"'); if (typeof b.en === 'string' && b.en.split('…').length !== 2) bad('"en" needs exactly one … where the swapped word goes');
      for (const o of list('options', 3, 6)) { only(o, ['el', 'en', 'pic']); str(o, 'el', 18); str(o, 'en', 22); pic(o); if (((b.before || '') + ' ' + (o.el || '') + ' ' + (b.after || '')).trim().length > 36) bad(`the sentence with "${o.el}" is longer than 36 characters`); } }
    else if (b.type === 'steps') { only(b, ['type', 'style', 'items']); if (b.style != null) one(b.style, ['path', 'scale'], 'style');
      for (const o of list('items', 2, 6)) { only(o, ['label', 'el', 'en', 'mark', 'level']); str(o, 'label', 22, false); str(o, 'el', 34); str(o, 'en', 44); mark(o);
        if (b.style === 'scale' ? !(Number.isInteger(o.level) && o.level >= 0 && o.level <= 4) : o.level != null) bad(b.style === 'scale' ? 'a scale needs "level" 0 to 4 on every entry' : '"level" belongs to style "scale"'); } }
    else if (b.type === 'place') { only(b, ['type', 'items']); for (const o of list('items', 2, 8)) { only(o, ['pos', 'el', 'en', 'mark']); one(o.pos, POS, 'pos'); str(o, 'el', 22); str(o, 'en', 22); mark(o); } }
    else if (b.type === 'clock') { only(b, ['type', 'items']); for (const o of list('items', 2, 6)) { only(o, ['h', 'm', 'el', 'en', 'mark']); if (!(Number.isInteger(o.h) && o.h >= 1 && o.h <= 12)) bad('"h" is the hour, 1 to 12'); if (![undefined, 0, 15, 30, 45].includes(o.m)) bad('"m" is 0, 15, 30 or 45'); str(o, 'el', 24); str(o, 'en', 22); mark(o); } }
    else if (b.type === 'talk') { only(b, ['type', 'lines']); for (const o of list('lines', 2, 8)) { only(o, ['who', 'el', 'en', 'mark', 'note', 'pic']); one(o.who, ['a', 'b'], 'who'); str(o, 'el', 40); str(o, 'en', 48); str(o, 'note', 28, false); mark(o); pic(o); if (o.pic && !o.note) bad('a picture goes with a note'); } }
    else if (b.type === 'signs') { only(b, ['type', 'items']); for (const o of list('items', 2, 5)) { only(o, ['el', 'en', 'mark', 'tone']); one(o.tone, ['rent', 'sale', 'no', 'info'], 'tone'); str(o, 'el', 28); str(o, 'en', 36); mark(o); } }
    else if (b.type === 'letter') { only(b, ['type', 'parts']); for (const o of list('parts', 3, 7)) { only(o, ['label', 'el', 'en']); str(o, 'label', 12); str(o, 'el', 64); str(o, 'en', 72); } }
    else if (b.type === 'pick') { only(b, ['type', 'q', 'options', 'items']); str(b, 'q', 40); const opts = list('options', 2, 3); for (const o of opts) if (typeof o !== 'string' || !o || o.length > 20) bad('each option is text of at most 20 characters');
      for (const o of list('items', 2, 4)) { only(o, ['el', 'mark', 'a']); str(o, 'el', 30); mark(o); if (!(Number.isInteger(o.a) && o.a >= 0 && o.a < opts.length)) bad('"a" is the number of the right option, counting from 0'); }
      if (new Set(b.items.map((o) => o.a)).size < 2) bad('the right answers must not all be the same option'); }
    else bad('unknown type');
  });
}

// ---------- load ----------
const syllabus = fs.existsSync(P('course', 'syllabus.json')) ? readJSON(P('course', 'syllabus.json')) : { weeks: [] };
const sylDay = new Map();
for (const w of syllabus.weeks) for (const d of w.days) sylDay.set(d.id, { ...d, week: w });
walkStrings(syllabus, 'syllabus');
const dayFiles = fs.existsSync(P('course', 'days')) ? fs.readdirSync(P('course', 'days')).filter((f) => f.endsWith('.json')).sort() : [];
const days = [];
for (const f of dayFiles) {
  try { days.push({ f, d: readJSON(P('course', 'days', f)) }); } catch (e) { err(f, `not valid JSON: ${e.message}`); }
}
const order = (id) => (/^w\d\dd\d$/.test(id) ? Number(id.slice(1, 3)) * 10 + Number(id[4]) : 9999);
const itemDay = new Map(); // item id -> day order
const itemInfo = new Map();
for (const { f, d } of days) for (const it of d.items || []) {
  if (itemDay.has(it.id)) err(f, `item id ${it.id} is used twice`);
  itemDay.set(it.id, order(d.id)); itemInfo.set(it.id, it);
}
const words = (s) => String(s).trim().split(/\s+/).filter(Boolean).length;
const textLen = (t) => (typeof t === 'string' ? t : t && t.en);
const needsSay = (el) => /[→…\/]|\.\.\./.test(el);

function collectRefs(node, out = []) { // every `items: [ids]` reference inside a step
  if (Array.isArray(node)) node.forEach((x) => collectRefs(x, out));
  else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) {
    if (k === 'items' && Array.isArray(v) && v.every((x) => typeof x === 'string')) out.push(...v); else collectRefs(v, out);
  }
  return out;
}
function checkQuestions(qs, at) {
  (qs || []).forEach((q, i) => {
    const w = `${at}[${i}]`;
    if ((q.type === 'mc' || q.type === 'gap') && !(q.answer < q.options.length)) err(w, 'answer index is outside the options');
    if (q.type === 'mc' && !q.q && !q.audio) err(w, 'mc needs q or audio');
    if (q.type === 'mc' && 'audio' in q && !q.audio.trim()) err(w, 'audio card without audio text');
    if (q.type === 'gap' && (q.el.match(/___/g) || []).length !== 1) err(w, 'gap must contain ___ exactly once');
    if ((q.type === 'mc' || q.type === 'gap') && new Set(q.options).size !== q.options.length) err(w, 'duplicate options');
  });
}

// ---------- 3. day files ----------
for (const { f, d } of days) {
  if (only.length && !only.includes(f.slice(0, 3))) continue;
  const out = [];
  check(d, schema, f, out);
  out.forEach((m) => errors.push(m));
  if (out.length) continue; // structure is wrong; later checks would only add noise
  walkStrings(d, f);
  // Sentence maps: the blocks, read in order, must be the example itself, and a highlighted ending must be inside its block.
  checkShow(f, (d.sessionA || {}).pattern);
  for (const [i, ex] of (((d.sessionA || {}).pattern || {}).examples || []).entries()) {
    if (!ex.parts) continue;
    const flat = (t) => String(t).replace(/[.,;!?…·«»]/g, '').replace(/\s+/g, ' ').trim();
    if (flat(ex.parts.map((p) => p.el).join(' ')) !== flat(ex.el)) err(f, `pattern example ${i + 1}: the blocks do not add up to the sentence`);
    for (const p of ex.parts) if (p.mark && !p.el.includes(p.mark)) err(f, `pattern example ${i + 1}: "${p.mark}" is not inside "${p.el}"`);
  }
  if (`${d.id}.json` !== f) err(f, `id ${d.id} does not match the file name`);
  const A = d.sessionA, B = d.sessionB, syl = sylDay.get(d.id), today = order(d.id);
  const lesson = d.kind === 'lesson';

  // items match the syllabus exactly (the syllabus is the single source of truth)
  if (!syl) err(f, 'day is not in the syllabus');
  else {
    if (syl.kind !== d.kind) err(f, `kind is ${d.kind} but the syllabus says ${syl.kind}`);
    if (syl.items.length !== d.items.length) err(f, `has ${d.items.length} items; the syllabus lists ${syl.items.length}`);
    syl.items.forEach((s, i) => {
      const it = d.items[i];
      if (!it) return;
      if (it.id !== s.id) err(f, `item ${i + 1} should have id ${s.id}`);
      if (it.el !== s.el) err(f, `item ${it.id} el "${it.el}" differs from the syllabus "${s.el}"`);
      if (it.type !== s.type) err(f, `item ${it.id} type ${it.type} differs from the syllabus ${s.type}`);
    });
  }
  for (const it of d.items) {
    if (needsSay(it.el) && !it.say) err(f, `item ${it.id} "${it.el}" has symbols that cannot be spoken; add say`);
    if (it.reg === 'vulgar' && !it.passive) err(f, `item ${it.id} is vulgar and must have passive: true`);
  }

  // required steps
  if (lesson) {
    for (const k of ['listen', 'pattern', 'sayIt', 'build']) if (!A[k]) err(f, `lesson day needs sessionA.${k}`);
    for (const k of ['talk', 'mission', 'write', 'read']) if (!B[k]) err(f, `lesson day needs sessionB.${k}`);
    if (d.week <= 2 && !A.letters) err(f, 'weeks 1-2 need the letters drill');
    if (d.week > 2 && A.letters) err(f, 'no letters drill after week 2');
    if (!d.grammarId) err(f, 'lesson day needs grammarId'); else if (syl && syl.grammar && syl.grammar.id !== d.grammarId) err(f, `grammarId should be ${syl.grammar.id}`);
  } else if (!A.test && !A.exam && !B.exam) err(f, 'review day needs a test or an exam step');

  // timings
  const mins = (s) => Object.values(s).reduce((n, x) => n + (x && x.minutes ? x.minutes : 0), 0);
  const a = mins(A), b = mins(B);
  if (a + b < 80 || a + b > 100) err(f, `timings add up to ${a + b} minutes (A ${a}, B ${b}); should be about 90`);
  if (lesson && d.id !== 'w01d1' && (a < 38 || a > 52)) warn(f, `session A is ${a} minutes; aim for about 45`);
  if (d.id !== 'w01d1' && A.review.minutes < 5 && d.id !== 'w12d5') err(f, 'every day starts with retrieval: review needs at least 5 minutes');

  // references: introduced on or before this day
  for (const [name, step] of [...Object.entries(A), ...Object.entries(B)]) {
    for (const ref of collectRefs(step)) {
      if (!itemDay.has(ref)) err(f, `${name}: unknown item ${ref}`);
      else if (itemDay.get(ref) > today) err(f, `${name}: item ${ref} is used before it is taught`);
    }
  }
  checkQuestions(A.listen && A.listen.questions, `${f} listen.questions`);
  checkQuestions(A.build && A.build.drills, `${f} build.drills`);
  checkQuestions(B.read && B.read.questions, `${f} read.questions`);
  for (const sec of (A.test && A.test.sections) || []) checkQuestions(sec.questions, `${f} test.${sec.skill}`);
  if (A.listen) for (const i of A.listen.shadow) if (i >= A.listen.lines.length) err(f, `listen.shadow index ${i} is outside the dialogue`);
  if (A.listen && !A.listen.lines.some((l) => l.s === 'A') ) err(f, 'listen needs lines from speaker A');
  if (A.listen && !A.listen.lines.some((l) => l.s === 'B')) err(f, 'listen needs two speakers');
  if (A.pattern && words(A.pattern.explain) > 80) err(f, `pattern.explain is ${words(A.pattern.explain)} words; the limit is 80`);
  for (const k of ['diagnostic', 'exam']) for (const s of [A, B]) if (s[k] && !fs.existsSync(P('course', 'tests', `${s[k].test}.json`))) warn(f, `${k} refers to test "${s[k].test}", which does not exist yet`);

  if (lesson && A.sayIt && A.build) {
    // every new item is practised: hear, understand, manipulate, use
    const practised = new Set([...collectRefs(A.sayIt), ...collectRefs(A.build), ...collectRefs(A.listen || {})]);
    const produced = new Set(collectRefs(A.sayIt));
    for (const it of d.items) {
      if (it.passive) { if (produced.has(it.id)) err(f, `passive item ${it.id} must not be a Say-it target`); continue; }
      if (!practised.has(it.id)) err(f, `new item ${it.id} "${it.el}" is never practised in listen, sayIt or build`);
    }
    // spacing: items from the syllabus's come-back days return today
    const back = (syl && syl.recycle && syl.recycle.days) || [];
    const refs = [...collectRefs(A.sayIt), ...collectRefs(A.build)];
    for (const bd of back) {
      const n = new Set(refs.filter((r) => r.startsWith(bd + '-'))).size;
      if (n < 3) err(f, `spacing: only ${n} items from ${bd} come back in sayIt/build; at least 3 are required`);
    }
    const oldShare = refs.filter((r) => !r.startsWith(d.id + '-')).length / Math.max(1, refs.length);
    if (today > 20 && oldShare < 0.25) warn(f, `only ${Math.round(oldShare * 100)}% of practised items are old; cues should mix new and old`);
  }
  // Greek share of instructions (rough): how many instruction texts are {el,en} objects
  if (syl) {
    const texts = [];
    const grab = (o) => { if (!o) return; for (const k of ['title', 'setting', 'task', 'intro', 'retell']) if (k in o) texts.push(o[k]); for (const k of ['goals', 'selfCheck', 'checklist']) if (Array.isArray(o[k])) texts.push(...o[k]); };
    [...Object.values(A), ...Object.values(B)].forEach(grab);
    const share = Math.round((100 * texts.filter((t) => typeof t === 'object').length) / Math.max(1, texts.length));
    const target = syl.week.greekShare;
    if (texts.length && Math.abs(share - target) > 20) warn(f, `Greek share of instructions is about ${share}%; the syllabus target for this week is ${target}%`);
  }
}

// ---------- 4. tests and Athens pack ----------
const sectionSchema = schema.$defs.test.properties.sections;
const athensEl = new Map([...itemInfo].map(([id, it]) => [String(it.el || '').toLowerCase(), id]));
for (const dir of ['tests', 'athens']) {
  if (!fs.existsSync(P('course', dir))) continue;
  for (const f of fs.readdirSync(P('course', dir)).filter((x) => x.endsWith('.json')).sort()) {
    let t; try { t = readJSON(P('course', dir, f)); } catch (e) { err(f, `not valid JSON: ${e.message}`); continue; }
    if (`${t.id}.json` !== f) err(f, `id ${t.id} does not match the file name`);
    walkStrings(t, f);
    const out = [];
    if (dir === 'tests') {
      for (const k of ['id', 'kind', 'title', 'intro', 'minutes', 'sections']) if (!(k in t)) out.push(`${f}: missing "${k}"`);
      if (t.sections) check(t.sections, sectionSchema, `${f}.sections`, out);
      out.forEach((m) => errors.push(m));
      if (out.length) continue;
      const limit = { 'checkpoint-1': 46, 'checkpoint-2': 86 }[t.id] || 9999;
      for (const sec of t.sections) {
        checkQuestions(sec.questions, `${f} ${sec.skill}`);
        for (const ref of collectRefs(sec)) {
          if (!itemDay.has(ref)) { if (dayFiles.length >= 72) err(f, `unknown item ${ref}`); }
          else if (itemDay.get(ref) > limit) err(f, `item ${ref} is beyond what this test may cover`);
        }
      }
      if (t.kind === 'mock') for (const sk of ['reading', 'listening', 'writing', 'speaking']) if (!t.sections.some((s) => s.skill === sk)) err(f, `mock exam has no ${sk} paper`);
    } else {
      for (const k of ['id', 'group', 'title', 'canDo', 'items', 'listen', 'sayIt', 'talk']) if (!(k in t)) out.push(`${f}: missing "${k}"`);
      if (!out.length) {
        check(t.listen, schema.$defs.listen, `${f}.listen`, out);
        check(t.talk, schema.$defs.talk, `${f}.talk`, out);
        (t.items || []).forEach((it, i) => {
          if (!new RegExp(`^${t.id}-\\d\\d$`).test(it.id || '')) out.push(`${f}: item ${i + 1} id must look like ${t.id}-01`);
          for (const k of ['type', 'el', 'en']) if (!it[k]) out.push(`${f}: item ${i + 1} missing ${k}`);
          if (itemInfo.has(it.id)) out.push(`${f}: item id ${it.id} is used twice`);
          itemInfo.set(it.id, it);
        });
        const ids = new Set((t.items || []).map((i) => i.id));
        for (const c of (t.sayIt && t.sayIt.cues) || []) for (const r of c.items || []) if (!ids.has(r) && !itemDay.has(r) && !itemInfo.has(r)) out.push(`${f}: sayIt uses unknown item ${r}`);
        checkQuestions(t.listen && t.listen.questions, `${f} listen.questions`);
        for (const r of collectRefs(t.listen)) if (!ids.has(r) && !itemDay.has(r) && !itemInfo.has(r)) out.push(`${f}: listen uses unknown item ${r}`);
        for (const it of t.items || []) { const key = String(it.el || '').toLowerCase(); if (athensEl.has(key)) warn(f, `item ${it.id} «${it.el}» is already taught as ${athensEl.get(key)}`); else athensEl.set(key, it.id); }
      }
      out.forEach((m) => errors.push(m));
    }
  }
}

// ---------- pictures ----------
if (fs.existsSync(P('course', 'pics'))) {
  for (const f of fs.readdirSync(P('course', 'pics')).filter((x) => x.endsWith('.json')).sort()) {
    let m; try { m = readJSON(P('course', 'pics', f)); } catch (e) { err('pics/' + f, `not valid JSON: ${e.message}`); continue; }
    for (const [id, p] of Object.entries(m)) {
      if (!itemInfo.has(id)) err('pics/' + f, `picture for unknown item ${id}`);
      if (typeof p !== 'string' || !p || /[A-Za-z\u0370-\u03FF]/.test(p) || [...p].length > 12) err('pics/' + f, `picture for ${id} must be one to three emoji, no letters`);
    }
  }
}

// ---------- 5. completeness (only reported when checking everything) ----------
if (!only.length) {
  const missing = [];
  for (let w = 1; w <= 12; w++) for (let d = 1; d <= 6; d++) { const id = `w${String(w).padStart(2, '0')}d${d}`; if (!dayFiles.includes(`${id}.json`)) missing.push(id); }
  if (missing.length) warn('course', `${missing.length} of 72 day files are not written yet (${missing.slice(0, 6).join(', ')}${missing.length > 6 ? '…' : ''})`);
  for (const t of ['diagnostic', 'checkpoint-1', 'checkpoint-2', 'mock-a2']) if (!fs.existsSync(P('course', 'tests', `${t}.json`))) warn('course', `test ${t} is not written yet`);
}

for (const w of warnings) console.log('warning  ' + w);
for (const e of errors) console.log('ERROR    ' + e);
console.log(`\n${dayFiles.length} day files, ${itemDay.size} items checked: ${errors.length} errors, ${warnings.length} warnings`);
process.exit(errors.length ? 1 : 0);
