// The educator's report.
//
// Private to whoever holds the trial's key. It is about the lesson, never about a learner: it
// says what the first test showed, what moved, what did not, and offers up to three changes
// to try next, ranked, each with its reason and the evidence cards behind it.
//
// The rule that matters most is at the end of every report: pick one, and change one thing
// per trial. Change three things and the next result cannot say which of them helped.

import { codeSentence, namesFor, ratesSentence, CLAIM_WORDS, MIN_GROUP, QUICK_SECONDS_PER_ITEM } from './result.mjs';

export const REPORT = 'ktp-report/0.1';
export const MAX_SUGGESTIONS = 3;

// The sign test cannot reach the protocol's threshold with fewer than six learners who changed.
export const FEWEST_WHO_CAN_TELL = 6;

// A code the table already had right nine times in ten at Test 1 leaves a test little room.
// A starting value.
const LITTLE_ROOM = 0.9;
const MANY_MISSING = 0.2;

const share = (part) => (part.opportunities > 0 ? part.count / part.opportunities : 0);
const roomAtTest1 = (code) => (code.kind === 'success' ? 1 - share(code.test_1) : share(code.test_1));
const quote = (codes) => codes.map((code) => `"${code.label}"`).join(', ');

// What to try when a code was taught and did not move, by the move that was used to teach it.
const AFTER = {
  'worked-example': {
    move: 'practice at recalling it from memory',
    change: 'Keep the worked examples, then add practice at recalling the steps from memory, with the right answer and a short reason shown straight after each attempt.',
    evidence: ['retrieval-practice-beats-restudy', 'explained-feedback-beats-right-or-wrong'],
  },
  'retrieval-practice': {
    move: 'mixed practice',
    change: 'Mix the practice with the thing it gets confused with, so that learners have to choose which rule applies. Expect more mistakes during practice. Judge it by the tests.',
    evidence: ['interleaving-helps-tell-similar-things-apart'],
  },
  default: {
    move: 'worked examples',
    change: 'Replace the explanation with two fully worked examples, then one for the learner to finish. For something new, a worked answer followed by a very similar problem is usually quicker and sticks better than working it out from scratch.',
    evidence: ['worked-examples-first-for-novices'],
  },
};

