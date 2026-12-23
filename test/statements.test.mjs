import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkPlan, kindsOf } from '../src/protocol/plan.mjs';
import { durationOf, readStatement, Refused, secondsOf, testStatement, useStatement, X_CLOCK, X_FORM, X_OBSERVATIONS } from '../src/protocol/statements.mjs';
import { examplePlan } from '../tools/world.mjs';

const kinds = kindsOf(checkPlan(examplePlan()).plan);
const context = { trialId: 'TRIAL00000', kinds, today: '2026-12-23' };
const good = () =>
  testStatement({
    host: 'https://app.example',
    trialId: 'TRIAL00000',
    learner: '4K7Q2XMD',
    test: 1,
    form: 'A',
    seconds: 95,
    observations: [
      { code: 'doubles-a-fraction', opportunities: 4, count: 3 },
      { code: 'treats-bottom-like-top', opportunities: 8, count: 2 },
    ],
  });
const refused = (change, pattern) => {
  const statement = good();
  change(statement);
  assert.throws(() => readStatement(statement, context), (error) => error instanceof Refused && pattern.test(error.message), `expected a refusal matching ${pattern}`);
};

test('a test statement is read into a record of codes and counts', () => {
  assert.deepEqual(readStatement(good(), context), {
    kind: 'test',
    id: null,
    learner: '4K7Q2XMD',
    test: 1,
    form: 'A',
    observations: [
      { code: 'doubles-a-fraction', opportunities: 4, count: 3 },
      { code: 'treats-bottom-like-top', opportunities: 8, count: 2 },
    ],
    seconds: 95,
    day: '2026-12-23',
  });
});

test('a statement that carries anything about the learner beyond a code is refused whole', () => {
  refused((statement) => (statement.result.response = 'two thirds of a cup'), /"result" has "response"/);
  refused((statement) => (statement.result.score = { raw: 3 }), /"result" has "score"/);
  refused((statement) => (statement.actor.name = 'Sam Example'), /"actor" has "name"/);
  refused((statement) => (statement.actor.mbox = 'mailto:sam@example.org'), /"actor" has "mbox"/);
  refused((statement) => (statement.actor.account.name = 'sam@example.org'), /must be a learner code/);
  refused((statement) => (statement.context = { extensions: { note: 'struggled' } }), /The statement has "context"/);
  refused((statement) => (statement.attachments = []), /The statement has "attachments"/);
  refused((statement) => (statement.object.definition = { name: { en: 'x' } }), /"object" has "definition"/);
  refused((statement) => (statement.result.extensions['urn:other:essay'] = 'text'), /"result.extensions" has "urn:other:essay"/);
  refused((statement) => (statement.result.extensions[X_OBSERVATIONS][0].evidence = 'she wrote 2\/6'), /An observation has "evidence"/);
});

test('codes and counts have to make sense', () => {
  refused((statement) => (statement.result.extensions[X_OBSERVATIONS][0].code = 'not-a-code'), /not a code of this trial/);
  refused((statement) => (statement.result.extensions[X_OBSERVATIONS][0].count = 5), /"count" must be a whole number from 0 to "opportunities"/);
  refused((statement) => (statement.result.extensions[X_OBSERVATIONS][0].opportunities = 0), /"opportunities"/);
  refused((statement) => (statement.result.extensions[X_OBSERVATIONS][1].code = 'doubles-a-fraction'), /listed twice/);
  refused((statement) => (statement.result.extensions[X_OBSERVATIONS] = []), /must list between 1 and 4 codes/);
  refused((statement) => (statement.result.extensions[X_FORM] = 'Z'), /must be one of/);
});

test('the rest of the shape is checked', () => {
  refused((statement) => (statement.verb.id = 'http://adlnet.gov/expapi/verbs/attempted'), /"verb.id" must be/);
  refused((statement) => (statement.object.id = 'urn:ktp:trial:OTHER00000:test:1'), /"object.id" must be/);
  refused((statement) => (statement.object.id = 'urn:ktp:trial:TRIAL00000:test:4'), /"object.id" must be/);
  refused((statement) => (statement.result.duration = 'ten minutes'), /ISO 8601 duration/);
  refused((statement) => (statement.result.completion = false), /"result.completion"/);
  refused((statement) => (statement.timestamp = '2026-12-25T10:00:00Z'), /in the future/);
  refused((statement) => (statement.timestamp = 'yesterday'), /ISO 8601/);
  refused((statement) => (statement.id = 'not-a-uuid'), /UUID/);
  assert.throws(() => readStatement([], context), Refused);
  assert.throws(() => readStatement(null, context), Refused);
});

test('the time of day is dropped and the day is kept', () => {
  const statement = good();
  statement.timestamp = '2026-12-20T23:59:59+02:00';
  statement.id = '0F8FAD5B-D9CB-469F-A165-70867728950E';
  const record = readStatement(statement, context);
  assert.equal(record.day, '2026-12-20');
  assert.equal(record.id, '0f8fad5b-d9cb-469f-a165-70867728950e');
  assert.ok(!JSON.stringify(record).includes('23:59'));
});

test('time spent is read with the clock that measured it', () => {
  const statement = useStatement({ host: 'https://app.example', trialId: 'TRIAL00000', learner: '4K7Q2XMD', clock: 'app', seconds: 1500 });
  assert.deepEqual(readStatement(statement, context), { kind: 'use', id: null, learner: '4K7Q2XMD', clock: 'app', seconds: 1500, day: '2026-12-23' });
  statement.result.extensions[X_CLOCK] = 'sundial';
  assert.throws(() => readStatement(statement, context), /which clock measured the time/);
  delete statement.result.extensions[X_CLOCK];
  assert.throws(() => readStatement(statement, context), Refused);
  const noTime = useStatement({ host: 'https://app.example', trialId: 'TRIAL00000', learner: '4K7Q2XMD', clock: 'phone', seconds: 60 });
  delete noTime.result.duration;
  assert.throws(() => readStatement(noTime, context), /needs "result.duration"/);
});

test('durations are read in whole seconds', () => {
  assert.equal(secondsOf('PT12M30S'), 750);
  assert.equal(secondsOf('PT1H'), 3600);
  assert.equal(secondsOf('P1DT2H'), 93600);
  assert.equal(secondsOf('P2W'), 1209600);
  assert.equal(secondsOf('PT0.4S'), 0);
  assert.equal(secondsOf(durationOf(95.4)), 95);
  for (const bad of ['P', 'PT', '12 minutes', 'PT-5M', 'P2Y', 600, null, 'P999W']) assert.equal(secondsOf(bad), null, String(bad));
});
