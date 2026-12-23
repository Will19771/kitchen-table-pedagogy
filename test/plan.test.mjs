import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashOf } from '../src/protocol/canonical.mjs';
import { COPYING_LICENCES, FEWEST_TASTER, MAX_TASTER, checkPlan, freeze, isRerun, kindsOf, madeFromProblems, mark, sameMeasure, summarise } from '../src/protocol/plan.mjs';
import { debriefPlan, examplePlan } from '../tools/world.mjs';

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

// --- A plan that names the trial its lesson was started from ---------------------------------

const SOURCE_ID = 'ABCDEFGH12';
const accepted = (input) => {
  const { errors, plan } = checkPlan(input);
  assert.deepEqual(errors, []);
  return plan;
};
// The made-up recipe lesson is version 2. Run again as it was, it stays version 2.
const runAgain = (change = () => {}) => {
  const plan = examplePlan();
  delete plan.lesson.parent;
  delete plan.lesson.twist;
  plan.lesson.made_from = SOURCE_ID;
  change(plan);
  return plan;
};
// With one thing changed, it becomes version 3 and names version 2 as its parent.
const oneChange = (change = () => {}) => {
  const plan = examplePlan();
  plan.lesson.version = '3';
  plan.lesson.parent = '2';
  plan.lesson.twist = 'I changed the order of the two steps because I expect the explanation to land better after the worked example.';
  plan.lesson.made_from = SOURCE_ID;
  change(plan);
  return plan;
};

test('a plan may name the trial its lesson was started from', () => {
  assert.equal(accepted(runAgain()).lesson.made_from, SOURCE_ID);
  assert.equal(accepted(oneChange()).lesson.made_from, SOURCE_ID);
  assert.equal(accepted(runAgain((plan) => (plan.lesson.made_from = 'abcd-efgh-12'))).lesson.made_from, SOURCE_ID, 'the id is kept the way trial ids are written');
  assert.equal(accepted(examplePlan()).lesson.made_from, undefined, 'a plan that names no trial gets no such part');

  for (const bad of ['', 'ABC', 'ABCDEFGH123', 'ABCDEFGH1!', 12, null, ['ABCDEFGH12'], 'A'.repeat(41)]) {
    assert.match(checkPlan(runAgain((plan) => (plan.lesson.made_from = bad))).errors.join('\n'), /"lesson.made_from" must be the id of the listed trial/, `refused: ${JSON.stringify(bad)}`);
  }
  // A lesson run again as it was has changed nothing, so it cannot say what it changed.
  assert.match(checkPlan(runAgain((plan) => (plan.lesson.twist = 'I changed the cups to spoons because I expect it to be clearer.'))).errors.join('\n'), /run again as it was, so "lesson.twist" must be left out/);
  assert.equal(isRerun(accepted(runAgain())), true);
  assert.equal(isRerun(accepted(oneChange())), false);
  assert.equal(isRerun(accepted(examplePlan())), false);
});

test('a plan started from a trial has to be the same lesson, run again or with one change', () => {
  const source = accepted(examplePlan());
  assert.deepEqual(madeFromProblems(accepted(runAgain()), source), []);
  assert.deepEqual(madeFromProblems(accepted(oneChange()), source), []);

  const told = (input, against = source) => madeFromProblems(accepted(input), against).join('\n');
  assert.match(told(runAgain(), null), /must name a trial that is listed in public/);
  assert.match(told(runAgain((plan) => (plan.lesson.id = 'another-lesson'))), /"lesson.id" must be "halving-and-doubling-a-recipe"/);
  assert.match(told(runAgain((plan) => (plan.lesson.version = '5'))), /run again as it was keeps its version, so "lesson.version" must be "2"/);
  assert.match(told(oneChange((plan) => (plan.lesson.parent = '1'))), /"lesson.parent" must be "2"/);
  assert.match(told(oneChange((plan) => (plan.lesson.version = '2'))), /A changed version needs a "lesson.version" of its own/);

  // The author of the lesson has to have said that it may be copied.
  const unshared = accepted({ ...examplePlan(), lesson: { id: 'halving-and-doubling-a-recipe', version: '2', parent: '1', twist: examplePlan().lesson.twist } });
  assert.match(told(runAgain(), unshared), /has not said that the lesson may be copied/);
  assert.deepEqual(COPYING_LICENCES, ['CC-BY-4.0']);
});

test('a list of codes with the same id and version has to be the same list', () => {
  const source = accepted(examplePlan());
  const told = (input) => madeFromProblems(accepted(input), source).join('\n');
  const same = /it must list the same codes, with the same labels, kinds and descriptions/;

  assert.match(told(runAgain((plan) => (plan.taxonomy.codes[0].label = 'Doubles any fraction'))), same);
  assert.match(told(runAgain((plan) => (plan.taxonomy.codes[2].description = 'Another meaning altogether.'))), same);
  assert.match(told(runAgain((plan) => plan.taxonomy.codes.push({ id: 'a-new-code', label: 'A code the first lesson never had', kind: 'success' }))), same);
  // The order of the list does not matter, and a list with a version of its own may differ.
  assert.equal(told(runAgain((plan) => plan.taxonomy.codes.reverse())), '');
  assert.equal(
    told(
      runAgain((plan) => {
        plan.taxonomy.version = '2';
        plan.taxonomy.codes.push({ id: 'a-new-code', label: 'A code the first lesson never had', kind: 'success' });
      }),
    ),
    '',
  );
});