// `startedFrom` is about the trial this lesson was started from, if there was one (see
// besideSource). `startable` says that the page of this trial offers "Start from this lesson".
export function reportOf(plan, analysis, { retest = null, others = [], startedFrom = null, startable = false } = {}) {
  const { result, workings } = analysis;
  // A trial built on debriefs is never described as tested.
  const told = plan.marking.method === 'debrief';
  const names = namesFor(plan.marking.method);
  const claimed = result.codes.filter((code) => code.primary);
  const tooFew = result.people.finished < FEWEST_WHO_CAN_TELL;
  const taughtBy = new Map();
  for (const step of plan.teaching ?? []) for (const code of step.codes) if (!taughtBy.has(code)) taughtBy.set(code, step.move);

  const suggestions = [];
  const suggest = (rank, id, title, why, change, evidence) => suggestions.push({ rank, id, title, why, try: change, evidence });

  if (tooFew) {
    suggest(
      1,
      'too-few',
      'Run it again before you change anything',
      `${result.people.finished} ${result.people.finished === 1 ? 'learner' : 'learners'} finished ${names.both}. With fewer than ${FEWEST_WHO_CAN_TELL}, no pattern can be told from chance, whichever way it points.`,
      'Run the same version at another table, or with another group, and let the results add up. If you change the lesson now, you are changing it on the strength of noise.',
      ['small-runs-that-find-effects-overstate-them', 'replication-rare-recipe-plus-one-twist'],
    );
  } else {
    const worse = result.codes.filter((code) => (code.primary ? code.verdict === 'worse' : code.worse > code.improved && code.chance < 0.05));
    if (worse.length > 0) {
      suggest(
        2,
        'got-worse',
        'Find out what made this worse',
        `After the teaching, more learners did worse than did better on ${quote(worse)}.`,
        'Read the lesson for anything that shows the wrong form without correcting it. A practice question with tempting wrong answers can teach the wrong answer. Show the right answer and a short reason straight after every practice question on this.',
        ['feedback-after-tests-prevents-false-learning', 'wrong-ideas-are-raw-material-then-address-them'],
      );
    }

    const noRoom = claimed.filter((code) => code.verdict === 'cannot-tell' && roomAtTest1(code) <= 1 - LITTLE_ROOM);
    const stuck = claimed.filter((code) => code.verdict === 'cannot-tell' && !noRoom.includes(code));
    if (stuck.length > 0) {
      const target = stuck.toSorted((a, b) => roomAtTest1(b) - roomAtTest1(a))[0];
      const used = taughtBy.get(target.code);
      const next = AFTER[used] ?? AFTER.default;
      suggest(
        3,
        'taught-not-moved',
        `Teach "${target.label}" a different way`,
        `${target.improved} of ${target.improved + target.same + target.worse} learners improved on it, ${target.worse} got worse and ${target.same} stayed the same, which the result cannot tell from chance.` +
          (used ? ` The lesson taught it with the move "${used}".` : '') +
          (stuck.length > 1 ? ` The same is true of ${stuck.length - 1} more claimed ${stuck.length === 2 ? 'code' : 'codes'}. Start with this one: it had the most room to improve.` : ''),
        told ? next.change.replace('Judge it by the tests.', 'Judge it by the debriefs.') : next.change,
        next.evidence,
      );
    }

    if (retest && retest.enough) {
      const faded = retest.codes.filter((code) => code.primary && code.kept.better_at_test_2 >= 2 && code.kept.still_better * 2 < code.kept.better_at_test_2);
      if (faded.length > 0) {
        const code = faded[0];
        suggest(
          4,
          'did-not-stick',
          'It was learned, then lost. Spread the practice out',
          `On "${code.label}", ${code.kept.better_at_test_2} learners were better at ${names.two}, and ${code.kept.still_better} of them ${code.kept.still_better === 1 ? 'was' : 'were'} still better at ${names.later}.`,
          'Stop when learners can do it, and come back to it for five minutes on two later days. Getting it right again on another day lasts longer than doing it ten more times today.',
          ['spaced-practice-gap-matched-to-retention-goal', 'overlearning-fades-successive-relearning-lasts'],
        );
      }
    }

    if (noRoom.length > 0) {
      const code = noRoom[0];
      suggest(
        6,
        'no-room',
        'The table already knew this',
        told
          ? `At Debrief 1 the table ${code.kind === 'success' ? `already showed "${code.label}" about nine times in ten` : `showed the error "${code.label}" about one time in ten or less`}, so the debrief had little room to show learning.`
          : `At Test 1 the table was already right on "${code.label}" about nine times in ten, so the test had little room to show learning.`,
        told
          ? 'Use this lesson with learners who cannot yet say it, or write prompts that ask for more. Help that suits a beginner can get in the way of someone who already knows.'
          : 'Use this lesson with learners who still get it wrong, or write harder questions for this code. Help that suits a beginner can get in the way of someone who already knows.',
        ['expertise-reversal-fade-guidance'],
      );
    }

    const errors = result.codes.filter((code) => code.kind === 'error');
    const fell = errors.filter((code) => code.improved > code.worse);
    const rose = errors.filter((code) => code.worse > code.improved);
    if (fell.length > 0 && rose.length > 0) {
      suggest(
        8,
        'swapped-errors',
        'One mistake went down and another went up',
        `Fewer learners made the error "${fell[0].label}", and more made the error "${rose[0].label}". Learners may have swapped one mistake for the other.`,
        'Practise the two side by side, shuffled, so that each question makes the learner decide which one it is.',
        ['interleaving-helps-tell-similar-things-apart'],
      );
    }
  }

  if (result.people.took_test_1 > 0 && result.people.missing / result.people.took_test_1 >= MANY_MISSING) {
    suggest(
      5,
      'drop-out',
      `Too many learners did not come back for ${names.two}`,
      `${result.people.missing} of ${result.people.took_test_1} learners ${names.took} ${names.one} and not ${names.two}. The people who finish are usually the keener ones, so finishers alone flatter a lesson.`,
      `Make ${names.two} the last ten minutes of the teaching, not something to do afterwards, and keep ${names.both} short.`,
      ['dropout-bias-report-attrition-by-group'],
    );
  }

  if ((result.cautions ?? []).some((caution) => caution.id === 'rushed')) {
    suggest(
      7,
      'rushed',
      'The test was clicked through',
      `Half the table spent under ${QUICK_SECONDS_PER_ITEM} seconds a question on at least one test.`,
      'Before the test, tell learners what it is for: it decides what they are taught next. Keep it ungraded. A quiz that counts towards a grade does not teach better.',
      ['low-effort-on-tests-that-do-not-count', 'keep-practice-tests-low-stakes'],
    );
  }

  if (!plan.design.retest_after_days) {
    suggest(
      9,
      'no-retest',
      told ? 'Debrief again after a gap' : 'Test again after a gap',
      told
        ? 'This trial stopped at Debrief 2, so it shows what learners could say at the end of the teaching and nothing about what they kept.'
        : 'This trial stopped at Test 2, so it shows what learners could do at the end of the teaching and nothing about what they kept.',
      told
        ? 'Next time, plan a third debrief a week or more later. It is the only honest check of what stuck.'
        : 'Next time, plan a third short test a week or more later. It is the only honest check of what stuck.',
      ['delayed-retest-shows-real-learning', 'practice-scores-mislead-test-after-a-delay'],
    );
  }

  if (result.comparison === null) {
    suggest(
      10,
      'no-comparison',
      plan.lesson.parent ? 'Run this version against its parent' : 'Next time, run old and new side by side',
      told
        ? 'A gain between two debriefs has rival explanations: learners had been asked the same things before, time passed, and those who start low tend to rise anyway.'
        : 'A gain between two tests has rival explanations: learners had seen a test like it, time passed, and low scorers tend to rise anyway.',
      told
        ? 'Split one table by coin flip. Half get one version and half get the other, and both are debriefed with the same prompts. Then the only difference between the halves is the change you made.'
        : 'Split one table by coin flip. Half get one version and half get the other, and both take the same tests. Then the only difference between the halves is the change you made.',
      ['teacher-led-diy-evaluation-comparison-group', 'before-after-gain-rival-explanations'],
    );
  }

  if (plan.design.forms === 'fixed') {
    suggest(
      11,
      'fixed-forms',
      'Cross the test forms',
      'Everyone took the same form first, so a second form that was a little easier would look like learning.',
      'Give half the table form A first and the other half form B first. An easy or hard form then affects both tests equally.',
      ['counterbalance-test-forms-across-learners'],
    );
  }

  if (!tooFew && result.claim.verdict === 'held') {
    suggest(
      12,
      'repeat-it',
      'It held. Now let someone else repeat it',
      'Most findings about teaching have been tested once, by the person who thought of the idea. They hold up less often when someone else tries.',
      `Publish the lesson so that another table can run it as it is. ${startable ? 'The page of this trial has a button, "Start from this lesson", which sets the same lesson up for another table. ' : ''}A result becomes dependable when someone unconnected gets the same thing.`,
      ['replication-rare-recipe-plus-one-twist'],
    );
  }

  const beside = besideSource(result, startedFrom, told);
  suggestions.sort((a, b) => a.rank - b.rank);
  const top = suggestions.slice(0, MAX_SUGGESTIONS).map((suggestion, at) => ({ ...suggestion, rank: at + 1 }));

  return {
    protocol: REPORT,
    trial_id: result.trial_id,
    lesson: plan.lesson,
    headline: tooFew ? `Too few learners finished to tell anything: ${result.people.finished}.` : CLAIM_WORDS[result.claim.verdict],
    people: result.people,
    // What the first test showed, most room to improve first. This is the diagnosis the
    // teaching should have been aimed at.
    first_test: result.codes
      .toSorted((a, b) => roomAtTest1(b) - roomAtTest1(a))
      .map((code) => ({ code: code.code, label: code.label, kind: code.kind, primary: code.primary, chances: code.test_1.opportunities, count: code.test_1.count })),
    changes: result.codes.map((code) => ({
      code: code.code,
      label: code.label,
      primary: code.primary,
      verdict: code.verdict ?? null,
      taught_with: taughtBy.get(code.code) ?? null,
      rates: ratesSentence(code, 'test_2', names),
      split: codeSentence(code, result.claim.codes_claimed, null, names),
    })),
    use: useTable(plan, result, workings),
    comparison: othersTable(result, others, beside?.codes ? beside.trial_id : null),
    started_from: beside,
    suggestions: top,
    reminder: top.length > 1 ? 'Pick one. Change one thing per trial, so that the next result can tell you whether it helped.' : 'Change one thing per trial, so that the next result can tell you whether it helped.',
    cautions: result.cautions,
  };
}

