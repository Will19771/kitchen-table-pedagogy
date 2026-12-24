// The plug: the API an app, a marker or an AI assistant uses to run a trial.

import { seedProblem } from '../builder/script.mjs';
import { review } from '../protocol/approval.mjs';
import { formFor, placeOf } from '../protocol/assign.mjs';
import { hashOf, isCode, randomCode, readCode, sha256Hex, showCode } from '../protocol/canonical.mjs';
import { TRIAL_ID_LENGTH, checkPlan, codeDebrief, freeze, isRerun, kindsOf, madeFromProblems, mark, sameMeasure } from '../protocol/plan.mjs';
import { MARKUP_PERCENT, PLANS, PRICES_CHECKED_ON, TRIAL_KINDS, planPrice, priceList } from '../protocol/price.mjs';
import { reportOf } from '../protocol/report.mjs';
import { analyse, namesFor, publicResult, publicRetest, retestOf } from '../protocol/result.mjs';
import { LEARNER_CODE_LENGTH, readStatement, Refused } from '../protocol/statements.mjs';
import { bearer, dayOf, json, Problem, readJson, readText, sameText } from './http.mjs';
import * as store from './store.mjs';

const KEY_PREFIX = 'ktp_';
const MAX_PLAN_BYTES = 300_000;
const MAX_STATEMENT_BYTES = 500_000;
const MAX_STATEMENTS = 500;
const MAX_OBSERVATIONS = 5000;
const MAX_LEARNERS_PER_CALL = 200;
const MAX_LEARNERS = 2000;
const MAX_ANSWER_BYTES = 20_000;
const LONGEST_SITTING_SECONDS = 6 * 60 * 60;

// The limits a maker's app has to keep inside, in one place for the documents and the tests.
export const LIMITS = { statements: MAX_STATEMENTS, observations: MAX_OBSERVATIONS, learners_per_call: MAX_LEARNERS_PER_CALL, learners: MAX_LEARNERS };
const DAY_MS = 86_400_000;

const isConstraint = (error) => /UNIQUE|constraint/i.test(String(error?.message));
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

async function isAdmin(ctx) {
  const key = ctx.env.KTP_ADMIN_KEY;
  if (typeof key !== 'string' || key.length < 24) return false;
  return sameText(await sha256Hex(ctx.request.headers.get('x-ktp-admin-key') ?? ''), await sha256Hex(key));
}

async function trialFor(ctx) {
  const id = readCode(ctx.params.id);
  const trial = isCode(id, TRIAL_ID_LENGTH) ? await store.trialOf(ctx.db, id) : null;
  if (!trial) throw new Problem(404, 'There is no trial with that id.');
  return trial;
}

export async function holdsKey(trial, key) {
  return typeof key === 'string' && key.length > 0 && sameText(await sha256Hex(key), trial.key_hash);
}

// A trial that is listed in public, or null. Only a listed trial can be started from: one that
// is held or refused is not shown, so nothing of it may be carried into another plan.
export async function listedTrial(db, id) {
  const code = typeof id === 'string' && id.length <= 40 ? readCode(id) : '';
  const found = isCode(code, TRIAL_ID_LENGTH) ? await store.trialOf(db, code) : null;
  return found?.listing === 'listed' ? found : null;
}

// The id of the trial the builder would start from, for someone who asks to start from this
// one, or null if it cannot. That is the trial itself or, for a lesson that was run again as
// it was, the trial it came from. `source` is the listed trial this one names, or null.
export function startOf(found, source) {
  if (found.listing !== 'listed') return null;
  const root = isRerun(found.plan) ? source : found;
  return root && seedProblem({ trial: root.id, plan: root.plan }) === null ? root.id : null;
}

async function ownedTrial(ctx) {
  const trial = await trialFor(ctx);
  if (!(await holdsKey(trial, bearer(ctx.request)))) {
    throw new Problem(401, 'This needs the trial key, sent in the header "Authorization: Bearer <trial key>". The key was shown once, when the trial was registered.', {}, { 'www-authenticate': 'Bearer' });
  }
  return trial;
}

