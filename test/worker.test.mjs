// The whole service, run the way it runs in production: real requests to the Worker, and the
// real SQL underneath. Every learner here is made up.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashOf, showCode } from '../src/protocol/canonical.mjs';
import { testStatement, useStatement } from '../src/protocol/statements.mjs';
import { MOST_TRIED } from '../src/worker/build.mjs';
import * as entry from '../src/worker/index.mjs';
import { LATER_SHOWN } from '../src/worker/pages.mjs';
import { ADMIN_KEY, debriefPlan, examplePlan, makeWorld, ORIGIN, right, wrongWith } from '../tools/world.mjs';

const MISTAKE = wrongWith('treats-bottom-like-top');
const rows = async (world, sql) => (await world.db.prepare(sql).all()).results;
const count = async (world, table) => (await rows(world, `SELECT COUNT(*) AS n FROM ${table}`))[0].n;
const tally = (list, key) => list.reduce((counts, entry) => ({ ...counts, [entry[key]]: (counts[entry[key]] ?? 0) + 1 }), {});
const passAll = async ({ lines }) => Object.fromEntries(lines.map((line) => [line.id, { outcome: 'pass' }]));

function adultPlan(change = () => {}) {
  const plan = examplePlan();
  plan.table.age_band = 'adult';
  plan.design = { forms: 'crossed', comparison: 'none' };
  change(plan);
  return plan;
}

function externalPlan() {
  return adultPlan((plan) => {
    plan.marking = { method: 'external', second_marker_share: 0.2 };
    delete plan.tests;
  });
}

const HOST = 'https://app.example';
const sent = (trial, learner, test, form, observations = { 'doubles-a-fraction': [1, 4], 'halves-a-fraction': [2, 4], 'treats-bottom-like-top': [5, 8] }) =>
  testStatement({
    host: HOST,
    trialId: trial.trial_id,
    learner,
    test,
    form,
    seconds: 300,
    observations: Object.entries(observations).map(([code, [n, opportunities]]) => ({ code, opportunities, count: n })),
  });

test('registration is closed to the public until accounts exist', async () => {
  const world = makeWorld({ open: false });
  const refused = await world.call('/v1/trials', { method: 'POST', body: examplePlan() });
  assert.equal(refused.status, 403);
  assert.match(refused.data.error, /not open to everyone yet/);
  assert.equal((await world.call('/v1/trials', { method: 'POST', body: examplePlan(), admin: 'a-guess-at-the-admin-key-000000000000' })).status, 403);
  assert.equal((await world.call('/v1/trials', { method: 'POST', body: examplePlan(), admin: true })).status, 201);
  assert.equal(await count(world, 'trials'), 1);
});

test('a plan with problems is refused, and every problem is listed', async () => {
  const world = makeWorld();
  const plan = examplePlan();
  plan.title = '';
  plan.claim.primary_codes = ['not-a-code'];
  plan.learner_names = ['Sam Example'];
  const refused = await world.call('/v1/trials', { method: 'POST', body: plan });
  assert.equal(refused.status, 422);
  assert.equal(refused.data.problems.length, 3);
  assert.equal((await world.call('/v1/trials', { method: 'POST', body: '{"protocol":' })).status, 400);
  assert.equal((await world.call('/v1/trials', { method: 'POST', body: JSON.stringify({ padding: 'x'.repeat(300_001) }) })).status, 413);
  assert.equal(await count(world, 'trials'), 0, 'nothing was registered');
});

