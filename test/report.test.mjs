import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkPlan, freeze } from '../src/protocol/plan.mjs';
import { CITED, MAX_SUGGESTIONS, REPORT, reportOf } from '../src/protocol/report.mjs';
import { analyse, publicResult, resultOf, retestOf } from '../src/protocol/result.mjs';
import { CARDS } from '../src/worker/knowledge.mjs';
import { debriefPlan, examplePlan, repeat, tableOf } from '../tools/world.mjs';

async function frozenPlan(change = () => {}) {
  const input = examplePlan();
  change(input);
  const { errors, plan, tests } = checkPlan(input);
  assert.deepEqual(errors, []);
  return (await freeze(plan, tests, '2026-12-23')).plan;
}

const ids = (report) => report.suggestions.map((suggestion) => suggestion.id);
const suggestion = (report, id) => report.suggestions.find((entry) => entry.id === id);
const onlyDoubling = (input) => (input.claim.primary_codes = ['doubles-a-fraction']);

// Wrong on doubling at Test 1 and right at Test 2. No change on halving. The error fell.
const LEARNED_DOUBLING = {
  t1: { 'doubles-a-fraction': [0, 4], 'halves-a-fraction': [2, 4], 'treats-bottom-like-top': [8, 8], 'changes-both-parts': [0, 8] },
  t2: { 'doubles-a-fraction': [4, 4], 'halves-a-fraction': [2, 4], 'treats-bottom-like-top': [2, 8], 'changes-both-parts': [0, 8] },
};
const NO_CHANGE = { t1: LEARNED_DOUBLING.t1, t2: LEARNED_DOUBLING.t1 };

test('the report says what the first test showed, what moved, and what to try next', async () => {
  const plan = await frozenPlan();
  const report = reportOf(plan, analyse(plan, tableOf(repeat(8, LEARNED_DOUBLING)), { trialId: 'TRIAL00000' }));

  assert.equal(report.protocol, REPORT);
  assert.equal(report.trial_id, 'TRIAL00000');
  assert.equal(report.headline, 'The claim held in part: some claimed codes improved, and for the others the result cannot tell.');
  assert.deepEqual(report.first_test.map((entry) => entry.code), ['doubles-a-fraction', 'treats-bottom-like-top', 'halves-a-fraction', 'changes-both-parts'], 'most room to improve first');
  assert.deepEqual(report.first_test[0], { code: 'doubles-a-fraction', label: 'Doubles a fraction correctly', kind: 'success', primary: true, chances: 32, count: 0 });

  const halving = report.changes.find((entry) => entry.code === 'halves-a-fraction');
  assert.equal(halving.verdict, 'cannot-tell');
  assert.equal(halving.taught_with, 'worked-example');
  assert.equal(report.changes.find((entry) => entry.code === 'changes-both-parts').verdict, null, 'a code nobody claimed gets no verdict');

  assert.deepEqual(ids(report), ['taught-not-moved', 'no-comparison']);
  const first = report.suggestions[0];
  assert.equal(first.rank, 1);
  assert.equal(first.title, 'Teach "Halves a fraction correctly" a different way');
  assert.equal(first.why, '0 of 8 learners improved on it, 0 got worse and 8 stayed the same, which the result cannot tell from chance. The lesson taught it with the move "worked-example".');
  assert.match(first.try, /add practice at recalling the steps from memory/);
  assert.deepEqual(first.evidence, ['retrieval-practice-beats-restudy', 'explained-feedback-beats-right-or-wrong']);
  assert.equal(report.suggestions[1].title, 'Run this version against its parent');
  assert.equal(report.reminder, 'Pick one. Change one thing per trial, so that the next result can tell you whether it helped.');
});

test('the advice depends on how the code was taught', async () => {
  for (const [move, expected] of [['retrieval-practice', /Mix the practice with the thing it gets confused with/], ['a-game-i-made-up', /two fully worked examples/]]) {
    const plan = await frozenPlan((input) => (input.teaching[0].move = move));
    const report = reportOf(plan, analyse(plan, tableOf(repeat(8, LEARNED_DOUBLING))));
    assert.match(suggestion(report, 'taught-not-moved').try, expected);
  }
  const untaught = await frozenPlan((input) => delete input.teaching);
  const report = reportOf(untaught, analyse(untaught, tableOf(repeat(8, LEARNED_DOUBLING))));
  assert.doesNotMatch(suggestion(report, 'taught-not-moved').why, /The lesson taught it/);
  assert.match(suggestion(report, 'taught-not-moved').try, /two fully worked examples/);
});

