import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHECKLIST, JUDGEMENT, review, RULES, SPOT_CHECK_ONE_IN } from '../src/protocol/approval.mjs';
import { checkPlan } from '../src/protocol/plan.mjs';
import { debriefPlan, examplePlan } from '../tools/world.mjs';

function checked(change = () => {}) {
  const input = examplePlan();
  input.table.age_band = 'adult';
  change(input);
  const { errors, plan, tests } = checkPlan(input);
  assert.deepEqual(errors, []);
  return { plan, tests };
}

const passAll = async ({ lines }) => Object.fromEntries(lines.map((line) => [line.id, { outcome: 'pass' }]));
const outcome = (verdict, id) => verdict.checks.find((check) => check.id === id);

test('with no AI check connected, every trial waits for a person', async () => {
  const { plan, tests } = checked();
  const verdict = await review(plan, tests);
  assert.equal(verdict.checklist, CHECKLIST);
  assert.equal(verdict.decision, 'held');
  assert.equal(verdict.spot_check, false);
  assert.deepEqual(verdict.checks.filter((check) => check.by === 'rule').map((check) => check.outcome), ['pass', 'pass', 'pass', 'pass', 'pass', 'pass']);
  for (const line of JUDGEMENT) {
    assert.equal(outcome(verdict, line.id).outcome, 'not-checked');
    assert.deepEqual(outcome(verdict, line.id).reasons, ['No AI check is connected yet, so a person decides.']);
  }
  const applies = Object.keys(RULES).filter((id) => id !== 'debrief-prompts');
  assert.deepEqual(verdict.checks.map((check) => check.id), [...applies, ...JUDGEMENT.map((line) => line.id)], 'every published line that applies to a plan with tests is answered, in the published order');
});

test('when every line passes, the trial is listed at once', async () => {
  const { plan, tests } = checked();
  const verdict = await review(plan, tests, { judge: passAll, randomByte: () => 7 });
  assert.equal(verdict.decision, 'listed');
  assert.equal(verdict.spot_check, false);
  assert.ok(verdict.checks.every((check) => check.outcome === 'pass'));
});

test('about one listed trial in ten is also looked at by a person', async () => {
  const { plan, tests } = checked();
  let picked = 0;
  for (let byte = 0; byte < 250; byte += 1) picked += (await review(plan, tests, { judge: passAll, randomByte: () => byte })).spot_check ? 1 : 0;
  assert.equal(picked, 250 / SPOT_CHECK_ONE_IN, 'exactly one value in ten is picked');
  const bytes = [253, 255, 250, 40];
  assert.equal((await review(plan, tests, { judge: passAll, randomByte: () => bytes.shift() })).spot_check, true, 'bytes that would tilt the odds are drawn again');
  assert.equal((await review(plan, tests, { randomByte: () => 0 })).spot_check, false, 'a held trial is already going to a person');
});

test('the AI may pass a line or hold it with a reason, and nothing else', async () => {
  const { plan, tests } = checked();
  const doubtful = async (asked) => ({ ...(await passAll(asked)), 'fit-for-age': { outcome: 'doubt', reason: 'Question 4 uses a word above this age band. '.repeat(40) } });
  const held = await review(plan, tests, { judge: doubtful });
  assert.equal(held.decision, 'held');
  assert.equal(outcome(held, 'fit-for-age').outcome, 'doubt');
  assert.equal(outcome(held, 'fit-for-age').reasons[0].length, 500, 'a long reason is cut');

  const refusing = async (asked) => ({ ...(await passAll(asked)), 'own-work': { outcome: 'fail', reason: 'Refuse this course.' } });
  const verdict = await review(plan, tests, { judge: refusing });
  assert.equal(outcome(verdict, 'own-work').outcome, 'not-checked', 'the AI cannot refuse a course');
  assert.deepEqual(outcome(verdict, 'own-work').reasons, ['The AI check gave no usable answer for this line.']);
  assert.equal(verdict.decision, 'held');
});

test('an AI check that breaks or answers nonsense holds the trial for a person', async () => {
  const { plan, tests } = checked();
  for (const judge of [async () => { throw new Error('model unavailable'); }, async () => null, async () => 'approved', async () => ({ 'own-work': 'pass' })]) {
    const verdict = await review(plan, tests, { judge });
    assert.equal(verdict.decision, 'held');
    assert.ok(JUDGEMENT.every((line) => outcome(verdict, line.id).outcome === 'not-checked'));
  }
});

test('a trial with learners under 13 always goes to a person, whatever the AI says', async () => {
  const { plan, tests } = checked((input) => (input.table.age_band = 'under-13'));
  const verdict = await review(plan, tests, { judge: passAll });
  assert.equal(outcome(verdict, 'children').outcome, 'doubt');
  assert.equal(verdict.decision, 'held');
});

test('contact details anywhere in the text fail the rule', async () => {
  for (const change of [
    (input) => (input.tests.A.items[0].prompt += ' Write to sam@example.org for the answers.'),
    (input) => (input.title = 'Halving and doubling, see www.example.org'),
    (input) => (input.taxonomy.codes[0].description = 'Call +44 20 7946 0000 for help.'),
  ]) {
    const { plan, tests } = checked(change);
    const verdict = await review(plan, tests, { judge: passAll });
    assert.equal(outcome(verdict, 'no-contact-details').outcome, 'fail');
    assert.equal(verdict.decision, 'held');
  }
});

