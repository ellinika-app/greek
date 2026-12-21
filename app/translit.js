// Greek spelling -> pronunciation in English letters (weeks 1-2 only, shown behind a tap).
// Greek spelling is regular enough that rules do this reliably; the audio is always the authority.
(function (root) {
  const ACC = { 'ά': 'α', 'έ': 'ε', 'ή': 'η', 'ί': 'ι', 'ό': 'ο', 'ύ': 'υ', 'ώ': 'ω', 'ΐ': 'ι', 'ΰ': 'υ' };
  const DIA = 'ϊϋΐΰ';
  const VOWELS = 'αεηιουω';
  const VOICELESS = 'θκξπστφχψ';
  const CONS = { 'β': 'v', 'γ': 'gh', 'δ': 'dh', 'ζ': 'z', 'θ': 'th', 'κ': 'k', 'λ': 'l', 'μ': 'm', 'ν': 'n', 'ξ': 'ks', 'π': 'p', 'ρ': 'r', 'σ': 's', 'τ': 't', 'φ': 'f', 'χ': 'h', 'ψ': 'ps' };
  const ACUTE = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú' };

  function word(w) {
    const cs = [...w.toLowerCase()].map((ch) => ({
      c: ACC[ch] || (ch === 'ϊ' ? 'ι' : ch === 'ϋ' ? 'υ' : ch === 'ς' ? 'σ' : ch),
      acc: ch in ACC, dia: DIA.includes(ch),
    }));
    const at = (i) => cs[i] && cs[i].c;
    const isV = (i) => !!cs[i] && VOWELS.includes(cs[i].c);
    // The vowel sound starting at i: { out, len, acc, front, isI, tail } or null.
    function vowel(i) {
      const a = cs[i], b = cs[i + 1];
      if (!a || !VOWELS.includes(a.c)) return null;
      if (b && !a.acc && !b.dia && !a.dia) {
        const pair = a.c + b.c;
        const v = (out, front, isI) => ({ out, len: 2, acc: b.acc, front, isI: !!isI, two: out.length === 2 });
        if (pair === 'αι') return v('e', true);
        if (pair === 'ει' || pair === 'οι' || pair === 'υι') return v('i', true, true);
        if (pair === 'ου') return v('ou', false);
        if (pair === 'αυ' || pair === 'ευ' || pair === 'ηυ') {
          const nx = at(i + 2);
          const tail = !nx || VOICELESS.includes(nx) ? 'f' : 'v';
          return { out: pair[0] === 'α' ? 'a' : pair[0] === 'ε' ? 'e' : 'i', len: 2, acc: b.acc, front: pair[0] !== 'α', isI: false, tail };
        }
      }
      const m = { 'α': 'a', 'ε': 'e', 'η': 'i', 'ι': 'i', 'υ': 'i', 'ο': 'o', 'ω': 'o' }[a.c];
      return { out: m, len: 1, acc: a.acc, front: m === 'e' || m === 'i', isI: m === 'i' };
    }
    const emitV = (v) => {
      let s = v.out;
      if (v.acc) s = s === 'ou' ? 'oú' : ACUTE[s] || s;
      return s + (v.tail || '');
    };
    const plain = /^(μπ|ντ|γκ)/.test(cs.map((x) => x.c).join(''));
    let out = '';
    for (let i = 0; i < cs.length;) {
      const c = at(i), n = at(i + 1);
      const v = vowel(i);
      if (v) { out += emitV(v); i += v.len; continue; }
      if (c === 'γ') {
        // γγ is ng (φεγγάρι), except before ν where it is a plain gh: συγγνώμη = sighnómi.
        if (n === 'γ') { out += at(i + 2) === 'ν' ? 'gh' : 'ng'; i += 2; continue; }
        if (n === 'κ') { out += i === 0 || plain ? 'g' : 'ng'; i += 2; continue; }
        if (n === 'χ') { out += 'nh'; i += 2; continue; }
        if (n === 'ξ') { out += 'nks'; i += 2; continue; }
        const nv = vowel(i + 1);
        if (nv && nv.front) {
          out += 'y';
          // γ + unstressed i + vowel: the i is only a glide (γεια = ya, γιαγιά = yayá)
          if (nv.isI && !nv.acc && isV(i + 1 + nv.len)) { i += 1 + nv.len; continue; }
        } else out += 'gh';
        i += 1; continue;
      }
      if (c === 'μ' && n === 'π') { out += i === 0 || plain ? 'b' : 'mb'; i += 2; continue; }
      if (c === 'ν' && n === 'τ') { out += i === 0 || plain ? 'd' : 'nd'; i += 2; continue; }
      if (c === 'τ' && n === 'σ') { out += 'ts'; i += 2; continue; }
      if (c === 'τ' && n === 'ζ') { out += 'dz'; i += 2; continue; }
      if (c === 'σ' && n && 'βγδμ'.includes(n)) { out += 'z'; i += 1; continue; }
      if (CONS[c]) { out += CONS[c]; i += c === n ? 2 : 1; continue; }
      out += cs[i].c; i += 1;
    }
    const first = w[0];
    if (first !== first.toLowerCase()) out = out[0].toUpperCase() + out.slice(1);
    return out;
  }

  function translit(text) {
    return String(text)
      .replace(/[\u0370-\u03ff\u1f00-\u1fff]+/g, word)
      .replace(/;/g, '?').replace(/·/g, ';').replace(/[«»]/g, '"');
  }

  const api = { translit };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.G = root.G || {}).translit = translit;
})(typeof window !== 'undefined' ? window : globalThis);