// Did the learners who used it as intended do better? Four boxes: used it or not, improved or
// not. Shown only when the plan named a dose and enough learners finished.
function useTable(plan, result, workings) {
  if (!plan.dose || !workings.minutes || result.people.finished < MIN_GROUP) return null;
  const boxes = { used_improved: 0, used_not_improved: 0, not_used_improved: 0, not_used_not_improved: 0 };
  for (const learner of workings.finishers) {
    let net = 0;
    for (const code of plan.claim.primary_codes) {
      const way = workings.ways.get(code)?.get(learner);
      net += way === 'improved' ? 1 : way === 'worse' ? -1 : 0;
    }
    const used = (workings.minutes.get(learner) ?? 0) >= plan.dose.min_minutes;
    boxes[`${used ? 'used' : 'not_used'}_${net > 0 ? 'improved' : 'not_improved'}`] += 1;
  }
  return {
    dose: plan.dose,
    boxes,
    meaning: {
      used_improved: 'Used it as intended and improved. The claim is earned.',
      used_not_improved: 'Used it as intended and did not improve. The teaching is not working. A usage dashboard alone shows this as success.',
      not_used_improved: 'Did not use it as intended and improved anyway. Something else is doing the teaching.',
      not_used_not_improved: 'Did not use it as intended and did not improve. Not yet tested: the problem to solve first is use.',
    },
    note: '"Improved" here means better on more of the claimed codes than worse. Learners with no time on record count as not having used it.',
  };
}