const links = (ctx, id, plan) => ({
  page: `${ctx.origin}/trials/${id}`,
  result: `${ctx.origin}/v1/trials/${id}/result`,
  learners: `${ctx.origin}/v1/trials/${id}/learners`,
  statements: `${ctx.origin}/v1/trials/${id}/statements`,
  close: `${ctx.origin}/v1/trials/${id}/close`,
  report: `${ctx.origin}/trials/${id}/report`,
  // A trial that uses debriefs: where learners read the prompts, and where a person codes what they said.
  ...(plan.marking.method === 'debrief' ? { debrief_prompts: `${ctx.origin}/d/${id}`, debrief_coding: `${ctx.origin}/trials/${id}/debrief` } : {}),
});

// POST /v1/trials: register a plan before the trial runs.
export async function register(ctx) {
  if (ctx.env.OPEN_REGISTRATION !== 'yes' && !(await isAdmin(ctx))) {
    throw new Problem(403, 'Registration is not open to everyone yet. It opens when accounts are built.');
  }
  const { errors, warnings, plan, tests } = checkPlan(await readJson(ctx.request, MAX_PLAN_BYTES));
  if (errors.length > 0) throw new Problem(422, 'The plan was not accepted. Nothing was registered.', { problems: errors });
  if (plan.lesson.made_from) {
    const source = await listedTrial(ctx.db, plan.lesson.made_from);
    const problems = madeFromProblems(plan, source?.plan ?? null);
    if (problems.length > 0) throw new Problem(422, 'The plan was not accepted. Nothing was registered.', { problems });
  }
  if (plan.supersedes) {
    plan.supersedes = readCode(plan.supersedes);
    if (!isCode(plan.supersedes, TRIAL_ID_LENGTH) || !(await store.trialOf(ctx.db, plan.supersedes))) {
      throw new Problem(422, 'The plan was not accepted. Nothing was registered.', { problems: ['"supersedes" names a trial that does not exist.'] });
    }
  }
  const registeredOn = dayOf(ctx.now());
  const frozen = await freeze(plan, tests, registeredOn);
  const verdict = await review(plan, tests, { judge: ctx.judge ?? null });
  const id = randomCode(TRIAL_ID_LENGTH);
  const key = KEY_PREFIX + randomCode(32);
  await store.insertTrial(ctx.db, {
    id,
    registered_on: registeredOn,
    registration_hash: frozen.registration_hash,
    plan: frozen.plan,
    tests,
    key_hash: await sha256Hex(key),
    secret: randomCode(32),
    listing: verdict.decision,
    review: verdict,
  });
  return json(
    {
      trial_id: id,
      registered_on: registeredOn,
      registration_hash: frozen.registration_hash,
      trial_key: key,
      keep_the_key: 'The trial key is shown once and cannot be recovered. Keep it on a server or in a password manager. Never put it in a page or an app that learners download.',
      listing: verdict.decision,
      review: verdict,
      warnings,
      links: links(ctx, id, frozen.plan),
    },
    201,
  );
}

function publicTrial(ctx, trial) {
  const base = { trial_id: trial.id, registered_on: trial.registered_on, registration_hash: trial.registration_hash, status: trial.status, listing: trial.listing };
  if (trial.listing !== 'listed') return { ...base, note: 'This trial is registered and its plan is frozen. It is shown in public once it has been approved.' };
  return { ...base, plan: trial.plan, closed_on: trial.closed_on, result_hash: trial.result_hash, retest_hash: trial.retest_hash, links: { page: `${ctx.origin}/trials/${trial.id}`, result: `${ctx.origin}/v1/trials/${trial.id}/result` } };
}

// GET /v1/trials/:id
export async function trial(ctx) {
  const found = await trialFor(ctx);
  if (await holdsKey(found, bearer(ctx.request))) {
    return json({ ...publicTrial(ctx, { ...found, listing: 'listed' }), listing: found.listing, review: found.review, links: links(ctx, found.id, found.plan) });
  }
  return json(publicTrial(ctx, found));
}

