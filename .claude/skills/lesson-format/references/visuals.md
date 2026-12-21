# The Pattern step: one rule line and the visual that fits

The learner does not read paragraphs. The Pattern screen shows, in this order: the title, one rule line, one to three visuals, the examples, an optional quick check, and the old explanation folded behind "The full explanation". No visible block of text may run over three lines on a phone.

There is no house visual. Choose by what the grammar point is. A lesson that uses the same device as the two lessons before it needs a reason.

| The point is about | Use |
|---|---|
| a set of endings (who does it) | `forms` (six persons) or `table` (two or three verbs side by side) |
| how one form becomes another | `forms` with `from` |
| ο / η / το, man / woman, one / several | `table` with tones |
| two or three ways that differ by situation | `choice` |
| one frame, many words that fit it | `frame` |
| things in order (a story, a call, a refusal) | `steps` (path) |
| things by strength (how often, how polite, big / bigger / biggest) | `steps` (scale) |
| where things are, directions | `place` |
| clock times | `clock` |
| what you hear and what you say back | `talk` |
| notices and small ads | `signs` |
| a letter or an email | `letter` |
| word order, a small word's position, two-part sentences, a literal meaning that differs from English | sentence maps: `parts` on the examples |
| when it happens (tense, habit against one time) | `time` on the examples |
| a form that alone decides the meaning (now or yesterday, one or several, I or we) | add `pick` |

## Rules for every lesson
- `rule`: one line, at most 90 characters, plain English, Greek words allowed. It states the pattern; it does not introduce or sell it. No "simply", "just", "key", "magic", "the secret", no exclamation mark, no question.
- Greek comes from this lesson's own explanation, examples and items, or from earlier lessons. A new Greek sentence is allowed only when the visual cannot work without it; keep it to taught words and list every new one in your report.
- Every English gloss is the meaning in this sentence, lower case, no full stop: `we went`, not `Went.`
- `mark` is the exact letters that carry the point (an ending, a small word). Mark what changes, not what stays.
- `pic` is emoji only, and only where the picture is the meaning (a thing, a person, a moment). No decoration.
- An example that a visual already shows word for word is not shown twice by the app. Do not rewrite examples to dodge this.
- Keep `explain` as it is. Keep the three examples; add `parts` and `time` to them where the table above says so.
- Field order in `pattern`: `minutes`, `title`, `rule`, `show`, `explain`, `link`, `examples`.

