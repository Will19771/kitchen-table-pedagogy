// The result of a trial.
//
// A result is counts of learners, never a score. For each code it says how many learners did
// better at Test 2 than at Test 1, how many did worse and how many stayed the same, and how
// often a split that uneven would turn up if the teaching made no difference. For the codes
// the author made a claim about, it gives one of three verdicts: improved, got worse, or
// cannot tell. "Cannot tell" is a proper answer, and for a small table it is the usual one.
//
// Nothing here describes one learner. The workings hold each learner's direction of change
// while the counting is done; they are never part of what is returned to a page or an API.

import { CLOCKS, kindsOf } from './plan.mjs';
import { fisherExact, holm, median, oneIn, signTest, THRESHOLD } from './stats.mjs';

export const RESULT = 'ktp-result/0.1';
export const RETEST = 'ktp-retest/0.1';

// Below this many finishers no breakdown is shown in public. Five is a starting value. The
// right number is a question for a data protection adviser, and it may need to be higher.
export const MIN_GROUP = 5;

// A test answered faster than this per question, by half the table, was probably not read.
// A starting value, to be tuned once real trials have run.
export const QUICK_SECONDS_PER_ITEM = 5;

// What the measuring points are called. A debrief is not a test, so nothing that describes a
// trial built on debriefs may call one a test. Every sentence about a result takes its nouns
// from here.
const TEST_NAMES = { one: 'Test 1', two: 'Test 2', later: 'the later test', first: 'the first test', both: 'both tests', each: 'test', many: 'tests', took: 'took', take: 'take', again: 'tested again' };
const DEBRIEF_NAMES = {
  one: 'Debrief 1',
  two: 'Debrief 2',
  later: 'the later debrief',
  first: 'the first debrief',
  both: 'both debriefs',
  each: 'debrief',
  many: 'debriefs',
  took: 'took part in',
  take: 'take part in',
  again: 'debriefed again',
};
export const namesFor = (marking) => (marking === 'debrief' ? DEBRIEF_NAMES : TEST_NAMES);

function index(records) {
  const seen = new Map(); // learner -> test -> code -> { opportunities, count }
  for (const row of records.observations) {
    if (!seen.has(row.learner)) seen.set(row.learner, new Map());
    const tests = seen.get(row.learner);
    if (!tests.has(row.test)) tests.set(row.test, new Map());
    tests.get(row.test).set(row.code, row);
  }
  const sat = new Map([[1, new Set()], [2, new Set()], [3, new Set()]]);
  for (const sitting of records.sittings) sat.get(sitting.test)?.add(sitting.learner);
  return { seen, sat };
}

// Did this learner do better, worse or the same on this code? Rates are compared exactly, by
// cross-multiplying, so that 2 of 4 and 3 of 6 count as the same.
function direction(kind, before, after) {
  const cross = after.count * before.opportunities - before.count * after.opportunities;
  if (cross === 0) return 'same';
  return (cross > 0) === (kind === 'success') ? 'improved' : 'worse';
}

function tally(learners, seen, from, to, code, kind) {
  const counts = { improved: 0, same: 0, worse: 0, not_observed: 0 };
  const before = { count: 0, opportunities: 0 };
  const after = { count: 0, opportunities: 0 };
  const ways = new Map();
  for (const learner of learners) {
    const first = seen.get(learner)?.get(from)?.get(code);
    const later = seen.get(learner)?.get(to)?.get(code);
    if (!first || !later) {
      counts.not_observed += 1;
      continue;
    }
    const way = direction(kind, first, later);
    counts[way] += 1;
    ways.set(learner, way);
    before.count += first.count;
    before.opportunities += first.opportunities;
    after.count += later.count;
    after.opportunities += later.opportunities;
  }
  return { counts, before, after, ways };
}

const verdictOf = (improved, worse, chance) => (chance < THRESHOLD ? (improved > worse ? 'improved' : 'worse') : 'cannot-tell');

