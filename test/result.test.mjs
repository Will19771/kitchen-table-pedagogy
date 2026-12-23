import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkPlan, freeze } from '../src/protocol/plan.mjs';
import { analyse, CLAIM_WORDS, codeSentence, comparisonSentence, MIN_GROUP, publicResult, publicRetest, ratesSentence, resultOf, retestOf } from '../src/protocol/result.mjs';
import { CARDS } from '../src/worker/knowledge.mjs';
import { examplePlan, repeat, tableOf } from '../tools/world.mjs';

async function frozenPlan(change = () => {}) {
  const input = examplePlan();
  change(input);
  const { errors, plan, tests } = checkPlan(input);
  assert.deepEqual(errors, []);
  return (await freeze(plan, tests, '2026-12-23')).plan;
}

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} is not ${expected}`);
const code = (result, id) => result.codes.find((entry) => entry.code === id);

// Got it wrong at Test 1 and right at Test 2 on doubling. No change on halving. The error fell.
const LEARNED_DOUBLING = {
  t1: { 'doubles-a-fraction': [0, 4], 'halves-a-fraction': [2, 4], 'treats-bottom-like-top': [8, 8], 'changes-both-parts': [0, 8] },
  t2: { 'doubles-a-fraction': [4, 4], 'halves-a-fraction': [2, 4], 'treats-bottom-like-top': [2, 8], 'changes-both-parts': [0, 8] },
};

test('a result is counts of learners, with a verdict for each claimed code', async () => {
  const plan = await frozenPlan();
  const result = resultOf(plan, tableOf(repeat(8, LEARNED_DOUBLING)), { trialId: 'TRIAL00000', registrationHash: 'abc', closedOn: '2026-12-30' });

  assert.deepEqual(result.people, { planned: 12, enrolled: 8, took_test_1: 8, took_test_2: 8, finished: 8, missing: 0 });
  const doubling = code(result, 'doubles-a-fraction');
  assert.deepEqual([doubling.improved, doubling.same, doubling.worse], [8, 0, 0]);
  assert.deepEqual(doubling.test_1, { count: 0, opportunities: 32 });
  assert.deepEqual(doubling.test_2, { count: 32, opportunities: 32 });
  near(doubling.chance, 2 / 256);
  near(doubling.adjusted, 6 / 256);
  assert.equal(doubling.verdict, 'improved');

  const halving = code(result, 'halves-a-fraction');
  assert.deepEqual([halving.improved, halving.same, halving.worse], [0, 8, 0]);
  assert.equal(halving.verdict, 'cannot-tell');

  const error = code(result, 'treats-bottom-like-top');
  assert.equal(error.improved, 8, 'for an error code, fewer is better');
  assert.equal(error.verdict, 'improved');

  const watched = code(result, 'changes-both-parts');
  assert.equal(watched.primary, false);
  assert.equal(watched.verdict, undefined, 'no verdict on a code nobody claimed');

  assert.deepEqual(result.claim, { statement: plan.claim.statement, verdict: 'partly-held', codes_claimed: 3 });
  assert.equal(result.enough, true);
});

test('a result never names or numbers a learner', async () => {
  const plan = await frozenPlan();
  const records = tableOf(repeat(8, { ...LEARNED_DOUBLING, minutes: 30 }));
  const { result, workings } = analyse(plan, records);
  const text = JSON.stringify(result);
  for (const learner of records.learners) assert.ok(!text.includes(learner.code), 'a learner code is in the result');
  assert.ok(workings.ways.get('doubles-a-fraction').has('LEARNER01'), 'the workings hold what the report needs');
});

test('rates are compared exactly, and a code can go either way', async () => {
  const plan = await frozenPlan();
  const rows = [
    ...repeat(3, { t1: { 'doubles-a-fraction': [2, 4] }, t2: { 'doubles-a-fraction': [3, 6] } }),
    ...repeat(2, { t1: { 'doubles-a-fraction': [3, 4] }, t2: { 'doubles-a-fraction': [1, 4] } }),
    ...repeat(1, { t1: { 'doubles-a-fraction': [1, 4], 'treats-bottom-like-top': [1, 8] }, t2: { 'doubles-a-fraction': [2, 4], 'treats-bottom-like-top': [3, 8] } }),
  ];
  const result = resultOf(plan, tableOf(rows));
  const doubling = code(result, 'doubles-a-fraction');
  assert.deepEqual([doubling.improved, doubling.same, doubling.worse], [1, 3, 2], '2 of 4 and 3 of 6 are the same rate');
  const error = code(result, 'treats-bottom-like-top');
  assert.deepEqual([error.improved, error.same, error.worse, error.not_observed], [0, 0, 1, 5], 'more of an error is worse, and a code not sent is not guessed');
});

test('when a claimed code gets worse, the claim went the wrong way', async () => {
  const plan = await frozenPlan((input) => (input.claim.primary_codes = ['doubles-a-fraction']));
  const result = resultOf(plan, tableOf(repeat(7, { t1: { 'doubles-a-fraction': [4, 4] }, t2: { 'doubles-a-fraction': [1, 4] } })));
  assert.equal(code(result, 'doubles-a-fraction').verdict, 'worse');
  assert.equal(result.claim.verdict, 'went-the-wrong-way');
  assert.match(CLAIM_WORDS[result.claim.verdict], /got worse/);
});

test('learners who left are shown as missing, and the worst case is worked out', async () => {
  const plan = await frozenPlan((input) => (input.claim.primary_codes = ['doubles-a-fraction']));
  const rows = [...repeat(6, LEARNED_DOUBLING), ...repeat(2, { t1: LEARNED_DOUBLING.t1 })];
  const result = resultOf(plan, tableOf(rows));
  assert.deepEqual([result.people.took_test_1, result.people.finished, result.people.missing], [8, 6, 2]);
  const doubling = code(result, 'doubles-a-fraction');
  near(doubling.chance, 2 / 64);
  assert.equal(doubling.verdict, 'improved');
  assert.deepEqual([doubling.worst_case.improved, doubling.worst_case.worse], [6, 2]);
  near(doubling.worst_case.chance, (2 * (1 + 8 + 28)) / 256);
  assert.equal(doubling.worst_case.verdict, 'cannot-tell', 'the verdict does not survive the worst case');
  assert.ok(result.cautions.some((caution) => caution.id === 'drop-out' && /2 of the 8 learners/.test(caution.text)));
});

test('five learners cannot tell anything, and fewer than five are not broken down in public', async () => {
  const plan = await frozenPlan((input) => (input.claim.primary_codes = ['doubles-a-fraction']));
  const five = resultOf(plan, tableOf(repeat(5, LEARNED_DOUBLING)));
  assert.equal(code(five, 'doubles-a-fraction').verdict, 'cannot-tell', 'five out of five is still within reach of chance');
  assert.equal(publicResult(five), five);

  const four = resultOf(plan, tableOf(repeat(MIN_GROUP - 1, LEARNED_DOUBLING)));
  const shown = publicResult(four);
  assert.equal(shown.enough, false);
  assert.equal(shown.codes, undefined);
  assert.equal(shown.claim, undefined);
  assert.deepEqual(shown.people.finished, 4);
  assert.match(shown.note, /Fewer than 5 learners finished both tests/);
});

test('two versions at one table are compared by how many improved with each', async () => {
  const plan = await frozenPlan((input) => {
    input.claim.primary_codes = ['doubles-a-fraction'];
    input.design.comparison = 'parent';
  });
  const stayed = { t1: LEARNED_DOUBLING.t1, t2: LEARNED_DOUBLING.t1 };
  const result = resultOf(plan, tableOf([...repeat(6, { ...LEARNED_DOUBLING, arm: 'twist' }), ...repeat(6, { ...stayed, arm: 'parent' })]));
  assert.deepEqual(result.comparison.finished, { twist: 6, parent: 6 });
  const row = result.comparison.codes[0];
  assert.deepEqual([row.twist, row.parent], [{ improved: 6, observed: 6 }, { improved: 0, observed: 6 }]);
  near(row.chance, 2 / 924);
  assert.equal(row.verdict, 'twist-better');
  assert.ok(!result.cautions.some((caution) => caution.id === 'no-comparison'));
  assert.match(comparisonSentence(row), /6 of 6 improved with the new version and 0 of 6 with the parent/);

  const small = resultOf(plan, tableOf([...repeat(6, { ...LEARNED_DOUBLING, arm: 'twist' }), ...repeat(3, { ...stayed, arm: 'parent' })]));
  const shown = publicResult(small);
  assert.equal(shown.comparison, null);
  assert.match(shown.comparison_note, /fewer than 5 learners finished on one side/);
  assert.equal(code(shown, 'doubles-a-fraction').improved, 6, 'the rest of the result is still shown');

  const level = resultOf(plan, tableOf([...repeat(6, { ...LEARNED_DOUBLING, arm: 'twist' }), ...repeat(6, { ...LEARNED_DOUBLING, arm: 'parent' })]));
  assert.equal(level.comparison.codes[0].verdict, 'cannot-tell');
});

test('the later test shows what stuck', async () => {
  const plan = await frozenPlan((input) => (input.claim.primary_codes = ['doubles-a-fraction']));
  const kept = { ...LEARNED_DOUBLING, t3: { 'doubles-a-fraction': [4, 4] } };
  const lost = { ...LEARNED_DOUBLING, t3: { 'doubles-a-fraction': [0, 4] } };
  const retest = retestOf(plan, tableOf([...repeat(6, kept), ...repeat(2, lost), ...repeat(2, LEARNED_DOUBLING)]), { trialId: 'TRIAL00000', closedOn: '2027-01-08' });
  assert.deepEqual(retest.people, { took_test_1: 10, took_test_3: 8 });
  const doubling = retest.codes.find((entry) => entry.code === 'doubles-a-fraction');
  assert.deepEqual([doubling.improved, doubling.same, doubling.worse], [6, 2, 0]);
  assert.deepEqual(doubling.kept, { better_at_test_2: 8, still_better: 6 });
  assert.equal(doubling.verdict, 'improved');
  assert.equal(retest.planned_after_days, 7);
  assert.equal(retest.same_form_as_test_1, true, 'with no form C the later test reuses the first form, and says so');
  assert.equal(publicRetest(retest), retest);
  const few = publicRetest(retestOf(plan, tableOf(repeat(3, kept))));
  assert.equal(few.codes, undefined);
  assert.match(few.note, /Fewer than 5 learners took the later test/);
});

test('time on the test and time on the app are summarised for the table only', async () => {
  const plan = await frozenPlan((input) => {
    input.dose = { description: 'Ten minutes a day for a week', min_minutes: 70, clock: 'app' };
  });
  const rows = [...repeat(4, { ...LEARNED_DOUBLING, minutes: 90, seconds: 16 }), ...repeat(4, { ...LEARNED_DOUBLING, minutes: 20, seconds: 24 })];
  const result = resultOf(plan, tableOf(rows));
  assert.deepEqual(result.use, { clock: 'app', learners_with_records: 8, median_minutes: 55, dose: { min_minutes: 70, met: 4 } });
  assert.deepEqual(result.test_time.test_1, { sittings: 8, median_seconds_per_item: 2.5 });
  assert.ok(result.cautions.some((caution) => caution.id === 'rushed' && /Test 1 and Test 2/.test(caution.text)));
  assert.equal(resultOf(plan, tableOf(repeat(8, LEARNED_DOUBLING))).use, null);
});

test('every caution points to evidence cards that exist', async () => {
  const fixed = await frozenPlan((input) => {
    input.design = { forms: 'fixed', comparison: 'none' };
  });
  const external = await frozenPlan((input) => {
    input.marking = { method: 'external' };
    delete input.tests;
  });
  const seen = new Set();
  for (const plan of [fixed, external, await frozenPlan()]) {
    for (const rows of [repeat(8, { ...LEARNED_DOUBLING, seconds: 8 }), [...repeat(6, LEARNED_DOUBLING), { t1: LEARNED_DOUBLING.t1 }]]) {
      for (const caution of resultOf(plan, tableOf(rows)).cautions) {
        seen.add(caution.id);
        assert.ok(caution.evidence.length > 0);
        for (const id of caution.evidence) assert.ok(CARDS.has(id), `no evidence card called ${id}`);
      }
    }
  }
  assert.deepEqual([...seen].sort(), ['drop-out', 'external-marking', 'fixed-forms', 'no-comparison', 'no-retest', 'one-trial', 'rushed']);
});

test('the sentences say what the counts say', async () => {
  const plan = await frozenPlan();
  const result = resultOf(plan, tableOf([...repeat(8, LEARNED_DOUBLING), ...repeat(1, { t1: LEARNED_DOUBLING.t1, t2: LEARNED_DOUBLING.t1 })]));
  const doubling = code(result, 'doubles-a-fraction');
  assert.equal(
    codeSentence(doubling, 3),
    '8 of 9 learners did better at Test 2 than at Test 1, 0 did worse and 1 stayed the same. Allowing for the 3 codes claimed, a split this uneven turns up about 1 time in 43 when teaching makes no difference.',
  );
  assert.equal(ratesSentence(doubling), 'The table got this right on 0 of 36 chances at Test 1 (0%) and 32 of 36 at Test 2 (89%).');
  assert.match(codeSentence(code(result, 'halves-a-fraction'), 3), /^No change: all 9 learners did the same at both tests\.$/);
  assert.match(ratesSentence(code(result, 'treats-bottom-like-top')), /^The table made this error on 72 of 72 chances at Test 1 \(100%\)/);
  assert.equal(codeSentence(code(result, 'changes-both-parts'), 3), 'No change: all 9 learners did the same at both tests.');
  const unsure = resultOf(plan, tableOf([...repeat(4, LEARNED_DOUBLING), ...repeat(3, { t1: LEARNED_DOUBLING.t2, t2: LEARNED_DOUBLING.t1 })]));
  assert.match(codeSentence(code(unsure, 'doubles-a-fraction'), 3), /4 of 7 learners did better at Test 2 than at Test 1, 3 did worse and 0 stayed the same\. Allowing for the 3 codes claimed, a split this uneven turns up more often than not when teaching makes no difference\. That is too often to call\.$/);
});