## The blocks of `show` (limits are checked by `scripts/validate.js`)
```json
{ "type": "forms", "items": [ { "el": "πήγαμε", "en": "we went", "mark": "αμε" }, { "from": "μένω", "el": "έμενα", "en": "I used to live", "mark": "έμεν" } ] }
```
2 to 8 items. Without `from`: a grid, read down the first column then the second (I, you, he / we, you all, they). With `from`: one pair per row. Optional `pic`.
```json
{ "type": "table", "cols": [ { "h": "ο", "sub": "masculine", "tone": "m" }, { "h": "η", "sub": "feminine", "tone": "f" }, { "h": "το", "sub": "neuter", "tone": "n" } ],
  "rows": [ { "label": "it is", "cells": [ { "el": "ο καφές" }, { "el": "η σαλάτα" }, { "el": "το νερό" } ] },
            { "label": "I want", "cells": [ { "el": "τον καφέ", "mark": "τον" }, { "el": "τη σαλάτα", "mark": "τη" }, null ] } ] }
```
2 or 3 columns, 1 to 5 rows. A cell holds at most 13 characters with three columns, 20 with two. `null` is an empty cell. `tone` m / f / n gives the gender colour; leave it out for other tables. Optional `en`, `pic`, row `label`.
```json
{ "type": "choice", "items": [ { "el": "γεια σου", "mark": "σου", "en": "hi, bye", "pic": "👵", "when": "One person you know: family, friends, children." },
                               { "el": "γεια σας", "mark": "σας", "en": "hello, goodbye", "pic": "🏪", "when": "A stranger, or several people at once." } ] }
```
2 or 3 cards. `when` says when to use it, at most 64 characters. Optional `ex`: one or two short example sentences `{el, en, mark}`.
```json
{ "type": "frame", "before": "Πάω με", "after": ".", "en": "I go …", "options": [ { "el": "το μετρό", "en": "by metro", "pic": "🚇" }, { "el": "τα πόδια", "en": "on foot", "pic": "🚶" }, { "el": "ταξί", "en": "by taxi" } ] }
```
3 to 6 options. The sentence is `before` + option + `after` and must be correct Greek for every option. `en` has exactly one `…`, replaced by the option's `en`. The whole sentence stays within 36 characters.
```json
{ "type": "steps", "style": "path", "items": [ { "label": "open", "el": "Α, και κάτι άλλο…", "en": "oh, and one more thing…" } ] }
{ "type": "steps", "style": "scale", "items": [ { "el": "ποτέ", "en": "never", "level": 0 }, { "el": "πάντα", "en": "always", "level": 4 } ] }
```
2 to 6 items. A scale needs `level` 0 to 4 on every item, lowest first.
```json
{ "type": "place", "items": [ { "pos": "next", "el": "δίπλα στο", "mark": "στο", "en": "next to the" } ] }
```
`pos`: in, next, front, behind, opposite, to, from, until, corner, straight, left, right. 2 to 8 items.
```json
{ "type": "clock", "items": [ { "h": 8, "m": 30, "el": "στις οχτώ και μισή", "mark": "και μισή", "en": "at half past eight" } ] }
```
`h` 1 to 12, `m` 0, 15, 30 or 45. 2 to 6 items.
```json
{ "type": "talk", "lines": [ { "who": "a", "note": "At a wedding", "pic": "💍", "el": "Να ζήσετε!", "en": "may you live long" }, { "who": "b", "el": "Ευχαριστούμε!", "en": "thank you" } ] }
```
2 to 8 lines. `a` is the other person, `b` is the learner. `note` names the moment above a line; `pic` only with a `note`.
```json
{ "type": "signs", "items": [ { "el": "Ενοικιάζεται διαμέρισμα", "tone": "rent", "en": "flat for rent" } ] }
```
`tone`: rent, sale, no, info. 2 to 5 items. Write normal lower case with stress marks; the app shows capitals.
```json
{ "type": "letter", "parts": [ { "label": "Opening", "el": "Αγαπητή κυρία Αλεξίου,", "en": "Dear Ms Alexiou," } ] }
```
3 to 7 parts, in the order of the page. `label` at most 12 characters.
```json
{ "type": "pick", "q": "Once, or again and again?", "options": ["once", "again and again"], "items": [ { "el": "πήγαινα", "a": 1 }, { "el": "πήγα", "a": 0 } ] }
```
One per lesson at most, 2 to 4 items, 2 or 3 options of at most 20 characters. `a` is the right option, counting from 0. Use forms the learner has met, where only the form tells the answer. Not the three examples again.

## Sentence maps and time, on the examples
```json
{ "el": "Όταν έρθω στην Αθήνα, θα σε πάρω τηλέφωνο.", "en": "When I come to Athens, I'll call you.", "time": "future",
  "parts": [ { "el": "Όταν", "en": "when", "role": "link", "mark": "Όταν" }, { "el": "έρθω", "en": "I come", "role": "act" }, { "el": "στην Αθήνα,", "en": "to Athens", "role": "where" },
             { "el": "θα", "en": "will", "role": "small", "mark": "θα", "br": true }, { "el": "σε", "en": "you", "role": "what" }, { "el": "πάρω τηλέφωνο", "en": "I call", "role": "act" } ] }
```
- `parts`: 2 to 8 blocks, in order; joined with spaces they give the sentence (punctuation aside). `en` is the literal meaning of that block.
- `role`: who (the one who does it), act, what (also whom), when (also how often), where, how, link (και, αλλά, γιατί, όταν, αν, ότι, που), small (δεν, θα, να, μην, and the small pronouns before a verb: μου, σου, του, το, τον, την, με, σε). Two blocks with the same job get the same role. A small pronoun is always `small` with a `mark`, and its `en` says what it means here (`to me`, `it`). With αρέσει the thing liked is `what`.
- `br: true` starts the second half of a two-part sentence on a new line.
- `time`: past (once, finished), past-habit (again and again), past-ongoing (was going on), past-interrupted (was going on, then something happened), up-to-now (have ever), now, always (in general), future. Give it to all three examples or to none.

## Finished lessons to read first
w01d1 (choice), w01d2 (table), w02d5 (clock, forms with pictures), w04d4 (talk), w05d2 (forms, maps, time, pick), w05d4 (steps path), w06d4 (steps scale, choice with examples), w07d4 (place), w07d5 (frame), w08d3 (pairs, maps, time, pick), w09d5 (maps with two halves), w10d5 (letter), w11d4 (signs, pick).