function claimVerdict(claimed) {
  if (claimed.some((code) => code.verdict === 'worse')) return 'went-the-wrong-way';
  const improved = claimed.filter((code) => code.verdict === 'improved').length;
  if (improved === claimed.length) return 'held';
  return improved > 0 ? 'partly-held' : 'not-shown';
}

// Everything worked out for a trial: the result, and the workings the educator's report needs.
export function analyse(plan, records, facts = {}) {
  const { seen, sat } = index(records);
  const primary = new Set(plan.claim.primary_codes);
  const took1 = [...sat.get(1)];
  const finishers = took1.filter((learner) => sat.get(2).has(learner));
  const missing = took1.length - finishers.length;
  const ways = new Map();

  const codes = plan.taxonomy.codes.map((code) => {
    const { counts, before, after, ways: byLearner } = tally(finishers, seen, 1, 2, code.id, code.kind);
    ways.set(code.id, byLearner);
    return {
      code: code.id,
      label: code.label,
      kind: code.kind,
      primary: primary.has(code.id),
      test_1: before,
      test_2: after,
      ...counts,
      chance: signTest(counts.improved, counts.worse),
      // If every learner who left had got worse, would the answer change?
      worst_case: { improved: counts.improved, worse: counts.worse + missing, chance: signTest(counts.improved, counts.worse + missing) },
    };
  });

  // Several claims give several chances of a lucky result, so each has to be stronger.
  const claimed = codes.filter((code) => code.primary);
  holm(claimed.map((code) => code.chance)).forEach((value, at) => {
    claimed[at].adjusted = value;
    claimed[at].verdict = verdictOf(claimed[at].improved, claimed[at].worse, value);
  });
  holm(claimed.map((code) => code.worst_case.chance)).forEach((value, at) => {
    const worst = claimed[at].worst_case;
    worst.adjusted = value;
    worst.verdict = verdictOf(worst.improved, worst.worse, value);
  });

  const use = useOf(plan, records, took1);
  const time = testTime(plan, records);
  const result = {
    protocol: RESULT,
    trial_id: facts.trialId ?? null,
    registration_hash: facts.registrationHash ?? null,
    closed_on: facts.closedOn ?? null,
    marking: plan.marking.method,
    forms: plan.design.forms,
    people: {
      planned: plan.table.planned_size,
      enrolled: records.learners.length,
      took_test_1: took1.length,
      took_test_2: sat.get(2).size,
      finished: finishers.length,
      missing,
    },
    min_group: MIN_GROUP,
    enough: finishers.length >= MIN_GROUP,
    claim: { statement: plan.claim.statement, verdict: claimVerdict(claimed), codes_claimed: claimed.length },
    codes,
    comparison: plan.design.comparison === 'parent' ? compare(records, seen, finishers, claimed) : null,
    test_time: time,
    use: use ? use.summary : null,
  };
  result.cautions = cautionsFor(plan, result);
  return { result, workings: { seen, sat, finishers, ways, minutes: use ? use.minutes : null } };
}

export const resultOf = (plan, records, facts) => analyse(plan, records, facts).result;

// Two versions at one table: of the learners who got each, how many improved?
function compare(records, seen, finishers, claimed) {
  const armOf = new Map(records.learners.map((learner) => [learner.code, learner.arm]));
  const arms = {
    twist: finishers.filter((learner) => armOf.get(learner) === 'twist'),
    parent: finishers.filter((learner) => armOf.get(learner) === 'parent'),
  };
  const rows = claimed.map((code) => {
    const side = (learners) => {
      const { counts } = tally(learners, seen, 1, 2, code.code, code.kind);
      return { improved: counts.improved, observed: counts.improved + counts.same + counts.worse };
    };
    const twist = side(arms.twist);
    const parent = side(arms.parent);
    return { code: code.code, label: code.label, twist, parent, chance: fisherExact(twist.improved, twist.observed, parent.improved, parent.observed) };
  });
  holm(rows.map((row) => row.chance)).forEach((value, at) => {
    const row = rows[at];
    const lead = row.twist.improved * row.parent.observed - row.parent.improved * row.twist.observed;
    row.adjusted = value;
    row.verdict = value < THRESHOLD && lead !== 0 ? (lead > 0 ? 'twist-better' : 'parent-better') : 'cannot-tell';
  });
  return { finished: { twist: arms.twist.length, parent: arms.parent.length }, codes: rows };
}

