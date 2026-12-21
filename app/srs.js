// Spaced repetition. SM-2 style: fixed first steps (1, 3, 7 days), then interval x ease.
// Every item is tracked at three levels: 0 recognise (hear Greek, know the meaning), 1 recall (English cue, say the Greek),
// 2 use (make your own sentence). Success promotes, two misses in a row demote. Days are whole calendar days (integers).
(function (root) {
  const LEVELS = ['recognise', 'recall', 'use'];

  function newCard(today) {
    return { l: 0, s: 0, iv: 0, ef: 2.2, due: today + 1, n: 0, x: 0, f: 0, st: [[0, 0], [0, 0], [0, 0]] };
  }

  // g: 0 = missed, 1 = got it, 2 = easy. Mutates and returns the card.
  function grade(c, g, today, opt) {
    opt = opt || {};
    if (!c.st) c.st = [[0, 0], [0, 0], [0, 0]];
    if (g === 0) {
      c.st[c.l][1]++;
      c.x++;
      c.ef = Math.max(1.3, +(c.ef - 0.2).toFixed(2));
      if (c.f && c.l > 0) c.l--; // second miss in a row: step down a level
      c.f = 1; c.s = 0; c.iv = 1; c.due = today + 1;
      return c;
    }
    c.st[c.l][0]++;
    c.f = 0; c.s++; c.n++;
    if (g === 2) c.ef = Math.min(3, +(c.ef + 0.1).toFixed(2));
    let iv = c.iv < 1 ? 1 : c.iv < 3 ? 3 : c.iv < 7 ? 7 : Math.round(c.iv * c.ef);
    if (g === 2) iv = Math.max(iv + 1, Math.round(iv * 1.3));
    if (!opt.passive) {
      if (c.l === 0 && c.s >= 2) { c.l = 1; c.s = 0; iv = Math.min(iv, 3); }
      else if (c.l === 1 && c.s >= 2 && iv >= 7) { c.l = 2; c.s = 0; iv = Math.max(3, Math.round(iv * 0.6)); }
    }
    c.iv = iv; c.due = today + iv;
    return c;
  }

  // Diagnostic: the learner already knows this item. Start at recall with a longer first gap.
  function known(today) {
    const c = newCard(today);
    c.l = 1; c.s = 1; c.iv = 4; c.due = today + 4; c.n = 1; c.st[0][0] = 1;
    return c;
  }

  // Struggled with it in conversation: comes back tomorrow, without counting as a second miss.
  function struggled(c, today) {
    c.x++; c.s = 0; c.iv = 1; c.due = today + 1;
    return c;
  }

  // Ids due today, most overdue first, then the ones missed most often.
  function due(deck, today, cap) {
    const ids = Object.keys(deck).filter((id) => deck[id].due <= today);
    ids.sort((a, b) => deck[a].due - deck[b].due || deck[b].x - deck[a].x || (a < b ? -1 : 1));
    return cap ? ids.slice(0, cap) : ids;
  }

  function dueCount(deck, day) {
    let n = 0;
    for (const id in deck) if (deck[id].due <= day) n++;
    return n;
  }

  // The weakest items: missed at least once, most misses first.
  function weak(deck, n) {
    return Object.keys(deck).filter((id) => deck[id].x > 0)
      .sort((a, b) => deck[b].x - deck[a].x || deck[a].due - deck[b].due).slice(0, n);
  }

  function levelCounts(deck) {
    const out = [0, 0, 0];
    for (const id in deck) out[deck[id].l]++;
    return out;
  }

  const api = { LEVELS, newCard, grade, known, struggled, due, dueCount, weak, levelCounts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.G = root.G || {}).srs = api;
})(typeof window !== 'undefined' ? window : globalThis);
