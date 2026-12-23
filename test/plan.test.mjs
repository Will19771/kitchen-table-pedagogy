import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashOf } from '../src/protocol/canonical.mjs';
import { checkPlan, freeze, kindsOf, mark, summarise } from '../src/protocol/plan.mjs';
import { examplePlan } from '../tools/world.mjs';

const problems = (change) => {
  const plan = examplePlan();
  change(plan);
  return checkPlan(plan).errors;
};
const refuses = (change, pattern) => assert.match(problems(change).join('\n'), pattern);

test('the example plan is accepted with nothing to warn about', () => {
  const { errors, warnings, plan, tests } = checkPlan(examplePlan());
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);
  assert.equal(plan.tests, undefined, 'the questions are kept apart from the plan');
  assert.equal(tests.A.items.length, 8);
});

test('a plan may hold only the parts the protocol names', () => {
  refuses((plan) => (plan.learner_names = ['Sam']), /does not know: "learner_names"/);
  refuses((plan) => (plan.table.school = 'Hill Road'), /"table" has a part the protocol does not know: "school"/);
  refuses((plan) => (plan.tests.A.items[0].answer_sheet = 'x'), /does not know: "answer_sheet"/);
  refuses((plan) => (plan.taxonomy.codes[0].examples = []), /does not know: "examples"/);
});

test('the basics are checked', () => {
  assert.deepEqual(checkPlan('nope').errors, ['The plan must be a JSON object.']);
  refuses((plan) => (plan.protocol = 'something-else'), /"protocol" must be/);
  refuses((plan) => (plan.title = ''), /"title"/);
  refuses((plan) => delete plan.claim, /"claim" is missing/);
  refuses((plan) => (plan.table.age_band = '12'), /age_band/);
  refuses((plan) => (plan.table.planned_size = 0), /planned_size/);
  refuses((plan) => (plan.table.language_of_teaching = 'English please'), /language tag/);
  refuses((plan) => (plan.lesson.url = 'http://insecure.example'), /https/);
  refuses((plan) => (plan.marking.method = 'by-eye'), /"marking.method"/);
});

test('a version made from another must say what changed', () => {
  refuses((plan) => delete plan.lesson.twist, /needs "lesson.twist"/);
  refuses((plan) => {
    delete plan.lesson.parent;
    plan.design.comparison = 'parent';
  }, /comparison with the parent needs "lesson.parent"/);
});

test('codes need an id, a label and a direction, and cannot repeat', () => {
  refuses((plan) => (plan.taxonomy.codes[0].kind = 'neutral'), /"kind" must be/);
  refuses((plan) => (plan.taxonomy.codes[1].id = plan.taxonomy.codes[0].id), /listed twice/);
  refuses((plan) => (plan.taxonomy.codes = []), /1 to 60 codes/);
});

test('a claim names one to five codes that exist', () => {
  refuses((plan) => (plan.claim.primary_codes = []), /primary_codes/);
  refuses((plan) => (plan.claim.primary_codes = ['not-a-code']), /primary_codes/);
  refuses((plan) => (plan.claim.primary_codes = ['doubles-a-fraction', 'doubles-a-fraction']), /primary_codes/);
});

test('a claimed code needs the same number of chances on every form, and at least two', () => {
  refuses((plan) => plan.tests.B.items.pop(), /For "halves-a-fraction", form A gives 4, form B gives 3 chances/);
  refuses((plan) => {
    for (const form of ['A', 'B']) plan.tests[form].items = plan.tests[form].items.filter((item) => !item.codes.includes('halves-a-fraction')).concat(plan.tests[form].items.filter((item) => item.codes.includes('halves-a-fraction')).slice(0, 1));
  }, /at least 2/);
});

test('uneven chances for a code nobody claimed are a warning, not a refusal', () => {
  const plan = examplePlan();
  plan.claim.primary_codes = ['doubles-a-fraction'];
  plan.tests.B.items = plan.tests.B.items.filter((item) => item.id !== 'b2');
  const { errors, warnings } = checkPlan(plan);
  assert.deepEqual(errors, []);
  assert.equal(warnings.length, 3);
  assert.match(warnings[0], /read its result with care/);
});