function testTime(plan, records) {
  if (!plan.tests_summary) return null;
  const out = {};
  for (const test of [1, 2]) {
    const perItem = records.sittings
      .filter((sitting) => sitting.test === test && Number.isFinite(sitting.seconds) && plan.tests_summary[sitting.form])
      .map((sitting) => sitting.seconds / plan.tests_summary[sitting.form].items);
    if (perItem.length > 0) out[`test_${test}`] = { sittings: perItem.length, median_seconds_per_item: Math.round(median(perItem) * 10) / 10 };
  }
  return Object.keys(out).length > 0 ? out : null;
}

// Time spent, on the clock the plan named. Without a plan for it, the most trusted clock that
// reported: the phone's own record, then the app's count, then the learner's estimate.
function useOf(plan, records, learners) {
  if (records.uses.length === 0) return null;
  const clock = plan.dose?.clock ?? CLOCKS.find((name) => records.uses.some((use) => use.clock === name));
  const seconds = new Map();
  for (const use of records.uses) if (use.clock === clock) seconds.set(use.learner, (seconds.get(use.learner) ?? 0) + use.seconds);
  const minutes = new Map(learners.filter((learner) => seconds.has(learner)).map((learner) => [learner, seconds.get(learner) / 60]));
  const values = [...minutes.values()];
  const summary = {
    clock,
    learners_with_records: values.length,
    median_minutes: values.length > 0 ? Math.round(median(values)) : null,
    dose: plan.dose ? { min_minutes: plan.dose.min_minutes, met: values.filter((value) => value >= plan.dose.min_minutes).length } : null,
  };
  return { summary, minutes };
}

// What a reader must keep in mind. Each caution names the evidence cards behind it.
function cautionsFor(plan, result) {
  const cautions = [];
  const add = (id, text, evidence) => cautions.push({ id, text, evidence });
  const told = plan.marking.method === 'debrief';
  const names = namesFor(plan.marking.method);
  if (told) {
    add(
      'told',
      'Told, not tested. This result rests on what learners said in a debrief, so it shows what they could say and not what they can do. A person listened or read, and ticked the codes, knowing which debrief came before the teaching and which came after. Nobody checked that person\'s ticks, and the same prompts were asked each time.',
      ['count-errors-per-opportunity-and-check-coder-agreement', 'pretest-sensitisation-and-retest-gains'],
    );
  }
  if (result.comparison === null) {
    add(
      'no-comparison',
      told
        ? 'This shows a change between two debriefs at one table. It cannot show what caused the change. Having been asked the same things before, the passing of time and plain chance all move what learners say, with or without the teaching.'
        : 'This shows a change between two tests at one table. It cannot show what caused the change. Having sat a test like it before, the passing of time and plain chance all move scores, with or without the teaching.',
      ['before-after-gain-rival-explanations', 'pretest-sensitisation-and-retest-gains', 'regression-to-the-mean-expect-low-scorers-to-rise'],
    );
  }
  add(
    'one-trial',
    'One trial is one trial. Small trials that find an effect tend to overstate it. Trust grows when a different table repeats it and gets the same thing.',
    ['small-runs-that-find-effects-overstate-them', 'replication-rare-recipe-plus-one-twist'],
  );
  if (result.people.missing > 0) {
    add(
      'drop-out',
      `${result.people.missing} of the ${result.people.took_test_1} learners who ${names.took} ${names.one} did not ${names.take} ${names.two}. If they left because the lesson was not working for them, the finishers make it look better than it was. The worst case is shown beside each claimed code.`,
      ['dropout-bias-report-attrition-by-group'],
    );
  }
  if (plan.design.forms === 'fixed') {
    add(
      'fixed-forms',
      'Every learner took the same form first. If the second form was easier or harder than the first, that would look like learning, or hide it.',
      ['counterbalance-test-forms-across-learners'],
    );
  }
  if (!plan.design.retest_after_days) {
    add(
      'no-retest',
      told
        ? 'Nobody was debriefed again after a gap. This shows what learners could say at the end of the teaching, which is not the same as what stuck.'
        : 'Nobody was tested again after a gap. This shows what learners could do at the end of the teaching, which is not the same as what stuck.',
      ['delayed-retest-shows-real-learning', 'practice-scores-mislead-test-after-a-delay'],
    );
  }
  if (plan.marking.method === 'external') {
    add('external-marking', 'The codes were sent in by the maker or a marker. They were not marked on a page served by Kitchen Table Pedagogy.', ['count-errors-per-opportunity-and-check-coder-agreement']);
  }
  const quick = Object.entries(result.test_time ?? {}).filter(([, time]) => time.median_seconds_per_item < QUICK_SECONDS_PER_ITEM);
  if (quick.length > 0) {
    add(
      'rushed',
      `Half the learners spent under ${QUICK_SECONDS_PER_ITEM} seconds a question at ${quick.map(([name]) => (name === 'test_1' ? 'Test 1' : 'Test 2')).join(' and ')}. A test that is clicked through says little about what a learner knows.`,
      ['low-effort-on-tests-that-do-not-count'],
    );
  }
  return cautions;
}

