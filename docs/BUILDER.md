# The builder

A page where an educator builds a trial plan by answering one question at a time, and
watches the plan take shape on the page as they go. It is at `/build`.

**The builder is a script, not an AI.** It asks the same questions of everyone, in the same
order. It cannot read a worksheet, suggest a question or judge an answer. It exists to find
out whether building a lesson this way feels right before any AI is put behind it, and it
costs nothing to run.

It is an early build, like everything here, and it is not running in public.

## What it asks

1. What you want to teach.
2. Whether a learner can show what they have learned by answering questions on a screen.
   If they can, the plan gets two short tests. If they cannot, as with knitting or a
   conversation, it gets a debrief in place of each test, and the script takes the path
   described under "A debrief in place of the tests" below.
3. Who is at the table: their age band, where the teaching happens, about how many
   learners, what they will take the tests on, and the language you teach in.
4. What a learner should be able to do afterwards. These become the plan's codes of the
   kind "success".
5. The mistakes learners usually make. These become codes of the kind "error". This can be
   skipped.
6. Which of those you expect your lesson to change, up to 5, and the claim as one sentence.
   The script writes a sentence from your list. You can keep it or send your own.
7. Whether this is a new lesson or a changed version of an earlier one. For a changed
   version it asks what the earlier one was called and for the one change, written as "I
   changed X because I expect Y."
8. The first test: at least 2 questions for each skill in the claim. Each question has one
   right answer and one to five wrong ones, and a wrong answer can be tagged with the
   mistake it shows.
9. The second test: the same number of different questions for each skill.
10. The teaching between the tests, step by step with minutes. This can be skipped.
11. Whether to test once more after a gap, and after how many days.
12. Whether others may copy and change the lesson with credit, and the name to show as
    the author. A pen name is fine, and the name can be left out.

Where a question rests on an evidence card, the script links to the card beside the
question.

Evidence cards: `test-teach-test-lesson-shape`,
`diagnostic-questions-wrong-answers-carry-information`,
`count-errors-per-opportunity-and-check-coder-agreement`,
`preregister-before-seeing-results`, `register-every-run-before-it-starts`,
`replication-rare-recipe-plus-one-twist`, `counterbalance-test-forms-across-learners`,
`pretest-sensitisation-and-retest-gains`, `delayed-retest-shows-real-learning`,
`practice-scores-mislead-test-after-a-delay`,
`small-runs-that-find-effects-overstate-them`,
`report-a-range-in-plain-counts-and-allow-cannot-tell`.

When the last question is answered, the plan is checked by the same code that checks a plan
at registration, and by the lines of the [approval checklist](APPROVAL.md) that a rule can
check. A plan that passes can be downloaded as a JSON file in the shape `POST /v1/trials`
takes. **Nothing is registered from the builder.** Registration is closed in this early
build.

## A debrief in place of the tests

When the answer to the second question is no, the script asks for the prompts of a debrief
where it would have asked for the two tests. [The protocol](PROTOCOL.md) says what a
debrief is, and what its result can and cannot show.

For each prompt the author gives:

- the prompt, in the words every learner will be asked;
- the things from their own lists that an answer could show, 1 to 6 for each prompt.

A debrief can have up to 20 prompts. Each thing in the claim needs at least 2 prompts that
could show it. The page counts those chances as prompts are added and removed. While one is
short, the script stays with the prompts and there is no plan to download.

A prompt that asks the learner to rate something, or that can be answered with yes or no,
is kept, and the script says why to reword it. A plan with a prompt like that would be
looked at by a person before it is listed.

The same prompts are asked before the teaching and after it, so there are no two forms to
keep even, and nothing is sealed. The page says that the result will be labelled "Told, not
tested". The other questions keep their order and change their words to fit: the teaching
comes between the debriefs, and the later round is a later debrief.

The answer to the second question can be changed at any time. What was written for the
other way stays in the draft in case the author changes back, and is left out of the plan.

Prompts can be typed into a form one at a time, with a tick beside each thing an answer
could show, or pasted several at once: one block for each prompt with an empty line between
blocks, the prompt on the first line, and on each line after it one thing an answer could
show, in the words of the lists.

On this path the script cites two of the evidence cards: the one on counting each code
against its chances, and the one on gains that come from having been asked before. Both
rest on research into errors in learners' language and into taking a test twice. Neither
studied a debrief of a skill done by hand.

## What the script does for the author

