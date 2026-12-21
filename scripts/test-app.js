#!/usr/bin/env node
// Unit tests for the app's pure logic. Run: node scripts/test-app.js
const assert = require('assert');
const path = require('path');
const app = (f) => require(path.join(__dirname, '..', 'app', f));
const { translit } = app('translit.js');
const srs = app('srs.js');
const prompt = app('prompt.js');
let n = 0;
const t = (name, fn) => { fn(); n++; };

// --- transliteration ---
const TR = {
  'καλημέρα': 'kaliméra', 'ευχαριστώ': 'efharistó', 'γεια σου': 'ya sou', 'τι κάνεις': 'ti kánis', 'αυτός': 'aftós',
  'μπαμπάς': 'babás', 'παππούς': 'papoús', 'οικογένεια': 'ikoyénia', 'συγγνώμη': 'sighnómi', 'φεγγάρι': 'fengári',
  'γιαγιά': 'yayá', 'πέντε': 'pénde', 'τσάι': 'tsái', 'Τι κάνεις;': 'Ti kánis?', 'καληνύχτα': 'kaliníhta',
  'ναι': 'ne', 'όχι': 'óhi', 'θείος': 'thíos', 'παιδί': 'pedhí', 'ψωμί': 'psomí', 'εντάξει': 'endáksi',
  'αγόρι': 'aghóri', 'γάλα': 'ghála', 'Ελένη': 'Eléni', 'εύκολο': 'éfkolo', 'αύριο': 'ávrio', 'κόσμος': 'kózmos',
};
for (const el in TR) t(`translit ${el}`, () => assert.strictEqual(translit(el), TR[el]));

// --- scheduler ---
t('new card is due tomorrow at recognise', () => {
  const c = srs.newCard(100);
  assert.strictEqual(c.due, 101); assert.strictEqual(c.l, 0);
});
t('intervals 1, 3, 7 then growing; promotes recognise -> recall -> use', () => {
  const c = srs.newCard(100);
  let day = 101; const ivs = []; const lv = []; let useDay = 0;
  for (let i = 0; i < 6; i++) { srs.grade(c, 1, day); ivs.push(c.iv); lv.push(c.l); if (c.l === 2 && !useDay) useDay = day; day = c.due; }
  assert.deepStrictEqual(ivs.slice(0, 2), [1, 3]);
  assert.strictEqual(lv[1], 1, 'recall after two successes');
  assert.ok(useDay && useDay - 100 <= 14, 'reaches use within two weeks of steady success');
  assert.ok(ivs[5] > ivs[4] && ivs[5] >= 30, 'intervals keep growing');
});
t('a miss comes back tomorrow; two misses in a row step down a level', () => {
  const c = srs.newCard(100);
  srs.grade(c, 1, 101); srs.grade(c, 1, 102);
  assert.strictEqual(c.l, 1);
  srs.grade(c, 0, 105);
  assert.strictEqual(c.due, 106); assert.strictEqual(c.l, 1); assert.strictEqual(c.x, 1);
  srs.grade(c, 0, 106);
  assert.strictEqual(c.l, 0);
  assert.ok(c.ef >= 1.3);
});
t('passive items never leave recognise', () => {
  const c = srs.newCard(100);
  for (let d = 101, i = 0; i < 8; i++) { srs.grade(c, 1, d, { passive: true }); d = c.due; }
  assert.strictEqual(c.l, 0);
});
t('known items start at recall with a longer gap', () => {
  const c = srs.known(100);
  assert.strictEqual(c.l, 1); assert.strictEqual(c.due, 104);
});
t('due list: most overdue first, capped', () => {
  const deck = { a: srs.newCard(100), b: srs.newCard(98), c: srs.newCard(110) };
  assert.deepStrictEqual(srs.due(deck, 101), ['b', 'a']);
  assert.deepStrictEqual(srs.due(deck, 101, 1), ['b']);
  assert.strictEqual(srs.dueCount(deck, 101), 2);
});
t('struggled items return tomorrow and count as weak', () => {
  const deck = { a: srs.newCard(100) };
  srs.grade(deck.a, 1, 101); srs.grade(deck.a, 1, 102);
  srs.struggled(deck.a, 103);
  assert.strictEqual(deck.a.due, 104);
  assert.deepStrictEqual(srs.weak(deck, 5), ['a']);
});

// --- talk prompt ---
t('prompt carries role, rules, opener, new and known words', () => {
  const talk = { minutes: 15, character: { name: 'θεία Ελένη', who: 'your aunt' }, setting: 'At her door.', goals: ['Greet her.'], opener: 'Κρις! Γεια σου!' };
  const p = prompt.build({ talk, week: 1, newItems: [{ el: 'καλημέρα' }], known: [{ el: 'ναι' }, { el: 'όχι' }] });
  for (const s of ['θεία Ελένη', 'At her door.', '«τέλος»', 'Κρις! Γεια σου!', 'καλημέρα', 'ναι · όχι', 'εσύ terms', 'ONE short sentence', 'Greet her.']) assert.ok(p.includes(s), s);
  const p2 = prompt.build({ talk: { ...talk, twist: 'The shop is closing.', character: { name: 'Ο φούρναρης', who: 'a baker', address: 'εσείς' } }, week: 11, known: [] });
  assert.ok(p2.includes('The shop is closing.')); assert.ok(p2.includes('with εσείς')); assert.ok(p2.includes('about A2'));
  assert.ok(prompt.voiceTest().includes('Γεια σου, Κρις'));
});

// --- illustrations (app/art.js needs a page, so it gets the two things it touches) ---
t('every illustration name in the schema has a drawing, and there are no extras', () => {
  global.window = { G: {} };
  global.document = { createElementNS: () => ({ a: {}, innerHTML: '', setAttribute(k, v) { this.a[k] = v; } }) };
  try {
    app('art.js');
    const G = global.window.G, names = require(path.join(__dirname, '..', 'course', 'schema.json')).properties.art.enum;
    assert.deepStrictEqual([...G.artNames].sort(), [...names].sort());
    for (const name of names) {
      const s = G.art(name);
      assert.ok(s && /<(path|circle|rect|ellipse)\b/.test(s.innerHTML), name + ' draws nothing');
      assert.ok(!/<text|<image|<script|href=|style=|\son[a-z]+=/.test(s.innerHTML), name + ' holds something other than shapes');
      assert.strictEqual(s.a['aria-hidden'], 'true'); assert.strictEqual(s.a.viewBox, '0 0 96 96'); assert.strictEqual(s.a['stroke-width'], '2.5');
    }
    for (const bad of [undefined, null, '', 'nope', 'constructor', 'toString']) assert.strictEqual(G.art(bad), null);
  } finally { delete global.window; delete global.document; }
});

console.log(`app unit tests: ${n} passed`);