test('questions are checked one by one', () => {
  refuses((plan) => (plan.tests.A.items[0].key = 9), /"key" must be the position/);
  refuses((plan) => (plan.tests.A.items[0].options[1] = plan.tests.A.items[0].options[0]), /two options are the same/);
  refuses((plan) => (plan.tests.A.items[1].id = 'a1'), /different from the other items/);
  refuses((plan) => (plan.tests.A.items[0].codes = ['nope']), /"codes" must name/);
  refuses((plan) => (plan.tests.A.items[0].wrong_codes = ['changes-both-parts', 'changes-both-parts', null, null]), /"wrong_codes"/);
  refuses((plan) => (plan.tests.A.items[0].wrong_codes = [null, null, 'doubles-a-fraction', null]), /"wrong_codes"/);
  refuses((plan) => delete plan.tests.B, /both form A and form B/);
});

test('with outside marking the questions stay outside', () => {
  refuses((plan) => (plan.marking.method = 'external'), /"tests" must be left out/);
  const plan = examplePlan();
  plan.marking = { method: 'external', second_marker_share: 0.2 };
  delete plan.tests;
  const checked = checkPlan(plan);
  assert.deepEqual(checked.errors, []);
  assert.equal(checked.tests, null);
  refuses((again) => (again.marking.second_marker_share = 0.2), /only applies to external marking/);
});

test('freezing gives a fingerprint that changes if anything does', async () => {
  const { plan, tests } = checkPlan(examplePlan());
  const first = await freeze(plan, tests, '2026-12-23');
  const again = await freeze(plan, tests, '2026-12-23');
  assert.equal(first.registration_hash, again.registration_hash);
  assert.match(first.registration_hash, /^[0-9a-f]{64}$/);
  assert.equal(first.registration_hash, await hashOf({ plan: first.plan, registered_on: '2026-12-23' }), 'anyone can work the fingerprint out again');
  assert.notEqual((await freeze(plan, tests, '2026-12-24')).registration_hash, first.registration_hash, 'the day is part of it');
  assert.notEqual((await freeze({ ...plan, title: 'Another title' }, tests, '2026-12-23')).registration_hash, first.registration_hash);
  const changed = structuredClone(tests);
  changed.A.items[0].key = 0;
  assert.notEqual((await freeze(plan, changed, '2026-12-23')).registration_hash, first.registration_hash, 'changing the answer key changes it');
  assert.equal(first.plan.tests_hash, await hashOf(tests));
  assert.deepEqual(first.plan.tests_summary, summarise(tests));
  assert.ok(!JSON.stringify(first.plan).includes('How much oil'), 'the frozen plan holds no question');
});

test('marking turns answers into codes and counts', () => {
  const { plan, tests } = checkPlan(examplePlan());
  const kinds = kindsOf(plan);
  const count = (marked, code) => marked.observations.find((row) => row.code === code);
  const form = tests.A;

  const allRight = mark(form, Object.fromEntries(form.items.map((item) => [item.id, item.key])), kinds);
  assert.equal(allRight.right, 8);
  assert.deepEqual(count(allRight, 'doubles-a-fraction'), { code: 'doubles-a-fraction', opportunities: 4, count: 4 });
  assert.deepEqual(count(allRight, 'treats-bottom-like-top'), { code: 'treats-bottom-like-top', opportunities: 8, count: 0 });

  const oneMistake = mark(form, Object.fromEntries(form.items.map((item) => [item.id, item.wrong_codes.indexOf('treats-bottom-like-top')])), kinds);
  assert.equal(oneMistake.right, 0);
  assert.equal(count(oneMistake, 'doubles-a-fraction').count, 0);
  assert.equal(count(oneMistake, 'treats-bottom-like-top').count, 8);
  assert.equal(count(oneMistake, 'changes-both-parts').count, 0, 'a wrong answer shows only the mistake it is tagged with');

  const blank = mark(form, {}, kinds);
  assert.equal(blank.right, 0);
  assert.equal(count(blank, 'halves-a-fraction').count, 0);
  assert.equal(count(blank, 'treats-bottom-like-top').count, 0, 'a question left blank shows no particular mistake');
  assert.deepEqual(Object.keys(blank).sort(), ['items', 'observations', 'right'], 'the answers are not handed back');
});

test('an error code with no tagged answers counts every wrong answer', () => {
  const plan = examplePlan();
  for (const form of ['A', 'B']) for (const item of plan.tests[form].items) delete item.wrong_codes;
  const checked = checkPlan(plan);
  const marked = mark(checked.tests.A, { a1: 0, a2: 0 }, kindsOf(checked.plan));
  assert.equal(marked.observations.find((row) => row.code === 'changes-both-parts').count, 7);
});