- **It makes the ids.** An author types "Doubles a fraction correctly" and the plan gets the
  code `doubles-a-fraction-correctly`. A label in a script with no Latin letters gets an id
  made from a short hash, so any language works.
- **It keeps the two tests even.** The second test is asked for skill by skill until it has
  as many questions as the first. If a mistake in the claim has fewer than 2 chances to
  show, or a different number on the two tests, the script says so and offers the ways out
  that fit: watch the mistake without a claim on it, write the second test again, or write
  both again. Single questions can also be added and removed on the page.
- **It moves the right answer about.** Authors tend to type the right answer first. The
  script puts it in the place used least so far on that test, so that its place gives
  nothing away. The same answers always give the same plan.
- **It says what a small table can and cannot show.** With fewer than 5 learners the public
  result shows only how many took part. With fewer than 6 the answer will be "cannot tell".
- **It tells the author to use their own questions and prompts.** A question from an exam
  paper, a textbook or someone else's worksheet cannot be published here.

Questions can be typed into a form one at a time, or pasted several at once: one block for
each question with an empty line between blocks, the question on the first line, one answer
on each line after it, a star in front of the right answer, and `>>` followed by a mistake
after a wrong answer that shows one.

Every answer can be changed afterwards from the plan itself, questions and prompts can be
added and removed, and the last 30 changes can be undone.

## What is kept, and where

The draft lives in the author's browser, in the browser's own storage for the site, and
nowhere else. Each answer is sent to the service together with the draft so that the script
can reply. The service uses it for that one reply. No table holds drafts, and the builder
writes nothing to a log.

"Start again" empties the plan. The old plan stays in the undo list in the same browser
until it is pushed out by later changes or the browser's storage for the site is cleared.

A draft is the author's own lesson. It holds nothing about a learner.

## How it is built

- [`src/builder/script.mjs`](../src/builder/script.mjs) is the script: the questions, and
  what each answer does to the draft. It is plain code with no network and no storage. The
  step is worked out from the draft, so the draft is the whole state. A draft is tidied
  before it is used, because it comes back from a browser and cannot be trusted.
- [`src/builder/example.mjs`](../src/builder/example.mjs) holds two whole made-up
  conversations, one that ends in two tests and one that ends in a debrief. The page can
  play them and the tests use them.
- [`src/worker/build.mjs`](../src/worker/build.mjs) is the page, the plan as it is shown,
  and the handlers.
- [`src/worker/build-script.mjs`](../src/worker/build-script.mjs) runs in the browser. It
  sends each answer, shows the reply and keeps the draft. It decides nothing.

The page is the only one besides the test page that runs a script. It may load its own
script and stylesheet and talk to its own site, and nothing else.

## The addresses

These belong to the page and are not part of the plug. They will change when an AI goes
behind the builder.

| Method and address | What it does |
|---|---|
| `GET /build` | The page. |
| `POST /build/turn` | One answer in, the next question and the plan so far out. Stores nothing. |
| `GET /build/example` | The answers of the made-up lesson with two tests. |
| `GET /build/example/debrief` | The answers of the made-up lesson with a debrief. |

The body of `POST /build/turn` is JSON with any of: `draft`, `say` (what was typed or
picked), `question` (one question from the form), `prompt` (one prompt from the form),
`step` (a step to open again) and `remove` (a question or a prompt to take out).

One address was added to the plug with the builder, because an app or an AI assistant can
use it too: `POST /v1/plans/check` checks a plan and registers nothing. It is described in
[PLUG.md](PLUG.md).

## What is not here yet

- **An AI behind the builder**, which could help word a claim, draft questions for the
  author to correct, or read a worksheet. [PRICING.md](PRICING.md) says how AI help is
  meant to be paid for.
- **Reading a worksheet from a photo or a file.**
- **Registering from the builder.** That waits for accounts.
- **Plans marked from outside**, plans with three forms, or with a comparison between two
  versions. The builder makes two shapes: two forms, crossed and marked here, or a debrief
  with the same prompts before the teaching and after it.

## Checks

`npm test` runs the script through the two made-up lessons and through a third, barer one,
checks that junk never makes it fail, and plays the browser script against a stand-in page.
The page was also looked at in a real browser, in light and dark, at phone width and with
the keyboard alone.

The debrief path was looked at in one desktop browser: set to the width of a phone with a
touch screen, in dark colours on a wide screen, and on the prompt form with the keyboard
alone. Neither path has been tried on a real phone or with a screen reader.
