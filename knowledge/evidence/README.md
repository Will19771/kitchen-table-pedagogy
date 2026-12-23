# Evidence cards

One finding, method or standard on each card, written so that someone could act on it at a
kitchen table. The site shows these files as they are, and the software cites them by id
when it explains a result or suggests what to try next.

The list of every card is in [INDEX.md](INDEX.md).

## Read this first

**These cards are a careful first draft, not a reviewed text.**

- They were drafted by an AI research assistant from the sources listed on each card.
- A second pass, which the cards call "the checker", then opened each source again, corrected
  the card, and wrote down for every source what it had actually read. That note is the
  `how_checked` line beside each source.
- The first draft had 140 cards. In that second pass 132 of them were corrected. That is how
  often the first draft was wrong or overstated, so read the cards with the same care.
- **A person has not yet read every card.** Until one has, treat a card as a pointer to its
  sources and not as a substitute for them.

**This folder holds 27 of the 140.** They are the cards the software leans on: 22 are cited
by a result page or by the educator's report, and 5 are for the course builder that is being
added next. The other 113 are held back until a person has read them, and are added as they
are read. [Issue 7](https://github.com/Will19771/kitchen-table-pedagogy/issues/7) lists
them and tracks the reading.

Where a card says "in this check", it means that second pass, on the date in the file's
`checked_on` line. Where only an abstract or a summary was read, the card says so. A
quotation is given only where the words were read on the page named in `quote_url`.

A few pages could not be opened directly and were read through a page-reading tool, which
returns a page's text or a summary of it. The note beside the source says when that
happened, and a quotation that rests on such a tool alone says so too.

## What the strength labels mean

| Label | Meaning |
|---|---|
| strong | Several meta-analyses or large trials agree. |
| moderate | One meta-analysis or several controlled studies, with caveats. |
| emerging | A few studies. |
| contested | Credible conflicting evidence or failed replications. |
| theoretical | A framework or standard, not an effect. |

A label describes how good the evidence is. It does not describe how big the effect is. A
card can be labelled strong and describe a small effect.

## The format

Each file is one strand:

| Part | What it holds |
|---|---|
| `strand` | The strand's id, the same as the file name. |
| `title` | The strand's name. |
| `author`, `licence`, `own_work` | Who made it, its licence, and the statement that it is the author's own work. |
| `how_made` | How the cards were written and checked. |
| `checked_on` | The day of the last check. |
| `cards` | The cards. |

Each card:

| Part | What it holds |
|---|---|
| `id` | A short id in lower-case words joined by dashes. It never changes once published. |
| `title` | A plain headline. |
| `claim` | What the evidence says, stated carefully. |
| `plain_english` | The same thing for someone with no background in research. |
| `mechanisms` | Short tags for the ideas at work. |
| `origin_discipline` | The field the idea comes from. |
| `applies_to` | Where it has been tried. |
| `effect_note` | The figures, and where each one was read. |
| `evidence_strength` | One of the five labels above. |
| `boundary_conditions` | Where it stops applying. |
| `criticisms` | What its critics say. |
| `use_in_test_teach_test` | How to use it in a test, teach, test lesson. |
| `kitchen_table_experiment` | A small experiment anyone could run. |
| `cross_pollination` | Where the idea could travel to another subject. |
| `sources` | The sources, each with `authors`, `year`, `title`, `venue`, `url`, `kind` and `how_checked`, and where one could be read, a short `quote` with its `quote_url`. A `doi` is given where there is one. |

## Licence

The cards are under the Creative Commons Attribution 4.0 International licence, like
everything in the `knowledge` folder. Credit them as: Kitchen Table Pedagogy, CC BY 4.0.

The quotations are the words of the sources named beside them and stay the property of their
authors or publishers. Each one is short, and is there so that a reader can check a claim
against the source's own words.

## Correcting a card

Corrections are welcome and wanted.

1. Open an issue that names the card's `id`, says what is wrong, and gives the source, with
   the page or section where you read it.
2. Or change the JSON file yourself in a pull request. Then run `npm run knowledge:index` to
   rebuild the index and `npm test` to check the format.

A person approves each change in its pull request.

## What the tests check, and what they do not

`npm test` checks the format of every card, that ids are unique, that labels are among the
five, that links are web addresses, that quotations are short, that the index is up to date,
and that every card the software cites exists.

The tests cannot check that a card is true. Only a reader with the source open can do that.
