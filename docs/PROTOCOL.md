# The trial protocol

Version 0.1. Its name in data is `ktp-trial/0.1`.

One way to find out whether teaching worked, for any subject, at any table, in any app. This
document gives each rule, the reason for it, and the evidence cards behind it. The cards are
in [`knowledge/evidence`](../knowledge/evidence/INDEX.md), and each line that begins
"Evidence cards:" names cards by their ids. Some rules rest on cards that are not in the
folder yet, because no person has read them. Those cards are listed in
[issue 7](https://github.com/Will19771/kitchen-table-pedagogy/issues/7), and are named
here again when they are added.

The code that carries out the protocol is in [`src/protocol`](../src/protocol). Where this
document and the code disagree, the code is what runs, and the disagreement is a fault to
report.

Two words are used for how firm a number is:

- **Rule:** the software enforces it.
- **Starting value:** a number chosen to get going. It is expected to change as advice and
  evidence come in, and a change will be a new version of the protocol.

## The shape of a trial

1. The author writes a plan and registers it. It is frozen and dated on arrival.
2. Each learner takes Test 1.
3. The teaching happens.
4. Each learner takes Test 2, on questions they have not seen.
5. The author closes the trial. The result is worked out once, fixed and published.
6. If the plan asked for it, learners take a later test after a gap of days, and that part
   is closed and published too.

Where a skill cannot be tested on a screen, a debrief takes the place of each test.
Section 11 says how.

## 1. The plan comes first

Nothing is measured until the author has said, in writing, what they expect to change.

| Part of the plan | What it holds | Limits |
|---|---|---|
| `title`, `author` | A title, and a name shown in public. A pen name is fine. | Title 3 to 140 characters. |
| `lesson` | The lesson's id and version. If it was made from an earlier version: the parent, and the one change that separates them. If it was started from a listed trial: the id of that trial, in `made_from`. | The change is one sentence of 10 to 400 characters. |
| `taxonomy` | The author's own codes. Each code is one thing a learner gets right (kind `success`, more is better) or one kind of mistake (kind `error`, fewer is better). | 1 to 60 codes. |
| `claim` | One sentence saying what is expected to change, and the codes expected to move. | 1 to 5 claimed codes. |
| `table` | Facts about the group: age band, setting, language of teaching, device and planned size. Never facts about a person. | Planned size 1 to 2,000. |
| `design` | Whether forms are crossed, whether there is a later test, and whether the new version is set against its parent. | Later test after 1 to 365 days. |
| `marking` | `self` (questions with a key, marked by the test page), `external` (a marker or an app sends codes) or `debrief` (fixed prompts, answered aloud or in writing, and coded by a person other than the learner). | |
| `dose` | Optional. How much use is intended, and which clock counts. | |
| `teaching` | Optional. Which codes each part of the lesson teaches, by which move, for how long. | Up to 30 steps. |
| `tests` | Two forms, A and B, with different questions. An optional form C for the later test. | Self-marked trials only. |
| `debrief` | The prompts of a debrief, each with the codes an answer to it could show. | 1 to 20 prompts. Debrief trials only. |
| `taster` | A few public questions on the plan's codes, for anyone to answer at `/find`. Not part of the measure. | Optional. 2 to 8 questions. None may repeat a test question. |

A plan with a part the protocol does not know is refused, so that nothing unexamined rides
along.

Only the claimed codes get a verdict. The limit of five is a starting value. Without a limit
an author could claim every code and report whichever moved.

Why: a result means little if the question was chosen after the answer was seen.

Evidence cards: `register-every-run-before-it-starts`, `preregister-before-seeing-results`.

### The one change

A version made from an earlier one records its parent and the single change between them, in
the form "I changed X because I expect Y." One change per trial is what lets the next result
say whether the change helped.

Evidence cards: `replication-rare-recipe-plus-one-twist`.

### Starting from a listed trial

A plan can name the trial its lesson was started from, in `lesson.made_from`. The naming is
the credit to the author of the first lesson, and it is what lets every run of a lesson be
found from one page. When such a plan is registered, the trial it names is looked up, and
the plan is refused unless all of these hold:

- The trial is listed in public.
- Its author has said that the lesson may be copied and changed with credit. The one
  licence that says so here is `CC-BY-4.0`.
- The plan is about the same lesson: it has the same `lesson.id`.
- It is one of two things. Either the lesson run again as it was, which keeps the version
  and has no parent and no change. Or a changed version, which has a version of its own,
  names the version of that trial as its parent, and states its one change.
- If its taxonomy has the same id and version, it lists the same codes, with the same
  labels, kinds and descriptions. A changed list needs a version of its own.
- The trial it names was not itself a lesson run again as it was. A plan names the trial
  that first set the lesson out, so the family stays a tree with that trial at its root.

Running a lesson again as it was, at another table, is the closest thing here to repeating
a finding. Two limits apply, and the pages state both. The questions of a tested lesson are
sealed, so a second author usually writes their own and the two results rest on different
questions. A debrief has no such gap, because its prompts are public. And trials are run
without accounts, so nobody can tell whether a second run was done by someone else or by
the same person.

The page of a trial links to the trial its lesson was started from and lists the listed
trials started from it. The educator's report sets the two results side by side for each
claimed code, using only what the first trial's page already shows in public, and says
whether the two trials asked the same questions.

Evidence cards: `replication-rare-recipe-plus-one-twist`.

### Codes, not scores

A single score hides what changed. Two learners with the same score can have opposite
problems. Counting each code separately shows which skill moved and which mistake faded, and
it lets an author in any subject describe success in their own terms.

## 2. The plan is frozen

On arrival the plan is dated and given a fingerprint: the SHA-256 of the plan and the day,
written out in a fixed way so that the same plan always gives the same fingerprint. The test
questions are sealed away from the public plan, and their own fingerprint is kept inside it.
Change a word afterwards and the fingerprint no longer matches.

A mistake in a plan is put right by registering a new trial that names the old one in
`supersedes`. The old plan stays where it is.

## 3. Two tests, on different questions

A self-marked plan carries two forms. Rule: each claimed code has the same number of chances
on form A and on form B, and at least two. A code that is watched but not claimed may differ
between forms, and the plan checker warns when it does.

With `"forms": "crossed"`, the default, half the table takes form A first and form B second,
and the other half takes them the other way round. If one form is easier than the other, the
difference helps both tests equally and does not pass for learning. Who takes which form
first is decided in shuffled pairs by a secret the author never sees.

With `"forms": "fixed"` everyone takes form A first. The result then carries a caution that
a difference between the forms would look like learning, or hide it.

Evidence cards: `counterbalance-test-forms-across-learners`.

## 4. Codes are kept. Answers are not

For each learner and each test, what is kept is this and nothing more: for each code, how
many chances the test gave and how many times the code showed. A learner is a code number.
There is nowhere to put a name or an answer, and a record that carries one is refused whole,
not trimmed. [PRIVACY.md](PRIVACY.md) lists every column that is kept.

The test page tells the learner how many they got right. It does not show which answers were
right, because the same questions may be another learner's Test 2.

In a debrief, what a learner says or types is never sent here at all. Section 11 says what
is sent in its place.

## 5. The result is counts of learners

For each code and each learner who took both tests, the learner's rate at Test 1 is compared
with their rate at Test 2. A rate is the number of times the code showed divided by the
number of chances. Rates are compared exactly, so 2 of 4 and 3 of 6 count as the same. For a
`success` code a higher rate is better. For an `error` code a lower rate is better.

That gives three counts for each code: learners who did better, learners who did worse, and
learners who stayed the same.

Then one question: if the teaching made no difference, how often would a split this uneven
turn up? The answer comes from an exact two-sided sign test on the learners who changed.
Learners who stayed the same are left out of it. Because an author may claim several codes,
the answers for the claimed codes are adjusted together by Holm's method, so that claiming
more codes does not make a lucky verdict more likely.

For each claimed code the verdict is one of three.

| Verdict | When |
|---|---|
| Improved | The adjusted answer is under 1 in 20, and more learners improved than got worse. |
| Got worse | The adjusted answer is under 1 in 20, and more learners got worse than improved. |
| Cannot tell | Anything else. |

The claim as a whole then gets one of four verdicts.

| Verdict | When |
|---|---|
| Held | Every claimed code improved. |
| Held in part | Some claimed codes improved, and none got worse. |
| Not shown | No claimed code improved, and none got worse. |
| Went the wrong way | At least one claimed code got worse. |

The line at 1 in 20 is a convention and a starting value. It is fixed in the code so that
nobody can choose it after seeing a result.

With fewer than six learners who changed, the sign test cannot reach 1 in 20 at all, so a
small table will be told "cannot tell" however well it went. That is the honest answer for a
table that size, and such a table can still add to the picture when others repeat the
lesson.

Why counts of learners and not an average: counts can be read by anyone, they do not let one
learner's large change carry the table, and they need no assumption about how scores are
spread.

Evidence cards: `report-a-range-in-plain-counts-and-allow-cannot-tell`.

### The worst case

Learners who took Test 1 and not Test 2 are reported, never dropped silently. Beside each
claimed code the result gives a second verdict, worked out as if every one of those learners
had got worse. If the two verdicts differ, the finishers alone are not enough to rely on.

Evidence cards: `dropout-bias-report-attrition-by-group`.

### The smallest group

With fewer than 5 learners who finished both tests, no breakdown is published at all. A
count that small could point at a person, and it could not tell anyone anything. Five is a
starting value, and the right number is a question for a data protection adviser.

### What every result says about itself

A result carries its own cautions, each with the evidence cards behind it. A trial with no
comparison says that it shows a change between two tests and cannot show the cause. Every
result says that one trial is one trial. Others appear when they apply: learners left, the
forms were not crossed, nobody was tested after a gap, the codes were marked outside, the
result rests on debriefs and not on tests, or the test was clicked through in under 5
seconds a question.

Evidence cards: `before-after-gain-rival-explanations`,
`pretest-sensitisation-and-retest-gains`,
`regression-to-the-mean-expect-low-scorers-to-rise`,
`small-runs-that-find-effects-overstate-them`, `low-effort-on-tests-that-do-not-count`.

## 6. Nobody sees the result early

The result is worked out once, when the author closes the trial. Until then nobody can see
how it is going, the author included, so nobody can stop at a lucky moment. Once written it
is never changed, and it carries its own fingerprint.

Every listed trial stays in the registry whatever it found. A lesson that changed nothing is
as much a result as one that worked, and hiding the first kind would make the second kind
look more common than it is.

Evidence cards: `register-every-run-before-it-starts`.

## 7. What stuck

A plan can ask for a third test after a gap of 1 to 365 days. The test page will not open it
before the gap has passed. It uses form C if the plan has one, and otherwise the form the
learner took first.

Closing a trial with a later test takes two steps. The first fixes the main result and
leaves the later test open. The second, sent with `{ "part": "later-test" }`, fixes the
later result. The later result is published beside the first and never replaces it. It
compares Test 1 with the later test in the same way, and adds one line for each code: of the
learners who were better at Test 2, how many were still better after the gap.

Why: what a learner can do at the end of a lesson is not the same as what they keep.

Evidence cards: `delayed-retest-shows-real-learning`,
`practice-scores-mislead-test-after-a-delay`.

## 8. Two versions, one table

A plan with `"comparison": "parent"` sets a new version against the version it was made
from. A shuffle the author cannot see gives half the table each version. Everyone takes the
same tests. For each claimed code the result compares how many learners improved with each
version, using Fisher's exact test, adjusted across the claimed codes in the same way.

The comparison is shown in public only when each side has at least 5 finishers.

Why: a gain between two tests has rival explanations. A comparison at one table, split by
chance, removes most of them.

Evidence cards: `teacher-led-diy-evaluation-comparison-group`,
`before-after-gain-rival-explanations`.

## 9. Time on an app

A plan can say how much use is intended and which of three clocks counts: the phone's own
record, the app's count, or the learner's estimate. Time is sent as statements
([PLUG.md](PLUG.md)). The result reports how many learners have a record, the median
minutes, and how many met the intended amount. The educator's report sets use beside
improvement, so that an app whose learners use it a great deal and do not improve can be
told apart from one that works.

## 10. Who marks

- **Self-marked:** questions with one right answer. The learner takes the test on a page
  served here, inside the maker's app or on its own. The maker never holds the questions
  once they are registered, and cannot send in the marks.
- **Marked outside:** writing, speaking and anything that needs a marker. The marker turns
  each piece of work into codes and sends the codes, never the work. The result says
  plainly that the codes were sent in.
- **Told in a debrief:** a skill that cannot be tested on a screen. The learner answers
  fixed prompts aloud or in writing, and a person other than the learner ticks the codes
  the answers showed. The result says plainly that it was told and not tested. Section 11
  gives the rules.

Evidence cards: `count-errors-per-opportunity-and-check-coder-agreement`.

## 11. A debrief in place of a test

Some skills cannot be tested on a screen: casting on a row of knitting, tying a bandage,
holding a conversation. For those, a plan can put a debrief in the place of each test, with
`"marking": { "method": "debrief" }`. A whole made-up example is in
[`examples/knitting-cast-on/plan.json`](../examples/knitting-cast-on/plan.json). A plan like
it can also be made in [the builder](BUILDER.md), which asks for the prompts one at a time.

A debrief is a short list of prompts, fixed in the plan before anyone is taught. Each prompt
names the codes an answer to it could show. Every learner is asked the same prompts, in the
same words, before the teaching and after it.

1. **The learner answers** aloud to the person running the trial, or by typing on a page of
   prompts served here. On a phone the keyboard's own dictation key can be used in place of
   typing. That page sends nothing and saves nothing: the learner copies what they typed and
   passes it on themselves.
2. **A person other than the learner codes it.** They listen or read, and for each prompt
   they tick the codes the answer showed. They do this on a coding sheet that asks for the
   trial key, and each time they confirm that they are not the learner.
3. **Only the ticks are kept.** For each code, the number of chances is the number of
   prompts that name it, and the count is the number of those prompts where it was ticked.
   From there the result is worked out exactly as it is for a test.

Rules:

- A plan has 1 to 20 prompts, and each names 1 to 6 codes from the plan's own list.
- Each claimed code is named by at least two prompts.
- The plan carries no `tests`, and leaves `design.forms` out.
- The prompts are part of the public plan. Nothing is sealed, because every learner hears
  them before the teaching.
- Debrief 1 is recorded before Debrief 2. A later debrief is accepted only once the planned
  gap has passed. A recorded debrief is never replaced.
- Codes for a debrief cannot be sent in as statements.

Every result that rests on debriefs is labelled "Told, not tested". Its first caution says
what that means: it shows what learners could say and not what they can do, the person who
ticked knew which debrief came first, nobody checked their ticks, and the same prompts were
asked each time. The pages and the educator's report never call a debrief a test.

In data, a result from debriefs keeps the field names used for tests, such as `test_1`,
`test_2`, `test_3` and `took_test_1`, and the later debrief is closed with
`{ "part": "later-test" }`, so that one program can read both kinds of result. The field
`"marking": "debrief"` is what tells them apart.

Why: much of what people teach each other at a table cannot be put into questions with a
key. A weaker measure that says plainly that it is weaker lets those lessons be tried at
all. The card on coding asks for two things. Counting each code against its chances is
done. Checking that a second person would tick the same boxes is not built, which is why
the caution says that nobody checked the ticks.

Typing on the page of prompts, copying the answers and filling in the coding sheet have
been tried in one desktop browser, set to the width of a phone. Dictating with a
phone's keyboard has not been tried on a real phone. Nothing here has been tried with a
screen reader.

Evidence cards: `count-errors-per-opportunity-and-check-coder-agreement`,
`pretest-sensitisation-and-retest-gains`.

## 12. Finding a lesson by what you get wrong

A plan may carry a **taster**: 2 to 8 public questions on the plan's own codes, in the same
shape as test questions. Anyone can answer them at `/find`, with no code number and no
account.

- **A taster is public, so it is no part of the measure.** The two tests stay sealed, and
  a plan is refused if a taster question repeats one of them.
- **The answers are marked and thrown away.** Nothing is kept: no answers, no codes, and no
  count that anyone took the check.
- **The page says what the answers showed:** a mistake made at least once, or a skill not
  shown every time.
- **It then lists lessons.** These are listed trials on the same list of codes, the same id
  and version, whose published result says a code improved. Only codes a trial made a claim
  about are counted, and only results with enough finishers to show. They are in order of
  how many of the learner's own codes each improved.
- **A trial that improved none of them is left out.** With no such trial the page says so,
  and suggests nothing.

Two limits are printed on the page. A few questions are a pointer and not a diagnosis. And
a trial says what happened at one table: it does not promise the same for the next learner.

## What the protocol cannot do

- A trial with no comparison shows that something changed between two tests. It cannot show
  what caused it.
- It cannot stop someone inventing learners. It can only make every step public enough that
  inventing them is risky.
- Codes are only as good as the questions. A badly written question measures the wrong thing
  however carefully it is counted.
- With external marking, the codes are only as good as the marker. Checking a sample of
  marking with a second marker is planned and not built.
- A debrief shows what a learner can say. It cannot show what they can do, and nobody yet
  checks the ticks of the person who coded it.
- One trial is one trial. Trust comes when a different table repeats it.

## Not built yet

- A taster made in the builder, or answered aloud for a debrief lesson.
- Finding lessons across two lists of codes that mean the same thing.
- Pooling the results of several trials of the same lesson into one estimate.
- A page that draws a lesson's whole family tree. A trial's page lists up to 100 of the
  trials started from it, one step down, says so when there are more, and goes no further.
- Using a trial's sealed questions again at another table, so that a lesson can be repeated
  on the very same questions without anyone being shown them.
- Counting repeats by other people apart from repeats by the same person. That needs
  accounts.
- A second marker's check on a sample of externally marked work.
- A second person's check on a sample of coded debriefs, with a figure for how often the
  two agree, and a key for the person who codes that is separate from the trial key.
- Accounts. For now a trial is controlled by its key and nothing else.
- Rehearsals, and trials held back until a date. Both belong to the paid plans in
  [PRICING.md](PRICING.md) and need accounts first. Every trial today is open.
