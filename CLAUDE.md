# CLAUDE.md

## Workflow

All work in this repository follows one workflow: **one issue, one branch, one pull
request**. [CONTRIBUTING.md](CONTRIBUTING.md) has the rules for people. These are the same
rules for you.

Say briefly which step you are on as you go, so the user can see the workflow happening.

- **Issue first.** Before changing anything, find out which issue the work belongs to. If
  there is none, offer to create one. Keep an issue to one feature, fix or change.
- **One branch per issue**, named `<issue-number>-<short-slug>` and made from the latest
  `origin/main`. Do not use `claude/...` branch names. Check whether a branch for the issue
  already exists and use it if it does. Never commit to `main`.
- **One pull request per issue**, from the issue branch into `main`, with
  `Closes #<issue-number>` in the description. If the branch already has an open pull
  request, push to it instead of opening another.
- **Never merge a pull request unless the user explicitly tells you to.**
- **Test here first.** Run the tests on this computer before every push and report what
  you ran in the pull request. There are no tests yet. Until there are, check the change
  by hand, for example that every link opens, and report that.

The user can override any of these by saying so explicitly. Do what they ask, add one
short line saying which step is being skipped, and go back to the workflow afterwards. A
vague request such as "just fix it quickly" is not an override.

## What never goes in this repository

Treat every file, issue, pull request and commit message here as if a stranger will read
it. The override above does not apply to these rules.

- No secrets: keys, passwords or tokens.
- Nothing a person produces or reveals as a learner while being taught or tested, whether
  or not the learner has agreed: none of their work, recordings, video, names or scores,
  even with the name removed. A result gives figures for a whole group, such as the
  average score before and after, never one learner's score, and nothing that could
  identify a person. Examples use made-up people and made-up data. This rule is about
  people as learners, not as authors. A lesson or course that a person writes and chooses
  to publish as its author is a contribution like any other, whoever the author is.
- No audio or video of any person.
- Nothing else about a real person who has not agreed to it, and no private details of
  teachers or anyone else. Naming the author of a published source that is cited is fine.
- No material that belongs to someone else: no exam papers or practice tests from exam
  boards or publishers, no pages from textbooks or coursebooks, no worksheets the author
  did not write, and no images, audio or video the author does not own. A question or task
  taken from an exam paper, a practice test or a coursebook does not count as a short
  quotation.
- Nothing copied from a private repository, a private document or a private conversation.
- In `knowledge/`: nothing copied from a source under a share-alike, non-commercial or
  no-derivatives licence, or with no licence. Describe the idea in your own words and cite
  the source. Short quotations are marked as quotations, with their source.

## Licences

- Everything outside `knowledge/` is under the Apache License 2.0. Everything inside
  `knowledge/` is under CC BY 4.0, except marked quotations. [LICENSING.md](LICENSING.md)
  explains both.
- Never edit `LICENSE` or `knowledge/LICENSE`. They are the official texts, word for word.
  `LICENSE` leaves out the blank first line of the official Apache License 2.0 file.
- Before adding a dependency or copying in code, check that its licence fits with the
  Apache License 2.0. GPL and AGPL code does not.

## Writing

Plain English with British spelling. "Licence" is the noun and "license" is the verb. The
proper names "Apache License" and "Public License" keep their own spelling. No emoji and
no em dashes.
