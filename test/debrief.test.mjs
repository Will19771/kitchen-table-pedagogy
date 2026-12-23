// A debrief in place of a test, for a skill that cannot be tested on a screen: the plan
// rules, the page of prompts, the coding sheet, and what the result says about itself.
// Every learner here is made up.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chancesOf, checkPlan, codeDebrief, freeze, MAX_CODES_PER_PROMPT, MAX_PROMPTS } from '../src/protocol/plan.mjs';
import { testStatement, useStatement } from '../src/protocol/statements.mjs';
import { CARDS } from '../src/worker/knowledge.mjs';
import { debriefPlan, examplePlan, makeWorld, ORIGIN } from '../tools/world.mjs';

const STRICT = "default-src 'none'; style-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const LOOSE = 'keeps-stitches-loose';
const TIGHT = 'pulls-every-stitch-tight';

const passAll = async ({ lines }) => Object.fromEntries(lines.map((line) => [line.id, { outcome: 'pass' }]));
const rows = async (world, sql) => (await world.db.prepare(sql).all()).results;
const close = (world, trial, body) => world.call(`/v1/trials/${trial.trial_id}/close`, { method: 'POST', key: trial.trial_key, ...(body ? { body } : {}) });
// The sentence the coding sheet answers with, whether it is good news or a problem.
const said = (page) => page.text.match(/<div class="card"><p><strong>([^<]*)<\/strong>/)?.[1] ?? null;
// What a reader sees: the page without its markup. The titles of evidence cards are left
// out, because they are the names of other people's findings and may use any word.
const words = (page) => page.text.replace(/<a href="\/evidence\/[^"]*">[^<]*<\/a>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

// Two ways for a made-up learner to answer. Before the teaching every answer shows the
// mistake and nothing else. After it every answer shows everything except the mistake.
const before = (prompt) => prompt.codes.filter((code) => code === TIGHT);
const after = (prompt) => prompt.codes.filter((code) => code !== TIGHT);

function checked(change = () => {}) {
  const plan = debriefPlan();
  change(plan);
  return checkPlan(plan);
}

test('the made-up debrief plan is accepted, and its prompts are part of the public plan', async () => {
  const { errors, warnings, plan, tests } = checked();
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);
  assert.equal(tests, null, 'a debrief has no questions to seal');
  assert.deepEqual(plan.marking, { method: 'debrief' });
  assert.equal(plan.design.forms, 'same', 'the same prompts are asked each time');
  assert.equal(plan.design.retest_after_days, 7);
  assert.deepEqual(plan.debrief, debriefPlan().debrief);
  assert.deepEqual(chancesOf(plan.debrief.prompts), { 'makes-a-slip-knot': 2, [LOOSE]: 3, 'tells-working-yarn-from-tail': 2, [TIGHT]: 3, 'picks-up-a-dropped-stitch': 1 });

  const frozen = await freeze(plan, tests, '2026-12-23');
  assert.equal(frozen.plan.tests_summary, null);
  assert.equal(frozen.plan.tests_hash, null);
  assert.deepEqual(frozen.plan.debrief, plan.debrief, 'the prompts are frozen with the plan, in the open');
  const reworded = checked((input) => (input.debrief.prompts[0].prompt += ' Take your time.'));
  assert.deepEqual(reworded.errors, []);
  assert.notEqual((await freeze(reworded.plan, null, '2026-12-23')).registration_hash, frozen.registration_hash, 'changing a word of a prompt changes the fingerprint');

  assert.deepEqual(checked((input) => (input.design.forms = 'same')).errors, [], 'a public plan can be registered again as it stands');
});

