// The builder's script: that a whole conversation ends in a plan registration would accept,
// that the two tests are kept even, that an answer can be changed afterwards, and that
// nothing a browser can send makes a turn fail. Every lesson here is made up.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXAMPLE } from '../src/builder/example.mjs';
import { CITED, FEWEST_QUESTIONS, MAX_SKILLS, PARTS, askFor, canReopen, emptyDraft, planOf, stepOf, tidyDraft, turn, uneven } from '../src/builder/script.mjs';
import { MAX_PRIMARY, checkPlan } from '../src/protocol/plan.mjs';
import { FEWEST_WHO_CAN_TELL } from '../src/protocol/report.mjs';
import { MIN_GROUP } from '../src/protocol/result.mjs';
import { CARDS } from '../src/worker/knowledge.mjs';

const DOUBLES = 'doubles-a-fraction-correctly';
const HALVES = 'halves-a-fraction-correctly';
const BOTTOM = 'treats-the-bottom-number-like-the-top-number';
const BOTH = 'changes-the-top-and-the-bottom-together';
const copy = (value) => JSON.parse(JSON.stringify(value));
const answer = (state, say) => turn({ draft: state.draft, say, step: state.step });
const ask = (state, question) => turn({ draft: state.draft, question, step: state.step });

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

// The made-up lesson, stopped just before the named step is answered.
function before(name) {
  let out = turn({});
  for (const say of EXAMPLE) {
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
  assert.deepEqual(plan.lesson, { id: 'halving-and-doubling-a-recipe', version: '2', parent: '1', twist: EXAMPLE[12], licence: 'CC-BY-4.0' });
  assert.deepEqual(plan.taxonomy.codes.map((code) => [code.id, code.kind]), [[DOUBLES, 'success'], [HALVES, 'success'], [BOTTOM, 'error'], [BOTH, 'error']]);
  assert.deepEqual(plan.claim.primary_codes, [DOUBLES, HALVES, BOTTOM]);
  assert.deepEqual(plan.table, { age_band: 'under-13', setting: 'home', language_of_teaching: 'en', planned_size: 12, device: 'phone' });
  assert.deepEqual(plan.design, { forms: 'crossed', comparison: 'none', retest_after_days: 7 });
  assert.deepEqual(plan.marking, { method: 'self' });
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
  let out = play(['Telling the time', 'Adults', 'Online', '30', 'A computer', 'en', 'Reads an analogue clock to five minutes', 'skip']).out;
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

  const repeat = answer(start, EXAMPLE[13]);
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
  let out = play(['Rounding to the nearest ten', 'Adults', 'At work', '20', 'A computer', 'English', 'Rounds a number to the nearest ten', 'Rounds a five down', '2', 'keep', 'A new lesson']).out;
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
  assert.deepEqual(said('twist', EXAMPLE[12]).reply, []);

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
  const six = play([...EXAMPLE.slice(0, 6), 'One thing\nTwo things\nThree things', 'First slip\nSecond slip\nThird slip']).out;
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
    whole(turn({ draft: done, say: value, step: value, remove: value, question: value }), 'junk in every field at once');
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
});

test('every evidence card the builder cites exists, and the example passes every question that cites one', () => {
  assert.ok(CITED.length >= 10);
  for (const id of CITED) assert.ok(CARDS.has(id), `no evidence card called ${id}`);
  const met = new Set(play(EXAMPLE).turns.flatMap((each) => each.ask.evidence ?? []));
  assert.deepEqual([...met].toSorted(), CITED.toSorted());
  assert.deepEqual(askFor('topic', emptyDraft()).evidence, undefined);
  assert.equal(FEWEST_QUESTIONS, 2, 'the plan checker asks for at least 2 chances for a claimed code');
});
