// The whole service, run the way it runs in production: real requests to the Worker, and the
// real SQL underneath. Every learner here is made up.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashOf } from '../src/protocol/canonical.mjs';
import { testStatement, useStatement } from '../src/protocol/statements.mjs';
import { ADMIN_KEY, examplePlan, makeWorld, ORIGIN, right, wrongWith } from '../tools/world.mjs';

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