test('a whole trial: register, test, teach, test, close, then the later test', async () => {
  const world = makeWorld();
  const plan = examplePlan();
  const trial = await world.register(plan);
  const id = trial.trial_id;

  // Registered and frozen at once, but not shown in public until it is approved.
  assert.match(id, /^[0-9A-HJKMNP-TV-Z]{10}$/);
  assert.match(trial.trial_key, /^ktp_[0-9A-HJKMNP-TV-Z]{32}$/);
  assert.equal(trial.registered_on, '2026-12-23');
  assert.equal(trial.listing, 'held', 'learners under 13, so a person decides');
  const hidden = await world.call(`/v1/trials/${id}`);
  assert.equal(hidden.data.plan, undefined);
  assert.equal(hidden.data.registration_hash, trial.registration_hash, 'the fingerprint is public from the first moment');
  assert.equal((await world.call('/v1/registry')).data.count, 0);
  assert.equal((await world.call(`/v1/trials/${id}/result`)).status, 404);
  const hiddenPage = await world.call(`/trials/${id}`);
  assert.equal(hiddenPage.status, 200);
  assert.ok(!hiddenPage.text.includes(plan.title));
  const own = await world.call(`/v1/trials/${id}`, { key: trial.trial_key });
  assert.equal(own.data.plan.title, plan.title, 'the key holder can always read their own plan');
  assert.equal(own.data.listing, 'held');

  // A person lists it.
  assert.equal((await world.list(trial)).status, 200);
  const shown = await world.call(`/v1/trials/${id}`);
  assert.equal(shown.data.listing, 'listed');
  assert.equal(await hashOf({ plan: shown.data.plan, registered_on: shown.data.registered_on }), trial.registration_hash, 'anyone can work the fingerprint out again');
  assert.match(shown.data.plan.tests_hash, /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(shown.data).includes('How much oil'), 'the questions are never published');
  assert.ok(!JSON.stringify(shown.data).includes(trial.trial_key));
  const listedRow = (await world.call('/v1/registry')).data.trials[0];
  assert.deepEqual([listedRow.trial_id, listedRow.status, listedRow.finished, listedRow.claim], [id, 'open', null, null]);

  // Twelve code numbers. We never learn whose they are.
  const learners = await world.enrol(trial, 12);
  assert.equal(new Set(learners.map((learner) => learner.code)).size, 12);
  assert.ok(learners.every((learner) => /^[0-9A-HJKMNP-TV-Z]{8}$/.test(learner.code)));
  assert.deepEqual(tally(learners, 'first_form'), { A: 6, B: 6 });
  assert.equal(learners[0].tests[1], `${ORIGIN}/t/${id}/${learners[0].code}/1`);
  assert.ok(learners[0].tests[3], 'the plan has a later test');

  // Test 2 cannot come first.
  assert.match((await world.call(`/t/${id}/${learners[0].code}/2`)).text, /Test 1 comes first/);

  // The test page: framed by the app, marked here, and it does not give the answers away.
  const page = await world.call(`/t/${id}/${learners[0].code}/1`);
  assert.equal(page.status, 200);
  assert.equal(page.text.match(/<fieldset>/g).length, 8);
  assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
  assert.doesNotMatch(page.headers.get('content-security-policy'), /frame-ancestors/);
  assert.equal(page.headers.get('x-robots-tag'), 'noindex');
  assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(page.headers.get('cache-control'), 'no-store');

  // Test 1: everyone treats the bottom number like the top number.
  for (const learner of learners) {
    const done = await world.sit(plan, learner.tests[1], MISTAKE);
    assert.equal(done.form, learner.first_form);
    assert.match(done.text, /You got 0 of 8\./);
    assert.match(done.text, /data-ktp-event="test-completed"/);
    assert.match(done.text, /<script src="\/assets\/test\.js"><\/script>/);
    assert.doesNotMatch(done.text, /<nav/, 'a page shown inside an app has no site menu to wander off into');
  }
  const again = await world.call(`/t/${id}/${learners[0].code}/1`, { method: 'POST', form: { a1: '1' } });
  assert.match(again.text, /You have already done this test/);
  assert.equal(await count(world, 'observations'), 12 * 4, 'the second hand-in changed nothing');

  // While the trial runs nobody can see how it is going, the maker included.
  const early = await world.call(`/v1/trials/${id}/result`, { key: trial.trial_key });
  assert.equal(early.data.result, undefined);
  assert.match(early.data.note, /Until then nobody can see it, the maker included/);
  assert.equal((await world.call(`/v1/trials/${id}/report`, { key: trial.trial_key })).status, 409);

  // A test marked on the page cannot also be sent in.
  const cheat = await world.call(`/v1/trials/${id}/statements`, { method: 'POST', key: trial.trial_key, body: sent(trial, learners[0].code, 2, 'B') });
  assert.equal(cheat.status, 422);
  assert.match(cheat.data.problems[0].problem, /marked on the test page/);

  // Time on the app arrives as statements. The same statement sent twice counts once.
  const use = useStatement({ host: HOST, trialId: id, learner: learners[0].code, clock: 'app', seconds: 1500 });
  use.id = '0f8fad5b-d9cb-469f-a165-70867728950e';
  assert.equal((await world.call(`/v1/trials/${id}/statements`, { method: 'POST', key: trial.trial_key, body: [use] })).status, 200);
  assert.equal((await world.call(`/v1/trials/${id}/statements`, { method: 'POST', key: trial.trial_key, body: use })).status, 200);
  assert.equal(await count(world, 'use_records'), 1);

  // Test 2, on the other form. Nine have learned it, one has not, and two do not come back.
  for (const learner of learners.slice(0, 9)) {
    const done = await world.sit(plan, learner.tests[2], right);
    assert.notEqual(done.form, learner.first_form, 'Test 2 is on fresh questions');
    assert.match(done.text, /You got 8 of 8\./);
  }
  await world.sit(plan, learners[9].tests[2], MISTAKE);
  await world.call(`/t/${id}/${learners[10].code}/2`);
  assert.match((await world.call(`/t/${id}/${learners[0].code}/3`)).text, /It opens in 7 days\./);

  // Closing needs the key, works the result out once, and fixes it.
  const noKey = await world.call(`/v1/trials/${id}/close`, { method: 'POST' });
  assert.equal(noKey.status, 401);
  assert.equal(noKey.headers.get('www-authenticate'), 'Bearer');
  const closed = await world.call(`/v1/trials/${id}/close`, { method: 'POST', key: trial.trial_key });
  assert.equal(closed.status, 200);
  assert.equal(closed.data.status, 'main-closed');
  const result = closed.data.result;
  assert.deepEqual(result.people, { planned: 12, enrolled: 12, took_test_1: 12, took_test_2: 10, finished: 10, missing: 2 });
  assert.equal(result.claim.verdict, 'held');
  const doubling = result.codes.find((code) => code.code === 'doubles-a-fraction');
  assert.deepEqual([doubling.improved, doubling.same, doubling.worse], [9, 1, 0]);
  assert.equal(doubling.verdict, 'improved');
  assert.equal(doubling.worst_case.verdict, 'cannot-tell', 'and the result says so when the missing learners could overturn it');
  assert.equal(result.registration_hash, trial.registration_hash);
  assert.equal(await hashOf(result), closed.data.result_hash, 'anyone can check the published result against its fingerprint');

  // A published result is never changed.
  const twice = await world.call(`/v1/trials/${id}/close`, { method: 'POST', key: trial.trial_key });
  assert.equal(twice.status, 409);
  assert.match(twice.data.error, /later-test/);
  assert.match((await world.call(`/t/${id}/${learners[11].code}/2`)).text, /This trial has finished/);
  assert.equal((await world.call(`/v1/trials/${id}/learners`, { method: 'POST', key: trial.trial_key, body: { count: 1 } })).status, 409);
  assert.equal((await world.call(`/v1/trials/${id}/statements`, { method: 'POST', key: trial.trial_key, body: use })).status, 422);
  const published = await world.call(`/v1/trials/${id}/result`);
  assert.deepEqual(published.data.result, result);
  assert.equal(published.data.retest, null);
  const row = (await world.call('/v1/registry')).data.trials[0];
  assert.deepEqual([row.status, row.finished, row.claim], ['main-closed', 10, 'held']);

  // The public page shows the result and no learner.
  const publicPage = await world.call(`/trials/${id}`);
  assert.match(publicPage.text, /The claim held: every claimed code improved\./);
  assert.match(publicPage.text, /9 of 10 learners did better at Test 2 than at Test 1/);
  assert.match(publicPage.text, /taught in English, on a phone/, 'the language is named, not shown as a tag');
  assert.match(publicPage.text, /2 learners took Test 1 and not Test 2\. If every one of them had got worse on this, the verdict would be: cannot tell\./);
  for (const learner of learners) assert.ok(!publicPage.text.includes(learner.code) && !publicPage.text.includes(learner.shown_as));
  assert.match(publicPage.headers.get('content-security-policy'), /frame-ancestors 'none'/);

  // The educator's report is private to the key holder, by the API and on the page.
  const report = await world.call(`/v1/trials/${id}/report`, { key: trial.trial_key });
  assert.equal(report.status, 200);
  assert.ok(report.data.suggestions.length >= 1 && report.data.suggestions.length <= 3);
  assert.equal((await world.call(`/v1/trials/${id}/report`)).status, 401);
  assert.match((await world.call(`/trials/${id}/report`)).text, /type="password"/);
  const wrongKey = await world.call(`/trials/${id}/report`, { method: 'POST', form: { key: 'ktp_NOTTHEKEY' } });
  assert.equal(wrongKey.status, 401);
  assert.match(wrongKey.text, /That is not the key for this trial\./);
  const reportPage = await world.call(`/trials/${id}/report`, { method: 'POST', form: { key: trial.trial_key } });
  assert.equal(reportPage.status, 200);
  assert.match(reportPage.text, /What to try next/);
  assert.ok(!reportPage.text.includes(trial.trial_key), 'the key is never echoed back');

  // The later test opens only after the planned gap.
  world.advance(6);
  assert.match((await world.call(`/t/${id}/${learners[0].code}/3`)).text, /It opens in 1 day\./);
  world.advance(1);
  for (const learner of learners.slice(0, 4)) assert.match((await world.sit(plan, learner.tests[3], right)).text, /You got 8 of 8\./);
  for (const learner of learners.slice(4, 6)) await world.sit(plan, learner.tests[3], MISTAKE);
  await world.call(`/t/${id}/${learners[6].code}/3`);

  const finished = await world.call(`/v1/trials/${id}/close`, { method: 'POST', key: trial.trial_key, body: { part: 'later-test' } });
  assert.equal(finished.status, 200);
  assert.equal(finished.data.status, 'closed');
  assert.deepEqual(finished.data.retest.people, { took_test_1: 12, took_test_3: 6 });
  const stuck = finished.data.retest.codes.find((code) => code.code === 'doubles-a-fraction');
  assert.deepEqual(stuck.kept, { better_at_test_2: 6, still_better: 4 });
  assert.equal(finished.data.retest.same_form_as_test_1, true);
  assert.equal(await hashOf(finished.data.retest), finished.data.retest_hash);
  assert.equal((await world.call(`/v1/trials/${id}/close`, { method: 'POST', key: trial.trial_key, body: { part: 'later-test' } })).status, 409);
  assert.equal((await world.call(`/v1/trials/${id}/statements`, { method: 'POST', key: trial.trial_key, body: use })).status, 409);
  const last = await world.call(`/v1/trials/${id}/result`);
  assert.deepEqual(last.data.result, result, 'the first result is still exactly as it was published');
  assert.deepEqual(last.data.retest, finished.data.retest);
  assert.match((await world.call(`/trials/${id}`)).text, /What stuck/);

  // What is left in the database about learners: code numbers and counts. No answer, no
  // name, no time of day, and no trace of a test that was opened and never handed in.
  const sittings = await rows(world, 'SELECT * FROM sittings');
  assert.equal(sittings.length, 12 + 10 + 6);
  assert.ok(sittings.every((sitting) => sitting.done === 1 && sitting.started_at === null && /^\d{4}-\d\d-\d\d$/.test(sitting.day) && sitting.seconds === 90));
  const codes = new Set(plan.taxonomy.codes.map((code) => code.id));
  const observations = await rows(world, 'SELECT * FROM observations');
  assert.ok(observations.every((row) => codes.has(row.code) && row.count <= row.opportunities));
  assert.deepEqual(Object.keys(observations[0]).sort(), ['code', 'count', 'learner', 'opportunities', 'test', 'trial_id']);
  assert.deepEqual(Object.keys((await rows(world, 'SELECT * FROM learners'))[0]).sort(), ['arm', 'code', 'first_form', 'position', 'trial_id']);
  const stored = await rows(world, 'SELECT * FROM trials');
  assert.ok(!JSON.stringify(stored).includes(trial.trial_key), 'the trial key itself is never stored, only its hash');
});

