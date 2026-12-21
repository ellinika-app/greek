// Builds the text Chris pastes into a voice AI for the Talk step. Works in Claude, ChatGPT and Gemini.
(function (root) {
  const LEVEL = [
    [2, 'I am an absolute beginner in my first two weeks. Say ONE short sentence per turn, very slowly. Present tense only.', 1],
    [4, 'I am a beginner (weeks 3-4). One or two short sentences per turn, slowly. Present tense and simple questions; να and θα only in the simplest phrases.', 2],
    [6, 'I am at about A1 (weeks 5-6). Two short sentences per turn, slowly. I am starting to use the past tense and θα for the future.', 2],
    [8, 'I am at about A1+ (weeks 7-8). Two sentences per turn at a calm pace. Past, future, commands and simple να-clauses are fine.', 2],
    [10, 'I am approaching A2 (weeks 9-10). Two or three sentences per turn at a calm, natural pace. Tell me short stories and ask for mine.', 3],
    [99, 'I am at about A2 (weeks 11-12 and after). Up to three sentences per turn at a natural but unhurried pace. Change topic now and then and make me react.', 3],
  ];

  function levelFor(week) { return LEVEL.find((l) => week <= l[0]) || LEVEL[LEVEL.length - 1]; }
  const plain = (t) => (t && typeof t === 'object' ? t.en || t.el : t) || '';
  const list = (items) => items.map((i) => i.el).join(' · ');

  // o: { talk, week, newItems:[{el,en}], known:[{el}], minutes, about }
  // about = the learner's private notes from Settings. They stay on the phone; nothing personal is written here.
  function build(o) {
    const t = o.talk, ch = t.character || {};
    const address = ch.address || 'εσύ';
    const lv = levelFor(o.week || 1);
    const L = [];
    L.push('You are my Greek conversation partner. Play the role below and stay in it until I say «τέλος».');
    L.push('');
    L.push(`YOUR ROLE: ${ch.name}, ${ch.who}`);
    L.push(`THE SCENE: ${t.setting}`);
    L.push(`ME: Κρις (Chris), an adult learner of Greek. ${lv[1]}`);
    L.push(address === 'εσείς'
      ? 'FORM OF ADDRESS: I speak to you with εσείς, and you speak to me with εσείς, as strangers and staff do.'
      : 'FORM OF ADDRESS: we are on εσύ terms.');
    L.push('');
    L.push('RULES');
    L.push('1. Speak only Greek: the natural everyday Greek of Athens, never formal or textbook Greek.');
    L.push(`2. Keep every turn to ${lv[2] === 1 ? 'one short sentence' : 'at most ' + lv[2] + ' short sentences'}, spoken slowly and clearly.`);
    L.push('3. Use only words from MY WORDS below, plus names, numbers and obvious international words. If you need another word, say it a simpler way.');
    L.push('4. End every turn with one simple question, so that I have to speak.');
    L.push('5. If I get stuck or say «δεν καταλαβαίνω», repeat more slowly or more simply. If I still cannot answer, give me the Greek phrase I need and let me repeat it. Do not switch to English.');
    L.push('6. Do not correct me during the conversation. Understand me generously and keep it moving.');
    L.push(`7. Keep the conversation going for about ${o.minutes || t.minutes || 15} minutes, coming back to the goals in new ways.`);
    L.push('8. When I say «τέλος», leave the role and tell me in English: the 2 or 3 most useful corrections (what I said, then the correct Greek), and one thing I did well. Nothing else.');
    L.push('');
    L.push('WHAT I WANT TO MANAGE TODAY');
    for (const g of t.goals || []) L.push(`- ${plain(g)}`);
    const about = (o.about || '').trim();
    if (about) { L.push(''); L.push('FACTS ABOUT ME that I may want to talk about (ask me about them in simple Greek when it fits):'); L.push(about); }
    if (t.twist) { L.push(''); L.push(`A SURPRISE FOR ME (bring it in after a few turns, do not announce it): ${t.twist}`); }
    L.push('');
    L.push(`START NOW, in character, with exactly this line: «${t.opener}»`);
    if (o.newItems && o.newItems.length) {
      L.push('');
      L.push('TODAY\'S NEW WORDS (work each of them in at least once)');
      L.push(list(o.newItems));
    }
    L.push('');
    L.push('MY WORDS (everything I have learned so far)');
    L.push(o.known && o.known.length ? list(o.known) : '(only today\'s words)');
    return L.join('\n');
  }

  // A two-minute check of how well an app speaks Greek, used once on day 1.
  function voiceTest() {
    return [
      'I am testing how well you speak Greek aloud. Please speak only Greek, slowly, in a warm voice.',
      'Say exactly: «Γεια σου, Κρις! Τι κάνεις; Είμαι η θεία Ελένη.»',
      'Then wait for my answer. Whatever I say, reply: «Πολύ καλά! Θέλεις καφέ;» and wait again.',
      'Then say: «Μπράβο! Καληνύχτα, αγόρι μου!» and stop.',
    ].join('\n');
  }

  const api = { build, voiceTest, levelFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.G = root.G || {}).prompt = api;
})(typeof window !== 'undefined' ? window : globalThis);
