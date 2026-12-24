# What we keep

**This document describes what the software does. It is not a privacy notice.** A privacy
notice, checked by a privacy lawyer, comes before the service opens to the public.

## The rule

A learner's work is marked, turned into codes and let go. What is kept is a code number and
counts of codes. No names, no answers, and never the list that links a code number to a
person.

The design aims to hold so little that there is little to lose, little to misuse and little
to ask anyone's permission for. It does not make the law go away: a code number that a
teacher can link to a child is still information about that child in the teacher's hands,
and may be in ours. That is why a lawyer checks before launch.

## Every column that concerns a learner

These are all the tables in [`migrations/0001_init.sql`](../migrations/0001_init.sql) that
hold anything about a learner. There is no other place. A second file,
[`migrations/0002_made_from.sql`](../migrations/0002_made_from.sql), adds one column to the
table of trials: the id of the trial a lesson was started from. It adds nothing about a
learner. A third file, [`migrations/0003_interest.sql`](../migrations/0003_interest.sql),
adds the list of adults who asked for news. It holds nothing about a learner, and it is
set out below under "An adult who asks for news".

### `learners`

| Column | What it holds |
|---|---|
| `trial_id` | The trial. |
| `code` | The learner's code number: 8 characters, made at random by the service. |
| `position` | The order of joining, which decides the form and the version. |
| `first_form` | Which form the learner takes first, A or B. In a debrief trial it is filled in and never used, because a debrief has no forms. |
| `arm` | When two versions are compared: which version the learner gets. |

### `sittings`

| Column | What it holds |
|---|---|
| `trial_id`, `learner`, `test` | Which learner took which test, or which debrief: 1, 2 or 3. |
| `form` | Which form. Empty for a debrief. |
| `source` | Whether the record was made on a page served here or sent in as a statement. "On a page" covers a test taken on the test page and a debrief coded on the coding sheet. |
| `started_at` | The moment the test was opened, kept only while it is open. It is erased when the test is handed in. A test opened and never handed in is erased when the trial closes. Never set for a debrief. |
| `done` | Whether the test was handed in. |
| `day` | The day. Not the time of day. |
| `seconds` | How long the test took. Empty for a debrief. |

### `observations`

| Column | What it holds |
|---|---|
| `trial_id`, `learner`, `test`, `code` | Which learner, which test, which code from the author's own list. |
| `opportunities` | How many chances the test gave for that code. |
| `count` | How many times the code showed. |

### `use_records`

| Column | What it holds |
|---|---|
| `trial_id`, `learner` | Which learner. |
| `statement_id` | The id the app gave the record, if any, so that a repeat counts once. |
| `clock` | Which clock measured the time: the phone, the app, or the learner's estimate. |
| `seconds` | How long. |
| `day` | The day. |

## What is never kept

- **A learner's name, email address or any contact detail.** There is no column for one.
  The one contact detail the service holds is the address of an adult who asked for news,
  set out below.
- **Answers.** A test taken on the page is marked in memory, turned into counts, and the
  answers are let go. They are never written to the database.
- **What a learner says or types in a debrief.** The page of prompts sends nothing and
  saves nothing: what is typed stays on the learner's own device, and the learner passes it
  on themselves. The person who codes it ticks boxes, and only the ticks are sent. What
  this rests on is set out below, under "The page of prompts in a debrief".
- **Anything from a short check at `/find`.** The answers are marked in memory and let go.
  No answer, no code and no count that anyone took a check is written anywhere.
- **The list that says whose code is whose.** It stays with the teacher or the app that
  handed the codes out.
- **Recordings, photographs or written work.**
- **The time of day of a finished test.**
- **Anything about the learner's device or connection.** The software reads no cookies and
  sets none.

## What is refused at the door

A record sent by an app is checked field by field. One that carries a learner's answer, a
name, an email address or any field outside the short list in [PLUG.md](PLUG.md) is refused
whole. Nothing from a refused record is stored.

## In public

A result is counts for a whole table. It never shows one learner. With fewer than 5
finishers no breakdown is published at all, and two versions are compared in public only
when each side has at least 5 finishers.

## The educator's private report

The author of a trial can read a fuller report with the trial key. It shows counts at any
size of table, because the author already knows their own learners, and it never shows a
code number beside a result.

## The page of prompts in a debrief

The page on which a learner types their answers is built to send nothing.