// What stuck: Test 1 against the test taken after a gap.
export function retestOf(plan, records, facts = {}) {
  const { seen, sat } = index(records);
  const primary = new Set(plan.claim.primary_codes);
  const took1 = [...sat.get(1)];
  const back = took1.filter((learner) => sat.get(3).has(learner));
  const codes = plan.taxonomy.codes.map((code) => {
    const later = tally(back, seen, 1, 3, code.id, code.kind);
    const sooner = tally(back, seen, 1, 2, code.id, code.kind);
    const gained = [...sooner.ways].filter(([, way]) => way === 'improved').map(([learner]) => learner);
    return {
      code: code.id,
      label: code.label,
      kind: code.kind,
      primary: primary.has(code.id),
      test_1: later.before,
      test_3: later.after,
      ...later.counts,
      chance: signTest(later.counts.improved, later.counts.worse),
      // Of those who were better at Test 2, how many were still better after the gap?
      kept: { better_at_test_2: gained.length, still_better: gained.filter((learner) => later.ways.get(learner) === 'improved').length },
    };
  });
  const claimed = codes.filter((code) => code.primary);
  holm(claimed.map((code) => code.chance)).forEach((value, at) => {
    claimed[at].adjusted = value;
    claimed[at].verdict = verdictOf(claimed[at].improved, claimed[at].worse, value);
  });
  return {
    protocol: RETEST,
    trial_id: facts.trialId ?? null,
    closed_on: facts.closedOn ?? null,
    planned_after_days: plan.design.retest_after_days ?? null,
    same_form_as_test_1: plan.marking.method === 'self' && !plan.tests_summary?.C,
    people: { took_test_1: took1.length, took_test_3: back.length },
    min_group: MIN_GROUP,
    enough: back.length >= MIN_GROUP,
    codes,
  };
}