// What the list of trials says about one trial. Nothing here is private.
export function summary(row) {
  const shown = row.result ? publicResult(row.result) : null;
  return {
    trial_id: row.id,
    title: row.plan.title,
    author: row.plan.author ?? null,
    lesson: row.plan.lesson,
    marking: row.plan.marking.method,
    taxonomy: { id: row.plan.taxonomy.id, version: row.plan.taxonomy.version },
    registered_on: row.registered_on,
    registration_hash: row.registration_hash,
    status: row.status,
    closed_on: row.closed_on,
    finished: shown ? shown.people.finished : null,
    claim: shown && shown.enough ? shown.claim.verdict : null,
  };
}

// GET /v1/registry: every listed trial, open or closed, whatever its result.
export async function registry(ctx) {
  const rows = await store.listed(ctx.db);
  return json({ count: rows.length, trials: rows.map(summary) });
}

export const registryRows = async (db) => (await store.listed(db)).map(summary);

function presentLearner(ctx, found, learner) {
  const out = { code: learner.code, shown_as: showCode(learner.code) };
  if (found.plan.design.forms === 'crossed') out.first_form = learner.first_form;
  if (learner.arm) out.version = learner.arm === 'twist' ? found.plan.lesson.version : found.plan.lesson.parent;
  if (found.tests) {
    out.tests = { 1: `${ctx.origin}/t/${found.id}/${learner.code}/1`, 2: `${ctx.origin}/t/${found.id}/${learner.code}/2` };
    if (found.plan.design.retest_after_days) out.tests[3] = `${ctx.origin}/t/${found.id}/${learner.code}/3`;
  }
  // The prompts of a debrief are the same for everyone, so the address carries no learner code.
  if (found.plan.marking.method === 'debrief') out.debrief = `${ctx.origin}/d/${found.id}`;
  return out;
}

// POST /v1/trials/:id/learners: ask for code numbers. We never learn whose they are.
export async function enrol(ctx) {
  const found = await ownedTrial(ctx);
  if (found.status !== 'open') throw new Problem(409, 'This trial is closed, so nobody can join it.');
  const body = await readJson(ctx.request, 1000, {});
  const count = body?.count ?? 1;
  if (!Number.isInteger(count) || count < 1 || count > MAX_LEARNERS_PER_CALL) {
    throw new Problem(422, `"count" must be a whole number from 1 to ${MAX_LEARNERS_PER_CALL}.`);
  }
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const already = await store.countLearners(ctx.db, found.id);
    if (already + count > MAX_LEARNERS) throw new Problem(409, `A trial can hold at most ${MAX_LEARNERS} learners.`);
    const learners = [];
    for (let i = 0; i < count; i += 1) {
      const position = already + i;
      learners.push({ code: randomCode(LEARNER_CODE_LENGTH), position, ...(await placeOf(found.plan, found.secret, position)) });
    }
    try {
      await store.insertLearners(ctx.db, found.id, learners);
    } catch (error) {
      if (isConstraint(error)) continue;
      throw error;
    }
    return json(
      {
        learners: learners.map((learner) => presentLearner(ctx, found, learner)),
        note: 'Hand out one code to each learner and keep your own list of who has which. That list stays with you. We never see it.',
      },
      201,
    );
  }
  throw new Problem(503, 'Too many learners were joining at the same moment. Try again.');
}

