# The trial protocol

Version 0.1. Its name in data is `ktp-trial/0.1`.

One way to find out whether teaching worked, for any subject, at any table, in any app. This
document gives each rule, the reason for it, and the evidence cards behind it. The cards are
in [`knowledge/evidence`](../knowledge/evidence/INDEX.md), and each line that begins
"Evidence cards:" names cards by their ids.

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

## 1. The plan comes first

Nothing is measured until the author has said, in writing, what they expect to change.

| Part of the plan | What it holds | Limits |
|---|---|---|
| `title`, `author` | A title, and a name shown in public. A pen name is fine. | Title 3 to 140 characters. |
| `lesson` | The lesson's id and version. If it was made from an earlier version: the parent, and the one change that separates them. | The change is one sentence of 10 to 400 characters. |
| `taxonomy` | The author's own codes. Each code is one thing a learner gets right (kind `success`, more is better) or one kind of mistake (kind `error`, fewer is better). | 1 to 60 codes. |
| `claim` | One sentence saying what is expected to change, and the codes expected to move. | 1 to 5 claimed codes. |
| `table` | Facts about the group: age band, setting, language of teaching, device and planned size. Never facts about a person. | Planned size 1 to 2,000. |
| `design` | Whether forms are crossed, whether there is a later test, and whether the new version is set against its parent. | Later test after 1 to 365 days. |
| `marking` | `self` (questions with a key, marked by the test page) or `external` (a marker or an app sends codes). | |
| `dose` | Optional. How much use is intended, and which clock counts. | |
| `teaching` | Optional. Which codes each part of the lesson teaches, by which move, for how long. | Up to 30 steps. |
| `tests` | Two forms, A and B, with different questions. An optional form C for the later test. | Self-marked trials only. |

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

### Codes, not scores

A single score hides what changed. Two learners with the same score can have opposite
problems. Counting each code separately shows which skill moved and which mistake faded, and
it lets an author in any subject describe success in their own terms.

Evidence cards: `learner-errors-are-systematic-evidence`,
`separate-errors-from-slips-and-count-avoidance`.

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

Evidence cards: `counterbalance-test-forms-across-learners`,
`item-writing-rules-flawed-items-distort-scores`.

## 4. Codes are kept. Answers are not

For each learner and each test, what is kept is this and nothing more: for each code, how
many chances the test gave and how many times the code showed. A learner is a code number.
There is nowhere to put a name or an answer, and a record that carries one is refused whole,
not trimmed. [PRIVACY.md](PRIVACY.md) lists every column that is kept.

The test page tells the learner how many they got right. It does not show which answers were
right, because the same questions may be another learner's Test 2.

Evidence cards: `learner-data-research-needs-minimisation-and-consent`.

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

Evidence cards: `randomisation-tests-for-small-experiments`,
`report-a-range-in-plain-counts-and-allow-cannot-tell`,
`minimal-detectable-change-beside-every-score`.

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
forms were not crossed, nobody was tested after a gap, the codes were marked outside, or the
test was clicked through in under 5 seconds a question.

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

Evidence cards: `register-every-run-before-it-starts`,
`developer-commissioned-trials-report-bigger-effects`.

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

Evidence cards: `small-studies-and-maker-made-tests-inflate-effects`,
`tutoring-software-looks-better-on-its-own-tests`,
`count-errors-per-opportunity-and-check-coder-agreement`.

## What the protocol cannot do

- A trial with no comparison shows that something changed between two tests. It cannot show
  what caused it.
- It cannot stop someone inventing learners. It can only make every step public enough that
  inventing them is risky.
- Codes are only as good as the questions. A badly written question measures the wrong thing
  however carefully it is counted.
- With external marking, the codes are only as good as the marker. Checking a sample of
  marking with a second marker is planned and not built.
- One trial is one trial. Trust comes when a different table repeats it.

## Not built yet

- Pooling the results of several trials of the same lesson into one estimate.
- A page that draws a lesson's family tree from its versions.
- A second marker's check on a sample of externally marked work.
- Accounts. For now a trial is controlled by its key and nothing else.
- Rehearsals, and trials held back until a date. Both belong to the paid plans in
  [PRICING.md](PRICING.md) and need accounts first. Every trial today is open.
