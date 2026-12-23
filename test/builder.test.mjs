// The builder's script: that a whole conversation ends in a plan registration would accept,
// that the two tests are kept even, that a debrief can stand in for the tests, that an answer
// can be changed afterwards, and that nothing a browser can send makes a turn fail. Every
// lesson here is made up.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DEBRIEF_EXAMPLE, EXAMPLE } from '../src/builder/example.mjs';
import { CITED, FEWEST_PROMPTS, FEWEST_QUESTIONS, MAX_SKILLS, PARTS, WAY_WORDS, askFor, canReopen, claimChances, emptyDraft, isCarried, planOf, seedFrom, seedProblem, stepOf, tidyDraft, tooFew, turn, uneven } from '../src/builder/script.mjs';
import { promptFlaw } from '../src/protocol/approval.mjs';
import { MAX_CODES_PER_PROMPT, MAX_PRIMARY, MAX_PROMPTS, checkPlan, madeFromProblems } from '../src/protocol/plan.mjs';
import { FEWEST_WHO_CAN_TELL } from '../src/protocol/report.mjs';
import { MIN_GROUP } from '../src/protocol/result.mjs';
import { CARDS } from '../src/worker/knowledge.mjs';
import { debriefPlan, examplePlan } from '../tools/world.mjs';

const DOUBLES = 'doubles-a-fraction-correctly';
const HALVES = 'halves-a-fraction-correctly';
const BOTTOM = 'treats-the-bottom-number-like-the-top-number';
const BOTH = 'changes-the-top-and-the-bottom-together';
// The codes of the made-up knitting lesson, which has a debrief in place of each test.
const SLIP = 'says-how-to-make-a-slip-knot';
const LOOSE = 'says-the-stitches-must-be-loose-enough-to-slide';
const YARN = 'tells-the-working-yarn-from-the-tail';
const DROPPED = 'says-how-to-pick-up-a-dropped-stitch';
const TIGHT = 'says-to-pull-each-stitch-as-tight-as-it-will-go';
// Where three of the recipe lesson's answers sit in the list.
const TWIST = EXAMPLE[13];
const FIRST_QUESTION = EXAMPLE[14];
const UP_TO_LANGUAGE = EXAMPLE.slice(0, 7);
const copy = (value) => JSON.parse(JSON.stringify(value));
const answer = (state, say) => turn({ draft: state.draft, say, step: state.step });
const ask = (state, question) => turn({ draft: state.draft, question, step: state.step });
const prompted = (state, prompt, codes) => turn({ draft: state.draft, prompt: { prompt, codes }, step: state.step });

// Give a list of answers, each to the step the script is on.
function play(answers, from = turn({})) {
  const turns = [from];
  let out = from;
  for (const say of answers) {
    out = answer(out, say);
    turns.push(out);
  }
  return { out, turns };
}

// A made-up lesson, stopped just before the named step is answered.
function before(name, answers = EXAMPLE) {
  let out = turn({});
  for (const say of answers) {
    if (out.step.split('/')[0] === name) return out;
    out = answer(out, say);
  }
  if (out.step === name) return out;
  throw new Error(`The example never reaches the step "${name}".`);
}

const block = (prompt, right, ...wrong) => [prompt, `* ${right}`, ...wrong].join('\n');
// Four second-test questions with no mistake marked on any wrong answer.
const UNMARKED = [
  block('What is double 1/5 of a cup?', '2/5 cup', '1/10 cup', '2/10 cup'),
  block('What is double 1/6 of a cup?', '1/3 cup', '1/12 cup', '2/12 cup'),
  block('What is half of 1/4 of a cup?', '1/8 cup', '1/2 cup', '2/8 cup'),
  block('What is half of 3/10 of a bag?', '3/20 of a bag', '3/5 of a bag', '6/20 of a bag'),
];

test('the made-up lesson ends in a plan that registration would accept', () => {
  const { out, turns } = play(EXAMPLE);
  for (const [at, each] of turns.entries()) assert.equal(each.ok, true, `answer ${at} was refused: ${each.reply.join(' ')}`);
  assert.equal(out.step, 'done');
  assert.deepEqual(out.check, { ok: true, problems: [], warnings: [] });
  assert.deepEqual(checkPlan(out.plan).errors, []);
  assert.deepEqual(out.progress, { done: 12, of: 12 });
  assert.equal(out.touched, 'check', 'the page is pointed at the check when the plan is whole');

  const plan = out.plan;
  assert.equal(plan.title, 'Halving and doubling a recipe');
  assert.equal(plan.author, 'A made-up example');
  assert.match(TWIST, /^I changed .* because I expect /);
  assert.deepEqual(plan.lesson, { id: 'halving-and-doubling-a-recipe', version: '2', parent: '1', twist: TWIST, licence: 'CC-BY-4.0' });
  assert.deepEqual(plan.taxonomy.codes.map((code) => [code.id, code.kind]), [[DOUBLES, 'success'], [HALVES, 'success'], [BOTTOM, 'error'], [BOTH, 'error']]);
  assert.deepEqual(plan.claim.primary_codes, [DOUBLES, HALVES, BOTTOM]);
  assert.deepEqual(plan.table, { age_band: 'under-13', setting: 'home', language_of_teaching: 'en', planned_size: 12, device: 'phone' });
  assert.deepEqual(plan.design, { forms: 'crossed', comparison: 'none', retest_after_days: 7 });
  assert.deepEqual(plan.marking, { method: 'self' });
  assert.ok(!('debrief' in plan), 'a plan with tests carries no prompts');
  assert.deepEqual(plan.teaching.map((step) => step.minutes), [15, 5]);
  assert.deepEqual([plan.tests.A.items.length, plan.tests.B.items.length], [4, 4]);
  assert.deepEqual(plan.tests.A.items.map((item) => item.id), ['a1', 'a2', 'a3', 'a4']);
  for (const item of [...plan.tests.A.items, ...plan.tests.B.items]) {
    assert.equal(item.codes.length, 3, 'a question carries its skill and the two mistakes its wrong answers show');
    assert.equal(item.wrong_codes[item.key], null, 'the right answer shows no mistake');
  }

  const done = turns.map((each) => each.progress.done);
  assert.deepEqual(done, done.toSorted((a, b) => a - b), 'the count of parts done never goes down');
  for (const each of turns) {
    assert.ok(PARTS.includes(each.ask.part), each.step);
    assert.ok(each.touched === null || PARTS.includes(each.touched), each.step);
    assert.notEqual(each.step, 'prompts', 'a lesson with tests is never asked for prompts');
  }
});

test('the draft is the whole state: the step is worked out from it, and it survives being stored', () => {
  assert.equal(stepOf(emptyDraft()), 'topic');
  const first = turn({});
  assert.deepEqual([first.step, first.ok, first.ask.kind, first.progress.done], ['topic', true, 'text', 0]);
  assert.deepEqual(first.reply, []);
  const { out, turns } = play(EXAMPLE);
  for (const each of turns) {
    const kept = copy(each.draft);
    assert.equal(stepOf(tidyDraft(kept)), each.step);
    assert.deepEqual(tidyDraft(kept), each.draft, 'tidying a draft the script made changes nothing');
    assert.equal(turn({ draft: kept }).step, each.step);
  }
  assert.deepEqual(turn({ draft: copy(out.draft) }).plan, out.plan);
  assert.deepEqual(play(EXAMPLE).out.plan, out.plan, 'the same answers always give the same plan');
});

test('a barer lesson: new, one skill, no mistakes, and everything that can be skipped is skipped', () => {
  let out = play(['Telling the time', 'Yes, with questions on a screen', 'Adults', 'Online', '30', 'A computer', 'en', 'Reads an analogue clock to five minutes', 'skip']).out;
  assert.ok(out.reply.includes('With one thing on the list, that one is your claim.'));
  assert.equal(out.step, 'statement');
  out = play(['keep', 'A new lesson'], out).out;
  const skill = 'reads-an-analogue-clock-to-five-minutes';
  assert.equal(out.step, `first-test/${skill}`);
  assert.equal(answer(out, 'That is enough for this skill').ok, false, 'a skill cannot be called enough with no questions');

  const question = (prompt, right, wrong) => ({ prompt, right, wrong: [{ text: wrong, shows: null }] });
  out = ask(out, question('The long hand is on 3 and the short hand is just past 4. What time is it?', 'Quarter past four', 'Twenty past three'));
  assert.equal(out.ok, true);
  assert.deepEqual(out.ask.chips, [], 'one question is not yet enough');
  out = ask(out, question('The long hand is on 10 and the short hand is nearly on 7. What time is it?', 'Ten to seven', 'Ten past seven'));
  assert.deepEqual(out.ask.chips.map((chip) => chip.value), ['enough']);
  out = answer(out, 'enough');
  assert.equal(out.step, `second-test/${skill}`);
  out = ask(out, question('The long hand is on 6 and the short hand is between 2 and 3. What time is it?', 'Half past two', 'Half past six'));
  out = ask(out, question('The long hand is on 1 and the short hand is just past 9. What time is it?', 'Five past nine', 'Nine past one'));
  assert.equal(out.step, 'teaching', 'with no mistake in the claim there is nothing to balance');
  out = play(['skip', 'none', 'Not decided yet', 'skip'], out).out;
  assert.equal(out.step, 'done');
  assert.deepEqual(out.check, { ok: true, problems: [], warnings: [] });

  const plan = out.plan;
  assert.ok(!('author' in plan) && !('teaching' in plan));
  assert.deepEqual(plan.lesson, { id: 'telling-the-time', version: '1' });
  assert.deepEqual(plan.design, { forms: 'crossed', comparison: 'none' });
  assert.deepEqual(plan.claim.primary_codes, [skill]);
  assert.deepEqual(plan.table.planned_size, 30);
  for (const item of [...plan.tests.A.items, ...plan.tests.B.items]) {
    assert.deepEqual(item.codes, [skill]);
    assert.ok(!('wrong_codes' in item));
  }
});

test('the right answer is moved about, so that its place gives nothing away', () => {
  const { plan } = play(EXAMPLE).out;
  for (const form of ['A', 'B']) {
    const used = [0, 0, 0, 0];
    for (const item of plan.tests[form].items) used[item.key] += 1;
    assert.ok(Math.max(...used) - Math.min(...used) <= 1, `test ${form} puts the right answer in places ${plan.tests[form].items.map((item) => item.key).join('')}`);
  }
  // Every one of the example's questions was typed with the right answer first.
  assert.ok(plan.tests.A.items.some((item) => item.key !== 0));
});