// POST /v1/trials/:id/statements: records in the shape of xAPI statements. All or none.
export async function statements(ctx) {
  const found = await ownedTrial(ctx);
  if (found.status === 'closed') throw new Problem(409, 'This trial is closed. It takes no more records.');
  const body = await readJson(ctx.request, MAX_STATEMENT_BYTES);
  const list = Array.isArray(body) ? body : [body];
  if (list.length < 1 || list.length > MAX_STATEMENTS) throw new Problem(422, `Send between 1 and ${MAX_STATEMENTS} statements at a time.`);

  const kinds = kindsOf(found.plan);
  const today = dayOf(ctx.now());
  const known = await store.learnerCodes(ctx.db, found.id);
  const finished = await store.finishedTests(ctx.db, found.id);
  const gap = found.plan.design.retest_after_days;
  const problems = [];
  const records = [];

  list.forEach((statement, at) => {
    const refuse = (problem) => problems.push({ statement: at + 1, problem });
    let record;
    try {
      record = readStatement(statement, { trialId: found.id, kinds, today });
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      return refuse(error.message);
    }
    if (!known.has(record.learner)) return refuse('That learner code was not given out by this trial.');
    if (record.kind === 'use') {
      if (found.status !== 'open') return refuse(`The first part of this trial is closed. Only ${namesFor(found.plan.marking.method).later} is still accepted.`);
      return records.push(record);
    }
    if (found.plan.marking.method === 'self') return refuse('The tests of this trial are marked on the test page. Test results cannot be sent in.');
    if (found.plan.marking.method === 'debrief') return refuse('This trial uses debriefs, which a person codes on the coding page. Results cannot be sent in.');
    const name = `${record.learner}:${record.test}`;
    if (finished.has(name)) return refuse(`Test ${record.test} is already recorded for this learner. A record is never replaced.`);
    if (record.test < 3 && found.status !== 'open') return refuse('The first part of this trial is closed. Only the later test is still accepted.');
    if (record.test > 1 && !finished.has(`${record.learner}:1`)) return refuse('Test 1 has to be recorded for this learner first.');
    if (record.test === 3) {
      if (!gap) return refuse('This trial did not plan a later test.');
      const last = finished.get(`${record.learner}:2`) ?? finished.get(`${record.learner}:1`);
      if (daysBetween(last, record.day) < gap) return refuse(`The later test comes at least ${gap} days after the last test.`);
    }
    finished.set(name, record.day);
    return records.push(record);
  });

  if (problems.length > 0) throw new Problem(422, 'Nothing was stored, because at least one statement was refused.', { problems });
  if (records.reduce((sum, record) => sum + (record.observations?.length ?? 0), 0) > MAX_OBSERVATIONS) {
    throw new Problem(413, `Nothing was stored. One request can carry at most ${MAX_OBSERVATIONS.toLocaleString('en-GB')} code counts. Send fewer statements at a time.`);
  }
  try {
    await store.insertRecords(ctx.db, found.id, records);
  } catch (error) {
    if (isConstraint(error)) throw new Problem(409, 'Nothing was stored: one of these records arrived twice at the same moment. Send them again.');
    throw error;
  }
  return json({ stored: records.length });
}

// POST /v1/trials/:id/close: work out the result and fix it for good.
export async function close(ctx) {
  const found = await ownedTrial(ctx);
  if (found.status === 'closed') throw new Problem(409, 'This trial is already closed. A published result is never changed.');
  if (found.status === 'main-closed') {
    const body = await readJson(ctx.request, 1000, {});
    if (body?.part !== 'later-test') {
      throw new Problem(409, `The first part of this trial is already closed and its result is fixed. To close ${found.plan.marking.method === 'debrief' ? 'the later debrief' : 'the later test'} as well, send { "part": "later-test" }.`);
    }
  }
  const closedOn = dayOf(ctx.now());
  const names = namesFor(found.plan.marking.method);
  const facts = { trialId: found.id, registrationHash: found.registration_hash, closedOn };
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const records = await store.recordsOf(ctx.db, found.id);
    if (found.status === 'open') {
      const { result } = analyse(found.plan, records, facts);
      const shown = publicResult(result);
      const resultHash = await hashOf(shown);
      const next = found.plan.design.retest_after_days ? 'main-closed' : 'closed';
      const done = await store.closeMain(ctx.db, found.id, { result, resultHash, closedOn, next, observations: records.observations.length, uses: records.uses.length });
      if (done) {
        await store.dropUnfinished(ctx.db, found.id, next === 'closed' ? 3 : 2);
        return json({
          trial_id: found.id,
          status: next,
          result_hash: resultHash,
          result: shown,
          note: next === 'closed' ? 'The trial is closed and its result is fixed.' : `The first part is closed and its result is fixed. ${capital(names.later)} is still open. When it is done, close again with { "part": "later-test" }.`,
        });
      }
    } else {
      const retest = retestOf(found.plan, records, facts);
      const shown = publicRetest(retest, names);
      const retestHash = await hashOf(shown);
      if (await store.closeRetest(ctx.db, found.id, { retest, retestHash, closedOn, observations: records.observations.length })) {
        await store.dropUnfinished(ctx.db, found.id, 3);
        return json({ trial_id: found.id, status: 'closed', retest_hash: retestHash, retest: shown, note: 'The trial is closed and its result is fixed.' });
      }
    }
  }
  throw new Problem(409, 'Records were still arriving, so the trial was not closed. Try again in a moment.');
}