test('with too few finishers the only advice about the lesson is to run it again', async () => {
  const plan = await frozenPlan();
  const report = reportOf(plan, analyse(plan, tableOf(repeat(5, LEARNED_DOUBLING))));
  assert.equal(report.headline, 'Too few learners finished to tell anything: 5.');
  assert.deepEqual(ids(report), ['too-few', 'no-comparison']);
  assert.match(report.suggestions[0].why, /^5 learners finished both tests\. With fewer than 6, no pattern can be told from chance/);
  const one = reportOf(plan, analyse(plan, tableOf(repeat(1, LEARNED_DOUBLING))));
  assert.match(one.suggestions[0].why, /^1 learner finished both tests\./);
  assert.equal(one.use, null);
});

test('a code that got worse comes first, and at most three suggestions are given', async () => {
  const plan = await frozenPlan((input) => {
    onlyDoubling(input);
    input.design = { forms: 'fixed', comparison: 'none' };
    delete input.lesson.parent;
    delete input.lesson.twist;
  });
  const rows = repeat(8, { t1: { 'doubles-a-fraction': [4, 4] }, t2: { 'doubles-a-fraction': [1, 4] }, seconds: 16 });
  const report = reportOf(plan, analyse(plan, tableOf([...rows, ...repeat(3, { t1: { 'doubles-a-fraction': [4, 4] } })])));
  assert.equal(report.headline, 'At least one claimed code got worse.');
  assert.equal(report.suggestions.length, MAX_SUGGESTIONS);
  assert.deepEqual(ids(report), ['got-worse', 'drop-out', 'rushed'], 'ranked by what matters most, and the rest are left out');
  assert.deepEqual(report.suggestions.map((entry) => entry.rank), [1, 2, 3]);
  assert.match(suggestion(report, 'got-worse').why, /more learners did worse than did better on "Doubles a fraction correctly"\./);
  assert.match(suggestion(report, 'drop-out').why, /^3 of 11 learners took Test 1 and not Test 2\./);
  assert.ok(report.cautions.some((caution) => caution.id === 'fixed-forms'), 'what was left out of the suggestions is still among the cautions');
});

test('a trial with no later test, no comparison and fixed forms is told so, in that order', async () => {
  const plan = await frozenPlan((input) => {
    onlyDoubling(input);
    input.design = { forms: 'fixed', comparison: 'none' };
    delete input.lesson.parent;
    delete input.lesson.twist;
  });
  const report = reportOf(plan, analyse(plan, tableOf(repeat(8, LEARNED_DOUBLING))));
  assert.equal(report.headline, 'The claim held: every claimed code improved.');
  assert.deepEqual(ids(report), ['no-retest', 'no-comparison', 'fixed-forms']);
  assert.equal(suggestion(report, 'no-comparison').title, 'Next time, run old and new side by side');
});

test('a claim that held is offered for someone else to repeat', async () => {
  const plan = await frozenPlan((input) => {
    onlyDoubling(input);
    input.design.comparison = 'parent';
  });
  const rows = [...repeat(6, { ...LEARNED_DOUBLING, arm: 'twist' }), ...repeat(6, { ...NO_CHANGE, arm: 'parent' })];
  const report = reportOf(plan, analyse(plan, tableOf(rows)));
  assert.deepEqual(ids(report), ['repeat-it']);
  assert.equal(report.reminder, 'Change one thing per trial, so that the next result can tell you whether it helped.');
});

test('learning that faded by the later test brings advice to space the practice', async () => {
  const plan = await frozenPlan(onlyDoubling);
  const kept = { ...LEARNED_DOUBLING, t3: { 'doubles-a-fraction': [4, 4] } };
  const lost = { ...LEARNED_DOUBLING, t3: { 'doubles-a-fraction': [0, 4] } };
  const records = tableOf([...repeat(2, kept), ...repeat(6, lost)]);
  const report = reportOf(plan, analyse(plan, records), { retest: retestOf(plan, records) });
  assert.deepEqual(ids(report), ['did-not-stick', 'no-comparison', 'repeat-it']);
  assert.equal(suggestion(report, 'did-not-stick').why, 'On "Doubles a fraction correctly", 8 learners were better at Test 2, and 2 of them were still better at the later test.');

  const held = tableOf(repeat(8, kept));
  assert.ok(!ids(reportOf(plan, analyse(plan, held), { retest: retestOf(plan, held) })).includes('did-not-stick'));
  const few = tableOf([...repeat(1, kept), ...repeat(3, lost), ...repeat(4, LEARNED_DOUBLING)]);
  assert.ok(!ids(reportOf(plan, analyse(plan, few), { retest: retestOf(plan, few) })).includes('did-not-stick'), 'too few came back to say');
});

