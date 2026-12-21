# Tests and the Athens pack

## Test files: `course/tests/<id>.json`

```
{ "id": "checkpoint-1", "kind": "checkpoint", "title": …, "intro": …, "minutes": 40, "passPercent": 60,
  "sections": [ { "skill": "listening", "title": …, "intro": …, "audio": [lines], "speakers": {…}, "text": [pairs], "questions": [ … ] }, … ] }
```

- `kind`: `diagnostic`, `checkpoint` or `mock`. `skill`: `listening`, `speaking`, `reading`, `writing` (and `letters` in early tests). Several sections may share a skill; the app scores per skill.
- A section may carry a recording (`audio`: dialogue lines with `s`, `el`, `en`, plus `speakers`) or a reading `text` (pairs of `el` and `en`) that its questions refer to. The transcript stays hidden until the section is marked. A single `mc` or `tf` may carry its own short `audio` string instead.
- Questions use the same types as lessons. Give `items` ids wherever a question tests specific items, so results feed the review schedule.
- A day runs a test through an `exam` step: `"exam": {"minutes": 40, "test": "checkpoint-1"}`; add `"skills": ["reading", "listening"]` to run only those sections.

### The four files
| id | Run from | Covers | Shape |
|---|---|---|---|
| `diagnostic` | w01d1 | placement | written; do not change the item ids it references |
| `checkpoint-1` | w04d6 `sessionA.exam` (about 30 min) | weeks 1-4 only | listening 8, speaking 10 cues + one 1-minute `speak`, reading one text with 6 questions, writing one 30-40 word message |
| `checkpoint-2` | w08d6 `sessionA.exam` (about 30 min) | weeks 1-8 only | listening 10, speaking 10 cues + one 90-second `speak`, reading two short texts with 8 questions, writing one 50-60 word message |
| `mock-a2` | w12d5 (reading, listening, writing) and w12d6 (speaking) | everything | the Ellinomatheia A2 format below |

### Mock A2: the official structure, with original content
Each paper is worth 25 marks; the learner needs 60% in every paper. Write original texts; copy only the structure and counts (source: the Centre for the Greek Language's A2 structure sheet, summarised in docs/research/c-a2-target.md if present).

- **Reading, 30 min, about 500 words in all.** Task 1: true / false, 7 items, on a text of about 140 words (for example small ads). Task 2: matching sentence halves, 6 items (use `match`, 6 pairs, or 6 `mc`). Task 3: multiple choice with 4 options, 6 items, on a text of about 120 words. Task 4: gap fill from a word bank, 6 items (`gap` questions sharing the same option set of words; give each gap 4 options).
- **Listening, 25 min, each recording played twice.** Task 1: match 6 short descriptions to what they describe (`mc` with `audio`; the official task uses pictures, here use short text labels). Task 2: 3-option multiple choice on a friendly dialogue, 6 items. Task 3: true / false on a monologue, 6 items. Task 4: note-taking on a formal dialogue, 7 notes (`notes` with 7 prompts).
- **Writing, 45 min.** Part A: a friendly letter or a description, 80 to 100 words (12 marks). Part B: a more formal text such as an email asking for information, 80 to 100 words (13 marks). Use `write` with `words`, `points`, a full model answer and a checklist that works as a marking guide.
- **Speaking, 12 min.** Part A: simple personal questions (use 6 to 8 `say`-style or `speak` prompts; keep them generic, no personal facts). Part B: a short monologue of about a minute (`speak`, with a model). Part C: a role play between two candidates with a role card (`speak`; the day's `talk` step sets the AI as the other candidate). Rubric lines for `speak`: got the message across; kept going without long silences; used the right tense; linked sentences with και, αλλά, γιατί; pronunciation understandable.

## Athens pack: `course/athens/aNN.json`

About 20 short scenarios for after week 12: real situations in Athens, Corfu and at the wedding. Each is a mini-lesson of about 15 minutes.

```
{ "id": "a01", "group": "Arriving", "title": "At the airport", "canDo": "…",
  "items": [ {"id": "a01-01", "type": "chunk", "el": …, "en": …}, … 6 to 10 items … ],
  "listen": { same shape as a day's listen },
  "sayIt": { "minutes": 5, "cues": [ 8 to 12 cues; "items" may reference a01-xx ids and any course item id ] },
  "talk": { same shape as a day's talk; set "address": "εσείς" where it applies; always include a "twist" } }
```

- Groups and scenarios (20): **Arriving**: airport and passport control; taxi from the airport; metro and tickets; arriving at the family home. **Eating and drinking**: café; taverna with family; bakery and kiosk; paying and tipping. **Around the city**: asking directions; shops and sizes; pharmacy basics; a small problem (lost item, wrong order). **Corfu**: buying ferry tickets; on the ferry and arriving; hotel check-in; beach and renting things. **Family and the wedding**: meeting relatives for the first time; the day before the wedding (helping, preparations); wedding wishes and the receiving line; table talk, dancing and goodbyes.
- Items here are new, high-value phrases for the situation (ids `aNN-01`…); everything else reuses course vocabulary. Level: end of week 12.
- Keep them practical: what he will hear, what he must say, what to do when it goes wrong.
