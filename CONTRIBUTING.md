# Contributing

Kitchen Table Pedagogy is at its start and is not yet open to outside contributions. The
rules below already apply to everything that goes into this repository, whoever or
whatever adds it.

## How work happens

One issue, one branch, one pull request.

1. Every change starts with an issue. Keep an issue to one feature, fix or change.
2. Work on a branch named `<issue-number>-<short-slug>`, made from the latest `main`.
   Nothing is committed straight to `main`.
3. Before you push, run the tests on your own computer: `npm test`. It needs Node.js 24 or
   later and nothing else. If you changed an evidence card, run `npm run knowledge:index`
   first, so that the index matches.
4. Open one pull request per issue, with `Closes #<issue-number>` in its description, and
   say in it what you ran or checked. Follow-up fixes go on the same branch while the pull
   request is open.

A maintainer may skip a workflow step, and says which one. Nothing in "What must never be
added" can be skipped.

## What you agree to when you add something

- **You keep the copyright in what you write.** You license it to everyone under the
  licence of the part of the repository you add it to.
- **Outside `knowledge/`** your contribution is under the Apache License 2.0. Section 5 of
  that licence says: "Unless You explicitly state otherwise, any Contribution intentionally
  submitted for inclusion in the Work by You to the Licensor shall be under the terms and
  conditions of this License, without any additional terms or conditions."
- **Inside `knowledge/`** your contribution is under CC BY 4.0.
- **Both licences are irrevocable.** Once your work is published under them, people who
  have it may keep using it on those terms, even if it is later removed from this
  repository.
- **You confirm that it is your own work,** or that you have the right to add it under
  these licences.

## What must never be added

- **Other people's material that we have no right to license:** exam papers and practice
  tests from exam boards or publishers, pages from textbooks or coursebooks, worksheets
  you did not write, and images, audio or video you do not own. A short quotation from a
  published source, such as a sentence from a research paper, may be included if it is
  marked as a quotation and shows its source. A question or task taken from an exam paper,
  a practice test or a coursebook does not count as a short quotation.
- **In `knowledge/`, material under a share-alike, non-commercial or no-derivatives
  licence** (for example CC BY-SA, CC BY-NC or CC BY-ND), or with no licence at all. It
  cannot be passed on under CC BY 4.0. Describe the idea in your own words and cite the
  source.
- **Anything a person produces or reveals as a learner while being taught or tested:**
  their work, recordings, video, name or scores, even with the name removed and even if
  the learner agrees. A result gives figures for a whole group, such as the average score
  before and after, never one learner's score, and nothing that could identify a person.
  Examples use made-up people and made-up data. This rule is about people as learners, not
  as authors. A lesson or course that a person writes and chooses to publish as its author
  is a contribution like any other, whoever the author is.
- **Audio or video of any person.** Recordings of people are never kept in this
  repository, whatever the person has agreed to.
- **Anything else about a real person who has not agreed to it, and private details of
  teachers or anyone else.** Naming the author of a published source that is cited is
  fine.
- **Anything copied from a private repository, a private document or a private
  conversation.**
- **Secrets:** keys, passwords and tokens.
- **Code under a licence that does not fit with the Apache License 2.0,** such as the GPL
  or the AGPL. Check the licence of anything you copy in or depend on.

## Lessons and other knowledge

Every lesson, recipe, taxonomy, evidence card and result in `knowledge/` shows its author,
its licence and a statement that it is the author's own work. If part of an item comes
from someone else's openly licensed work, the item says which part, credits the source and
names its licence. An item is published only after automatic checks and then a person's
approval. The automatic checks look at an item's format, never at whether it is true, so a
person approves each item in its pull request. See [knowledge/README.md](knowledge/README.md).

## Code

- The code has no dependencies. Adding one needs a reason in the pull request, and its
  licence must fit with the Apache License 2.0.
- Everything in [`src/protocol`](src/protocol) works without a network or a database, so
  that it can be tested on its own and used somewhere else.
- A number that decides a result, such as the smallest group that is published, lives in one
  place in the code. The documents quote it, and a test checks that they agree.
- Text from a plan is always shown as text. Pages are built with the `html` tag in
  [`src/worker/html.mjs`](src/worker/html.mjs), which escapes everything put into it.
- Nothing may be added that stores a learner's name, answers or work. See
  [docs/PRIVACY.md](docs/PRIVACY.md).