test('a code the table already knew is named as having no room to improve', async () => {
  const plan = await frozenPlan(onlyDoubling);
  const report = reportOf(plan, analyse(plan, tableOf(repeat(8, { t1: { 'doubles-a-fraction': [4, 4] }, t2: { 'doubles-a-fraction': [4, 4] } }))));
  assert.deepEqual(ids(report), ['no-room', 'no-comparison']);
  assert.match(suggestion(report, 'no-room').why, /already right on "Doubles a fraction correctly" about nine times in ten/);
});

test('one mistake swapped for another is pointed out', async () => {
  const plan = await frozenPlan((input) => (input.claim.primary_codes = ['treats-bottom-like-top']));
  const rows = repeat(8, { t1: { 'treats-bottom-like-top': [6, 8], 'changes-both-parts': [0, 8] }, t2: { 'treats-bottom-like-top': [1, 8], 'changes-both-parts': [4, 8] } });
  const report = reportOf(plan, analyse(plan, tableOf(rows)));
  assert.deepEqual(ids(report), ['got-worse', 'swapped-errors', 'no-comparison']);
  assert.equal(
    suggestion(report, 'swapped-errors').why,
    'Fewer learners made the error "Treats the bottom number like the top number", and more made the error "Changes the top and the bottom together". Learners may have swapped one mistake for the other.',
  );
});

test('time on the app is set against who improved, in four boxes', async () => {
  const plan = await frozenPlan((input) => {
    input.dose = { description: 'Ten minutes a day for a week', min_minutes: 70, clock: 'app' };
  });
  const rows = [
    ...repeat(4, { ...LEARNED_DOUBLING, minutes: 90 }),
    ...repeat(2, { ...NO_CHANGE, minutes: 90 }),
    ...repeat(1, { ...LEARNED_DOUBLING, minutes: 20 }),
    ...repeat(1, NO_CHANGE),
  ];
  const report = reportOf(plan, analyse(plan, tableOf(rows)));
  assert.deepEqual(report.use.boxes, { used_improved: 4, used_not_improved: 2, not_used_improved: 1, not_used_not_improved: 1 });
  assert.equal(report.use.meaning.used_not_improved, 'Used it as intended and did not improve. The teaching is not working. A usage dashboard alone shows this as success.');
  assert.deepEqual(report.use.dose, plan.dose);

  assert.equal(reportOf(plan, analyse(plan, tableOf(repeat(8, LEARNED_DOUBLING)))).use, null, 'no time on record, so no boxes');
  assert.equal(reportOf(plan, analyse(plan, tableOf(repeat(4, { ...LEARNED_DOUBLING, minutes: 90 })))).use, null, 'too few finishers for boxes');
  const noDose = await frozenPlan();
  assert.equal(reportOf(noDose, analyse(noDose, tableOf(repeat(8, { ...LEARNED_DOUBLING, minutes: 90 })))).use, null, 'the plan named no dose');
});

test('other trials of the same lesson are counted beside this one', async () => {
  const plan = await frozenPlan(onlyDoubling);
  const here = analyse(plan, tableOf(repeat(8, LEARNED_DOUBLING)), { trialId: 'TRIALHERE0' });
  const elsewhere = publicResult(resultOf(plan, tableOf([...repeat(5, LEARNED_DOUBLING), ...repeat(4, NO_CHANGE)]), { trialId: 'TRIALOTHER' }));
  const tooSmall = publicResult(resultOf(plan, tableOf(repeat(3, LEARNED_DOUBLING)), { trialId: 'TRIALSMALL' }));
  const itself = publicResult(here.result);

  const report = reportOf(plan, here, { others: [elsewhere, tooSmall, itself] });
  assert.equal(report.comparison.trials, 1, 'a trial too small to show, and this trial itself, are left out');
  assert.deepEqual(report.comparison.codes, [
    { code: 'doubles-a-fraction', label: 'Doubles a fraction correctly', here: { improved: 8, same: 0, worse: 0 }, elsewhere: { improved: 5, same: 4, worse: 0 } },
  ]);
  assert.match(report.comparison.note, /A plain count/);
  assert.equal(reportOf(plan, here).comparison, null);
  assert.equal(reportOf(plan, here, { others: [tooSmall] }).comparison, null);
});