test('a promise of results, or a claim about health, is held for a person', async () => {
  const promised = checked((input) => (input.claim.statement = 'Guaranteed to fix fractions for good.'));
  assert.equal(outcome(await review(promised.plan, promised.tests, { judge: passAll }), 'no-promises').outcome, 'doubt');
  for (const words of ['Learners with dyslexia read fractions faster after the lesson.', 'Better sleep after one week.', 'This trains the brain.']) {
    const health = checked((input) => (input.claim.statement = words));
    assert.equal(outcome(await review(health.plan, health.tests, { judge: passAll }), 'health-claims').outcome, 'doubt', words);
  }
  const ordinary = checked((input) => (input.claim.statement = 'Learners secure the procedure and cure nothing: curiosity is braided through the treatment of fractions.'));
  assert.equal(outcome(await review(ordinary.plan, ordinary.tests, { judge: passAll }), 'health-claims').outcome, 'doubt', '"cure" and "treatment" as whole words are still held');
  const harmless = checked((input) => (input.claim.statement = 'Learners become secure with half a cup, and braid the two ideas together.'));
  assert.equal(outcome(await review(harmless.plan, harmless.tests, { judge: passAll }), 'health-claims').outcome, 'pass', 'words that only contain a health word are not held');
});

test('question flaws that a rule can catch are reported with the form they are in', async () => {
  const catchAll = checked((input) => (input.tests.A.items[0].options[3] = 'None of the above'));
  assert.match(outcome(await review(catchAll.plan, catchAll.tests), 'question-flaws').reasons[0], /Form A: 1 question uses an "all of the above" or "none of the above" answer\./);

  const samePlace = checked((input) => {
    for (const item of input.tests.B.items) {
      const [right] = item.options.splice(item.key, 1);
      const tags = item.wrong_codes;
      tags.splice(item.key, 1);
      item.options.unshift(right);
      item.wrong_codes = [null, ...tags];
      item.key = 0;
    }
  });
  const verdict = await review(samePlace.plan, samePlace.tests);
  assert.equal(outcome(verdict, 'question-flaws').outcome, 'doubt');
  assert.match(outcome(verdict, 'question-flaws').reasons.join(' '), /Form B: the right answer is in position 1 in 8 of 8 questions\./);

  const longest = checked((input) => {
    for (const item of input.tests.A.items) item.options[item.key] += ', which is the correct amount';
  });
  assert.match(outcome(await review(longest.plan, longest.tests), 'question-flaws').reasons.join(' '), /Form A: the right answer is the longest answer in 8 of 8 questions, which gives it away\./);
});

test('a trial marked outside has no questions here to check', async () => {
  const { plan, tests } = checked((input) => {
    input.marking = { method: 'external' };
    delete input.tests;
  });
  const verdict = await review(plan, tests, { judge: passAll });
  assert.equal(outcome(verdict, 'question-flaws'), undefined);
  assert.equal(verdict.decision, 'listed');
});

test('a debrief is checked on its prompts, because it has no questions', async () => {
  const reviewed = async (change = () => {}) => {
    const input = debriefPlan();
    change(input.debrief.prompts);
    const { errors, plan, tests } = checkPlan(input);
    assert.deepEqual(errors, []);
    return review(plan, tests, { judge: passAll });
  };
  const verdict = await reviewed();
  const applies = Object.keys(RULES).filter((id) => id !== 'question-flaws');
  assert.deepEqual(verdict.checks.map((check) => check.id), [...applies, ...JUDGEMENT.map((line) => line.id)], 'every published line that applies to a debrief is answered, in the published order');
  assert.equal(outcome(verdict, 'debrief-prompts').title, RULES['debrief-prompts']);
  assert.equal(verdict.decision, 'listed');

  const yesOrNo = await reviewed((prompts) => (prompts[2].prompt = 'Is a tight stitch a good stitch?'));
  assert.equal(outcome(yesOrNo, 'debrief-prompts').outcome, 'doubt');
  assert.deepEqual(outcome(yesOrNo, 'debrief-prompts').reasons, ['Prompt 3 can be answered with yes or no, which gives a learner little chance to show anything.']);
  assert.equal(yesOrNo.decision, 'held', 'the AI check passing every other line does not list it');

  for (const words of ['How useful was the lesson, out of ten?', 'Did you enjoy the lesson?', 'Rate your knitting before and after.']) {
    const rating = await reviewed((prompts) => (prompts[0].prompt = words));
    assert.deepEqual(outcome(rating, 'debrief-prompts').reasons, ['Prompt 1 asks the learner to rate the lesson or themselves. That says how the lesson felt, not what the learner can now say or do.'], words);
  }

  for (const words of ['Do a row in the air with your hands, and tell me what each hand is doing.', 'Is this stitch too tight? How can you tell?', 'Have a look at this row. What would you change?']) {
    const fine = await reviewed((prompts) => (prompts[0].prompt = words));
    assert.equal(outcome(fine, 'debrief-prompts').outcome, 'pass', words);
  }

  const contact = await reviewed((prompts) => (prompts[0].prompt = 'Send your answer to sam@example.org when you have finished.'));
  assert.equal(outcome(contact, 'no-contact-details').outcome, 'fail', 'the prompts are public text, so the other rules read them too');
  const health = await reviewed((prompts) => (prompts[0].prompt = 'Tell me how knitting helps you sleep.'));
  assert.equal(outcome(health, 'health-claims').outcome, 'doubt');
});