test('a debrief plan that breaks a rule is refused, with the reason in plain words', () => {
  const codes = `"codes" must name 1 to ${MAX_CODES_PER_PROMPT} codes from the taxonomy: the things an answer to this prompt could show.`;
  const refusals = [
    [(plan) => (plan.tests = examplePlan().tests), 'A debrief has prompts, not questions with a key, so "tests" must be left out.'],
    [(plan) => (plan.design.forms = 'crossed'), 'A debrief asks the same prompts each time, so "design.forms" must be left out, or be "same".'],
    [(plan) => delete plan.debrief, '"debrief" is missing.'],
    [(plan) => (plan.debrief.notes = 'Ask these kindly.'), '"debrief" has a part the protocol does not know: "notes".'],
    [(plan) => (plan.debrief.prompts = []), `"debrief.prompts" must list 1 to ${MAX_PROMPTS} prompts.`],
    [(plan) => (plan.debrief.prompts = Array.from({ length: MAX_PROMPTS + 1 }, (_, at) => ({ id: `prompt-${at}`, prompt: 'Tell me how you would cast on.', codes: [LOOSE, TIGHT] }))), `"debrief.prompts" must list 1 to ${MAX_PROMPTS} prompts.`],
    [(plan) => (plan.debrief.prompts[1].id = plan.debrief.prompts[0].id), 'Prompt 2: "id" must be lower-case words joined by dashes, and different from the other prompts.'],
    [(plan) => (plan.debrief.prompts[0].id = 'First Stitch'), 'Prompt 1: "id" must be lower-case words joined by dashes, and different from the other prompts.'],
    [(plan) => (plan.debrief.prompts[0].prompt = 'Go'), 'Prompt 1: "prompt" must be 3 to 300 characters.'],
    [(plan) => (plan.debrief.prompts[0].prompt = 'Tell me. '.repeat(40)), 'Prompt 1: "prompt" must be 3 to 300 characters.'],
    [(plan) => (plan.debrief.prompts[0].codes = ['not-a-code']), `Prompt 1: ${codes}`],
    [(plan) => (plan.debrief.prompts[0].codes = []), `Prompt 1: ${codes}`],
    [(plan) => (plan.debrief.prompts[1].codes = [LOOSE, LOOSE]), `Prompt 2: ${codes}`],
    [(plan) => (plan.debrief.prompts[0].answer = 'Make a slip knot.'), 'Prompt 1 has a part the protocol does not know: "answer".'],
    [(plan) => (plan.marking.second_marker_share = 0.2), '"marking.second_marker_share" only applies to external marking.'],
    [(plan) => (plan.debrief.prompts = plan.debrief.prompts.filter((prompt) => !['how-tight', 'stuck'].includes(prompt.id))), `For "${LOOSE}", 1 prompt gives a chance to show it. A code you make a claim about needs at least 2.`],
    [(plan) => (plan.debrief.prompts = plan.debrief.prompts.filter((prompt) => !prompt.codes.includes(TIGHT))), `For "${TIGHT}", 0 prompts give a chance to show it. A code you make a claim about needs at least 2.`],
  ];
  for (const [change, reason] of refusals) {
    const { errors } = checked(change);
    assert.ok(errors.includes(reason), `expected "${reason}" and got: ${errors.join(' | ')}`);
  }

  const unwatched = checked((plan) => (plan.debrief.prompts = plan.debrief.prompts.filter((prompt) => prompt.id !== 'dropped')));
  assert.deepEqual(unwatched.errors, []);
  assert.deepEqual(unwatched.warnings, ['No prompt gives a chance to show "picks-up-a-dropped-stitch", so the result will have nothing to say about it.']);

  const stray = examplePlan();
  stray.debrief = debriefPlan().debrief;
  assert.ok(checkPlan(stray).errors.includes('"debrief" belongs only in a plan whose "marking.method" is "debrief".'));
  const same = examplePlan();
  same.design.forms = 'same';
  assert.ok(checkPlan(same).errors.some((error) => error.startsWith('"design.forms" must be "crossed"')), 'only a debrief asks the same thing each time');
});

test('each prompt gives one chance for each code it names, and a tick is one showing', () => {
  const { prompts } = debriefPlan().debrief;
  const counts = (shown) => Object.fromEntries(codeDebrief(prompts, shown).map((row) => [row.code, [row.count, row.opportunities]]));
  assert.deepEqual(counts({}), { 'makes-a-slip-knot': [0, 2], [LOOSE]: [0, 3], 'tells-working-yarn-from-tail': [0, 2], [TIGHT]: [0, 3], 'picks-up-a-dropped-stitch': [0, 1] });
  assert.deepEqual(counts({ 'cast-on': [LOOSE, LOOSE], 'how-tight': [LOOSE, TIGHT], 'first-stitch': [LOOSE] }), {
    'makes-a-slip-knot': [0, 2],
    [LOOSE]: [2, 3],
    'tells-working-yarn-from-tail': [0, 2],
    [TIGHT]: [1, 3],
    'picks-up-a-dropped-stitch': [0, 1],
  }, 'a tick counts once, and only at a prompt that names the code');
});