export function shownResult(found) {
  if (!found.result) {
    return { trial_id: found.id, status: found.status, note: 'The result appears when the trial is closed. Until then nobody can see it, the maker included.' };
  }
  return {
    trial_id: found.id,
    status: found.status,
    closed_on: found.closed_on,
    result_hash: found.result_hash,
    result: publicResult(found.result),
    retest_hash: found.retest_hash,
    retest: found.retest ? publicRetest(found.retest, namesFor(found.plan.marking.method)) : null,
  };
}

// GET /v1/trials/:id/result
export async function result(ctx) {
  const found = await trialFor(ctx);
  if (found.listing !== 'listed' && !(await holdsKey(found, bearer(ctx.request)))) throw new Problem(404, 'This trial is not listed in public yet.');
  return json(shownResult(found));
}

export async function buildReport(db, found) {
  if (!found.result) throw new Problem(409, 'The report is written when the trial is closed. Until then nobody can see how it is going, so that nobody is tempted to stop at a lucky moment.');
  const records = await store.recordsOf(db, found.id);
  const analysis = analyse(found.plan, records, { trialId: found.id, registrationHash: found.registration_hash, closedOn: found.closed_on });
  const others = (await store.siblings(db, found)).map(publicResult);
  // Only what the page of that trial already shows in public is set beside this one.
  const made = found.plan.lesson.made_from ?? null;
  const source = made ? await listedTrial(db, made) : null;
  const startedFrom = made
    ? { trial_id: made, result: source?.result ? publicResult(source.result) : null, measure: source ? sameMeasure(found.plan, source.plan) : 'unknown' }
    : null;
  return reportOf(found.plan, analysis, { retest: found.retest, others, startedFrom, startable: startOf(found, source) !== null });
}

// GET /v1/trials/:id/report: the educator's private report.
export async function report(ctx) {
  return json(await buildReport(ctx.db, await ownedTrial(ctx)));
}

// GET /v1/prices
export async function prices() {
  return json({
    status: 'proposed',
    note: 'Nothing is charged yet. Teaching, learning and publishing in the open are free. AI help bought through us costs what the model\'s maker charges, plus the markup. Your own AI assistant, connected through the plug, costs nothing from us. Two paid plans, for work kept private, go on sale when the service opens.',
    markup_percent: MARKUP_PERCENT,
    unit: 'US dollars per million tokens',
    list_prices_checked_on: PRICES_CHECKED_ON,
    models: priceList(),
    plans: PLANS.map((plan) => ({ id: plan.id, name: plan.name, usd_a_month: plan.usd_a_month, each: plan.each, price: planPrice(plan), purpose: plan.purpose, on_sale: false })),
    trial_kinds: TRIAL_KINDS.map((kind) => ({ id: kind.id, name: kind.name, plans: kind.plans, who: kind.who, public: kind.public, built: kind.built })),
  });
}

// The admin addresses answer "not found" to anyone without the admin key.
export async function adminHeld(ctx) {
  if (!(await isAdmin(ctx))) throw new Problem(404, 'Not found.');
  const rows = await store.held(ctx.db);
  return json({ count: rows.length, held: rows.map((row) => ({ trial_id: row.id, registered_on: row.registered_on, plan: row.plan, tests: row.tests, review: row.review })) });
}

// The people who asked to be told when the site opens to families.
export async function adminInterest(ctx) {
  if (!(await isAdmin(ctx))) throw new Problem(404, 'Not found.');
  const rows = await store.interestList(ctx.db);
  return json({ count: rows.length, people: rows });
}