test('a trial marked outside sends its codes as statements, all stored or none', async () => {
  const world = makeWorld({ judge: passAll });
  const trial = await world.register(externalPlan());
  assert.equal(trial.listing, 'listed', 'every line of the checklist passed, so it is listed at once');
  const id = trial.trial_id;
  const post = (body) => world.call(`/v1/trials/${id}/statements`, { method: 'POST', key: trial.trial_key, body });
  const learners = await world.enrol(trial, 6);
  assert.equal(learners[0].tests, undefined, 'there is no test page for a trial marked outside');
  assert.equal((await world.call(`/t/${id}/${learners[0].code}/1`)).status, 404);

  const early = await post(sent(trial, learners[0].code, 2, 'B'));
  assert.equal(early.status, 422);
  assert.match(early.data.problems[0].problem, /Test 1 has to be recorded for this learner first/);

  assert.deepEqual((await post(learners.map((learner) => sent(trial, learner.code, 1, learner.first_form)))).data, { stored: 6 });

  const repeat = await post(sent(trial, learners[0].code, 1, learners[0].first_form));
  assert.equal(repeat.status, 422);
  assert.match(repeat.data.problems[0].problem, /already recorded for this learner\. A record is never replaced/);

  const withAnswer = sent(trial, learners[1].code, 2, 'B');
  withAnswer.result.response = 'two sixths of a cup';
  const mixed = await post([sent(trial, learners[0].code, 2, 'B'), withAnswer, sent(trial, 'ZZZZZZZZ', 1, 'A')]);
  assert.equal(mixed.status, 422);
  assert.deepEqual(mixed.data.problems.map((problem) => problem.statement), [2, 3]);
  assert.match(mixed.data.problems[0].problem, /"result" has "response"/);
  assert.match(mixed.data.problems[1].problem, /was not given out by this trial/);
  assert.equal(await count(world, 'sittings'), 6, 'one refused statement and nothing in the request is stored');
  assert.ok(!JSON.stringify(await rows(world, 'SELECT * FROM sittings')).includes('two sixths'));

  assert.match((await post(sent(trial, learners[0].code, 3, 'A'))).data.problems[0].problem, /did not plan a later test/);
  assert.equal((await post(Array.from({ length: 501 }, () => sent(trial, learners[0].code, 2, 'B')))).status, 422);

  const better = { 'doubles-a-fraction': [4, 4], 'halves-a-fraction': [4, 4], 'treats-bottom-like-top': [0, 8] };
  assert.deepEqual((await post(learners.map((learner) => sent(trial, learner.code, 2, learner.first_form === 'A' ? 'B' : 'A', better)))).data, { stored: 6 });
  const [late] = await world.enrol(trial, 1);
  assert.deepEqual((await post([sent(trial, late.code, 1, late.first_form), sent(trial, late.code, 2, 'B', better)])).data, { stored: 2 }, 'both tests of one learner can arrive together, in order');

  const closed = await world.call(`/v1/trials/${id}/close`, { method: 'POST', key: trial.trial_key });
  assert.equal(closed.data.status, 'closed', 'no later test was planned, so one close finishes it');
  assert.equal(closed.data.result.people.finished, 7);
  assert.equal(closed.data.result.claim.verdict, 'held');
  assert.ok(closed.data.result.cautions.some((caution) => caution.id === 'external-marking'));
  assert.equal((await world.call(`/v1/trials/${id}/close`, { method: 'POST', key: trial.trial_key })).status, 409);
  const externalPage = await world.call(`/trials/${id}`);
  assert.match(externalPage.text, /Marked by the maker or a marker/);
  assert.doesNotMatch(externalPage.text, /took Test 1 and not Test 2\. If/, 'nobody left, so there is no worst case to show');
});

