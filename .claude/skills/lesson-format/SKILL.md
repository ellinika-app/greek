---
name: lesson-format
description: How to write and fix the course's JSON content: day files, tests and Athens-pack scenarios, with the schema, the fixed timings, the pedagogy rules the validator enforces, and the gold-standard examples. Use whenever creating or editing anything under course/.
---

# Lesson format

Content is JSON that the app loads. Nothing else needs touching to add or fix a lesson.

| What | Where | Model to copy |
|---|---|---|
| Syllabus (source of truth: themes, exact new items, grammar, missions) | `course/syllabus/wNN.json`, merged into `course/syllabus.json` | read only |
| One day | `course/days/wNNdD.json` | `course/days/w01d1.json` to `w01d6.json` (week 1, written by hand as the standard) |
| Schema for a day | `course/schema.json` | |
| Tests | `course/tests/<id>.json` | `course/tests/diagnostic.json` |
| Athens pack | `course/athens/aNN.json` | see `references/tests-and-athens.md` |

Always read the `greek-style` skill first, then your days in `course/syllabus.json`, then week 1 as the example. After writing, run:

```
node scripts/build.js && node scripts/validate.js wNN
```

Fix every ERROR. Read every warning and fix it unless you can say why it is right.

## A lesson day, step by step

Session A (about 45 minutes): learn. Session B (about 45 minutes): use.