export async function adminDecide(ctx) {
  if (!(await isAdmin(ctx))) throw new Problem(404, 'Not found.');
  const found = await trialFor(ctx);
  const body = await readJson(ctx.request, 4000);
  if (body?.decision !== 'listed' && body?.decision !== 'refused') throw new Problem(422, '"decision" must be "listed" or "refused".');
  if (body.note !== undefined && (typeof body.note !== 'string' || body.note.length > 1000)) throw new Problem(422, '"note" must be text of at most 1,000 characters.');
  const decided = { ...found.review, decided: { by: 'person', on: dayOf(ctx.now()), decision: body.decision, note: body.note ?? null } };
  if (!(await store.setListing(ctx.db, found.id, body.decision, decided))) throw new Problem(409, 'This trial has already been decided.');
  return json({ trial_id: found.id, listing: body.decision });
}

// A debrief in place of a test, for a skill that cannot be tested on a screen.

// Everything the coding sheet may send. There is no field for what a learner said.
const DEBRIEF_FIELDS = ['key', 'learner', 'which', 'tick', 'confirm'];

// What the coding page shows: every learner in the order of joining, and the day each of
// their debriefs was coded.
export async function debriefSheet(db, found) {
  const [learners, finished] = await Promise.all([store.learnersOf(db, found.id), store.finishedTests(db, found.id)]);
  const planned = found.plan.design.retest_after_days ? [1, 2, 3] : [1, 2];
  return { planned, learners: learners.map((code) => ({ code, done: planned.map((test) => finished.get(`${code}:${test}`) ?? null) })) };
}

// Record one coded debrief. `sent` is the form the coder filled in: a learner code, which
// debrief it was, and a tick for each code the learner showed at each prompt. The ticks are
// counted and the counts are kept. What the learner said is not asked for, and there is
// nowhere to put it. Answers with a sentence for the coder, or throws a Problem that says
// what to put right. Nothing is stored unless everything is in order.
export async function recordDebrief(ctx, found, sent) {
  const plan = found.plan;
  if (found.status === 'closed') throw new Problem(409, 'This trial is closed. It takes no more debriefs.');
  // The sheet asks for a learner code, which debrief it was, ticks and a confirmation. A form
  // that carries anything else is refused whole, as a statement is. Nothing is trimmed and kept.
  for (const name of sent.keys()) {
    if (!DEBRIEF_FIELDS.includes(name)) throw new Problem(422, 'This form carries something the coding sheet does not ask for. Nothing was stored.');
  }
  const learner = readCode(sent.get('learner') ?? '');
  if (!isCode(learner, LEARNER_CODE_LENGTH) || !(await store.learnerOf(ctx.db, found.id, learner))) throw new Problem(422, 'Choose a learner code from the list. Nothing was stored.');
  const gap = plan.design.retest_after_days;
  const test = Number(sent.get('which'));
  if (![1, 2, 3].includes(test) || (test === 3 && !gap)) throw new Problem(422, 'Choose which debrief this was. Nothing was stored.');
  if (sent.get('confirm') !== 'yes') throw new Problem(422, 'Tick the last box, to say that you are not this learner. Nothing was stored.');

  const prompts = plan.debrief.prompts;
  const shown = {};
  for (const tick of sent.getAll('tick')) {
    const [promptId, codeId, ...more] = tick.split('.');
    const prompt = prompts.find((one) => one.id === promptId);
    if (more.length > 0 || !prompt || !prompt.codes.includes(codeId)) throw new Problem(422, 'One of the ticks does not belong to the prompts of this trial. Nothing was stored.');
    (shown[promptId] ??= []).push(codeId);
  }

  const who = showCode(learner);
  const today = dayOf(ctx.now());
  const finished = await store.finishedTests(ctx.db, found.id);
  const twice = `Debrief ${test} is already recorded for ${who}. A record is never replaced.`;
  if (finished.has(`${learner}:${test}`)) throw new Problem(409, twice);
  if (test < 3 && found.status !== 'open') throw new Problem(409, 'The first part of this trial is closed. Only the later debrief is still accepted.');
  if (test > 1 && !finished.has(`${learner}:1`)) throw new Problem(422, `Debrief 1 has to be recorded for ${who} first. Nothing was stored.`);
  if (test === 3) {
    const wait = gap - daysBetween(finished.get(`${learner}:2`) ?? finished.get(`${learner}:1`), today);
    if (wait > 0) throw new Problem(422, `The later debrief comes at least ${gap} days after the last one. For ${who} that is in ${wait} ${wait === 1 ? 'day' : 'days'}. Nothing was stored.`);
  }
  const stored = await store.insertDebrief(ctx.db, found.id, learner, test, codeDebrief(prompts, shown), today);
  if (stored === 'already') throw new Problem(409, twice);
  if (stored === 'closed') throw new Problem(409, 'This trial was closed a moment ago. Nothing was stored.');
  return `Debrief ${test} is recorded for ${who}.`;
}