test('a lesson that was itself run again cannot be started from: the plan names the first trial', () => {
  const again = accepted(runAgain((plan) => (plan.lesson.made_from = 'FIRSTTRIAL')));
  assert.deepEqual(madeFromProblems(accepted(runAgain()), again), [
    'The trial named in "lesson.made_from" was itself a lesson run again as it was. Name the trial it was started from instead: "F1RSTTR1A1".',
  ]);
  // A changed version is a lesson in its own right, so it can be started from.
  const version3 = accepted(oneChange());
  const next = accepted(
    oneChange((plan) => {
      plan.lesson.version = '4';
      plan.lesson.parent = '3';
    }),
  );
  assert.deepEqual(madeFromProblems(next, version3), []);
});

test('two plans are said to measure the same way only when their questions or their prompts are the same', async () => {
  const frozen = async (input) => {
    const { errors, plan, tests } = checkPlan(input);
    assert.deepEqual(errors, []);
    return (await freeze(plan, tests, '2026-12-23')).plan;
  };
  const changed = async (base, change) => {
    const input = base();
    change(input);
    return frozen(input);
  };
  const outside = (input) => {
    input.marking = { method: 'external', second_marker_share: 0.2 };
    delete input.tests;
  };

  const recipe = await frozen(examplePlan());
  assert.equal(sameMeasure(recipe, await frozen(examplePlan())), 'same');
  assert.equal(sameMeasure(recipe, await changed(examplePlan, (input) => (input.table.planned_size = 30))), 'same', 'another table, the same two tests');
  assert.equal(sameMeasure(recipe, await changed(examplePlan, (input) => (input.tests.B.items[0].prompt = 'A different question on the same thing: what is double 1/8 cup?'))), 'different');
  // Tests that are marked outside this site are not held here, so they cannot be compared.
  assert.equal(sameMeasure(await changed(examplePlan, outside), await changed(examplePlan, outside)), 'unknown');
  assert.equal(sameMeasure(recipe, await changed(examplePlan, outside)), 'different', 'one marked here and one marked elsewhere');

  const knitting = await frozen(debriefPlan());
  assert.equal(sameMeasure(knitting, await frozen(debriefPlan())), 'same');
  // The same prompts in another order, under other ids, are the same prompts.
  const shuffled = await changed(debriefPlan, (input) => {
    input.debrief.prompts.reverse();
    input.debrief.prompts.forEach((prompt, at) => (prompt.id = `p${at + 1}`));
  });
  assert.equal(sameMeasure(knitting, shuffled), 'same');
  assert.equal(sameMeasure(knitting, await changed(debriefPlan, (input) => (input.debrief.prompts[0].prompt = 'Tell me about your first stitch, from the very start.'))), 'different');
  assert.equal(sameMeasure(knitting, await changed(debriefPlan, (input) => input.debrief.prompts.pop())), 'different');
  assert.equal(sameMeasure(knitting, recipe), 'different');
});

test('a taster is a few public questions on the plan\'s codes, and never a sealed one', () => {
  const fine = checkPlan(examplePlan());
  assert.deepEqual(fine.errors, []);
  assert.equal(fine.plan.taster.items.length, 4);
  // It is part of the public plan, and the sealed tests are not.
  assert.equal(fine.plan.tests, undefined);

  const without = examplePlan();
  delete without.taster;
  assert.deepEqual(checkPlan(without).errors, []);
  assert.equal(checkPlan(without).plan.taster, undefined);

  const refused = (change, pattern) => {
    const plan = examplePlan();
    change(plan);
    const { errors } = checkPlan(plan);
    assert.ok(errors.some((error) => pattern.test(error)), `${pattern} not in ${JSON.stringify(errors)}`);
  };
  refused((plan) => { plan.taster.items = plan.taster.items.slice(0, FEWEST_TASTER - 1); }, /The taster must have 2 to 8 questions\./);
  refused((plan) => { plan.taster.items = Array.from({ length: MAX_TASTER + 1 }, (_, at) => ({ ...plan.taster.items[0], id: `t${at + 1}`, prompt: `${plan.taster.items[0].prompt} (${at})` })); }, /The taster must have 2 to 8 questions\./);
  refused((plan) => { plan.taster.items[0].prompt = plan.tests.A.items[0].prompt.toUpperCase(); }, /1 taster question is also in a test\. A taster is public, so it must not repeat a sealed question\./);
  refused((plan) => { plan.taster.items[0].codes = ['no-such-code']; }, /The taster, item 1: "codes" must name 1 to 4 codes from the taxonomy\./);
  refused((plan) => { plan.taster = []; }, /"taster" must be an object with "items"\./);
});