test('the report is about the lesson and never about a learner', async () => {
  const plan = await frozenPlan((input) => {
    input.dose = { description: 'Ten minutes a day for a week', min_minutes: 70, clock: 'app' };
  });
  const records = tableOf([...repeat(8, { ...LEARNED_DOUBLING, minutes: 90, t3: { 'doubles-a-fraction': [0, 4] } }), ...repeat(3, { t1: LEARNED_DOUBLING.t1 })]);
  const report = reportOf(plan, analyse(plan, records), { retest: retestOf(plan, records) });
  const text = JSON.stringify(report);
  for (const learner of records.learners) assert.ok(!text.includes(learner.code));
});

test('every evidence card a suggestion can cite exists', async () => {
  assert.ok(CITED.length >= 15);
  for (const id of CITED) assert.ok(CARDS.has(id), `no evidence card called ${id}`);

  const seen = new Set();
  const plans = [
    await frozenPlan(),
    await frozenPlan((input) => {
      onlyDoubling(input);
      input.design = { forms: 'fixed', comparison: 'none' };
    }),
    await frozenPlan((input) => (input.teaching[0].move = 'retrieval-practice')),
  ];
  const tables = [repeat(8, LEARNED_DOUBLING), repeat(3, LEARNED_DOUBLING), repeat(8, { t1: LEARNED_DOUBLING.t2, t2: LEARNED_DOUBLING.t1, seconds: 8 })];
  for (const plan of plans) {
    for (const rows of tables) {
      for (const entry of reportOf(plan, analyse(plan, tableOf(rows))).suggestions) {
        seen.add(entry.id);
        for (const id of entry.evidence) assert.ok(CITED.includes(id), `${entry.id} cites ${id}, which is not in the list of cited cards`);
      }
    }
  }
  assert.ok(seen.size >= 5, `only ${[...seen].join(', ')} were exercised`);
});

test('a trial started from another is set beside it, and the report says how far the two can be compared', async () => {
  const plan = await frozenPlan(onlyDoubling);
  const here = analyse(plan, tableOf(repeat(8, LEARNED_DOUBLING)), { trialId: 'TRIALHERE0' });
  const there = publicResult(resultOf(plan, tableOf([...repeat(5, LEARNED_DOUBLING), ...repeat(4, NO_CHANGE)]), { trialId: 'TRIALFIRST' }));
  const tooSmall = publicResult(resultOf(plan, tableOf(repeat(3, LEARNED_DOUBLING)), { trialId: 'TRIALFIRST' }));
  const from = (result, measure) => ({ trial_id: 'TRIALFIRST', result, ...(measure ? { measure } : {}) });
  const LAST = 'Two tables differ in more than the lesson, so read a difference as a pointer and not as a finding.';

  assert.equal(reportOf(plan, here).started_from, null, 'a lesson that was not started from another has nothing beside it');

  const report = reportOf(plan, here, { startedFrom: from(there, 'different'), others: [there] });
  assert.deepEqual(report.started_from, {
    trial_id: 'TRIALFIRST',
    codes: [{ code: 'doubles-a-fraction', label: 'Doubles a fraction correctly', here: { improved: 8, same: 0, worse: 0 }, there: { improved: 5, same: 4, worse: 0 } }],
    note: `The same codes, counted in two trials. The two trials used different test questions, so compare the counts only roughly. ${LAST}`,
  });
  assert.equal(report.comparison, null, 'the one other trial has a table of its own, so it is not shown twice');

  // With a second other trial, the count across trials is shown as well.
  const third = publicResult(resultOf(plan, tableOf(repeat(6, NO_CHANGE)), { trialId: 'TRIALTHIRD' }));
  const wider = reportOf(plan, here, { startedFrom: from(there, 'same'), others: [there, third] });
  assert.equal(wider.comparison.trials, 2);
  assert.deepEqual(wider.comparison.codes[0].elsewhere, { improved: 5, same: 10, worse: 0 });
  assert.equal(wider.started_from.note, `The same codes, counted in two trials. The same test questions were used in both. ${LAST}`);
  // The trial it was started from is not among the others, so the count across trials stands.
  assert.equal(reportOf(plan, here, { startedFrom: from(there, 'same'), others: [third] }).comparison.trials, 1);

  // Whether the questions were the same is said only when it is known.
  for (const measure of ['unknown', undefined, 'something else']) {
    assert.equal(reportOf(plan, here, { startedFrom: from(there, measure) }).started_from.note, `The same codes, counted in two trials. Whether the two trials asked the same questions is not known here, so compare the counts only roughly. ${LAST}`);
  }

  // Nothing to show yet: the trial is still running, or too few finished it.
  for (const result of [null, tooSmall]) {
    const waiting = reportOf(plan, here, { startedFrom: from(result, 'same'), others: result ? [result] : [] });
    assert.deepEqual(waiting.started_from, {
      trial_id: 'TRIALFIRST',
      codes: null,
      note: 'The trial this lesson was started from has no published result with enough finishers to show, so there is nothing to set beside yours yet.',
    });
    assert.equal(waiting.comparison, null);
  }

  // A code that the earlier trial did not count is shown as not counted there.
  const without = { ...there, codes: there.codes.filter((code) => code.code !== 'doubles-a-fraction') };
  assert.deepEqual(reportOf(plan, here, { startedFrom: from(without, 'different') }).started_from.codes, [
    { code: 'doubles-a-fraction', label: 'Doubles a fraction correctly', here: { improved: 8, same: 0, worse: 0 }, there: null },
  ]);
  // Only the codes in the claim are set side by side.
  const whole = await frozenPlan();
  const three = reportOf(whole, analyse(whole, tableOf(repeat(8, LEARNED_DOUBLING))), { startedFrom: from(there, 'different') });
  assert.deepEqual(three.started_from.codes.map((row) => row.code), ['doubles-a-fraction', 'halves-a-fraction', 'treats-bottom-like-top']);
});