// The test page.

// Work out what a learner should see at a test address. Nothing here says whether the trial
// or the learner code was the part that was wrong.
export async function sitting(ctx) {
  const trialId = readCode(ctx.params.trial);
  const code = readCode(ctx.params.learner);
  const test = Number(ctx.params.test);
  const found = isCode(trialId, TRIAL_ID_LENGTH) && isCode(code, LEARNER_CODE_LENGTH) && [1, 2, 3].includes(test) ? await store.trialOf(ctx.db, trialId) : null;
  const gap = found?.plan.design.retest_after_days;
  if (!found || !found.tests || (test === 3 && !gap)) return { state: 'unknown' };
  const learner = await store.learnerOf(ctx.db, found.id, code);
  if (!learner) return { state: 'unknown' };
  const base = { trial: found, learner, test };
  if (found.status === 'closed' || (test < 3 && found.status !== 'open')) return { ...base, state: 'closed' };
  const sittings = await store.sittingsOf(ctx.db, found.id, code);
  if (sittings.get(test)?.done) return { ...base, state: 'already' };
  if (test > 1 && !sittings.get(1)?.done) return { ...base, state: 'test-1-first' };
  if (test === 3) {
    const last = sittings.get(2)?.done ? sittings.get(2).day : sittings.get(1).day;
    const wait = gap - daysBetween(last, dayOf(ctx.now()));
    if (wait > 0) return { ...base, state: 'too-soon', wait };
  }
  const form = formFor(learner.first_form, test, Boolean(found.tests.C));
  return { ...base, state: 'ready', form, items: found.tests[form].items, started_at: sittings.get(test)?.started_at ?? null };
}

// GET /t/:trial/:learner/:test
export async function openTest(ctx) {
  const at = await sitting(ctx);
  if (at.state === 'ready') await store.startSitting(ctx.db, at.trial.id, at.learner.code, at.test, at.form, ctx.now());
  return at;
}

// POST /t/:trial/:learner/:test: mark the answers, keep the codes, and let the answers go.
export async function submitTest(ctx) {
  const at = await sitting(ctx);
  if (at.state !== 'ready') return at;
  const sent = new URLSearchParams(await readText(ctx.request, MAX_ANSWER_BYTES));
  const answers = {};
  for (const item of at.items) {
    const value = sent.get(item.id);
    if (value !== null && /^\d$/.test(value)) answers[item.id] = Number(value);
  }
  const marked = mark({ items: at.items }, answers, kindsOf(at.trial.plan));
  const now = ctx.now();
  const taken = at.started_at ? Math.round((now - at.started_at) / 1000) : null;
  const seconds = taken !== null && taken >= 0 && taken <= LONGEST_SITTING_SECONDS ? taken : null;
  await store.startSitting(ctx.db, at.trial.id, at.learner.code, at.test, at.form, null);
  const stored = await store.finishSitting(ctx.db, at.trial.id, at.learner.code, at.test, marked.observations, dayOf(now), seconds);
  return stored ? { ...at, state: 'finished', right: marked.right, total: marked.items } : { ...at, state: 'already' };
}