test('the second test is kept as long as the first, skill by skill', () => {
  const start = before('second-test');
  assert.equal(start.step, `second-test/${DOUBLES}`);
  assert.match(start.ask.say.join(' '), /The first test has 2 questions for "Doubles a fraction correctly"\. Write 2 different ones\./);
  const early = answer(start, 'That is enough for this skill');
  assert.equal(early.ok, false);
  assert.match(early.reply.join(' '), /The second test needs 2 more for this skill/);

  const three = answer(start, UNMARKED.slice(0, 3).join('\n\n'));
  assert.equal(three.ok, true);
  assert.equal(three.draft.forms.B.length, 2);
  assert.match(three.reply.join(' '), /1 question was left out: the second test has to match the first, which has 2 for this skill\./);
  assert.equal(three.step, `second-test/${HALVES}`);

  assert.match(FIRST_QUESTION, /^A recipe needs /);
  const repeat = answer(start, FIRST_QUESTION);
  assert.equal(repeat.ok, false, 'a question from the first test cannot be used again in the second');
  assert.match(repeat.reply.join(' '), /already in one of your tests/);
  assert.deepEqual(repeat.draft, start.draft);
});

test('a mistake in the claim needs the same number of chances on both tests', () => {
  const { out } = play(UNMARKED, before('second-test'));
  assert.equal(out.step, 'balance');
  assert.deepEqual(uneven(out.draft).map((code) => [code.id, code.a, code.b]), [[BOTTOM, 4, 0]]);
  assert.equal(out.ask.kind, 'choice');
  assert.deepEqual(out.ask.chips.map((chip) => chip.value), ['watch', 'second', 'both']);
  assert.match(out.ask.say.join(' '), /The first test has 4 questions with a wrong answer that shows it, and the second has 0\./);
  assert.ok(!('plan' in out), 'no plan is offered while something is unsettled');

  const unsure = answer(out, 'whatever');
  assert.deepEqual([unsure.ok, unsure.step], [false, 'balance']);

  const watch = answer(out, 'Watch it without a claim');
  assert.equal(watch.step, 'teaching');
  assert.deepEqual(watch.draft.claimed, [DOUBLES, HALVES]);
  assert.equal(watch.draft.statement, 'After the lesson, more learners get these right: Doubles a fraction correctly; Halves a fraction correctly.');
  assert.ok(planOf(watch.draft).taxonomy.codes.some((code) => code.id === BOTTOM), 'the mistake is still counted');

  const second = answer(out, 'Write the second test again');
  assert.deepEqual([second.draft.forms.A.length, second.draft.forms.B.length], [4, 0]);
  assert.equal(second.step, `second-test/${DOUBLES}`);

  const both = answer(out, 'Write both tests again');
  assert.deepEqual([both.draft.forms.A.length, both.draft.forms.B.length, both.draft.enough.length], [0, 0, 0]);
  assert.equal(both.step, `first-test/${DOUBLES}`);
});

test('a mistake that is the whole claim cannot be dropped, and is put right by adding questions', () => {
  let out = play(['Rounding to the nearest ten', 'yes', 'Adults', 'At work', '20', 'A computer', 'English', 'Rounds a number to the nearest ten', 'Rounds a five down', '2', 'keep', 'A new lesson']).out;
  const skill = 'rounds-a-number-to-the-nearest-ten';
  const mistake = 'rounds-a-five-down';
  assert.deepEqual(out.draft.claimed, [mistake]);
  assert.equal(out.step, `first-test/${skill}`, 'with only a mistake in the claim, the first skill carries the questions');
  out = play([block('Round 34 to the nearest ten.', '30', '40'), block('Round 61 to the nearest ten.', '60', '70')], out).out;
  out = answer(out, 'enough');
  assert.match(out.reply.join(' '), /On the first test 0 questions have a wrong answer that shows it, and a claim needs at least 2\./);
  out = play([block('Round 72 to the nearest ten.', '70', '80'), block('Round 18 to the nearest ten.', '20', '10')], out).out;
  assert.equal(out.step, 'balance');
  assert.deepEqual(out.ask.chips.map((chip) => chip.value), ['both'], 'only the ways out that would work are offered');
  const refused = answer(out, 'Watch it without a claim');
  assert.equal(refused.ok, false);
  assert.match(refused.reply.join(' '), /only thing with a claim on it/);

  // The way out from the page: add a question to each test, twice.
  const marked = (number, right, wrong) => `Round ${number} to the nearest ten.\n* ${right}\n${wrong} >> Rounds a five down`;
  assert.equal(canReopen(out.draft, `first-test/${skill}`), true);
  for (const [first, second] of [[marked(45, 50, 40), marked(25, 30, 20)], [marked(85, 90, 80), marked(15, 20, 10)]]) {
    out = turn({ draft: out.draft, step: `first-test/${skill}`, say: first });
    assert.equal(out.step, `second-test/${skill}`);
    out = answer(out, second);
  }
  assert.equal(out.step, 'teaching');
  assert.deepEqual(uneven(out.draft), []);
});

test('an answer can be opened again from the page, and what no longer fits is tidied away', () => {
  const done = play(EXAMPLE).out;
  assert.equal(canReopen(done.draft, 'topic'), true);
  assert.equal(canReopen(done.draft, 'done'), false);
  assert.equal(canReopen(done.draft, 'balance'), false);
  assert.equal(canReopen(done.draft, 'first-test/no-such-skill'), false);
  assert.equal(canReopen(done.draft, `second-test/${DOUBLES}`), false);
  assert.equal(canReopen(emptyDraft(), 'age'), false, 'nothing can be opened ahead of its turn');
  assert.equal(canReopen(before('first-test').draft, 'parent'), true);
  assert.equal(canReopen(before('parent').draft, `first-test/${DOUBLES}`), false);

  const open = turn({ draft: done.draft, step: 'topic' });
  assert.deepEqual([open.step, open.reopened, open.ask.value], ['topic', true, 'Halving and doubling a recipe']);
  assert.deepEqual(open.draft, done.draft, 'opening a step changes nothing');
  const renamed = answer(open, 'Scaling a recipe up and down');
  assert.deepEqual([renamed.step, renamed.reopened], ['done', false]);
  assert.equal(renamed.plan.lesson.id, 'scaling-a-recipe-up-and-down');

  const fewer = turn({ draft: done.draft, step: 'skills', say: 'Doubles a fraction correctly' });
  assert.match(fewer.reply.join(' '), /4 questions belonged to a skill that is no longer on the list, so they were removed\./);
  assert.deepEqual(fewer.draft.claimed, [DOUBLES, BOTTOM]);
  assert.deepEqual([fewer.draft.forms.A.length, fewer.draft.forms.B.length], [2, 2]);
  assert.equal(fewer.draft.statement, 'After the lesson, more learners get this right: Doubles a fraction correctly. Fewer make this mistake: Treats the bottom number like the top number.');
  assert.deepEqual([fewer.step, fewer.check.ok], ['done', true]);

  const none = turn({ draft: done.draft, step: 'mistakes', say: 'skip' });
  assert.deepEqual(none.draft.claimed, [DOUBLES, HALVES]);
  assert.ok(none.plan.tests.A.items.every((item) => !('wrong_codes' in item) && item.codes.length === 1));
  assert.equal(none.check.ok, true);

  // A sentence the author wrote is asked for again when the claim it describes changes.
  const own = turn({ draft: done.draft, step: 'statement', say: 'Learners will halve and double fractions without mixing up the two numbers.' });
  assert.equal(own.draft.statement_auto, false);
  const changed = turn({ draft: own.draft, step: 'claim', say: '1\n2' });
  assert.ok(changed.reply.includes('The claim changed, so its sentence is asked for again.'));
  assert.equal(changed.step, 'statement');
  assert.equal(turn({ draft: done.draft, step: 'claim', say: '1\n2' }).step, 'done', 'the sentence the script wrote is rewritten without asking');
});

test('a question can be removed, and the script asks for the one that is now missing', () => {
  const done = play(EXAMPLE).out;
  const gone = turn({ draft: done.draft, remove: { form: 'B', at: 0 } });
  assert.deepEqual(gone.reply, ['That question was removed.']);
  assert.deepEqual([gone.touched, gone.step, gone.draft.forms.B.length], ['second-test', `second-test/${DOUBLES}`, 3]);
  assert.ok(!('plan' in gone) && !('check' in gone));
  assert.equal(gone.progress.done, 11);
  const first = turn({ draft: done.draft, remove: { form: 'A', at: 3 } });
  assert.equal(first.step, `first-test/${HALVES}`);
  assert.match(first.ask.say.join(' '), /The second test has more questions for "Halves a fraction correctly" than the first\. Add 1 to the first test, or remove 1 from the second\./);
  for (const remove of [{ form: 'C', at: 0 }, { form: 'A', at: 99 }, { form: 'A', at: -1 }, { form: 'A', at: '0' }, { form: '__proto__', at: 0 }, 'A', null]) {
    const same = turn({ draft: done.draft, remove });
    assert.deepEqual([same.step, same.reply, same.draft], ['done', [], done.draft]);
  }
});

test('questions can be pasted: a star for the right answer, and >> for the mistake a wrong one shows', () => {
  const start = before('first-test');
  const pasted = [
    'Q1. What is double 1/4?\n* 1/2\n1/8 >> 1\n2/8 >> Changes the top and the bottom together\n1/4',
    '2) What is double 1/5?\n(a) 1/10\n*(b) 2/5\n(c) 2/10',
  ].join('\n\n');
  const out = answer(start, pasted);
  assert.equal(out.ok, true);
  assert.equal(out.reply[0], 'The right answer is moved to a different place in each question, so that its place gives nothing away.');
  assert.ok(out.reply.includes('That is 2 for this skill on the first test. Add another, or say that is enough.'));
  const [one, two] = out.draft.forms.A;
  assert.equal(one.prompt, 'What is double 1/4?');
  assert.deepEqual(one.options.toSorted(), ['1/2', '1/4', '1/8', '2/8']);
  assert.equal(one.options[one.key], '1/2');
  assert.equal(one.wrong[one.options.indexOf('1/8')], BOTTOM);
  assert.equal(one.wrong[one.options.indexOf('2/8')], BOTH);
  assert.equal(one.wrong[one.options.indexOf('1/4')], null);
  assert.deepEqual([two.prompt, two.options[two.key], two.options.length, two.skill], ['What is double 1/5?', '2/5', 3, DOUBLES]);

  const refused = [
    ['What is double 1/4?\n1/2\n1/8', 'Put a star in front of the right answer.'],
    ['What is double 1/4?\n* 1/2\n* 1/8', 'Only one answer can have the star.'],
    ['What is double 1/4?\n* 1/2\n1/8 >> Guesses', '"Guesses" is not one of your mistakes.'],
    ['What is double 1/4?\n* 1/2 >> 1\n1/8', 'The right answer cannot show a mistake.'],
    ['What is double 1/4?\n* 1/2', 'Write the question on the first line, then at least two answers, one on each line, with a star in front of the right one.'],
    ['What is double 1/4?\n* 1/2\n1/2', 'Two of the answers are the same.'],
    ['What is double 1/4?\n* 1/2\n1\n2\n3\n4\n5\n6', 'Give one to five wrong answers.'],
    ['', 'Write the question on the first line, then one answer on each line after it, with a star in front of the right one.'],
  ];
  for (const [say, problem] of refused) {
    const no = answer(start, say);
    assert.equal(no.ok, false, say);
    assert.deepEqual(no.reply, [problem]);
    assert.deepEqual(no.draft, start.draft, 'a refused answer changes nothing');
  }

  const twice = answer(start, `${block('What is double 1/4?', '1/2', '1/8')}\n\n${block('What is double 1/4?', '2/4', '1/8')}`);
  assert.equal(twice.ok, true, 'the good question is kept when another in the same paste is not');
  assert.equal(twice.draft.forms.A.length, 1);
  assert.ok(twice.reply.includes('Question 2: that question is already in one of your tests. The second test needs different questions from the first.'));

  const form = ask(start, { prompt: 'What is double 1/4?', right: '1/2', wrong: [{ text: '1/8', shows: BOTTOM }, { text: '  ', shows: null }, { text: '2/8', shows: 'no-such-mistake' }] });
  assert.equal(form.ok, true);
  assert.deepEqual(form.draft.forms.A[0].options.toSorted(), ['1/2', '1/8', '2/8']);
  assert.deepEqual(form.draft.forms.A[0].wrong.filter(Boolean), [BOTTOM]);
  const empty = ask(start, { prompt: '', right: '', wrong: [] });
  assert.equal(empty.ok, false);
  assert.deepEqual(empty.reply, ['The question needs 3 to 600 characters.', 'The right answer needs 1 to 300 characters.', 'Give one to five wrong answers.']);
});