test('two versions at one table are shared out by shuffle and compared', async () => {
  const world = makeWorld({ judge: passAll });
  const plan = adultPlan((input) => (input.design.comparison = 'parent'));
  const trial = await world.register(plan);
  const learners = await world.enrol(trial, 12);
  assert.deepEqual(tally(learners, 'version'), { 1: 6, 2: 6 });
  assert.deepEqual(tally(learners.filter((learner) => learner.version === '2'), 'first_form'), { A: 3, B: 3 });

  for (const learner of learners) await world.sit(plan, learner.tests[1], MISTAKE);
  for (const learner of learners) await world.sit(plan, learner.tests[2], learner.version === '2' ? right : MISTAKE);
  const closed = await world.call(`/v1/trials/${trial.trial_id}/close`, { method: 'POST', key: trial.trial_key });
  assert.equal(closed.data.status, 'closed');
  assert.deepEqual(closed.data.result.comparison.finished, { twist: 6, parent: 6 });
  const row = closed.data.result.comparison.codes.find((code) => code.code === 'doubles-a-fraction');
  assert.deepEqual([row.twist, row.parent, row.verdict], [{ improved: 6, observed: 6 }, { improved: 0, observed: 6 }, 'twist-better']);
  assert.match((await world.call(`/trials/${trial.trial_id}`)).text, /6 of 6 improved with the new version and 0 of 6 with the parent/);
  assert.ok(!closed.data.result.cautions.some((caution) => caution.id === 'no-comparison'));
});

test('a held trial waits for a person, who lists or refuses it once', async () => {
  const world = makeWorld();
  const trial = await world.register();
  const id = trial.trial_id;
  for (const [path, method] of [['/v1/admin/held', 'GET'], [`/v1/admin/trials/${id}/listing`, 'POST']]) {
    const hidden = await world.call(path, { method, body: method === 'POST' ? { decision: 'listed' } : undefined });
    assert.equal(hidden.status, 404, 'without the key these addresses look as if they do not exist');
    const wrong = await world.call(path, { method, admin: `${ADMIN_KEY}x`, body: method === 'POST' ? { decision: 'listed' } : undefined });
    assert.equal(wrong.status, 404);
  }
  const queue = await world.call('/v1/admin/held', { admin: true });
  assert.equal(queue.data.count, 1);
  assert.equal(queue.data.held[0].trial_id, id);
  assert.equal(queue.data.held[0].tests.A.items.length, 8, 'the person deciding sees the questions');
  assert.equal(queue.data.held[0].review.checks.find((check) => check.id === 'children').outcome, 'doubt');

  assert.equal((await world.call(`/v1/admin/trials/${id}/listing`, { method: 'POST', admin: true, body: { decision: 'maybe' } })).status, 422);
  assert.equal((await world.call('/v1/admin/trials/0000000000/listing', { method: 'POST', admin: true, body: { decision: 'listed' } })).status, 404);
  const refused = await world.call(`/v1/admin/trials/${id}/listing`, { method: 'POST', admin: true, body: { decision: 'refused', note: 'The questions are copied from a textbook.' } });
  assert.deepEqual(refused.data, { trial_id: id, listing: 'refused' });
  assert.equal((await world.list(trial)).status, 409, 'a decision is made once');
  assert.equal((await world.call('/v1/registry')).data.count, 0);
  assert.equal((await world.call('/v1/admin/held', { admin: true })).data.count, 0);
  const own = await world.call(`/v1/trials/${id}`, { key: trial.trial_key });
  assert.deepEqual(own.data.review.decided, { by: 'person', on: '2026-12-23', decision: 'refused', note: 'The questions are copied from a textbook.' });

  // A refused trial still runs for its maker. It is only never shown in public.
  assert.equal((await world.enrol(trial, 2)).length, 2);
});

test('a trial key opens one trial and nothing else', async () => {
  const world = makeWorld();
  const first = await world.register();
  const second = await world.register();
  for (const key of [second.trial_key, 'ktp_', '', first.trial_key.toLowerCase()]) {
    const refused = await world.call(`/v1/trials/${first.trial_id}/learners`, { method: 'POST', key, body: { count: 1 } });
    assert.equal(refused.status, 401, `key "${key.slice(0, 8)}"`);
  }
  assert.equal(await count(world, 'learners'), 0);
  assert.equal((await world.call('/v1/trials/NOSUCHTRIAL/learners', { method: 'POST', key: first.trial_key, body: { count: 1 } })).status, 404);
  for (const bad of [0, 201, 1.5, 'three']) assert.equal((await world.call(`/v1/trials/${first.trial_id}/learners`, { method: 'POST', key: first.trial_key, body: { count: bad } })).status, 422);
  const one = await world.call(`/v1/trials/${first.trial_id}/learners`, { method: 'POST', key: first.trial_key });
  assert.equal(one.data.learners.length, 1, 'with no body, one code is given');
});

