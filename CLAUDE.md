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
  you ran in the pull request.

The user can override any of these by saying so explicitly. Do what they ask, add one
short line saying which step is being skipped, and go back to the workflow afterwards. A
vague request such as "just fix it quickly" is not an override.

## What never goes in this repository

Treat every file, issue, pull request and commit message here as if a stranger will read
it. The override above does not apply to these rules.

- No secrets: keys, passwords or tokens.
- Nothing about a real person who has not agreed to it: no learner's writing, recordings,
  video, names or scores, and no private details of teachers or anyone else. Examples use
  made-up people and made-up data.
- No exam papers, practice tests, textbook pages or other people's worksheets.
- Nothing copied from a private repository, a private document or a private conversation.
- In `knowledge/`: nothing copied from a source under a share-alike or non-commercial
  licence, or with no licence. Describe the idea in your own words and cite the source.
  Short quotations are marked as quotations, with their source.

## Licences

- Everything outside `knowledge/` is under Apache-2.0. Everything inside `knowledge/` is
  under CC-BY-4.0. [LICENSING.md](LICENSING.md) explains both.
- Never edit `LICENSE` or `knowledge/LICENSE`. They are exact copies of the official texts.
- Before adding a dependency or copying in code, check that its licence fits with
  Apache-2.0. GPL and AGPL code does not.

## Writing

Plain English. No emoji and no em dashes.