test('answers are understood in the ways people type them', () => {
  const said = (step, say) => answer(before(step), say);
  assert.equal(said('topic', 'ab').ok, false);
  assert.equal(said('age', 'kids').draft.age_band, 'under-13');
  assert.match(said('age', 'kids').reply.join(' '), /always looked at by a person/);
  assert.equal(said('age', 'Teenagers, 13 to 17').draft.age_band, '13-17');
  assert.deepEqual(said('age', 'adult').reply, []);
  assert.equal(said('age', 'everyone I know').ok, false);
  assert.equal(said('setting', 'a college').draft.setting, 'university');
  assert.equal(said('setting', 'on the moon').ok, false);

  assert.equal(said('size', '1,200').draft.size, 1200);
  assert.equal(said('size', 'about 12 learners').draft.size, 12);
  for (const none of ['0', '5000', 'a few', '']) assert.equal(said('size', none).ok, false, none);
  assert.match(said('size', String(MIN_GROUP - 1)).reply.join(' '), new RegExp(`With fewer than ${MIN_GROUP} learners who finish both tests, the public result shows how many took part and nothing more\\.`));
  assert.match(said('size', String(FEWEST_WHO_CAN_TELL - 1)).reply.join(' '), new RegExp(`With fewer than ${FEWEST_WHO_CAN_TELL} learners who finish both tests, .* the answer will be "cannot tell"\\.`));
  assert.match(said('size', String(FEWEST_WHO_CAN_TELL)).reply.join(' '), /"cannot tell" is a likely answer, and that is a proper answer\./);
  assert.deepEqual(said('size', String(FEWEST_WHO_CAN_TELL * 2)).reply, []);

  assert.equal(said('device', 'their mobiles').draft.device, 'phone');
  assert.equal(said('device', 'tablets').draft.device, 'mixed');
  assert.equal(said('language', 'Portuguese').draft.language, 'pt');
  assert.equal(said('language', 'pt-br').draft.language, 'pt-BR');
  assert.equal(said('language', 'EN').draft.language, 'en');
  for (const none of ['xx', 'not a language', '']) assert.equal(said('language', none).ok, false, none);

  assert.equal(said('statement', 'too short').ok, false);
  assert.equal(said('statement', 'ok').draft.statement_auto, true);
  assert.equal(said('version', 'it is new').draft.kind, 'new');
  assert.equal(said('version', 'I adapted an earlier one').draft.kind, 'changed');
  assert.match(said('twist', 'I swapped the pizza pictures for real cups.').reply.join(' '), /I changed X because I expect Y/);
  assert.deepEqual(said('twist', TWIST).reply, []);

  const taught = said('teaching', '1. Worked example with real cups, 15\n- Talk it through for 5 minutes\nPractice in pairs');
  assert.deepEqual(taught.draft.teaching.map((step) => [step.text, step.minutes]), [['Worked example with real cups', 15], ['Talk it through', 5], ['Practice in pairs', null]]);
  assert.deepEqual(taught.reply, ['That is 20 minutes of teaching.']);
  assert.deepEqual(said('teaching', 'skip').draft.teaching, []);
  assert.equal(said('retest', '2 weeks').draft.retest, 14);
  assert.equal(said('retest', 'No later test').draft.retest, 0);
  assert.equal(said('retest', '400').ok, false);
  assert.equal(said('licence', 'yes').draft.licence, 'CC-BY-4.0');
  assert.equal(said('licence', 'Not decided yet').draft.licence, '');
  assert.equal(said('licence', 'maybe').ok, false);
  assert.equal(said('author', 'skip').draft.author, '');
  assert.equal(said('author', 'x'.repeat(81)).ok, false);
});

test('a claim covers at most the number of codes the protocol allows', () => {
  const six = play([...UP_TO_LANGUAGE, 'One thing\nTwo things\nThree things', 'First slip\nSecond slip\nThird slip']).out;
  assert.equal(six.step, 'claim');
  assert.equal(six.ask.options.length, 6);
  const all = answer(six, 'all');
  assert.equal(all.ok, false);
  assert.deepEqual(all.reply, [`A claim can name at most ${MAX_PRIMARY}, so that each verdict means something. You picked 6.`]);
  assert.deepEqual(answer(six, '1\n2').draft.claimed, ['one-thing', 'two-things']);
  assert.deepEqual(answer(six, 'One thing, First slip').draft.claimed, ['one-thing', 'first-slip']);
  assert.deepEqual(answer(six, 'one-thing\nno such thing').ok, false);
  assert.equal(answer(six, '').ok, false);

  const many = answer(before('skills'), Array.from({ length: MAX_SKILLS + 3 }, (_, at) => `Skill number ${at + 1}`).join('\n'));
  assert.equal(many.draft.skills.length, MAX_SKILLS);
  assert.match(many.reply.join(' '), new RegExp(`Only the first ${MAX_SKILLS} were kept\\.`));
  const double = answer(before('skills'), 'Halves and doubles a fraction; ab');
  assert.match(double.reply.join(' '), /1 line did not fit and was left out/);
  assert.match(double.reply.join(' '), /"Halves and doubles a fraction" may be two things\./);
});

test('a draft from a browser is tidied: whatever does not fit is dropped', () => {
  const done = play(EXAMPLE).out.draft;
  const spoiled = copy(done);
  spoiled.claimed = [DOUBLES, 'no-such-code', BOTTOM];
  spoiled.size = 2001;
  spoiled.language = 'EN-us!!';
  spoiled.licence = 'GPL-3.0';
  spoiled.retest = 9999;
  spoiled.statement = 'A sentence planted in the draft that the script did not write.';
  spoiled.forms.A[0].skill = 'no-such-skill';
  spoiled.forms.A[1].key = 9;
  spoiled.forms.A[2].wrong = spoiled.forms.A[2].wrong.map(() => 'no-such-mistake');
  spoiled.forms.B[0].prompt = done.forms.B[1].prompt;
  spoiled.forms.B.push('not a question', null, { prompt: 'One answer only?', options: ['Yes'], key: 0, skill: DOUBLES, wrong: [null] });
  spoiled.teaching.push('not a step', { text: 'ok', minutes: 5 }, { text: 'A step with minutes that are not a number', minutes: 'ten' });
  spoiled.enough = [DOUBLES, 'no-such-skill'];
  spoiled.unknown = 'ignored';
  const tidied = tidyDraft(spoiled);
  assert.deepEqual(tidied.claimed, [DOUBLES, BOTTOM]);
  assert.deepEqual([tidied.size, tidied.language, tidied.licence, tidied.retest], [null, null, null, null]);
  assert.match(tidied.statement, /^After the lesson, more learners get this right: Doubles a fraction correctly\./, 'the sentence the script writes cannot be planted');
  assert.deepEqual([tidied.forms.A.length, tidied.forms.B.length], [2, 3]);
  assert.deepEqual(tidied.forms.A[0].wrong, [null, null, null, null]);
  assert.deepEqual(tidied.teaching.map((step) => step.minutes), [15, 5, null]);
  assert.deepEqual(tidied.enough, [DOUBLES]);
  assert.ok(!('unknown' in tidied));
  assert.deepEqual(tidyDraft(tidied), tidied);
  assert.deepEqual(tidyDraft({ ...copy(done), kind: 'new' }).twist, null, 'a new lesson has no earlier version and no change');

  const told = play(DEBRIEF_EXAMPLE).out.draft;
  const mixed = copy(told);
  mixed.way = 'both';
  assert.deepEqual([tidyDraft(mixed).way, stepOf(tidyDraft(mixed))], [null, 'way'], 'a way the script does not know is asked for again');
  mixed.way = 'debrief';
  mixed.prompts[0].codes = [TIGHT, 'no-such-code', SLIP, SLIP];
  mixed.prompts[1].codes = ['no-such-code'];
  mixed.prompts[2].prompt = told.prompts[3].prompt.toUpperCase();
  mixed.prompts.push('not a prompt', null, { prompt: 'ab', codes: [SLIP] }, { prompt: 'A prompt whose codes are not a list', codes: SLIP }, { prompt: 'A prompt that is new', codes: [DROPPED], extra: true });
  const sorted = tidyDraft(mixed);
  assert.deepEqual(sorted.prompts[0], { prompt: told.prompts[0].prompt, codes: [SLIP, TIGHT] }, 'codes are kept in the order of the lists, each once');
  // The second prompt names nothing that is on the lists. The third now repeats the fourth,
  // so the fourth is the one left out.
  assert.deepEqual(sorted.prompts.map((prompt) => prompt.prompt), [told.prompts[0].prompt, told.prompts[3].prompt.toUpperCase(), told.prompts[4].prompt, told.prompts[5].prompt, 'A prompt that is new']);
  assert.deepEqual(sorted.prompts.at(-1), { prompt: 'A prompt that is new', codes: [DROPPED] });
  assert.deepEqual(tidyDraft(sorted), sorted);
  const crowded = tidyDraft({ ...copy(told), prompts: Array.from({ length: MAX_PROMPTS + 5 }, (_, at) => ({ prompt: `Tell me about stitch number ${at + 1}.`, codes: [LOOSE, TIGHT] })) });
  assert.equal(crowded.prompts.length, MAX_PROMPTS);
  assert.equal(tidyDraft({ ...copy(told), prompts: [] }).prompts_done, false, 'prompts cannot be called enough when there are none');
  assert.equal(tidyDraft({ ...copy(told), prompts_done: 'yes' }).prompts_done, false);

  const labels = tidyDraft({ skills: ['Add fractions!', 'Add fractions?', 'add fractions!', 'x', '分数を二倍にする', 'يضاعف الكسر'], mistakes: [{ label: 'Add fractions.' }] });
  assert.deepEqual(labels.skills.slice(0, 2), [{ id: 'add-fractions', label: 'Add fractions!' }, { id: 'add-fractions-2', label: 'Add fractions?' }]);
  assert.equal(labels.skills.length, 4, 'a repeat and a label that is too short are left out');
  assert.match(labels.skills[2].id, /^skill-[a-z0-9]+$/, 'a label with no Latin letters still gets an id');
  assert.notEqual(labels.skills[2].id, labels.skills[3].id);
  assert.deepEqual(labels.mistakes, [{ id: 'add-fractions-3', label: 'Add fractions.' }], 'no two codes share an id');
});