test('a test address forgives how the code was typed, and gives nothing away when it is wrong', async () => {
  const world = makeWorld();
  const plan = examplePlan();
  const trial = await world.register(plan);
  const [learner] = await world.enrol(trial, 1);
  const typed = `/t/${trial.trial_id.toLowerCase()}/${learner.shown_as.toLowerCase()}/1`;
  assert.match((await world.call(typed)).text, /<form class="test"/);

  const noLearner = await world.call(`/t/${trial.trial_id}/ZZZZZZZZ/1`);
  const noTrial = await world.call(`/t/ZZZZZZZZZZ/${learner.code}/1`);
  const noTest = await world.call(`/t/${trial.trial_id}/${learner.code}/4`);
  assert.deepEqual([noLearner.status, noTrial.status, noTest.status], [404, 404, 404]);
  assert.equal(noLearner.text, noTrial.text, 'the page does not say which part was wrong');
  assert.match(noLearner.text, /This link is not right/);

  // An answer that is not one of the options is ignored, not stored.
  const odd = await world.call(`/t/${trial.trial_id}/${learner.code}/1`, { method: 'POST', form: { a1: '9', a2: 'drop table', nothing: '1' } });
  assert.match(odd.text, /You got 0 of 8\./);
  assert.ok(!JSON.stringify(await rows(world, 'SELECT * FROM observations')).includes('drop'));
});

test('a corrected plan is registered as a new trial that names the one it replaces', async () => {
  const world = makeWorld();
  const first = await world.register();
  const fixed = examplePlan();
  fixed.supersedes = first.trial_id.toLowerCase();
  const second = await world.register(fixed);
  assert.notEqual(second.trial_id, first.trial_id);
  assert.notEqual(second.registration_hash, first.registration_hash);
  assert.equal((await world.call(`/v1/trials/${second.trial_id}`, { key: second.trial_key })).data.plan.supersedes, first.trial_id);
  const lost = examplePlan();
  lost.supersedes = 'ZZZZZZZZZZ';
  const refused = await world.call('/v1/trials', { method: 'POST', body: lost });
  assert.equal(refused.status, 422);
  assert.match(refused.data.problems[0], /"supersedes" names a trial that does not exist/);
  assert.equal(await count(world, 'trials'), 2, 'the first registration is still there, unchanged');
});

test('with fewer than five finishers the public sees counts of people and nothing more', async () => {
  const world = makeWorld({ judge: passAll });
  const plan = adultPlan();
  const trial = await world.register(plan);
  const learners = await world.enrol(trial, 4);
  for (const learner of learners) await world.sit(plan, learner.tests[1], MISTAKE);
  for (const learner of learners) await world.sit(plan, learner.tests[2], right);
  const closed = await world.call(`/v1/trials/${trial.trial_id}/close`, { method: 'POST', key: trial.trial_key });
  assert.equal(closed.data.result.codes, undefined);
  assert.equal(closed.data.result.people.finished, 4);
  const shown = await world.call(`/v1/trials/${trial.trial_id}/result`);
  assert.equal(shown.data.result.codes, undefined);
  assert.equal(shown.data.result.claim, undefined);
  assert.equal(await hashOf(shown.data.result), shown.data.result_hash, 'the fingerprint covers what is published');
  const page = await world.call(`/trials/${trial.trial_id}`);
  assert.match(page.text, /Fewer than 5 learners finished both tests/);
  assert.doesNotMatch(page.text, /did better at Test 2/);
  assert.deepEqual([(await world.call('/v1/registry')).data.trials[0].finished, (await world.call('/v1/registry')).data.trials[0].claim], [4, null]);

  // The educator still gets a report, which says there were too few to tell.
  const report = await world.call(`/v1/trials/${trial.trial_id}/report`, { key: trial.trial_key });
  assert.equal(report.data.suggestions[0].id, 'too-few');
});

// --- A lesson started from a listed trial ---------------------------------------------------

// Run a whole made-up trial: everyone makes the same mistake at Test 1, and at Test 2 the
// first `learned` learners get everything right. The trial is listed, and closed at the end.
async function runTrial(world, plan, { size = 8, learned = size } = {}) {
  const trial = await world.register(plan);
  await world.list(trial);
  const learners = await world.enrol(trial, size);
  for (const learner of learners) await world.sit(plan, learner.tests[1], MISTAKE);
  for (const [at, learner] of learners.entries()) await world.sit(plan, learner.tests[2], at < learned ? right : MISTAKE);
  const closed = await world.call(`/v1/trials/${trial.trial_id}/close`, { method: 'POST', key: trial.trial_key });
  assert.equal(closed.status, 200);
  return trial;
}