test('a lesson with a debrief that was started from another is never described as tested', async () => {
  const { errors, plan: checked } = checkPlan(debriefPlan());
  assert.deepEqual(errors, []);
  const plan = (await freeze(checked, null, '2026-12-23')).plan;
  const row = {
    t1: { 'makes-a-slip-knot': [1, 1], 'keeps-stitches-loose': [0, 2], 'tells-working-yarn-from-tail': [1, 1], 'picks-up-a-dropped-stitch': [0, 2], 'pulls-every-stitch-tight': [2, 2] },
    t2: { 'makes-a-slip-knot': [1, 1], 'keeps-stitches-loose': [2, 2], 'tells-working-yarn-from-tail': [1, 1], 'picks-up-a-dropped-stitch': [1, 2], 'pulls-every-stitch-tight': [0, 2] },
  };
  const here = analyse(plan, tableOf(repeat(8, row)), { trialId: 'TRIALHERE0' });
  const there = publicResult(resultOf(plan, tableOf(repeat(6, row)), { trialId: 'TRIALFIRST' }));
  const noteFor = (measure) => reportOf(plan, here, { startedFrom: { trial_id: 'TRIALFIRST', result: there, measure } }).started_from.note;
  assert.match(noteFor('same'), /^The same codes, counted in two trials\. The same prompts were asked in both\. Two tables differ/);
  assert.match(noteFor('different'), /The two trials did not ask the same prompts, so compare the counts only roughly\./);
  for (const measure of ['same', 'different', 'unknown']) assert.doesNotMatch(noteFor(measure), /\btest/);
  const beside = reportOf(plan, here, { startedFrom: { trial_id: 'TRIALFIRST', result: there, measure: 'same' } }).started_from;
  assert.deepEqual(beside.codes.map((entry) => [entry.code, entry.here.improved, entry.there.improved]), [['keeps-stitches-loose', 8, 6], ['pulls-every-stitch-tight', 8, 6]]);
});

test('a claim that held points to the button that lets another table start from the lesson, when there is one', async () => {
  const plan = await frozenPlan((input) => {
    onlyDoubling(input);
    input.design.comparison = 'parent';
  });
  const analysis = analyse(plan, tableOf([...repeat(6, { ...LEARNED_DOUBLING, arm: 'twist' }), ...repeat(6, { ...NO_CHANGE, arm: 'parent' })]));
  const said = (options) => suggestion(reportOf(plan, analysis, options), 'repeat-it').try;
  assert.equal(said(), 'Publish the lesson so that another table can run it as it is. A result becomes dependable when someone unconnected gets the same thing.');
  assert.equal(
    said({ startable: true }),
    'Publish the lesson so that another table can run it as it is. The page of this trial has a button, "Start from this lesson", which sets the same lesson up for another table. A result becomes dependable when someone unconnected gets the same thing.',
  );
});