test('nothing a browser can send makes a turn fail', () => {
  const states = play(EXAMPLE).turns;
  const done = states.at(-1).draft;
  const whole = (out, what) => {
    assert.equal(typeof out.step, 'string', what);
    assert.ok(Array.isArray(out.reply) && Array.isArray(out.ask.say) && out.ask.say.length > 0, what);
    assert.ok(out.reopened || out.step === stepOf(out.draft), what);
    assert.deepEqual(tidyDraft(copy(out.draft)), out.draft, what);
    assert.doesNotThrow(() => checkPlan(planOf(out.draft)), what);
  };

  const junk = [undefined, null, 0, 1, -1, 1e9, 0.5, NaN, '', 'x', true, false, [], [null], [{}], {}, { A: 1 }, { A: [null, 5, { prompt: 'x' }], B: 'no' }, '__proto__', 'x'.repeat(5000)];
  for (const input of junk) whole(turn(input), `turn(${JSON.stringify(input) ?? String(input)})`);
  for (const key of Object.keys(done)) {
    for (const value of junk) whole(turn({ draft: { ...copy(done), [key]: value } }), `a draft whose "${key}" is ${JSON.stringify(value) ?? String(value)}`);
  }
  for (const value of junk) {
    whole(turn({ draft: done, say: value, step: value, remove: value, question: value, prompt: value }), 'junk in every field at once');
    whole(turn({ draft: done, step: 'topic', say: value }), 'junk as an answer to a step opened again');
    whole(turn({ draft: before('first-test').draft, question: { prompt: value, right: value, wrong: value } }), 'a junk question');
    whole(turn({ draft: before('first-test').draft, question: { prompt: 'What is double 1/4?', right: '1/2', wrong: [value, { text: value, shows: value }] } }), 'junk wrong answers');
  }
  for (const step of ['constructor', 'toString', '__proto__', 'first-test/', 'first-test/a/b', `first-test/${'x'.repeat(500)}`, 'second-test/x', 'done', 'balance']) {
    const out = turn({ draft: done, step, say: 'anything' });
    assert.equal(out.step, 'done', `the step "${step.slice(0, 30)}" cannot be opened`);
    assert.deepEqual(out.draft, done);
  }

  const sayings = ['', ' ', '\n\n', '*', '>>', '* >> 1', '\n*\n*', 'x', '0', '-1', '999999', 'null', 'all', 'keep', 'skip', 'enough', '<script>alert(1)</script>', '1\n2\n3', '\u{1F600}', 'x'.repeat(30_000), `${'a\n'.repeat(3000)}`, 'Q?\n* a\nb\n\n'.repeat(60)];
  for (const state of states) {
    for (const say of sayings) {
      const out = answer(state, say);
      whole(out, `"${say.slice(0, 20)}" at ${state.step}`);
      if (!out.ok) assert.deepEqual(out.draft, state.draft, `a refused answer changed the draft at ${state.step}`);
    }
  }
  assert.doesNotThrow(() => checkPlan(planOf(emptyDraft())));
  assert.ok(checkPlan(planOf(emptyDraft())).errors.length > 0);

  // The same again for a lesson with a debrief.
  const toldStates = play(DEBRIEF_EXAMPLE).turns;
  const told = toldStates.at(-1).draft;
  const atPrompts = before('prompts', DEBRIEF_EXAMPLE).draft;
  for (const key of ['way', 'prompts', 'prompts_done', 'skills', 'mistakes', 'claimed', 'forms']) {
    for (const value of junk) whole(turn({ draft: { ...copy(told), [key]: value } }), `a debrief draft whose "${key}" is ${JSON.stringify(value) ?? String(value)}`);
  }
  for (const value of junk) {
    whole(turn({ draft: told, say: value, step: value, remove: value, question: value, prompt: value }), 'junk in every field at once, in a debrief');
    whole(turn({ draft: told, remove: { prompt: value } }), 'a junk prompt to remove');
    whole(turn({ draft: atPrompts, prompt: { prompt: value, codes: value } }), 'a junk prompt');
    whole(turn({ draft: atPrompts, prompt: { prompt: 'Talk me through casting on.', codes: [value, LOOSE, { id: LOOSE }] } }), 'junk codes');
    whole(turn({ draft: atPrompts, question: { prompt: value, right: value, wrong: value } }), 'a question sent where a prompt is asked for');
    whole(turn({ draft: before('first-test').draft, prompt: { prompt: value, codes: value } }), 'a prompt sent where a question is asked for');
  }
  for (const step of ['prompts/', 'prompts/x', `first-test/${LOOSE}`, `second-test/${LOOSE}`, 'balance']) {
    const out = turn({ draft: told, step, say: 'anything' });
    assert.equal(out.step, 'done', `the step "${step}" cannot be opened in a debrief`);
    assert.deepEqual(out.draft, told);
  }
  const promptSayings = [...sayings, 'Talk me through it.\n1', 'Talk me through it.\n1, 2, 99', 'A?\n1\n\n'.repeat(60), `Tell me.\n${'1\n'.repeat(500)}`];
  for (const state of toldStates) {
    for (const say of promptSayings) {
      const out = answer(state, say);
      whole(out, `"${say.slice(0, 20)}" at ${state.step}, in a debrief`);
      if (!out.ok) assert.deepEqual(out.draft, state.draft, `a refused answer changed the draft at ${state.step}`);
    }
  }
});

test('every evidence card the builder cites exists, and the example passes every question that cites one', () => {
  assert.ok(CITED.length >= 10);
  for (const id of CITED) assert.ok(CARDS.has(id), `no evidence card called ${id}`);
  const met = new Set(play(EXAMPLE).turns.flatMap((each) => each.ask.evidence ?? []));
  assert.deepEqual([...met].toSorted(), CITED.toSorted());
  assert.deepEqual(askFor('topic', emptyDraft()).evidence, undefined);
  assert.equal(FEWEST_QUESTIONS, 2, 'the plan checker asks for at least 2 chances for a claimed code');

  // A debrief leans on cards the builder already cites, and on fewer of them.
  const toldTurns = play(DEBRIEF_EXAMPLE).turns;
  const toldMet = new Set(toldTurns.flatMap((each) => each.ask.evidence ?? []));
  for (const id of toldMet) assert.ok(CITED.includes(id), id);
  assert.deepEqual(before('prompts', DEBRIEF_EXAMPLE).ask.evidence, ['count-errors-per-opportunity-and-check-coder-agreement', 'pretest-sensitisation-and-retest-gains']);
  assert.deepEqual(before('mistakes', DEBRIEF_EXAMPLE).ask.evidence, ['count-errors-per-opportunity-and-check-coder-agreement']);
  assert.ok(!toldMet.has('diagnostic-questions-wrong-answers-carry-information') && !toldMet.has('counterbalance-test-forms-across-learners'), 'a debrief has no wrong answers to choose between and no forms to cross');
  assert.deepEqual(before('way').ask.evidence, undefined, 'no card is claimed for the question about tests or a debrief');
});

// --- A debrief in place of the tests -----------------------------------------------------------