test('a lesson started from a listed trial is checked at registration, credited on both pages, and set beside it in the report', async () => {
  const world = makeWorld();
  const TITLE = 'Halving and doubling a recipe';
  const source = await runTrial(world, examplePlan());

  // By hand, a plan names the trial it was started from.
  const again = (change = () => {}) => {
    const plan = examplePlan();
    plan.author = 'A made-up second teacher';
    plan.lesson = { id: plan.lesson.id, version: plan.lesson.version, made_from: source.trial_id, licence: 'CC-BY-4.0' };
    change(plan);
    return plan;
  };
  const refused = async (plan, expected) => {
    const answer = await world.call('/v1/trials', { method: 'POST', body: plan });
    assert.equal(answer.status, 422);
    assert.equal(answer.data.error, 'The plan was not accepted. Nothing was registered.');
    assert.match(answer.data.problems.join(' '), expected);
    // The plug's dry run says the same, so that a plan can be put right before it is sent.
    const dry = await world.call('/v1/plans/check', { method: 'POST', body: plan });
    assert.deepEqual([dry.data.ok, dry.data.problems], [false, answer.data.problems]);
  };

  // The trial has to be listed, and the plan has to be about the same lesson.
  const held = await world.register(examplePlan());
  const before = await count(world, 'trials');
  await refused(again((plan) => (plan.lesson.made_from = 'ABCDEFGH12')), /^"lesson\.made_from" must name a trial that is listed in public\.$/);
  await refused(again((plan) => (plan.lesson.made_from = held.trial_id)), /^"lesson\.made_from" must name a trial that is listed in public\.$/);
  await refused(again((plan) => (plan.lesson.made_from = 'not an id')), /"lesson\.made_from" must be the id of the listed trial this lesson was started from: 10 letters and digits\./);
  await refused(again((plan) => (plan.lesson.id = 'another-lesson')), /"lesson\.id" must be "halving-and-doubling-a-recipe", the lesson of the trial named in "lesson\.made_from"\./);
  await refused(again((plan) => (plan.lesson.version = '5')), /A lesson run again as it was keeps its version, so "lesson\.version" must be "2"\./);
  await refused(again((plan) => (plan.lesson.twist = 'I changed the cups because I expect more learners to halve correctly.')), /is a lesson run again as it was, so "lesson\.twist" must be left out\./);
  await refused(again((plan) => Object.assign(plan.lesson, { parent: '1', version: '3', twist: 'I changed the cups because I expect more learners to halve correctly.' })), /"lesson\.parent" must be "2", the version of the trial named in "lesson\.made_from"\./);
  await refused(again((plan) => (plan.taxonomy.codes[0].label = 'Doubles any fraction')), /it must list the same codes, with the same labels, kinds and descriptions\. A changed list needs a "taxonomy\.version" of its own\./);
  assert.equal(await count(world, 'trials'), before, 'a refused plan registers nothing');

  // Run again as it was, at another table. The id can be typed the way a page shows it.
  const rerunPlan = again((plan) => (plan.lesson.made_from = showCode(source.trial_id).toLowerCase()));
  const rerun = await runTrial(world, rerunPlan, { learned: 5 });
  assert.equal((await world.call(`/v1/trials/${rerun.trial_id}`)).data.plan.lesson.made_from, source.trial_id, 'kept in one form, however it was typed');
  // A plan is never made from a lesson that was itself run again: it names the first trial.
  await refused(again((plan) => (plan.lesson.made_from = rerun.trial_id)), new RegExp(`was itself a lesson run again as it was\\. Name the trial it was started from instead: "${source.trial_id}"\\.`));

  // With one change: a new version that names the one it came from.
  const twist = 'I changed the order of the two steps because I expect the explanation to land better after the cups.';
  const changed = await world.register(again((plan) => Object.assign(plan.lesson, { version: '3', parent: '2', twist })));
  await world.list(changed);
  // A listed lesson whose author has not said that it may be copied.
  const closedPlan = adultPlan((plan) => (plan.lesson = { id: 'a-lesson-that-may-not-be-copied', version: '1' }));
  const unlicensed = await world.register(closedPlan);
  await world.list(unlicensed);
  await refused(
    adultPlan((plan) => (plan.lesson = { id: 'a-lesson-that-may-not-be-copied', version: '1', made_from: unlicensed.trial_id })),
    /The author of the trial named in "lesson\.made_from" has not said that the lesson may be copied, so a plan cannot be made from it\./,
  );

  // The list of trials, as data, says where each lesson came from.
  const listedRows = (await world.call('/v1/registry')).data.trials;
  const rowOf = (trial) => listedRows.find((row) => row.trial_id === trial.trial_id);
  assert.deepEqual([rowOf(source).lesson.made_from, rowOf(rerun).lesson.made_from, rowOf(changed).lesson.made_from], [undefined, source.trial_id, source.trial_id]);
  assert.deepEqual(
    (await rows(world, 'SELECT made_from, COUNT(*) AS n FROM trials GROUP BY made_from ORDER BY n')).map((row) => [row.made_from, row.n]).toSorted((a, b) => a[1] - b[1]),
    [[source.trial_id, 2], [null, 3]],
  );

  // The page of the first trial offers the lesson, and lists the trials started from it.
  const sourcePage = (await world.call(`/trials/${source.trial_id}`)).text;
  assert.ok(sourcePage.includes(`<p><a class="button" href="/build?from=${source.trial_id}">Start from this lesson</a></p>`));
  assert.match(sourcePage, /Run it as it was at your own table, or change one thing and say why\. Your plan will name this lesson's trial as the one it was started from\./);
  assert.match(sourcePage, /<h2>Trials started from this one<\/h2>/);
  assert.match(sourcePage, /Trials are run without accounts, so this page cannot tell whether a later trial was run by someone else or by the same person\./);
  assert.ok(sourcePage.includes(`<li><a href="/trials/${rerun.trial_id}">${TITLE}</a> by A made-up second teacher: run again as it was. `));
  assert.ok(sourcePage.includes(`<li><a href="/trials/${changed.trial_id}">${TITLE}</a> by A made-up second teacher: version 3, with one change. Its trial is still running, so there is no result yet.</li>`));
  assert.ok(!sourcePage.includes('<dt>Started from</dt>'));
  assert.match(sourcePage, /<dt>Made from<\/dt><dd>version 1<\/dd>/, 'a lesson that names an earlier version and no trial is shown as before');

  // The page of each later trial gives the credit, with a link.
  const rerunPage = (await world.call(`/trials/${rerun.trial_id}`)).text;
  assert.ok(rerunPage.includes(`<dt>Started from</dt><dd>Run again as it was. <a href="/trials/${source.trial_id}">${TITLE}</a> by A made-up example</dd>`));
  assert.ok(rerunPage.includes(`href="/build?from=${source.trial_id}"`), 'starting from a lesson that was run again leads to the trial that first set it out');
  assert.ok(!rerunPage.includes('<h2>Trials started from this one</h2>') && !rerunPage.includes('<dt>Made from</dt>') && !rerunPage.includes('<dt>The one change</dt>'));
  const changedPage = (await world.call(`/trials/${changed.trial_id}`)).text;
  assert.ok(changedPage.includes(`<dt>Started from</dt><dd>Version 2, with one change. <a href="/trials/${source.trial_id}">${TITLE}</a> by A made-up example</dd>`));
  assert.ok(changedPage.includes(`<dt>The one change</dt><dd>${twist}</dd>`));
  assert.ok(changedPage.includes(`href="/build?from=${changed.trial_id}"`), 'a changed version is a lesson of its own to start from');
  // No button where the author has not allowed copying, and none on a trial that is not listed.
  assert.ok(!(await world.call(`/trials/${unlicensed.trial_id}`)).text.includes('Start from this lesson'));
  assert.ok(!(await world.call(`/trials/${held.trial_id}`)).text.includes('Start from this lesson'));
  for (const page of [sourcePage, rerunPage, changedPage]) assert.ok(!page.includes('How much oil'), 'the questions stay sealed');

  // The second teacher's report sets their table beside the first one, code by code.
  const report = (await world.call(`/v1/trials/${rerun.trial_id}/report`, { key: rerun.trial_key })).data;
  assert.equal(report.started_from.trial_id, source.trial_id);
  assert.deepEqual(report.started_from.codes.map((row) => [row.code, row.here, row.there]), [
    ['doubles-a-fraction', { improved: 5, same: 3, worse: 0 }, { improved: 8, same: 0, worse: 0 }],
    ['halves-a-fraction', { improved: 5, same: 3, worse: 0 }, { improved: 8, same: 0, worse: 0 }],
    ['treats-bottom-like-top', { improved: 5, same: 3, worse: 0 }, { improved: 8, same: 0, worse: 0 }],
  ]);
  assert.match(report.started_from.note, /The same test questions were used in both\./, 'this made-up second table was sent the same two tests');
  assert.equal(report.comparison, null, 'one other trial, and it has a table of its own');
  const reportPage = await world.call(`/trials/${rerun.trial_id}/report`, { method: 'POST', form: { key: rerun.trial_key } });
  assert.equal(reportPage.status, 200);
  assert.match(reportPage.text, /<h2>Beside the trial you started from<\/h2>/);
  assert.ok(reportPage.text.includes(`<a href="/trials/${source.trial_id}">See that trial</a>.`));
  assert.match(reportPage.text, /<tr><td>Doubles a fraction correctly<\/td><td>5, 3, 0<\/td><td>8, 0, 0<\/td><\/tr>/);
  assert.ok(!reportPage.text.includes('How other trials of this lesson came out'));

  // The first teacher's report has nothing beside it, counts the later trial among the others,
  // and says how another table can start from the lesson.
  const first = (await world.call(`/v1/trials/${source.trial_id}/report`, { key: source.trial_key })).data;
  assert.equal(first.started_from, null);
  assert.equal(first.comparison.trials, 1);
  assert.match(first.suggestions.find((entry) => entry.id === 'repeat-it').try, /The page of this trial has a button, "Start from this lesson", which sets the same lesson up for another table\./);

  // Two different sets of questions on the same codes: the report says so.
  const other = again((plan) => (plan.tests.A.items[0].prompt = 'A recipe needs 1/3 cup of oil and you are making twice as much. How much oil is that?'));
  const fresh = await runTrial(world, other, { learned: 6 });
  const freshReport = (await world.call(`/v1/trials/${fresh.trial_id}/report`, { key: fresh.trial_key })).data;
  assert.match(freshReport.started_from.note, /The two trials used different test questions, so compare the counts only roughly\./);
  assert.equal(freshReport.comparison.trials, 2, 'with two other trials, the count across trials is shown as well');
});

test('a lesson that many tables run again stays on the list to start from, and a list that holds more than it shows says so', async () => {
  const world = makeWorld();
  const first = await world.register(debriefPlan());
  await world.list(first);
  const runAgain = () => {
    const plan = debriefPlan();
    plan.author = 'A made-up second teacher';
    plan.lesson = { id: plan.lesson.id, version: plan.lesson.version, made_from: first.trial_id, licence: 'CC-BY-4.0' };
    return plan;
  };
  const later = [];
  const startOne = async () => {
    const made = await world.register(runAgain());
    await world.list(made);
    later.push(made);
  };
  const laterOn = (page) => [...page.matchAll(/<li><a href="\/trials\/([0-9A-Z]{10})">[^<]+<\/a> by A made-up second teacher: run again as it was\./g)].map((match) => match[1]);

  // As many trials are started from the first as its page shows: all are there, oldest first.
  for (let at = 0; at < LATER_SHOWN; at += 1) await startOne();
  // A trial that is registered and not listed is counted nowhere.
  await world.register(runAgain());
  const exact = (await world.call(`/trials/${first.trial_id}`)).text;
  assert.equal(laterOn(exact).length, LATER_SHOWN);
  assert.deepEqual(laterOn(exact).toSorted(), later.map((trial) => trial.trial_id).toSorted());
  assert.ok(!exact.includes('There are more.'));

  // The list to start from: one line for the lesson, with its repeats counted on it, although
  // every one of them is newer than it is.
  const offered = (await world.call('/build/tried')).data;
  assert.deepEqual([offered.count, offered.not_offered, offered.more], [1, 0, false]);
  assert.equal(offered.lessons[0].trial_id, first.trial_id);
  assert.equal(offered.lessons[0].run_again, LATER_SHOWN);
  assert.match(offered.lessons[0].about, new RegExp(`Run again as it was in ${LATER_SHOWN} other trials\\.$`));
  assert.ok(!offered.say.join(' ').includes('newest'));

  // One more than the page shows: it shows the first of them and says that there are more.
  await startOne();
  const page = (await world.call(`/trials/${first.trial_id}`)).text;
  assert.equal(laterOn(page).length, LATER_SHOWN);
  assert.ok(laterOn(page).every((id) => later.some((trial) => trial.trial_id === id)));
  assert.ok(page.includes(`<p class="small">These are the first ${LATER_SHOWN} of them. There are more.</p>`));
  assert.equal((await world.call('/build/tried')).data.lessons[0].run_again, LATER_SHOWN + 1);

  // More lessons than the list looks at, all of them newer: it says so, and where an older
  // one can be started from.
  world.advance(1);
  for (let at = 0; at < MOST_TRIED; at += 1) {
    const plan = debriefPlan();
    plan.title = `A made-up lesson, number ${at + 1}`;
    plan.lesson = { id: `a-made-up-lesson-${at + 1}`, version: '1', licence: 'CC-BY-4.0' };
    await world.list(await world.register(plan));
  }
  const full = (await world.call('/build/tried')).data;
  assert.deepEqual([full.count, full.more], [MOST_TRIED, true]);
  assert.equal(full.say.at(-1), `This list looks at the newest ${MOST_TRIED} lessons only. An older one can be started from the page of its trial.`);
  // The oldest lesson fell off the end of the list. It can still be started from its own page.
  assert.ok(!full.lessons.some((lesson) => lesson.trial_id === first.trial_id));
  assert.ok((await world.call(`/trials/${first.trial_id}`)).text.includes(`href="/build?from=${first.trial_id}"`));
  const started = await world.call('/build/turn', { method: 'POST', body: { start: first.trial_id } });
  assert.equal(started.status, 200);
  assert.equal(started.data.draft.from.trial, first.trial_id);
});

test('the module the service starts from exports nothing the Workers runtime would refuse', () => {
  // The runtime reads every export of that one module as a handler, and will not start if one
  // is a number or a piece of text. A constant that tests need belongs in another module.
  assert.equal(typeof entry.default.fetch, 'function');
  for (const [name, value] of Object.entries(entry)) {
    assert.ok(typeof value === 'function' || (typeof value === 'object' && value !== null), `"${name}" is exported from src/worker/index.mjs as a ${typeof value}, which stops the service from starting`);
  }
});

test('a learner finds a lesson by what they get wrong, with a short public check, and nothing is kept', async () => {
  const world = makeWorld();
  const plan = examplePlan();
  const check = plan.taster.items;
  const sealed = Object.values(plan.tests).flatMap((form) => form.items.map((item) => item.prompt));
  const answer = (choose) => Object.fromEntries(check.map((item) => [item.id, String(choose(item))]));
  const tables = async () => Object.fromEntries(await Promise.all(['trials', 'learners', 'sittings', 'observations', 'use_records'].map(async (table) => [table, await count(world, table)])));

  // With nothing listed, the page says so.
  const none = await world.call('/find');
  assert.equal(none.status, 200);
  assert.ok(none.text.includes('No listed lesson has a short check yet.'));

  // Registered and not listed: no check is shown, and its address answers as an unknown one does.
  const trial = await world.register(plan);
  assert.ok(!(await world.call('/find')).text.includes(plan.title));
  assert.equal((await world.call(`/find/${trial.trial_id}`)).status, 404);
  assert.equal((await world.call('/find/ABCDEFGH12')).status, 404);
  assert.equal((await world.call(`/find/${trial.trial_id}`, { method: 'POST', form: answer(right) })).status, 404);

  await world.list(trial);
  const index = await world.call('/find');
  assert.ok(index.text.includes(`<a href="/find/${trial.trial_id}">${plan.title}</a> by A made-up example: ${check.length} questions.`));

  // The check shows its own public questions and none of the sealed ones.
  const page = await world.call(`/find/${trial.trial_id}`);
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('cache-control'), 'no-store');
  for (const item of check) assert.ok(page.text.includes(item.prompt));
  for (const prompt of sealed) assert.ok(!page.text.includes(prompt));
  const before = await tables();

  // An answer left out sends the check back.
  const short = answer(right);
  delete short[check[0].id];
  assert.equal((await world.call(`/find/${trial.trial_id}`, { method: 'POST', form: short })).status, 422);

  // The mistake is named. The trial has no result yet, so no lesson is suggested on hope.
  const early = await world.call(`/find/${trial.trial_id}`, { method: 'POST', form: answer(MISTAKE) });
  assert.equal(early.status, 200);
  assert.ok(early.text.includes(`You got 0 of ${check.length} right.`));
  assert.ok(early.text.includes(`<strong>Treats the bottom number like the top number.</strong> You made this mistake in ${check.length} of the ${check.length} questions that could show it.`));
  assert.ok(early.text.includes('No listed lesson on this list of codes has a published result that improved any of these yet.'));
  assert.ok(early.text.includes('A few questions are a pointer and not a diagnosis.'));

  // Once a trial of the lesson has a result that improved those codes, it is offered.
  const learners = await world.enrol(trial, 8);
  for (const learner of learners) await world.sit(plan, learner.tests[1], MISTAKE);
  for (const learner of learners) await world.sit(plan, learner.tests[2], right);
  assert.equal((await world.call(`/v1/trials/${trial.trial_id}/close`, { method: 'POST', key: trial.trial_key })).status, 200);
  const kept = await tables();
  const later = await world.call(`/find/${trial.trial_id}`, { method: 'POST', form: answer(MISTAKE) });
  assert.match(later.text, new RegExp(`<li><a href="/trials/${trial.trial_id}">${plan.title}</a> by A made-up example, version 2\\. Improved 3 of your 3: [^<]*Treats the bottom number like the top number[^<]*\\. 8 learners finished its trial\\.</li>`));
  assert.ok(later.text.includes('It does not promise the same for you.'));

  // A second trial on the same codes that improved nothing is left out.
  const other = examplePlan();
  other.title = 'A made-up lesson that changed nothing';
  other.lesson = { id: 'a-made-up-lesson-that-changed-nothing', version: '1', licence: 'CC-BY-4.0' };
  await runTrial(world, other, { learned: 0 });
  const both = await world.call(`/find/${trial.trial_id}`, { method: 'POST', form: answer(MISTAKE) });
  assert.ok(both.text.includes(plan.title) && !both.text.includes('A made-up lesson that changed nothing</a>'));

  // Every answer right: nothing to change is found, and it says how little that shows.
  const clean = await world.call(`/find/${trial.trial_id}`, { method: 'POST', form: answer(right) });
  assert.ok(clean.text.includes(`You got ${check.length} of ${check.length} right.`));
  assert.ok(clean.text.includes('These questions found nothing for a lesson to change.'));

  // Taking a check wrote nothing anywhere.
  assert.deepEqual(before, { trials: 1, learners: 0, sittings: 0, observations: 0, use_records: 0 });
  const after = await tables();
  await world.call(`/find/${trial.trial_id}`, { method: 'POST', form: answer(MISTAKE) });
  await world.call(`/find/${trial.trial_id}`);
  await world.call('/find');
  assert.deepEqual(await tables(), after);
});