test('the page of prompts shows every learner the same prompts, and sends nothing', async () => {
  const world = makeWorld();
  const plan = debriefPlan();
  const trial = await world.register(plan);
  assert.equal(trial.listing, 'held', 'no AI check is connected, so the trial waits for a person, and can still run');
  assert.equal(trial.links.debrief_prompts, `${ORIGIN}/d/${trial.trial_id}`);
  assert.equal(trial.links.debrief_coding, `${ORIGIN}/trials/${trial.trial_id}/debrief`);
  const [learner] = await world.enrol(trial, 1);
  assert.deepEqual(Object.keys(learner).toSorted(), ['code', 'debrief', 'shown_as']);
  assert.equal(learner.debrief, trial.links.debrief_prompts, 'the address carries no learner code');

  const page = await world.call(`/d/${trial.trial_id}`);
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('content-security-policy'), "default-src 'none'; style-src 'self'; form-action 'none'; base-uri 'none'; script-src 'self'", 'the page may run our own script, and may not post a form, fetch, or load a picture or a frame');
  assert.equal(page.headers.get('x-robots-tag'), 'noindex');
  assert.equal(page.headers.get('cache-control'), 'no-store');
  assert.match(page.headers.get('permissions-policy'), /microphone=\(\)/, 'the page itself never asks for the microphone');
  assert.equal(page.text.match(/<h1[ >]/g).length, 1);
  assert.match(page.text, /<strong>Nothing you type here is sent or saved\.<\/strong>/);
  for (const prompt of plan.debrief.prompts) assert.ok(page.text.includes(prompt.prompt), prompt.id);

  const body = page.text.slice(page.text.indexOf('<main>'), page.text.indexOf('</main>'));
  assert.equal(body.match(/<textarea/g).length, plan.debrief.prompts.length + 1, 'one box for each prompt, and one to copy from by hand');
  assert.doesNotMatch(body, /<form|<input|<select|\sname=|\saction=/, 'the boxes have no name and sit in no form, so a browser has nothing to send');
  assert.ok(!page.text.includes(learner.code) && !page.text.includes(learner.shown_as));
  const loaded = [...page.text.matchAll(/<(?:link|script)\b[^>]*?(?:href|src)="([^"]*)"/g)].map((match) => match[1]);
  assert.deepEqual(loaded.toSorted(), ['/assets/debrief.js', '/assets/site.css']);
  assert.doesNotMatch(page.text, /<script(?![^>]*\ssrc=)/);

  const script = await world.call('/assets/debrief.js');
  assert.match(script.headers.get('content-type'), /^text\/javascript/);
  assert.match(script.text, /navigator\.clipboard\.writeText\(text\)/);
  // The rules sent with the page would not stop a script of ours from passing text along inside
  // the address of a stylesheet or a script, or by moving to another address. So the script is
  // read here: it may not send, store, move to another address, or add anything to the page.
  const sends = /fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|RTCPeer|postMessage|Worker|submit\(/;
  const stores = /Storage|indexedDB|caches|cookie/;
  const moves = /location|navigate|history|open\(|assign\(/;
  const adds = /createElement|appendChild|append\(|prepend\(|insertAdjacent|insertBefore|replaceWith|cloneNode|innerHTML|outerHTML|document\.write|setAttribute|\.src\b|\.href\b|\.action\b|import|eval|Function\(|setTimeout|setInterval/;
  for (const [what, forbidden] of Object.entries({ sends, stores, moves, adds })) assert.doesNotMatch(script.text, forbidden, `the script copies to the clipboard and does nothing else: it never ${what}`);
  assert.equal(script.text.match(/navigator\.clipboard/g).length, 3, 'the clipboard is the only thing of the browser it touches');

  const withTests = await world.register(examplePlan());
  assert.equal((await world.call(`/d/${withTests.trial_id}`)).status, 404, 'a trial with tests has no page of prompts');
  assert.equal((await world.call(`/trials/${withTests.trial_id}/debrief`)).status, 404, 'and no coding sheet');
  assert.equal((await world.call(`/trials/${withTests.trial_id}/debrief`, { method: 'POST', form: { key: withTests.trial_key } })).status, 404);
  assert.equal((await world.call('/d/AAAAAAAAAA')).status, 404);
  assert.equal((await world.call(`/t/${trial.trial_id}/${learner.code}/1`)).status, 404, 'a debrief trial has no test page');
  assert.match((await world.call('/robots.txt')).text, /Disallow: \/d\//);
});

test('the coding sheet opens only with the trial key, and takes ticks and nothing else', async () => {
  const world = makeWorld();
  const plan = debriefPlan();
  const trial = await world.register(plan);
  const other = await world.register(debriefPlan());
  const learners = await world.enrol(trial, 3);
  const path = `/trials/${trial.trial_id}/debrief`;

  const door = await world.call(path);
  assert.equal(door.status, 200);
  assert.equal(door.headers.get('content-security-policy'), STRICT);
  assert.match(door.text, /<input id="key" name="key" type="password"/);
  assert.ok(!door.text.includes(learners[0].code), 'the door shows nothing about the learners');

  for (const key of ['', 'ktp_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', other.trial_key]) {
    const refused = await world.call(path, { method: 'POST', form: { key, learner: learners[0].code, which: '1', confirm: 'yes' } });
    assert.equal(refused.status, 401);
    assert.match(refused.text, /That is not the key for this trial\./);
    assert.ok(!refused.text.includes(learners[0].code));
  }
  assert.deepEqual(await rows(world, 'SELECT * FROM sittings'), [], 'a wrong key stores nothing');

  const sheet = await world.call(path, { method: 'POST', form: { key: trial.trial_key } });
  assert.equal(sheet.status, 200);
  assert.equal(sheet.headers.get('cache-control'), 'no-store', 'the sheet carries the key, so nothing may keep a copy of it');
  assert.equal(sheet.headers.get('content-security-policy'), STRICT, 'the sheet runs no script');
  assert.doesNotMatch(sheet.text, /<script|<textarea|type="text"/, 'there is nowhere on the sheet to put what a learner said');
  assert.deepEqual([...new Set(sheet.text.match(/<input type="[a-z]+"/g))].toSorted(), ['<input type="checkbox"', '<input type="hidden"', '<input type="radio"']);
  for (const learner of learners) assert.ok(sheet.text.includes(`<option value="${learner.code}">${learner.shown_as}</option>`));
  const boxes = [...sheet.text.matchAll(/name="tick" value="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(boxes, plan.debrief.prompts.flatMap((prompt) => prompt.codes.map((code) => `${prompt.id}.${code}`)));
  assert.deepEqual(sheet.text.match(/name="which" value="\d"/g), ['name="which" value="1"', 'name="which" value="2"', 'name="which" value="3"']);
  assert.equal(sheet.text.match(/not yet/g).length, 9, 'three learners, three debriefs, none recorded');

  const done = await world.code(plan, trial, learners[0].code, 1, before);
  assert.equal(done.status, 200);
  assert.equal(said(done), `Debrief 1 is recorded for ${learners[0].shown_as}.`);
  assert.doesNotMatch(done.text, / checked>/, 'the sheet comes back empty, and never shows what was ticked');
  assert.match(done.text, new RegExp(`<td class="mono">${learners[0].shown_as}</td><td class="d">2026-12-23</td><td class="d">not yet</td>`));

  assert.deepEqual(await rows(world, 'SELECT learner, test, form, source, started_at, done, day, seconds FROM sittings'), [
    { learner: learners[0].code, test: 1, form: null, source: 'page', started_at: null, done: 1, day: '2026-12-23', seconds: null },
  ]);
  const kept = await rows(world, 'SELECT learner, test, code, opportunities, count FROM observations ORDER BY code');
  assert.ok(kept.every((row) => row.learner === learners[0].code && row.test === 1));
  assert.deepEqual(Object.fromEntries(kept.map((row) => [row.code, [row.count, row.opportunities]])), {
    'makes-a-slip-knot': [0, 2],
    [LOOSE]: [0, 3],
    'tells-working-yarn-from-tail': [0, 2],
    [TIGHT]: [3, 3],
    'picks-up-a-dropped-stitch': [0, 1],
  });

  // Codes for a debrief are ticked by a person on the sheet. They cannot be sent in.
  const statements = `/v1/trials/${trial.trial_id}/statements`;
  const sent = await world.call(statements, {
    method: 'POST',
    key: trial.trial_key,
    body: testStatement({ host: 'https://app.example', trialId: trial.trial_id, learner: learners[0].code, test: 2, observations: [{ code: LOOSE, opportunities: 3, count: 3 }] }),
  });
  assert.equal(sent.status, 422);
  assert.deepEqual(sent.data.problems, [{ statement: 1, problem: 'This trial uses debriefs, which a person codes on the coding page. Results cannot be sent in.' }]);
  const use = await world.call(statements, { method: 'POST', key: trial.trial_key, body: useStatement({ host: 'https://app.example', trialId: trial.trial_id, learner: learners[0].code, clock: 'estimate', seconds: 1500 }) });
  assert.deepEqual([use.status, use.data], [200, { stored: 1 }], 'time spent can still be sent');
  assert.equal((await rows(world, 'SELECT COUNT(*) AS n FROM sittings'))[0].n, 1);
});

test('debriefs are recorded in order, after the planned gap, and never twice', async () => {
  const world = makeWorld({ judge: passAll });
  const plan = debriefPlan();
  const trial = await world.register(plan);
  const [first, second, third] = await world.enrol(trial, 3);
  const path = `/trials/${trial.trial_id}/debrief`;
  const stored = async () => (await rows(world, 'SELECT learner, test FROM sittings')).map((row) => `${row.learner}:${row.test}`).toSorted();
  const refused = (answer, status, reason) => assert.deepEqual([answer.status, said(answer)], [status, reason]);

  refused(await world.code(plan, trial, first.code, 2, after), 422, `Debrief 1 has to be recorded for ${first.shown_as} first. Nothing was stored.`);
  refused(await world.code(plan, trial, 'AAAAAAAA', 1, before), 422, 'Choose a learner code from the list. Nothing was stored.');
  refused(await world.code(plan, trial, first.code, 4, before), 422, 'Choose which debrief this was. Nothing was stored.');
  refused(await world.code(plan, trial, first.code, 1, before, [['tick', `first-stitch.${LOOSE}`]]), 422, 'One of the ticks does not belong to the prompts of this trial. Nothing was stored.');
  refused(await world.code(plan, trial, first.code, 1, before, [['tick', 'no-such-prompt.no-such-code']]), 422, 'One of the ticks does not belong to the prompts of this trial. Nothing was stored.');
  refused(await world.code(plan, trial, first.code, 1, before, [['said', 'I pull every stitch as tight as I can.']]), 422, 'This form carries something the coding sheet does not ask for. Nothing was stored.');

  const unconfirmed = await world.call(path, { method: 'POST', form: [['key', trial.trial_key], ['learner', first.code], ['which', '1'], ['tick', `how-tight.${TIGHT}`]] });
  refused(unconfirmed, 422, 'Tick the last box, to say that you are not this learner. Nothing was stored.');
  assert.ok(unconfirmed.text.includes(`<option value="${first.code}" selected>`), 'the coder gets their own choices back');
  assert.match(unconfirmed.text, /name="which" value="1" required checked>/);
  assert.ok(unconfirmed.text.includes(`name="tick" value="how-tight.${TIGHT}" checked>`));
  assert.equal(unconfirmed.text.match(/ checked>/g).length, 2, 'and the confirmation is asked for again');
  assert.deepEqual(await stored(), [], 'a refused sheet stores nothing at all');

  assert.equal((await world.code(plan, trial, first.code, 1, before)).status, 200);
  refused(await world.code(plan, trial, first.code, 1, after), 409, `Debrief 1 is already recorded for ${first.shown_as}. A record is never replaced.`);
  assert.deepEqual(await rows(world, `SELECT count FROM observations WHERE code = '${TIGHT}'`), [{ count: 3 }], 'the first record stands');
  assert.equal((await world.code(plan, trial, first.code, 2, after)).status, 200);
  assert.equal((await world.code(plan, trial, second.code, 1, before)).status, 200);
  refused(await world.code(plan, trial, first.code, 3, after), 422, `The later debrief comes at least 7 days after the last one. For ${first.shown_as} that is in 7 days. Nothing was stored.`);
  world.advance(6);
  refused(await world.code(plan, trial, first.code, 3, after), 422, `The later debrief comes at least 7 days after the last one. For ${first.shown_as} that is in 1 day. Nothing was stored.`);

  const main = await close(world, trial);
  assert.equal(main.data.status, 'main-closed');
  assert.match(main.data.note, /The later debrief is still open\. When it is done, close again with \{ "part": "later-test" \}\./);
  refused(await world.code(plan, trial, second.code, 2, after), 409, 'The first part of this trial is closed. Only the later debrief is still accepted.');
  refused(await world.code(plan, trial, third.code, 1, before), 409, 'The first part of this trial is closed. Only the later debrief is still accepted.');
  const late = await world.call(`/v1/trials/${trial.trial_id}/statements`, { method: 'POST', key: trial.trial_key, body: useStatement({ host: 'https://app.example', trialId: trial.trial_id, learner: first.code, clock: 'estimate', seconds: 600 }) });
  assert.equal(late.data.problems[0].problem, 'The first part of this trial is closed. Only the later debrief is still accepted.');
  const sheet = await world.call(path, { method: 'POST', form: { key: trial.trial_key } });
  assert.deepEqual(sheet.text.match(/name="which" value="\d"/g), ['name="which" value="3"'], 'only the later debrief can still be chosen');
  assert.equal((await world.call(`/d/${trial.trial_id}`)).text.match(/<textarea/g).length, plan.debrief.prompts.length + 1, 'the prompts stay up for the later debrief');

  world.advance(1);
  assert.equal(said(await world.code(plan, trial, first.code, 3, after)), `Debrief 3 is recorded for ${first.shown_as}.`);
  assert.equal((await world.code(plan, trial, second.code, 3, after)).status, 200, 'a learner who missed Debrief 2 can still be debriefed later');
  const again = await close(world, trial);
  assert.equal(again.status, 409);
  assert.match(again.data.error, /To close the later debrief as well, send \{ "part": "later-test" \}\./);
  assert.equal((await close(world, trial, { part: 'later-test' })).data.status, 'closed');

  refused(await world.code(plan, trial, third.code, 3, after), 409, 'This trial is closed. It takes no more debriefs.');
  const shut = await world.call(path, { method: 'POST', form: { key: trial.trial_key } });
  assert.doesNotMatch(shut.text, /<form/, 'a closed trial has no sheet to fill in');
  const finished = await world.call(`/d/${trial.trial_id}`);
  assert.equal(finished.status, 200);
  assert.match(finished.text, /<h1>This trial has finished<\/h1>/);
  assert.deepEqual(await stored(), [`${first.code}:1`, `${first.code}:2`, `${first.code}:3`, `${second.code}:1`, `${second.code}:3`].toSorted());

  const short = debriefPlan();
  delete short.design;
  const quick = await world.register(short);
  const [only] = await world.enrol(quick, 1);
  refused(await world.code(short, quick, only.code, 3, after), 422, 'Choose which debrief this was. Nothing was stored.');
  refused(await world.code(short, quick, first.code, 1, before), 422, 'Choose a learner code from the list. Nothing was stored.');
});

test('a result from debriefs says that it was told, and never calls a debrief a test', async () => {
  const world = makeWorld({ judge: passAll });
  const plan = debriefPlan();
  delete plan.design;
  plan.table.planned_size = 10;
  const trial = await world.register(plan);
  assert.equal(trial.listing, 'listed');
  const learners = await world.enrol(trial, 10);
  for (const learner of learners) await world.code(plan, trial, learner.code, 1, before);
  for (const learner of learners.slice(0, 8)) await world.code(plan, trial, learner.code, 2, after);

  const running = words(await world.call(`/trials/${trial.trial_id}`));
  assert.match(running, /Running Registered before it ran Told, not tested/);
  assert.match(running, /The claim, made before anyone was debriefed/);
  assert.match(running, /Debriefs Told to a person, who ticked the codes; the same prompts each time/);
  assert.match(running, /The prompts Every learner is asked these, in these words, before the teaching and after it\./);
  for (const prompt of plan.debrief.prompts) assert.ok(running.includes(prompt.prompt), 'the prompts are public');
  assert.doesNotMatch(running, /\btests?\b/i);

  const { data } = await close(world, trial);
  const result = data.result;
  assert.equal(data.status, 'closed');
  assert.equal(result.marking, 'debrief');
  assert.equal(result.forms, 'same');
  assert.deepEqual(result.people, { planned: 10, enrolled: 10, took_test_1: 10, took_test_2: 8, finished: 8, missing: 2 });
  assert.equal(result.claim.verdict, 'held');
  assert.deepEqual(result.cautions.map((caution) => caution.id), ['told', 'no-comparison', 'one-trial', 'drop-out', 'no-retest']);
  assert.equal(
    result.cautions[0].text,
    "Told, not tested. This result rests on what learners said in a debrief, so it shows what they could say and not what they can do. A person listened or read, and ticked the codes, knowing which debrief came before the teaching and which came after. Nobody checked that person's ticks, and the same prompts were asked each time.",
  );
  for (const caution of result.cautions) {
    for (const id of caution.evidence) assert.ok(CARDS.has(id), `the caution "${caution.id}" leans on ${id}, which is not a card`);
    assert.doesNotMatch(caution.text, /\btests?\b/i, caution.id);
  }
  const tight = result.codes.find((code) => code.code === TIGHT);
  assert.deepEqual([tight.improved, tight.same, tight.worse, tight.verdict, tight.worst_case.verdict], [8, 0, 0, 'improved', 'cannot-tell']);
  assert.deepEqual([tight.test_1, tight.test_2], [{ count: 24, opportunities: 24 }, { count: 0, opportunities: 24 }], 'in data the fields keep the names used for tests');

  const page = words(await world.call(`/trials/${trial.trial_id}`));
  assert.match(page, /The result Told, not tested This result rests on what learners said in a debrief\. Nobody was tested\./);
  assert.match(page, /8 of 8 learners did better at Debrief 2 than at Debrief 1, 0 did worse and 0 stayed the same\./);
  assert.match(page, /The table showed this error on 24 of 24 chances at Debrief 1 \(100%\) and 0 of 24 at Debrief 2 \(0%\)\./);
  assert.match(page, /2 learners took part in Debrief 1 and not Debrief 2\. If every one of them had got worse/);
  assert.match(page, /Took part in Debrief 1 10 Finished both debriefs 8 Took part in Debrief 1 only 2/);
  assert.match(page, /Nobody was debriefed again after a gap\./);
  assert.doesNotMatch(page, /\btests?\b/i, 'the page never calls a debrief a test');

  const report = await world.call(`/trials/${trial.trial_id}/report`, { method: 'POST', form: { key: trial.trial_key } });
  assert.equal(report.status, 200);
  const told = words(report);
  assert.match(told, /8 of the 10 learners who took part in Debrief 1 finished both debriefs\./);
  assert.match(told, /What the first debrief showed/);
  assert.match(told, /At Debrief 1/);
  assert.match(told, /Says to pull each stitch as tight as it will go claimed showed this error on 24 of 24 chances/);
  assert.match(told, /Says how to make a slip knot showed it on 0 of 16 chances/);
  assert.match(told, /Keep in mind Told, not tested\./);
  assert.doesNotMatch(told, /\btests?\b/i, 'nor does the educator\'s report');
  assert.doesNotMatch(words(await world.call(`/trials/${trial.trial_id}/report`)), /\btests?\b/i);
  const asData = (await world.call(`/v1/trials/${trial.trial_id}/report`, { key: trial.trial_key })).data;
  assert.equal(asData.suggestions[0].title, 'Too many learners did not come back for Debrief 2');
  for (const suggestion of asData.suggestions) assert.doesNotMatch([suggestion.title, suggestion.why, suggestion.try].join(' '), /\btests?\b/i, suggestion.id);

  const registry = await world.call('/trials');
  assert.ok(registry.text.includes(`<a href="/trials/${trial.trial_id}">${plan.title}</a> <span class="tag">Told, not tested</span>`));
  assert.equal((await world.call('/v1/registry')).data.trials[0].marking, 'debrief');
  assert.equal((await world.call(`/v1/trials/${trial.trial_id}`)).data.plan.debrief.prompts.length, plan.debrief.prompts.length, 'the frozen plan shows the prompts to anyone');
});

test('a later debrief shows what stuck, in the words of a debrief', async () => {
  const world = makeWorld({ judge: passAll });
  const plan = debriefPlan();
  const trial = await world.register(plan);
  const learners = await world.enrol(trial, 8);
  for (const learner of learners) await world.code(plan, trial, learner.code, 1, before);
  for (const learner of learners) await world.code(plan, trial, learner.code, 2, after);
  assert.equal((await close(world, trial)).data.status, 'main-closed');
  assert.match(words(await world.call(`/trials/${trial.trial_id}`)), /Result published, later debrief still open/);
  assert.match((await world.call('/trials')).text, /Result published, later debrief still open/);

  world.advance(7);
  for (const learner of learners.slice(0, 6)) await world.code(plan, trial, learner.code, 3, after);
  const last = await close(world, trial, { part: 'later-test' });
  assert.equal(last.data.status, 'closed');
  assert.deepEqual([last.data.retest.people.took_test_1, last.data.retest.people.took_test_3], [8, 6]);

  const page = words(await world.call(`/trials/${trial.trial_id}`));
  assert.match(page, /What stuck 6 of the 8 learners who took part in Debrief 1 were debriefed again, at least 7 days later\./);
  assert.match(page, /6 of 6 learners did better at the later debrief than at Debrief 1, 0 did worse and 0 stayed the same\./);
  assert.match(page, /The table showed this on 0 of 18 chances at Debrief 1 \(0%\) and 18 of 18 at the later debrief \(100%\)\./);
  assert.match(page, /Of the 6 who were better at Debrief 2, 6 were still better after the gap\./);
  assert.match(page, /Later debrief fingerprint/);
  assert.doesNotMatch(page, /\btests?\b/i);

  const small = await world.register(debriefPlan());
  const few = await world.enrol(small, 6);
  for (const learner of few) await world.code(plan, small, learner.code, 1, before);
  for (const learner of few) await world.code(plan, small, learner.code, 2, after);
  await close(world, small);
  world.advance(7);
  for (const learner of few.slice(0, 3)) await world.code(plan, small, learner.code, 3, after);
  const thin = await close(world, small, { part: 'later-test' });
  assert.equal(thin.data.retest.note, 'Fewer than 5 learners took part in the later debrief, so no breakdown is shown.');
});

test('two versions of a lesson can be set against each other with debriefs', async () => {
  const world = makeWorld({ judge: passAll });
  const plan = debriefPlan();
  plan.lesson = { ...plan.lesson, version: '2', parent: '1', twist: 'I changed the thick yarn to thin yarn because I expect learners to see each stitch.' };
  plan.design = { comparison: 'parent' };
  plan.table.planned_size = 12;
  const trial = await world.register(plan);
  const learners = await world.enrol(trial, 12);
  assert.equal(learners.filter((learner) => learner.version === '2').length, 6, 'a shuffle gives half the table each version');
  for (const learner of learners) await world.code(plan, trial, learner.code, 1, before);
  for (const learner of learners) await world.code(plan, trial, learner.code, 2, learner.version === '2' ? after : before);

  const { result } = (await close(world, trial)).data;
  assert.deepEqual(result.comparison.finished, { twist: 6, parent: 6 });
  const loose = result.comparison.codes.find((row) => row.code === LOOSE);
  assert.deepEqual([loose.twist, loose.parent, loose.verdict], [{ improved: 6, observed: 6 }, { improved: 0, observed: 6 }, 'twist-better']);
  assert.deepEqual(result.cautions.map((caution) => caution.id), ['told', 'one-trial', 'no-retest']);
  const page = words(await world.call(`/trials/${trial.trial_id}`));
  assert.match(page, /The two versions, side by side 6 learners finished with the new version and 6 with its parent\./);
  assert.match(page, /6 of 6 improved with the new version and 0 of 6 with the parent\./);
  assert.doesNotMatch(page, /\btests?\b/i);
});