| Step | Key | Minutes (weeks 3-12) | What to write |
|---|---|---|---|
| Review | `sessionA.review` | 8 | Only `{"minutes": 8}`. The app schedules the cards. Every day starts with it. |
| Listen | `sessionA.listen` | 10 | A dialogue of 8 to 16 lines between speakers A and B, 3 to 6 comprehension questions, up to 6 glosses, 3 to 8 line indexes to shadow (choose the learner's most useful lines). |
| Pattern | `sessionA.pattern` | 5 | One structure: title, one `rule` line, the visual that fits it (`show`, and `parts` / `time` on the examples), an explanation of at most 80 English words (shown folded), exactly 3 examples. Optional real `link` (English / French). Read `references/visuals.md` before writing one. |
| Say it | `sessionA.sayIt` | 12 | 18 to 24 cues (the learner asked for more speaking than week 1 has): English cue, Greek answer, the item ids it practises. About half the cues mix today's items with older ones in new combinations. |
| Build | `sessionA.build` | 10 | 10 to 16 quick drills: `order`, `gap`, `transform`, `mc`, `match`. |
| Talk | `sessionB.talk` | 20 | Character, setting, 2 to 5 goals, the character's opening line, and from week 3 a `twist`. |
| Family mission | `sessionB.mission` | 12 | One real task with a relative, 3 to 7 phrases, a one-line note in Greek for the relative, 2 to 4 self-check lines. |
| Write | `sessionB.write` | 8 | A short real message, a model answer, a checklist. |
| Read | `sessionB.read` | 5 | A short graded text (3 to 16 lines), 2 to 5 questions, and the `retell` fluency task that ends the day. |

Weeks 1-2 add `sessionA.letters` (5 minutes) and shorten Pattern to 4, Say it to 10 and Build to 8. Timings of a day must total 80 to 100 minutes; aim for 90.

A review day (day 6) has no new items. Session A: `review` 15, a recap `listen` 8, and `test` 22 (a mini-test with sections for listening, speaking, reading or letters, and writing). Session B as usual, but the talk and mission cover the whole week. Checkpoint and exam days use `exam` steps instead of `test`; see `references/tests-and-athens.md`.

## Illustration
Every day has `"art"`: one name from the list in `course/schema.json` (door, family, coffee, phone, table, home, work, question, numbers, clock, food, cafe, taverna, weather, market, calendar, plan, message, yesterday, story, shopping, clothes, gift, repeat, cook, directions, metro, taxi, pharmacy, village, sea, feelings, opinion, plane, surprise, hotel, wedding, glass, sport, sign, letter, ferry, exam, star). Pick the one closest to the day's scene; review days use `star`, exam days `exam`.

## Items

`items` must match the syllabus exactly: same order, same `el`, same `type`, ids `wNNdD-01`, `-02`… The validator compares them. You may improve `en` and add:
- `say`: required when `el` contains →, …, / or anything a voice cannot read. Example: el «αγοράζω → να αγοράσω», say «αγοράζω, να αγοράσω».
- `note`: one short line of real help (usage, a trap). Not a grammar lecture.
- `reg`: `casual`, `polite`, `formal` or `vulgar` when not neutral. Vulgar needs `"passive": true`.
- `link`: only links to English or French you are sure are real. Course text is Greek and Latin script only, and no other language is brought in for comparison; the validator rejects other scripts.
- `ex`: one example sentence `{el, en}` when the item alone is not clear.

## Rules the validator enforces
1. Every new item is practised that day: its id appears in at least one Listen question, Say-it cue or Build drill. Passive items never appear in Say it.
2. Spacing: the syllabus lists come-back days for each lesson (`recycle.days`: the lessons 2 and 4 teaching days earlier and one from about two weeks back). At least 3 different items from each must appear in that day's Say it or Build. Also reuse their grammar in the dialogue.
3. Nothing is used before it is taught: an item id may only be referenced on or after its day.
4. Every Greek word of two or more syllables has its stress mark; no `?` in Greek; no Latin letters inside Greek words; final ς.
5. Pattern explanation at most 80 words; exactly 3 examples.
6. Answer indexes are inside the options; a `gap` has `___` exactly once; no duplicate options.
7. Timings total about 90 minutes; review at least 5.

## Rules a reviewer enforces (the validator cannot)
- **Hear, understand, manipulate, use.** The new structure is heard in the dialogue, explained in Pattern, manipulated in Build, and used in Say it, Talk and the mission.
- **The correct option is not always first.** Vary the position of the right answer across a day's questions (about a third in each position).
- **Level.** See greek-style, "Level control". What he must say uses only taught material.
- **Greek share of instructions.** A `text` value is either a plain English string or `{"el": …, "en": …}`, shown in Greek with English behind a tap. The share of instruction texts given in Greek grows: weeks 1-2 about 10 to 15%, weeks 3-4 20 to 25%, weeks 5-6 30 to 35%, weeks 7-8 40 to 45%, weeks 9-10 50 to 55%, weeks 11-12 60 to 70%. Start with the short repeated ones (step titles, self-check lines, simple questions), then tasks and goals. Greek instructions use only simple, mostly taught words.
- **Questions.** In weeks 1-4 comprehension questions are in English; from week 5 mix in Greek questions with Greek options; by week 9 most are in Greek.
- **Dialogue craft.** Two voices that differ (`voice`: low, mid, high). A small story with a point. The learner's lines are ones he could really say; the other speaker may run slightly ahead.
- **Talk.** Goals are things he does with language ("refuse one thing politely"), not topics. From week 3 add a `twist` (a small surprise: a change of time, something sold out, a misunderstanding). εσείς scenarios set `character.address`.
- **Mission.** A real task with a real relative from the older generations, possible in person, on a call, by voice note or by text. The `relativeNote` is one or two short Greek sentences they will understand at once, saying what to do and what to correct today.
- **Retell.** Old material only, timed, repeated faster (60 then 45 then 30 seconds). No new words.
- **Privacy.** No personal facts about the learner beyond the name Κρις. Neutral example values. Where he must talk about himself (where he is from, his age, his dates), teach the pattern with several neutral examples and tell him to say his own aloud; for countries give a short list to choose from (η Αγγλία, η Αμερική, ο Καναδάς, η Αυστραλία, η Γαλλία, η Γερμανία, ο Λίβανος, η Κύπρος) without saying which is his.

## Question types
See `course/schema.json`, `#/$defs/question`, for the exact fields. Short guide:
- `mc`: `q` and/or `audio` (Greek that is played, not shown), 2 to 4 `options`, `answer` index, optional `why`.
- `tf`: `q`, `answer` true or false, optional `why`.
- `gap`: `el` with `___` once, `options`, `answer`, optional `en` and `why`.
- `order`: `en` and `tokens` in the correct order (the app shuffles); punctuation stays attached to its word.
- `match`: 3 to 6 `pairs` of [left, right].
- `transform`: `q` (the instruction), `from` (Greek), `el` (the answer). Self-graded.
- `say`, `readAloud`, `notes`, `write`, `speak`: self-graded types used mostly in tests.
Add `items` (ids practised) to every question where it applies; that is how results reach the review schedule.

## Fixing a lesson later
Edit the day's JSON, keep the item ids unchanged (progress on a phone is stored by id), run `node scripts/build.js && node scripts/validate.js`, then deploy as CLAUDE.md describes. To change what is taught on a day, change `course/syllabus/wNN.json` first, then the day file.
