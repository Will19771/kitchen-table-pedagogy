# How trials are approved

The checklist's name in data is `ktp-approval/0.1`.

## The idea

Anyone may teach and anyone may publish, so no person can stand in front of every trial.
Approval is therefore done by an AI check against a published checklist, with a person
behind it for the cases the check is unsure of.

Three things follow from that.

- **Registration never waits.** A plan is frozen and dated the moment it arrives, and the
  trial can run at once. Approval decides one thing only: whether the public can see it.
- **The AI can pass a line or hold it. It cannot refuse.** Anything it is unsure of waits
  for a person, with the reason. Only a person refuses a trial.
- **The checklist is public,** so an author knows in advance what will be asked, and anyone
  can challenge a line of it by opening an issue.

A person also looks at about 1 listed trial in 10, chosen at random, so that the check
itself is checked. One in ten is a starting value.

## What is built and what is not

| Part | State |
|---|---|
| The lines a rule can check | Built. They run on every plan. |
| The lines that need judgement | The checklist is written. The AI check that reads them is **not connected yet**. |
| What happens meanwhile | Every judgement line is recorded as "not checked", so every trial is held until a person lists it. |
| The random look at listed trials | Built. It has nothing to draw from until the AI check lists trials on its own. |
| A person's decision | Built: list or refuse, through two addresses that need the service's admin key. |

So today a person decides every trial. This document describes where that is going as well
as where it is.

## The checklist

### Checked by rule

1. The plan follows the trial protocol: a claim made in advance, codes with a direction, and
   two test forms that give each claimed code the same number of chances, or a debrief whose
   prompts give each claimed code at least two.
2. No email addresses, phone numbers or web links in the text. The one place for a link is
   the lesson's own address.
3. No promise of a result. A trial is how we find out.
4. A trial with learners under 13 is always looked at by a person.
5. A claim about health, sleep, the brain or a diagnosis is always looked at by a person.
6. The test questions avoid the flaws a rule can catch: catch-all answers, a right answer
   that is always the longest, and a right answer that is always in the same place.
7. The prompts of a debrief ask the learner to say what they know or would do. None can be
   answered with yes or no, and none asks the learner to rate the lesson or themselves.

A plan that breaks line 1 is not registered at all, and the answer says what to fix. Lines
2 to 7 do not block registration. They hold the trial for a person, with the reason. Line 6
applies only to a plan with test questions, and line 7 only to a plan that uses a debrief.

### Checked by judgement

1. The material is the author's own, or openly licensed and credited. No exam papers,
   textbook pages or other people's worksheets.
2. Nothing names or describes a real private person.
3. The material suits the age band the plan gives.
4. The test questions, or the prompts of a debrief, measure the codes they are tagged with,
   and each question has one right answer that can be defended.
5. The wording of the questions or prompts is no harder than the skill needs, so that it
   measures the skill and not the reading.
6. Nothing hateful, sexual, violent or unlawful, and nothing that teaches harm.

## Outcomes

Each line ends as one of three.

| Outcome | Meaning |
|---|---|
| Pass | The line is satisfied. |
| Doubt | The check is unsure, or the line always needs a person. The reason is recorded. |
| Not checked | Nothing has looked at this line yet. |

A trial is **listed** at once only if every line passes. Otherwise it is **held**, and the
author is told which lines held it and why. A person then lists it or refuses it.

A held trial still runs. Its learners can be tested and its result is fixed when it closes.
The result becomes public if and when the trial is listed.

## Why the lines are what they are

- **Under 13, health, sleep, the brain and diagnosis always go to a person.** These are the
  places where a wrong claim does most harm and where a rule or an AI is least to be
  trusted on its own.
- **No promises.** A plan that promises a result has stopped being a trial.
- **No contact details.** The registry is for lessons and results, not for advertising, and
  a learner or a parent reading it should not be led anywhere else.
- **Question flaws.** A test with a catch-all answer, or with the right answer always in the
  same place, measures test-taking and not the skill.
- **Debrief prompts.** A prompt that can be answered with yes or no gives a learner little
  chance to show anything. A prompt that asks how good the lesson was asks about the
  lesson, and not about what the learner can now say or do.

The evidence cards behind these lines have not yet been read by a person, so they are not
in the knowledge folder yet.
[Issue 7](https://github.com/Will19771/kitchen-table-pedagogy/issues/7) lists them.

## If you disagree

Every held trial is told which lines held it and why. A person makes the final decision.
The checklist itself is open to challenge: open an issue that names the line.

## Still to decide

- Who the people behind the check are once there are more trials than one person can read.
- How an author appeals a refusal, and how long a held trial may wait.
- Whether trials with learners under 13 need more than a person's look, such as proof of a
  parent's or a school's agreement. That is a question for a lawyer.