// What the public may see. Under the minimum group there is no breakdown at all, and a
// comparison is shown only when each side has the minimum on its own.
export function publicResult(result) {
  if (!result.enough) {
    const { protocol, trial_id, registration_hash, closed_on, marking, forms, people, min_group } = result;
    return {
      protocol,
      trial_id,
      registration_hash,
      closed_on,
      marking,
      forms,
      people,
      min_group,
      enough: false,
      note: `Fewer than ${min_group} learners finished ${namesFor(marking).both}, so no breakdown is shown. A result this small could point at a person, and it could not tell us anything.`,
    };
  }
  if (result.comparison && Math.min(result.comparison.finished.twist, result.comparison.finished.parent) < result.min_group) {
    return { ...result, comparison: null, comparison_note: `The two versions are not compared in public: fewer than ${result.min_group} learners finished on one side.` };
  }
  return result;
}

// `names` says what the measuring points are called (see namesFor): a later result does not
// carry the kind of trial it came from, so the caller says.
export function publicRetest(retest, names = TEST_NAMES) {
  if (retest.enough) return retest;
  const { protocol, trial_id, closed_on, planned_after_days, people, min_group } = retest;
  return { protocol, trial_id, closed_on, planned_after_days, people, min_group, enough: false, note: `Fewer than ${min_group} learners ${names.took} ${names.later}, so no breakdown is shown.` };
}

// The same facts in sentences.

const percent = (part) => (part.opportunities > 0 ? Math.round((100 * part.count) / part.opportunities) : 0);
const people = (count) => (count === 1 ? '1 learner' : `${count} learners`);

// `names` says what the measuring points are called: see namesFor.
export function ratesSentence(code, laterKey = 'test_2', names = TEST_NAMES) {
  const later = code[laterKey];
  const tested = names === TEST_NAMES;
  const did = code.kind === 'success' ? (tested ? 'got this right' : 'showed this') : tested ? 'made this error' : 'showed this error';
  const name = laterKey === 'test_3' ? names.later : names.two;
  return `The table ${did} on ${code.test_1.count} of ${code.test_1.opportunities} chances at ${names.one} (${percent(code.test_1)}%) and ${later.count} of ${later.opportunities} at ${name} (${percent(later)}%).`;
}

// `later` is the name of the second point compared: Test 2 unless the caller says otherwise.
export function codeSentence(code, claimedCount = 1, later = null, names = TEST_NAMES) {
  const second = later ?? names.two;
  const observed = code.improved + code.same + code.worse;
  if (observed === 0) return `Nobody was observed on this code at ${names.both}.`;
  if (code.improved + code.worse === 0) return `No change: all ${people(observed)} did the same at ${names.both}.`;
  const split = `${code.improved} of ${people(observed)} did better at ${second} than at ${names.one}, ${code.worse} did worse and ${code.same} stayed the same.`;
  if (!code.primary) return split;
  const allowing = claimedCount > 1 ? `Allowing for the ${claimedCount} codes claimed, a` : 'A';
  const often = oneIn(code.adjusted);
  if (code.verdict === 'cannot-tell') return `${split} ${allowing} split this uneven turns up ${often} when teaching makes no difference. That is too often to call.`;
  return `${split} ${allowing} split this uneven turns up ${often} when teaching makes no difference.`;
}

export const VERDICT_WORDS = { improved: 'Improved', worse: 'Got worse', 'cannot-tell': 'Cannot tell' };

export const CLAIM_WORDS = {
  held: 'The claim held: every claimed code improved.',
  'partly-held': 'The claim held in part: some claimed codes improved, and for the others the result cannot tell.',
  'not-shown': 'The result cannot tell whether the claim holds.',
  'went-the-wrong-way': 'At least one claimed code got worse.',
};

export const COMPARISON_WORDS = { 'twist-better': 'The new version did better', 'parent-better': 'The parent version did better', 'cannot-tell': 'Cannot tell them apart' };

export function comparisonSentence(row, claimedCount = 1) {
  const allowing = claimedCount > 1 ? `Allowing for the ${claimedCount} codes claimed, a` : 'A';
  return `${row.twist.improved} of ${row.twist.observed} improved with the new version and ${row.parent.improved} of ${row.parent.observed} with the parent. ${allowing} gap this wide turns up ${oneIn(row.adjusted)} when the two versions are equally good.`;
}