test('one question decides between two tests and a debrief, and the words that follow fit the choice', () => {
  const start = answer(turn({}), 'Casting on a row of knitting');
  assert.deepEqual([start.step, start.ask.kind, start.ask.part], ['way', 'choice', 'lesson']);
  assert.equal(start.ask.say[0], 'Can a learner show what they have learned by answering questions on a screen?');
  assert.deepEqual(start.ask.chips, [{ value: 'tests', label: WAY_WORDS.tests }, { value: 'debrief', label: WAY_WORDS.debrief }]);
  for (const say of ['No, it is done by hand or aloud', 'no', 'No.', 'debrief', 'A debrief', 'It cannot be tested on a screen', 'they do it by hand', 'it is said out loud']) assert.equal(answer(start, say).draft.way, 'debrief', say);
  for (const say of ['Yes, with questions on a screen', 'yes', 'y', 'tests', 'a quiz would do it']) assert.equal(answer(start, say).draft.way, 'tests', say);
  for (const say of ['maybe', '', 'both']) {
    const unsure = answer(start, say);
    assert.deepEqual([unsure.ok, unsure.step, unsure.reply], [false, 'way', ['Pick one of the two.']], say);
    assert.deepEqual(unsure.draft, start.draft);
  }
  assert.deepEqual(answer(start, 'yes').reply, []);
  assert.deepEqual(answer(start, 'no').reply, ['A debrief, then. Learners can answer aloud or in writing. The result is labelled "Told, not tested", because a debrief shows what learners could say and not what they can do.']);

  const toldBefore = (name) => before(name, DEBRIEF_EXAMPLE);
  const { turns } = play(DEBRIEF_EXAMPLE);
  const visited = [...new Set(turns.map((each) => each.step.split('/')[0]))];
  assert.deepEqual(visited, ['topic', 'way', 'age', 'setting', 'size', 'device', 'language', 'skills', 'mistakes', 'claim', 'statement', 'version', 'prompts', 'teaching', 'retest', 'licence', 'author', 'done'], 'a debrief is never asked for a test, or to balance two of them');
  for (const each of turns) {
    assert.ok(PARTS.includes(each.ask.part), each.step);
    assert.ok(each.touched === null || PARTS.includes(each.touched), each.step);
    assert.doesNotMatch(each.ask.say.join(' '), /\btests?\b/, `the question at "${each.step}" speaks of a test`);
  }
  const done = turns.map((each) => each.progress.done);
  assert.deepEqual(done, done.toSorted((a, b) => a - b), 'the count of parts done never goes down');

  assert.match(toldBefore('device').ask.say[0], /^What will learners read the prompts on\?/);
  assert.match(toldBefore('skills').ask.say[1], /something a person could hear or read in a learner's answer/);
  assert.match(toldBefore('mistakes').ask.say[1], /The person who codes a debrief ticks a mistake when an answer shows it/);
  assert.match(toldBefore('teaching').ask.say[0], /which comes between the two debriefs\./);
  assert.match(toldBefore('retest').ask.say[0], /^Do you want to debrief once more after a gap\?/);
  assert.deepEqual(toldBefore('retest').ask.chips.at(-1), { value: 'none', label: 'No later debrief' });
  assert.equal(answer(toldBefore('retest'), 'No later debrief').draft.retest, 0);
  assert.match(toldBefore('licence').ask.say[1], /^Your prompts are public either way/);
  assert.match(answer(toldBefore('size'), '4').reply.join(' '), /learners who finish both debriefs/);
  const sentence = "After the lesson, more learners' answers show this: Says the stitches must be loose enough to slide. Fewer show this mistake: Says to pull each stitch as tight as it will go.";
  assert.ok(toldBefore('statement').ask.say.includes(`"${sentence}"`), 'the sentence the script offers claims what was said, and no more');
  assert.equal(toldBefore('version').draft.statement, sentence);
});

test('the made-up knitting lesson ends in a debrief plan that registration would accept', () => {
  const { out, turns } = play(DEBRIEF_EXAMPLE);
  for (const [at, each] of turns.entries()) assert.equal(each.ok, true, `answer ${at} was refused: ${each.reply.join(' ')}`);
  assert.equal(out.step, 'done');
  assert.deepEqual(out.check, { ok: true, problems: [], warnings: [] });
  const checked = checkPlan(out.plan);
  assert.deepEqual([checked.errors, checked.warnings, checked.tests], [[], [], null]);
  assert.deepEqual(out.progress, { done: 12, of: 12 });
  assert.equal(out.touched, 'check');

  const plan = out.plan;
  assert.ok(!('tests' in plan), 'a debrief plan carries no tests');
  assert.equal(plan.title, 'Casting on: twenty minutes with the needles');
  assert.deepEqual(plan.lesson, { id: 'casting-on-twenty-minutes-with-the-needles', version: '1', licence: 'CC-BY-4.0' });
  assert.deepEqual(plan.taxonomy.codes.map((code) => [code.id, code.kind]), [[SLIP, 'success'], [LOOSE, 'success'], [YARN, 'success'], [DROPPED, 'success'], [TIGHT, 'error']]);
  assert.deepEqual(plan.claim.primary_codes, [LOOSE, TIGHT]);
  assert.deepEqual(plan.table, { age_band: 'adult', setting: 'community', language_of_teaching: 'en', planned_size: 8, device: 'phone' });
  assert.deepEqual(plan.design, { forms: 'same', comparison: 'none', retest_after_days: 7 });
  assert.deepEqual(plan.marking, { method: 'debrief' });
  assert.deepEqual(plan.debrief.prompts.map((prompt) => prompt.id), ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
  assert.deepEqual(plan.debrief.prompts[1], { id: 'p2', prompt: 'Talk me through casting on ten stitches.', codes: [SLIP, LOOSE, YARN, TIGHT] });
  assert.deepEqual(claimChances(out.draft).map((code) => [code.id, code.prompts]), [[LOOSE, 3], [TIGHT, 3]]);
  assert.deepEqual(tooFew(out.draft), []);

  // It is the same debrief as the plan written by hand in the examples folder: the same
  // prompts in the same order, each naming the same things.
  const byHand = JSON.parse(readFileSync(new URL('../examples/knitting-cast-on/plan.json', import.meta.url), 'utf8'));
  const named = (from) => {
    const labels = new Map(from.taxonomy.codes.map((code) => [code.id, code.label]));
    return from.debrief.prompts.map((prompt) => [prompt.prompt, prompt.codes.map((id) => labels.get(id)).toSorted()]);
  };
  assert.deepEqual(named(plan), named(byHand));
  assert.deepEqual(plan.taxonomy.codes.map((code) => [code.label, code.kind]), byHand.taxonomy.codes.map((code) => [code.label, code.kind]));

  // The draft is the whole state here too.
  for (const each of turns) {
    const kept = copy(each.draft);
    assert.equal(stepOf(tidyDraft(kept)), each.step);
    assert.deepEqual(tidyDraft(kept), each.draft);
  }
  assert.deepEqual(turn({ draft: copy(out.draft) }).plan, plan);
});

test('prompts cannot be called enough until each thing in the claim has two that could show it', () => {
  const start = before('prompts', DEBRIEF_EXAMPLE);
  assert.deepEqual([start.ask.kind, start.ask.part], ['prompt', 'prompts']);
  assert.deepEqual(start.ask.codes.map((code) => [code.value, code.note]), [[SLIP, ''], [LOOSE, 'in your claim'], [YARN, ''], [DROPPED, ''], [TIGHT, 'in your claim']]);
  assert.deepEqual(start.ask.chips, [], 'with no prompt there is nothing to call enough');
  assert.match(start.ask.say.join(' '), new RegExp(`Each thing in your claim needs at least ${FEWEST_PROMPTS} prompts that could show it\\. A debrief can have up to ${MAX_PROMPTS} prompts`));
  assert.match(start.ask.say.join(' '), /Use prompts you wrote yourself\. They are part of the public plan/);
  const none = answer(start, 'That is all my prompts');
  assert.deepEqual([none.ok, none.reply], [false, ['There is no prompt yet. A debrief needs at least one.']]);

  let out = prompted(start, 'Talk me through casting on ten stitches.', [TIGHT, LOOSE, SLIP]);
  assert.equal(out.ok, true);
  assert.deepEqual(out.draft.prompts, [{ prompt: 'Talk me through casting on ten stitches.', codes: [SLIP, LOOSE, TIGHT] }]);
  assert.deepEqual(out.reply, ['That is 1 prompt.']);
  assert.deepEqual(tooFew(out.draft).map((code) => [code.id, code.prompts]), [[LOOSE, 1], [TIGHT, 1]]);
  assert.deepEqual(out.ask.chips, [], 'the claim does not have its prompts yet');
  assert.deepEqual(out.ask.say, ['Another prompt for the debrief.', '"Says the stitches must be loose enough to slide" is in your claim and needs 1 more prompt that could show it.', '"Says to pull each stitch as tight as it will go" is in your claim and needs 1 more prompt that could show it.']);
  const early = answer(out, 'enough');
  assert.equal(early.ok, false);
  assert.deepEqual(early.reply, ['"Says the stitches must be loose enough to slide" is in your claim, and 1 prompt could show it. It needs at least 2.', '"Says to pull each stitch as tight as it will go" is in your claim, and 1 prompt could show it. It needs at least 2.']);
  assert.deepEqual(early.draft, out.draft);
  assert.ok(checkPlan(planOf(out.draft)).errors.some((error) => /A code you make a claim about needs at least 2\./.test(error)), 'the plan checker asks for the same two');
  assert.equal(FEWEST_PROMPTS, 2);

  out = prompted(out, 'How can you tell that a stitch is the right tightness?', [LOOSE]);
  assert.deepEqual(tooFew(out.draft).map((code) => code.id), [TIGHT]);
  out = prompted(out, 'The needle will not go into the next stitch. What has happened, and what would you do?', [LOOSE, TIGHT]);
  assert.deepEqual(tooFew(out.draft), []);
  assert.deepEqual([out.step, out.ask.say, out.ask.chips], ['prompts', ['Another prompt, or say that is all.'], [{ value: 'enough', label: 'That is all my prompts' }]]);
  assert.equal(out.draft.prompts_done, false);
  assert.ok(!('plan' in out));

  const enough = answer(out, 'enough');
  assert.deepEqual([enough.ok, enough.step, enough.draft.prompts_done], [true, 'teaching', true]);
  assert.deepEqual(enough.reply, [
    'No prompt gives a chance to show "Tells the working yarn from the tail", so the result will have nothing to say about it. You can add a prompt for it from the page.',
    'No prompt gives a chance to show "Says how to pick up a dropped stitch", so the result will have nothing to say about it. You can add a prompt for it from the page.',
  ]);
  const finished = play(DEBRIEF_EXAMPLE.slice(-4), enough).out;
  assert.equal(finished.step, 'done');
  assert.deepEqual(finished.check.warnings.length, 2, 'the plan checker warns about the same two codes');
  assert.equal(finished.check.ok, true);
});

test('prompts can be pasted or sent from the form, and what does not fit is refused in plain words', () => {
  const start = before('prompts', DEBRIEF_EXAMPLE);
  const pasted = [
    '1. Tell me how you would start.\n- Says how to make a slip knot',
    'Prompt 2: Talk me through ten stitches.\n1, 2\n5',
    '3) Which strand do you knit with?\ntells-the-working-yarn-from-the-tail',
  ].join('\n\n');
  const out = answer(start, pasted);
  assert.equal(out.ok, true);
  assert.deepEqual(out.draft.prompts, [
    { prompt: 'Tell me how you would start.', codes: [SLIP] },
    { prompt: 'Talk me through ten stitches.', codes: [SLIP, LOOSE, TIGHT] },
    { prompt: 'Which strand do you knit with?', codes: [YARN] },
  ]);
  assert.deepEqual(out.reply, ['That is 3 prompts.']);

  const refused = [
    ['', 'Write the prompt on the first line. Then, on each line after it, write one thing from your lists that an answer could show.'],
    ['Tell me how you would start.', 'Under the prompt, write what an answer could show: one thing from your lists on each line.'],
    ['Tell me how you would start.\nKnits beautifully', '"Knits beautifully" is not on your lists.'],
    ['Tell me how you would start.\n1, 9', '"1, 9" is not on your lists.'],
    ['ab\n1', 'The prompt needs 3 to 300 characters.'],
    [`${'x'.repeat(301)}\n1`, 'The prompt needs 3 to 300 characters.'],
  ];
  for (const [say, problem] of refused) {
    const no = answer(start, say);
    assert.equal(no.ok, false, say);
    assert.deepEqual(no.reply, [problem]);
    assert.deepEqual(no.draft, start.draft, 'a refused answer changes nothing');
  }
  const again = answer(out, 'tell me how you would start.\n2');
  assert.deepEqual([again.ok, again.reply], [false, ['That prompt is already on your list.']]);

  const twice = answer(start, 'Tell me how you would start.\n1\n\nTell me how you would start.\n2\n\nWhat is knitting?\nGuesses');
  assert.equal(twice.ok, true, 'the good prompt is kept when others in the same paste are not');
  assert.equal(twice.draft.prompts.length, 1);
  assert.deepEqual(twice.reply, ['Prompt 2: that prompt is already on your list.', 'Prompt 3: "Guesses" is not on your lists.', 'That is 1 prompt.']);

  const form = prompted(start, '  Tell me   how you would start. ', [SLIP, 'no-such-code', SLIP]);
  assert.deepEqual([form.ok, form.draft.prompts], [true, [{ prompt: 'Tell me how you would start.', codes: [SLIP] }]]);
  const empty = prompted(start, '', []);
  assert.deepEqual([empty.ok, empty.reply], [false, ['The prompt needs 3 to 300 characters.', 'Say what an answer could show: pick at least one thing from your lists.']]);
  assert.deepEqual(prompted(start, 'Tell me how you would start.', ['no-such-code']).reply, ['Say what an answer could show: pick at least one thing from your lists.']);

  // A prompt can name only so many things.
  const wide = play(['Many small things', 'debrief', 'Adults', 'Online', '12', 'A computer', 'en', Array.from({ length: MAX_CODES_PER_PROMPT + 1 }, (_, at) => `Thing number ${at + 1}`).join('\n'), 'skip', '1', 'keep', 'A new lesson']).out;
  assert.equal(wide.step, 'prompts');
  const all = wide.ask.codes.map((code) => code.value);
  assert.equal(all.length, MAX_CODES_PER_PROMPT + 1);
  const tooWide = prompted(wide, 'Tell me everything you know.', all);
  assert.deepEqual([tooWide.ok, tooWide.reply], [false, [`One prompt can name at most ${MAX_CODES_PER_PROMPT} things an answer could show. A prompt that wide is better as two.`]]);
  assert.equal(prompted(wide, 'Tell me everything you know.', all.slice(0, MAX_CODES_PER_PROMPT)).ok, true);

  // A debrief has an end.
  const many = answer(start, Array.from({ length: MAX_PROMPTS + 2 }, (_, at) => `Tell me about stitch number ${at + 1}.\n2\n5`).join('\n\n'));
  assert.equal(many.draft.prompts.length, MAX_PROMPTS);
  assert.deepEqual(many.reply, [`2 prompts were left out: a debrief can have at most ${MAX_PROMPTS}.`, `That is ${MAX_PROMPTS} prompts.`]);
  const full = answer(many, 'One more prompt for luck.\n2');
  assert.equal(full.ok, false);
  assert.deepEqual(full.draft, many.draft);
  assert.deepEqual(checkPlan(planOf({ ...many.draft, prompts_done: true })).errors.filter((error) => /prompt/i.test(error)), []);
});

test('a prompt that asks for a rating, or for yes or no, is kept and its author is told why to reword it', () => {
  assert.deepEqual([promptFlaw('Did you like the lesson?'), promptFlaw('How useful was that, out of ten?'), promptFlaw('Is the stitch tight?'), promptFlaw('Talk me through it.'), promptFlaw('Is it tight? How can you tell?')], ['rates', 'rates', 'yes-or-no', null, null]);
  const start = before('prompts', DEBRIEF_EXAMPLE);
  const yesNo = answer(start, 'Is a tight stitch a good stitch?\n2\n5');
  assert.equal(yesNo.ok, true);
  assert.equal(yesNo.draft.prompts.length, 1);
  assert.match(yesNo.reply[0], /^"Is a tight stitch a good stitch\?" can be answered with yes or no, which gives a learner little chance to show anything\. A prompt that opens "Tell me how" or "Talk me through" gets more\. It is kept for now\. A person would look at a plan with a prompt like this before it is listed, and you can remove it on the page\.$/);
  const rated = prompted(start, 'How confident do you feel about casting on?', [LOOSE]);
  assert.match(rated.reply[0], /asks the learner to rate the lesson or themselves\. That says how the lesson felt, and not what the learner can now say or do\./);
  const fine = prompted(start, 'How can you tell that a stitch is the right tightness?', [LOOSE]);
  assert.deepEqual(fine.reply, ['That is 1 prompt.']);
});

test('a prompt can be removed or added from the page, and the way can be changed without losing what was written', () => {
  const done = play(DEBRIEF_EXAMPLE).out;
  assert.equal(canReopen(done.draft, 'prompts'), true);
  assert.equal(canReopen(done.draft, 'way'), true);
  assert.equal(canReopen(done.draft, `first-test/${LOOSE}`), false, 'a debrief has no test to add a question to');
  assert.equal(canReopen(before('version', DEBRIEF_EXAMPLE).draft, 'prompts'), false, 'nothing can be opened ahead of its turn');
  assert.equal(canReopen(play(EXAMPLE).out.draft, 'prompts'), false, 'a lesson with tests has no prompts');

  // The claim still has two prompts for each thing, so the plan stays whole.
  const gone = turn({ draft: done.draft, remove: { prompt: 2 } });
  assert.deepEqual([gone.reply, gone.step, gone.draft.prompts.length, gone.check.ok], [['That prompt was removed.'], 'done', 5, true]);
  assert.deepEqual(gone.plan.debrief.prompts.map((prompt) => prompt.id), ['p1', 'p2', 'p3', 'p4', 'p5']);
  // One more, and the claim is a prompt short: the script asks for it.
  const short = turn({ draft: gone.draft, remove: { prompt: 1 } });
  assert.deepEqual([short.step, short.touched, short.progress.done], ['prompts', 'prompts', 10]);
  assert.ok(!('plan' in short) && !('check' in short));
  assert.match(short.ask.say.join(' '), /"Says the stitches must be loose enough to slide" is in your claim and needs 1 more prompt that could show it\./);
  const mended = prompted(short, 'What does a stitch that is too tight feel like on the needle?', [LOOSE, TIGHT]);
  assert.deepEqual([mended.step, mended.check.ok], ['done', true], 'the prompts were called enough before, so the script does not ask again');
  for (const remove of [{ prompt: 99 }, { prompt: -1 }, { prompt: '0' }, { prompt: 1.5 }, { prompt: null }, { prompts: 0 }, 'prompt']) {
    const same = turn({ draft: done.draft, remove });
    assert.deepEqual([same.step, same.reply, same.draft], ['done', [], done.draft]);
  }
  let none = done;
  for (let at = 0; at < 6; at += 1) none = turn({ draft: none.draft, remove: { prompt: 0 } });
  assert.deepEqual([none.step, none.draft.prompts, none.draft.prompts_done], ['prompts', [], false]);

  const open = turn({ draft: done.draft, step: 'prompts' });
  assert.deepEqual([open.step, open.reopened, open.ask.kind], ['prompts', true, 'prompt']);
  assert.deepEqual(open.draft, done.draft, 'opening a step changes nothing');
  const added = turn({ draft: done.draft, step: 'prompts', prompt: { prompt: 'What would you do differently on your next row?', codes: [LOOSE] } });
  assert.deepEqual([added.ok, added.step, added.plan.debrief.prompts.length], [true, 'done', 7]);

  // A list that changes takes the prompts that named only what is gone.
  const fewer = turn({ draft: done.draft, step: 'skills', say: 'Says the stitches must be loose enough to slide' });
  assert.match(fewer.reply.join(' '), /3 prompts could show only things that are no longer on your lists, so they were removed\./);
  assert.deepEqual(fewer.draft.prompts.map((prompt) => prompt.codes), [[LOOSE, TIGHT], [LOOSE, TIGHT], [LOOSE, TIGHT]]);
  assert.deepEqual([fewer.step, fewer.check.ok], ['done', true]);

  // From a debrief to tests and back again.
  const tests = turn({ draft: done.draft, step: 'way', say: 'Yes, with questions on a screen' });
  assert.deepEqual(tests.reply, ['Your prompts are kept in this draft in case you change back. They are not part of the plan while it uses tests.']);
  assert.deepEqual([tests.draft.way, tests.draft.prompts.length, tests.step], ['tests', 6, `first-test/${LOOSE}`]);
  assert.equal(tests.draft.statement, 'After the lesson, more learners get this right: Says the stitches must be loose enough to slide. Fewer make this mistake: Says to pull each stitch as tight as it will go.');
  assert.ok(!('debrief' in planOf(tests.draft)) && 'tests' in planOf(tests.draft));
  const back = turn({ draft: tests.draft, step: 'way', say: 'debrief' });
  assert.deepEqual([back.step, back.check.ok], ['done', true]);
  assert.deepEqual(back.plan, done.plan);

  const recipe = play(EXAMPLE).out;
  const told = turn({ draft: recipe.draft, step: 'way', say: 'no' });
  assert.equal(told.reply[1], 'Your test questions are kept in this draft in case you change back. They are not part of the plan while it uses a debrief.');
  assert.deepEqual([told.step, told.draft.forms.A.length, told.draft.forms.B.length], ['prompts', 4, 4]);
  assert.match(told.draft.statement, /^After the lesson, more learners' answers show these: /);
  assert.deepEqual(turn({ draft: told.draft, step: 'way', say: 'yes' }).plan, recipe.plan);
});

// --- Starting from a lesson that has been tried ---------------------------------------------

// What the service hands to the script: the id of a listed trial and its frozen plan. The
// questions of a tested lesson are sealed apart from its plan, so the script never sees them.
const listed = (plan, trial) => {
  const checked = checkPlan(plan);
  assert.deepEqual(checked.errors, []);
  return { trial, plan: checked.plan };
};
const KNITTING = listed(debriefPlan(), 'KN1TT1NG01');
const RECIPE = listed(examplePlan(), 'REC1PE0001');
const OWN_TABLE = ['Adults', 'At home', '6', 'A phone', 'English'];
const THE_REST = ['After 7 days', 'Yes, with credit to me (CC BY 4.0)', 'A made-up second teacher'];
const ONE_CHANGE = 'I changed the order of the two steps because I expect the explanation to land better after the cups.';
const say = (source, state, words) => turn({ draft: state.draft, step: state.step, say: words, source });

// Start from a listed lesson, then give a list of answers, each to the step the script is on.
function playFrom(source, answers) {
  let out = turn({ start: true, source });
  const turns = [out];
  for (const words of answers) {
    out = say(source, out, words);
    turns.push(out);
  }
  return { out, turns };
}

test('a listed lesson can be started from only if its author allows copying and it fits in the builder', () => {
  const knitting = seedFrom(KNITTING);
  assert.equal(seedProblem(KNITTING), null);
  assert.deepEqual([knitting.trial, knitting.way, knitting.title, knitting.author], ['KN1TT1NG01', 'debrief', 'Casting on: a first twenty minutes with the needles', 'A made-up example']);
  assert.deepEqual(knitting.lesson, { id: 'casting-on-in-twenty-minutes', version: '1' });
  assert.deepEqual(knitting.taxonomy, { id: 'first-knitting', version: '1' });
  assert.deepEqual(knitting.prompts, KNITTING.plan.debrief.prompts, 'the prompts of a debrief are carried over word for word, with their ids');
  assert.deepEqual(knitting.claimed, ['keeps-stitches-loose', 'pulls-every-stitch-tight']);
  assert.equal(knitting.statement, KNITTING.plan.claim.statement);
  assert.deepEqual(knitting.teaching, [{ text: 'worked example', move: 'worked-example', minutes: 10, codes: ['keeps-stitches-loose', 'pulls-every-stitch-tight'] }]);
  assert.equal(knitting.retest, 7);

  const recipe = seedFrom(RECIPE);
  assert.deepEqual([recipe.way, recipe.prompts, recipe.lesson.version], ['tests', [], '2']);
  assert.ok(!('tests' in RECIPE.plan), 'the plan of a listed trial carries no test questions, so none can be carried over');
  assert.equal(recipe.mistakes[0].description, 'Doubles the bottom number when doubling, or halves it when halving, so the amount goes the wrong way.');

  const cannot = (change, base = examplePlan) => {
    const plan = base();
    change(plan);
    const source = listed(plan, 'ABCDEFGH12');
    assert.equal(seedFrom(source), null);
    return seedProblem(source);
  };
  assert.equal(cannot((plan) => delete plan.lesson.licence), 'licence');
  assert.equal(
    cannot((plan) => {
      plan.marking = { method: 'external', second_marker_share: 0.2 };
      delete plan.tests;
    }),
    'marking',
  );
  assert.equal(
    cannot((plan) => {
      delete plan.lesson.parent;
      delete plan.lesson.twist;
      plan.lesson.made_from = 'REC1PE0001';
    }),
    'rerun',
  );
  // More things to be able to do than the builder holds.
  assert.equal(cannot((plan) => { for (let n = 0; n < MAX_SKILLS; n += 1) plan.taxonomy.codes.push({ id: `extra-skill-${n}`, label: `An extra skill, number ${n}`, kind: 'success' }); }), 'shape');
  // A teaching step that the builder could not show as words and read back as the same step.
  assert.equal(
    cannot((plan) => {
      plan.teaching[0].move = 'practice-round-2';
      delete plan.teaching[0].minutes;
    }),
    'shape',
  );
  for (const junk of [undefined, null, 5, 'x', [], {}, { trial: 'KN1TT1NG01' }, { trial: 'short', plan: KNITTING.plan }, { trial: 'KN1TT1NG01', plan: null }, { trial: 'KN1TT1NG01', plan: {} }]) {
    assert.equal(seedFrom(junk), null);
    assert.equal(seedProblem(junk), 'shape');
  }
});

test('a debrief lesson run again as it was ends in the same plan for another table', () => {
  const { out, turns } = playFrom(KNITTING, [...OWN_TABLE, 'Run it as it was', ...THE_REST]);
  for (const [at, each] of turns.entries()) assert.equal(each.ok, true, `answer ${at} was refused: ${each.reply.join(' ')}`);
  assert.deepEqual(turns.map((each) => each.step), ['age', 'setting', 'size', 'device', 'language', 'version', 'retest', 'licence', 'author', 'done'], 'only the author\'s own table and choices are asked about');
  assert.deepEqual(out.check, { ok: true, problems: [], warnings: [] });
  assert.deepEqual(out.progress, { done: 12, of: 12 });

  const first = turns[0];
  assert.equal(first.touched, 'lesson');
  assert.match(first.reply[0], /^You are starting from "Casting on: a first twenty minutes with the needles", by A made-up example\.$/);
  assert.match(first.reply.join(' '), /the claim and the prompts of the debrief\. They stay the same so that your result can be set beside the earlier one\./);
  assert.match(first.reply.join(' '), /Your plan will name the trial you started from\. That is the credit to its author\./);
  assert.deepEqual(first.progress, { done: 5, of: 12 });
  assert.deepEqual(first.draft.from.lesson, { id: 'casting-on-in-twenty-minutes', version: '1' });

  // The question about the version offers the two ways to go on, and cites its evidence.
  const asked = turns[5].ask;
  assert.deepEqual(asked.chips, [{ value: 'same', label: 'Run it as it was' }, { value: 'changed', label: 'Change one thing' }]);
  assert.deepEqual(asked.evidence, ['replication-rare-recipe-plus-one-twist']);
  assert.match(asked.say[0], /^Will you run "Casting on: a first twenty minutes with the needles" as it was, or change one thing\?$/);
  assert.match(turns[6].ask.say.join(' '), /The lesson you started from debriefed again after 7 days\./);

  const plan = out.plan;
  const source = KNITTING.plan;
  assert.deepEqual(plan.lesson, { id: 'casting-on-in-twenty-minutes', version: '1', made_from: 'KN1TT1NG01', licence: 'CC-BY-4.0' });
  assert.deepEqual(plan.taxonomy, source.taxonomy);
  assert.deepEqual(plan.claim, source.claim);
  assert.deepEqual(plan.debrief, source.debrief);
  assert.deepEqual(plan.teaching, source.teaching);
  assert.deepEqual(plan.marking, source.marking);
  assert.deepEqual(plan.table, { age_band: 'adult', setting: 'home', language_of_teaching: 'en', planned_size: 6, device: 'phone' });
  assert.equal(plan.author, 'A made-up second teacher');
  assert.equal(plan.title, source.title);
  const checked = checkPlan(plan);
  assert.deepEqual([checked.errors, checked.warnings], [[], []]);
  assert.deepEqual(madeFromProblems(checked.plan, source), [], 'registration would take it as the same lesson, run again');

  // The draft is the whole state here too, given the lesson it was started from.
  const seed = seedFrom(KNITTING);
  for (const each of turns) {
    const kept = copy(each.draft);
    assert.equal(stepOf(tidyDraft(kept, seed)), each.step);
    assert.deepEqual(tidyDraft(kept, seed), each.draft);
  }
  assert.deepEqual(turn({ draft: copy(out.draft), source: KNITTING }).plan, plan);
});

test('a tested lesson started from another gets two tests of its author\'s own, and with one change a new version', () => {
  const answers = [...OWN_TABLE.with(0, 'Children under 13'), 'Change one thing', ONE_CHANGE, ...EXAMPLE.slice(14, 24)];
  const { out: atTeaching, turns } = playFrom(RECIPE, answers);
  for (const [at, each] of turns.entries()) assert.equal(each.ok, true, `answer ${at} was refused: ${each.reply.join(' ')}`);
  assert.match(turns[0].reply.join(' '), /Its test questions are sealed and are not copied\. You will write two short tests of your own on the same things, so the two results can be compared only roughly\./);
  assert.match(turns[6].ask.say.join(' '), /The lists and the claim stay as they were\. Your change is in how you teach it\./);
  assert.match(turns[7].ask.say.join(' '), /The questions of the lesson you started from are sealed, so these are yours to write\./);

  // The teaching is asked for with the earlier steps filled in, ready to be changed.
  assert.equal(atTeaching.step, 'teaching');
  assert.equal(atTeaching.ask.value, 'worked example, 15\nexplanation, 5');
  assert.match(atTeaching.ask.say.join(' '), /Rewrite the step your change touches, and leave the others as they are\./);

  const { out } = playFrom(RECIPE, [...answers, 'explanation, 5\nworked example, 15\nA game with real measuring cups, 10', ...THE_REST]);
  assert.equal(out.step, 'done');
  assert.deepEqual(out.check, { ok: true, problems: [], warnings: [] });
  const plan = out.plan;
  const source = RECIPE.plan;
  assert.deepEqual(plan.lesson, { id: 'halving-and-doubling-a-recipe', version: '3', parent: '2', twist: ONE_CHANGE, made_from: 'REC1PE0001', licence: 'CC-BY-4.0' });
  assert.deepEqual(plan.taxonomy, source.taxonomy, 'the same list of codes, with its descriptions');
  assert.deepEqual(plan.claim, source.claim);
  assert.deepEqual(plan.teaching, [
    { codes: ['treats-bottom-like-top'], move: 'explanation', minutes: 5 },
    { codes: ['doubles-a-fraction', 'halves-a-fraction'], move: 'worked-example', minutes: 15 },
    { codes: ['doubles-a-fraction', 'halves-a-fraction', 'treats-bottom-like-top'], move: 'a-game-with-real-measuring-cups', minutes: 10 },
  ]);
  assert.deepEqual([plan.tests.A.items.length, plan.tests.B.items.length], [4, 4]);
  assert.ok(plan.tests.A.items.every((item) => source.taxonomy.codes.some((code) => code.id === item.codes[0])), 'the new questions are marked against the codes of the first lesson');
  const checked = checkPlan(plan);
  assert.deepEqual(checked.errors, []);
  assert.deepEqual(madeFromProblems(checked.plan, source), [], 'registration would take it as a new version of the same lesson');
});

test('what was carried over from a tried lesson cannot be changed', () => {
  const { out } = playFrom(KNITTING, [...OWN_TABLE, 'Run it as it was', ...THE_REST]);
  const draft = out.draft;

  // Whatever a browser puts in its place, the next turn puts back what the listed lesson says.
  const altered = copy(draft);
  altered.way = 'tests';
  altered.skills = [{ label: 'Something else altogether' }];
  altered.mistakes = [];
  altered.claimed = ['makes-a-slip-knot'];
  altered.statement = 'A different claim, typed into the browser and never registered.';
  altered.prompts = [{ prompt: 'A prompt the first lesson never asked.', codes: ['makes-a-slip-knot'] }];
  altered.teaching = [{ text: 'Something else', minutes: 99 }];
  altered.from = { ...altered.from, title: 'Not its title', author: 'Not its author', lesson: { id: 'another', version: '9' }, taxonomy: { id: 'another', version: '9' } };
  const back = turn({ draft: altered, source: KNITTING });
  assert.deepEqual(back.draft, draft);
  assert.deepEqual(back.plan, out.plan);
  // A browser cannot hand the script a lesson of its own making either: the service reads it
  // from the list of trials. Here, a draft that names another trial loses what it carried.
  const other = turn({ draft: { ...copy(draft), from: { ...draft.from, trial: 'ANOTHER123' } }, source: KNITTING });
  assert.equal(other.draft.from, null);
  assert.equal(other.draft.skills, null);

  for (const name of ['way', 'skills', 'mistakes', 'claim', 'statement', 'prompts', 'teaching']) {
    assert.equal(isCarried(draft, name), true, name);
    assert.equal(canReopen(draft, name), false, name);
    const tried = turn({ draft, step: name, say: 'Something else altogether', source: KNITTING });
    assert.deepEqual([tried.step, tried.reopened], ['done', false], `"${name}" cannot be opened again`);
    assert.deepEqual(tried.draft, draft);
  }
  for (const name of ['topic', 'age', 'setting', 'size', 'device', 'language', 'version', 'retest', 'licence', 'author']) {
    assert.equal(isCarried(draft, name), false, name);
    assert.equal(canReopen(draft, name), true, name);
  }
  const removed = turn({ draft, remove: { prompt: 0 }, source: KNITTING });
  assert.deepEqual(removed.reply, ['The prompts were carried over from the lesson you started from, and stay as they are.']);
  assert.deepEqual(removed.draft, draft);

  // The trial can be given a title of its own. The lesson keeps its id, so the two stay linked.
  const renamed = turn({ draft, step: 'topic', say: 'Casting on at the kitchen table', source: KNITTING });
  assert.equal(renamed.plan.title, 'Casting on at the kitchen table');
  assert.equal(renamed.plan.lesson.id, 'casting-on-in-twenty-minutes');

  // With one thing changed, the teaching is the author's own again, and asked for afresh.
  const changed = turn({ draft, step: 'version', say: 'Change one thing', source: KNITTING });
  assert.equal(changed.step, 'twist');
  assert.equal(changed.draft.teaching, null);
  assert.equal(isCarried(changed.draft, 'teaching'), false);
  assert.equal(changed.draft.parent, '1');
  assert.equal(isCarried(changed.draft, 'parent'), true, 'the earlier version is the one started from, and is not asked for');
  // Back to running it as it was: the one change is dropped and the earlier teaching returns.
  const twisted = say(KNITTING, changed, ONE_CHANGE);
  const again = turn({ draft: twisted.draft, step: 'version', say: 'Run it as it was', source: KNITTING });
  assert.deepEqual([again.draft.kind, again.draft.twist, again.draft.parent], ['same', null, null]);
  assert.deepEqual(again.draft.teaching, draft.teaching);

  // An ordinary draft carries nothing over, so nothing in it is locked.
  const ordinary = play(DEBRIEF_EXAMPLE).out.draft;
  assert.equal(ordinary.from, null);
  for (const name of ['way', 'skills', 'prompts', 'teaching']) assert.equal(isCarried(ordinary, name), false);
});

test('a claim that was carried over is never set aside to make two uneven tests fit', () => {
  const upToSecondTest = [...OWN_TABLE.with(0, 'Children under 13'), 'Run it as it was', ...EXAMPLE.slice(14, 20)];
  let { out } = playFrom(RECIPE, upToSecondTest);
  assert.equal(out.step, 'second-test/doubles-a-fraction');
  for (const question of UNMARKED) out = say(RECIPE, out, question);
  assert.equal(out.step, 'balance');
  assert.deepEqual(out.ask.chips.map((chip) => chip.value), ['second', 'both'], 'watching the mistake without a claim is not offered');
  const refused = say(RECIPE, out, 'Watch it without a claim');
  assert.equal(refused.ok, false);
  assert.match(refused.reply.join(' '), /The claim was carried over from the lesson you started from, and stays as it is\./);
  assert.deepEqual(refused.draft.claimed, ['doubles-a-fraction', 'halves-a-fraction', 'treats-bottom-like-top']);
  assert.equal(say(RECIPE, out, 'Write the second test again').step, 'second-test/doubles-a-fraction');
});

test('a draft whose lesson can no longer be read goes on without what it carried over', () => {
  const { out } = playFrom(RECIPE, [...OWN_TABLE, 'Change one thing', ONE_CHANGE, ...EXAMPLE.slice(14, 24)]);
  assert.equal(out.draft.forms.A.length, 4);
  for (const source of [undefined, null, { trial: 'REC1PE0001', plan: null }, KNITTING]) {
    const lost = turn({ draft: copy(out.draft), source });
    assert.equal(lost.ok, true);
    assert.match(lost.reply.join(' '), /could not be read from the list of trials\. Its lists, its claim and its prompts have been taken out of the draft, with any test questions written for them, and the draft no longer names it\. Your answers about your own table are kept\./);
    const draft = lost.draft;
    assert.deepEqual([draft.from, draft.skills, draft.mistakes, draft.claimed, draft.statement, draft.kind, draft.parent, draft.twist, draft.teaching], [null, null, null, null, null, null, null, null, null]);
    assert.deepEqual([draft.forms.A.length, draft.forms.B.length, draft.prompts.length], [0, 0, 0]);
    assert.deepEqual([draft.title, draft.way, draft.age_band, draft.setting, draft.size, draft.device, draft.language], ['Halving and doubling a recipe', 'tests', 'adult', 'home', 6, 'phone', 'en']);
    assert.equal(lost.step, 'skills', 'the script asks for the lists, as it would of anyone');
    assert.ok(!('made_from' in planOf(draft).lesson));
    // Said once: the draft that comes back is an ordinary one.
    assert.deepEqual(turn({ draft: copy(draft), source }).reply, []);
  }
});

test('starting needs a listed lesson the script can read, and reads nothing else in that turn', () => {
  const ordinary = before('claim').draft;
  for (const source of [undefined, null, {}, { trial: 'ABCDEFGH12', plan: {} }]) {
    const out = turn({ start: true, source, draft: copy(ordinary), say: 'Adults' });
    assert.equal(out.ok, false);
    assert.deepEqual(out.reply, ['That lesson cannot be started from here.']);
    assert.deepEqual(out.draft, ordinary, 'the draft in hand is left alone');
  }
  // Anything but true is not a request to start.
  for (const start of [false, null, 'yes', 1, 'KN1TT1NG01', {}]) {
    const out = turn({ start, source: KNITTING, draft: copy(ordinary) });
    assert.deepEqual([out.ok, out.draft.from], [true, null]);
    assert.deepEqual(out.draft, ordinary);
  }
  // A start takes the place of the draft in hand, and says so. The answer sent with it is not read.
  const out = turn({ start: true, source: KNITTING, draft: copy(ordinary), say: 'Adults', step: 'age' });
  assert.equal(out.ok, true);
  assert.equal(out.draft.from.trial, 'KN1TT1NG01');
  assert.equal(out.draft.age_band, null);
  assert.equal(out.reply.at(-1), 'The draft you had before is set aside. Undo brings it back.');
  assert.ok(!turn({ start: true, source: KNITTING }).reply.includes('The draft you had before is set aside. Undo brings it back.'));
});

test('nothing in a listed lesson, or in a draft started from one, makes a turn fail', () => {
  const junk = [undefined, null, 0, 1, -1, 1e9, 0.5, NaN, '', 'x', true, false, [], [null], [{}], {}, { A: 1 }, '__proto__', 'x'.repeat(5000)];
  const wholeFrom = (out, source, what) => {
    assert.equal(typeof out.step, 'string', what);
    assert.ok(Array.isArray(out.reply) && Array.isArray(out.ask.say) && out.ask.say.length > 0, what);
    assert.ok(out.reopened || out.step === stepOf(out.draft), what);
    assert.deepEqual(tidyDraft(copy(out.draft), seedFrom(source)), out.draft, what);
    assert.doesNotThrow(() => checkPlan(planOf(out.draft)), what);
  };
  for (const [source, answers] of [[KNITTING, [...OWN_TABLE, 'Run it as it was', ...THE_REST]], [RECIPE, [...OWN_TABLE, 'Change one thing', ONE_CHANGE, ...EXAMPLE.slice(14, 24), 'skip', ...THE_REST]]]) {
    const states = playFrom(source, answers).turns;
    const made = states.at(-1).draft;
    assert.equal(states.at(-1).step, 'done');
    for (const key of Object.keys(made)) {
      for (const value of junk) wholeFrom(turn({ draft: { ...copy(made), [key]: value }, source }), source, `a started draft whose "${key}" is ${JSON.stringify(value) ?? String(value)}`);
    }
    for (const key of Object.keys(made.from)) {
      for (const value of junk) wholeFrom(turn({ draft: { ...copy(made), from: { ...copy(made.from), [key]: value } }, source }), source, `a started draft whose "from.${key}" is ${JSON.stringify(value) ?? String(value)}`);
    }
    for (const value of junk) {
      wholeFrom(turn({ draft: copy(made), source: value }), value, 'a junk source');
      wholeFrom(turn({ draft: copy(made), source: { trial: value, plan: value } }), null, 'a source with junk parts');
      wholeFrom(turn({ draft: copy(made), source, start: value, say: value, step: value, remove: value, question: value, prompt: value }), source, 'junk in every field at once');
    }
    // Junk anywhere in the plan of the lesson itself. It either cannot be started from, or it
    // gives a draft that is whole.
    for (const key of Object.keys(source.plan)) {
      for (const value of junk) {
        const broken = { trial: source.trial, plan: { ...copy(source.plan), [key]: value } };
        wholeFrom(turn({ start: true, source: broken }), broken, `a source whose "${key}" is ${JSON.stringify(value) ?? String(value)}`);
        wholeFrom(turn({ draft: copy(made), source: broken }), broken, `a draft whose source has a junk "${key}"`);
      }
    }
    const deeper = [
      (plan, value) => (plan.taxonomy.codes = value),
      (plan, value) => (plan.taxonomy.codes[0] = value),
      (plan, value) => (plan.taxonomy.codes[0].id = value),
      (plan, value) => (plan.taxonomy.codes[0].label = value),
      (plan, value) => (plan.taxonomy.codes[0].kind = value),
      (plan, value) => (plan.taxonomy.codes.at(-1).description = value),
      (plan, value) => (plan.taxonomy.id = value),
      (plan, value) => (plan.taxonomy.version = value),
      (plan, value) => (plan.claim.primary_codes = value),
      (plan, value) => (plan.claim.primary_codes[0] = value),
      (plan, value) => (plan.claim.statement = value),
      (plan, value) => (plan.teaching[0] = value),
      (plan, value) => (plan.teaching[0].move = value),
      (plan, value) => (plan.teaching[0].minutes = value),
      (plan, value) => (plan.teaching[0].codes = value),
      (plan, value) => (plan.lesson.id = value),
      (plan, value) => (plan.lesson.version = value),
      (plan, value) => (plan.lesson.licence = value),
      (plan, value) => (plan.lesson.made_from = value),
      (plan, value) => (plan.design.retest_after_days = value),
      (plan, value) => (plan.table.language_of_teaching = value),
      (plan, value) => (plan.marking.method = value),
      (plan, value) => (plan.debrief = { prompts: value }),
      (plan, value) => (plan.debrief = { prompts: [value, value] }),
      (plan, value) => (plan.debrief = { prompts: [{ id: value, prompt: value, codes: value }] }),
    ];
    for (const change of deeper) {
      for (const value of junk) {
        const broken = { trial: source.trial, plan: copy(source.plan) };
        change(broken.plan, value);
        wholeFrom(turn({ start: true, source: broken }), broken, `a source changed by ${change}, with ${JSON.stringify(value) ?? String(value)}`);
      }
    }
    const sayings = ['', ' ', '\n\n', '*', '>>', 'x', '0', '-1', '999999', 'null', 'all', 'keep', 'skip', 'enough', 'same', 'changed', 'watch', '<script>alert(1)</script>', '1\n2\n3', 'x'.repeat(30_000), 'Q?\n* a\nb'];
    for (const state of states) {
      for (const words of sayings) {
        const out = say(source, state, words);
        wholeFrom(out, source, `"${words.slice(0, 20)}" at ${state.step}`);
        if (!out.ok) assert.deepEqual(out.draft, state.draft, `a refused answer changed the draft at ${state.step}`);
      }
    }
  }
});