- It has no form, and its boxes have no name, so a browser has nothing to submit.
- It runs one script, which is ours. The script copies the answers to the learner's own
  clipboard, or shows them in one box to be copied by hand, and does nothing else. A test
  reads the script and fails if it ever sends, stores, moves to another address or adds
  anything to the page.
- The page is sent with rules that the browser enforces. They refuse a form being posted,
  a fetch, a beacon, a socket, a picture and a frame, and they refuse any script that is
  not served from this site.

Those rules are a second line of defence and not a proof. They do not stop a site from
changing the script it serves, and a script that set out to could still pass text to this
site inside the address of a stylesheet or a script, or by moving the browser to another
address. So the promise rests on the code, which is public, and on the test. A learner who
would sooner not rely on that can say their answers aloud.

## The coding sheet for a debrief

Whoever holds the trial key can open the coding sheet of a debrief trial. It lists the
trial's code numbers and, beside each, the day each debrief was recorded. It never shows
what was ticked. The sheet carries the trial key in a hidden field, so that a table of
learners can be coded without typing the key each time. For that reason it is sent with the
instruction that no browser or cache may store it, and it runs no script.

## About the author

A plan carries what its author chose to put in it: a title, an optional name that is shown
in public (a pen name is fine), the lesson, and the test questions or the prompts of a
debrief. The trial key is shown
once and only its fingerprint is kept.

## An adult who asks for news

The page at `/join` tells home educating families what is coming. An adult can leave an
email address there to be told when that part of the site opens. The form asks them to say
that they are 18 or over, and it asks nothing about a child.

### `interest`

| Column | What it holds |
|---|---|
| `email` | The address, in lower case. An address is on the list once. |
| `wants` | Which of three things the person said they would mostly like to do: use lessons, make lessons, or both. Empty if they left it out. |
| `day` | The day the address was left. Not the time of day. |

- The address is used only to send news of the opening. It is not passed on.
- Anyone can take an address off the list at `/join/leave`. The answer is the same whether
  or not the address was there, so the page cannot be used to find out who is on the list.
- The list can be read only with the admin key.
- An address is not checked by sending it a message, so a person could type an address that
  is not theirs. The first message sent to the list has to say how to be taken off it.
- How long an address is kept after the opening is not settled. It belongs in the privacy
  notice that a lawyer checks before launch.

## A draft in the builder

[The builder](BUILDER.md) is a page where an author answers questions and a plan takes
shape. A draft is the author's own lesson. It holds nothing about a learner.

- The draft is kept in the author's browser, in the browser's storage for the site,
  together with up to 30 earlier versions of it so that a change can be undone. They stay
  there until later changes push them out or the browser's storage for the site is cleared.
- Each answer is sent to the service together with the draft, so that the script can
  reply. It is used for that one reply. No table holds drafts, and the builder writes
  nothing to a log. If the service fails unexpectedly it logs the fault's own message, as
  it does at every address.
- Nothing is registered from the builder. A plan becomes public only when its author
  registers it.

## Not settled

- **The smallest group.** Five is a starting value. When every learner in a small group has
  the same outcome, the count says something about each of them, so the right number may be
  higher. That is a question for a data protection adviser.
- **A table of one.** A parent teaching one child sees that child's result in their private
  report. It is never published on its own.
- **Children.** A trial with learners under 13 is always held for a person to look at. What
  else the law asks for, such as a parent's agreement, is a question for a lawyer, and the
  answer differs between countries.
- **A sample of work for checking marking.** Planned and not built: a small sample kept only
  with consent, so that a second marker can check the first. It would be the one exception
  to "no work is kept", which is why it waits for consent wording and legal advice.
- **A debrief on its way to the person who codes it.** The service never receives a
  learner's words, but the learner still gives them to someone: aloud, or in a message. How
  that message is sent, and how long it is kept, is in the hands of the person running the
  trial and outside what this software can see. What they should be asked to do with it is
  a question for a data protection adviser.
- **How long records are kept,** and how a learner's records are removed on request. Because
  we do not know who a code number belongs to, a removal request has to come through the
  teacher or the app that holds the list.

## The host's own logs

The service is written for Cloudflare Workers. A test address contains the trial's id and
the learner's code number, so request logs would hold them. The address of a debrief's
prompts holds the trial's id and no code number. The configuration in this
repository switches the service's own request logging off, and anyone running a copy should
leave it off. Whether the host keeps any record of its own, and for how long, has to be
checked with the host before launch.