// How other closed trials of the same lesson and taxonomy came out, code by code. A plain
// count across trials. It is not yet a pooled estimate with its uncertainty.
//
// `shownApart` is the id of the trial this lesson was started from, when the report sets that
// trial beside this one in a table of its own. If it is the only other trial, this table
// would say the same thing twice, so it is left out.
function othersTable(result, others, shownApart = null) {
  const usable = others.filter((other) => other.enough && other.trial_id !== result.trial_id);
  if (usable.length === 0 || (usable.length === 1 && usable[0].trial_id === shownApart)) return null;
  const codes = result.codes
    .filter((code) => code.primary)
    .map((code) => {
      const sum = { improved: 0, same: 0, worse: 0 };
      for (const other of usable) {
        const match = other.codes.find((candidate) => candidate.code === code.code);
        if (!match) continue;
        sum.improved += match.improved;
        sum.same += match.same;
        sum.worse += match.worse;
      }
      return { code: code.code, label: code.label, here: { improved: code.improved, same: code.same, worse: code.worse }, elsewhere: sum };
    });
  return { trials: usable.length, codes, note: 'Other closed trials of this lesson with the same taxonomy, each with enough finishers to be shown. A plain count, so read it as a rough guide.' };
}

// The trial this lesson was started from, set beside this one for each claimed code.
// `startedFrom` is { trial_id, result, measure }: the id of that trial, its public result (or
// null if it has none yet) and whether the two trials asked the same questions or prompts
// ('same', 'different' or 'unknown'). Null when the lesson was not started from another.
// When that trial has nothing to show, the report says so and gives no table.
const MEASURE_WORDS = {
  same: { told: 'The same prompts were asked in both.', tested: 'The same test questions were used in both.' },
  different: { told: 'The two trials did not ask the same prompts, so compare the counts only roughly.', tested: 'The two trials used different test questions, so compare the counts only roughly.' },
};
const UNKNOWN_MEASURE = 'Whether the two trials asked the same questions is not known here, so compare the counts only roughly.';

function besideSource(result, startedFrom, told) {
  if (!startedFrom) return null;
  const source = startedFrom.result;
  if (!source || !source.enough) {
    return { trial_id: startedFrom.trial_id, codes: null, note: 'The trial this lesson was started from has no published result with enough finishers to show, so there is nothing to set beside yours yet.' };
  }
  const counts = (code) => ({ improved: code.improved, same: code.same, worse: code.worse });
  const codes = result.codes
    .filter((code) => code.primary)
    .map((code) => {
      const match = source.codes.find((candidate) => candidate.code === code.code);
      return { code: code.code, label: code.label, here: counts(code), there: match ? counts(match) : null };
    });
  return {
    trial_id: startedFrom.trial_id,
    codes,
    note: `The same codes, counted in two trials. ${MEASURE_WORDS[startedFrom.measure]?.[told ? 'told' : 'tested'] ?? UNKNOWN_MEASURE} Two tables differ in more than the lesson, so read a difference as a pointer and not as a finding.`,
  };
}

// Every evidence card this module can cite. The tests check that each one exists.
export const CITED = [
  ...new Set([
    ...Object.values(AFTER).flatMap((entry) => entry.evidence),
    'small-runs-that-find-effects-overstate-them',
    'replication-rare-recipe-plus-one-twist',
    'feedback-after-tests-prevents-false-learning',
    'wrong-ideas-are-raw-material-then-address-them',
    'spaced-practice-gap-matched-to-retention-goal',
    'overlearning-fades-successive-relearning-lasts',
    'expertise-reversal-fade-guidance',
    'interleaving-helps-tell-similar-things-apart',
    'dropout-bias-report-attrition-by-group',
    'low-effort-on-tests-that-do-not-count',
    'keep-practice-tests-low-stakes',
    'delayed-retest-shows-real-learning',
    'practice-scores-mislead-test-after-a-delay',
    'teacher-led-diy-evaluation-comparison-group',
    'before-after-gain-rival-explanations',
    'counterbalance-test-forms-across-learners',
  ]),
];
