// The Worker: every address the site and the plug answer.

import * as api from './api.mjs';
import { buildPage, checkHandler, debriefExampleHandler, exampleHandler, triedHandler, turnHandler } from './build.mjs';
import { BUILD_SCRIPT } from './build-script.mjs';
import { approvalPage, plugPage, pricesPage, privacyPage, protocolPage } from './guides.mjs';
import { lessonsFor, needsOf } from '../protocol/find.mjs';
import { html } from './html.mjs';
import { dayOf, json, Problem, readText, text } from './http.mjs';
import { CARD_COUNT, CARDS, CREDIT, STRENGTHS, catalogue } from './knowledge.mjs';
import { llmsTxt, openapi } from './machine.mjs';
import * as pages from './pages.mjs';
import * as store from './store.mjs';
import { DEBRIEF_SCRIPT, STYLE, TEST_SCRIPT } from './style.mjs';

const MAX_KEY_FORM_BYTES = 2000;
const MAX_DEBRIEF_FORM_BYTES = 20_000;
const MAX_FIND_FORM_BYTES = 4000;
const MAX_JOIN_FORM_BYTES = 2000;

const page = (markup, status = 200, cache = 'no-store') => new Response(markup, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': cache } });
const staticPage = (markup) => page(markup, 200, 'public, max-age=300');

// A listed trial is shown with its family: the trial its lesson was started from, the listed
// trials that were started from it, and the trial the builder would start from. That last one
// is the trial itself, or, for a lesson that was run again as it was, the one it came from.
// One more is asked for than the page shows, so that it can say when there are more.
async function familyOf(db, found) {
  const made = found.plan.lesson.made_from;
  const [source, later] = await Promise.all([made ? api.listedTrial(db, made) : null, store.startedFrom(db, found.id, pages.LATER_SHOWN + 1)]);
  return { source: source ? api.summary(source) : null, later: later.slice(0, pages.LATER_SHOWN).map(api.summary), more: later.length > pages.LATER_SHOWN, start: api.startOf(found, source) };
}

async function trialPage(ctx) {
  const found = await pageTrial(ctx);
  if (!found) return page(pages.notFound(), 404);
  const family = found.listing === 'listed' ? await familyOf(ctx.db, found) : null;
  return page(pages.trialPage(found, api.shownResult(found), family));
}

async function pageTrial(ctx) {
  const id = ctx.params.id.toUpperCase().replace(/[\s-]/g, '');
  return /^[0-9A-Z]{10}$/.test(id) ? store.trialOf(ctx.db, id) : null;
}

async function reportForm(ctx) {
  const found = await pageTrial(ctx);
  return found ? page(pages.reportForm(found)) : page(pages.notFound(), 404);
}

async function reportPage(ctx) {
  const found = await pageTrial(ctx);
  if (!found) return page(pages.notFound(), 404);
  const key = new URLSearchParams(await readText(ctx.request, MAX_KEY_FORM_BYTES)).get('key')?.trim() ?? '';
  if (!(await api.holdsKey(found, key))) return page(pages.reportForm(found, 'That is not the key for this trial.'), 401);
  try {
    return page(pages.reportPage(found, await api.buildReport(ctx.db, found)));
  } catch (error) {
    if (error instanceof Problem) return page(pages.reportForm(found, error.message), error.status);
    throw error;
  }
}

// Finding a lesson by what a learner gets wrong. A check is the public taster of a listed
// trial. An id that is not listed, or has no taster, gets the same answer as an unknown one.
async function findTrial(ctx) {
  const id = ctx.params.id.toUpperCase().replace(/[\s-]/g, '');
  const found = /^[0-9A-Z]{10}$/.test(id) ? await api.listedTrial(ctx.db, id) : null;
  return found?.plan.taster ? found : null;
}

async function findIndex(ctx) {
  const rows = await store.withTaster(ctx.db, pages.FIND_SHOWN + 1);
  return page(pages.findIndex(rows.slice(0, pages.FIND_SHOWN), rows.length > pages.FIND_SHOWN));
}

async function findCheck(ctx) {
  const found = await findTrial(ctx);
  return found ? page(pages.findCheck(found)) : page(pages.notFound(), 404);
}

// The answers are marked in memory. Nothing is written, and nothing is put in a log.
async function findShown(ctx) {
  const found = await findTrial(ctx);
  if (!found) return page(pages.notFound(), 404);
  const sent = new URLSearchParams(await readText(ctx.request, MAX_FIND_FORM_BYTES));
  const answers = {};
  for (const item of found.plan.taster.items) {
    const picked = sent.get(item.id);
    if (picked !== null && /^[0-9]$/.test(picked) && Number(picked) < item.options.length) answers[item.id] = Number(picked);
  }
  if (Object.keys(answers).length < found.plan.taster.items.length) return page(pages.findCheck(found), 422);
  const shown = needsOf(found.plan, answers);
  const rows = shown.needs.length > 0 ? await store.resultsOn(ctx.db, found.plan.taxonomy.id, found.plan.taxonomy.version, pages.FIND_SHOWN + 1) : [];
  return page(pages.findShown(found, shown, lessonsFor(shown.needs, rows.slice(0, pages.FIND_SHOWN)), rows.length > pages.FIND_SHOWN));
}

// A debrief in place of a test. Three addresses: the prompts a learner answers, a form that
// asks for the trial key, and the sheet on which a person codes what a learner said.

async function debriefTrial(ctx) {
  const found = await pageTrial(ctx);
  return found?.plan.marking.method === 'debrief' ? found : null;
}

async function debriefPrompts(ctx) {
  const found = await debriefTrial(ctx);
  if (!found) return page(pages.debriefState('unknown'), 404);
  return page(found.status === 'closed' ? pages.debriefState('closed') : pages.debriefPrompts(found));
}

async function debriefForm(ctx) {
  const found = await debriefTrial(ctx);
  return found ? page(pages.debriefForm(found)) : page(pages.notFound(), 404);
}

// With the key alone, the sheet is shown. With a learner as well, one coded debrief is
// recorded first. The key comes in the body of the request, as it does for the report.
async function debriefSheet(ctx) {
  const found = await debriefTrial(ctx);
  if (!found) return page(pages.notFound(), 404);
  const sent = new URLSearchParams(await readText(ctx.request, MAX_DEBRIEF_FORM_BYTES));
  const key = sent.get('key')?.trim() ?? '';
  if (!(await api.holdsKey(found, key))) return page(pages.debriefForm(found, 'That is not the key for this trial.'), 401);
  const outcome = { said: null, problem: null, kept: null };
  let status = 200;
  if (sent.has('learner')) {
    try {
      outcome.said = await api.recordDebrief(ctx, found, sent);
    } catch (error) {
      if (!(error instanceof Problem)) throw error;
      outcome.problem = error.message;
      // Nothing was stored, so the coder gets the same ticks back and need not make them again.
      outcome.kept = { learner: sent.get('learner') ?? '', which: sent.get('which') ?? '', ticks: sent.getAll('tick') };
      status = error.status;
    }
  }
  return page(pages.debriefSheet(found, key, await api.debriefSheet(ctx.db, found), outcome), status);
}

// The list of people who asked to be told when the site opens to families. An address is
// lower-cased so that the same address counts once. A box that people cannot see is filled
// in only by a program, and what such a program sends is thanked and not stored.
function emailOf(sent) {
  const email = (sent.get('email') ?? '').trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email) ? email : null;
}

async function joinSent(ctx) {
  const sent = new URLSearchParams(await readText(ctx.request, MAX_JOIN_FORM_BYTES));
  if ((sent.get('website') ?? '') !== '') return page(pages.joinThanks());
  const wants = pages.WANT_IDS.includes(sent.get('wants')) ? sent.get('wants') : null;
  const email = emailOf(sent);
  if (!email) return page(pages.joinPage('That does not look like an email address. Check it and try again.', { email: (sent.get('email') ?? '').slice(0, 254), wants }), 422);
  if (sent.get('adult') !== 'yes') return page(pages.joinPage('Tick the box to say that you are 18 or over.', { email, wants }), 422);
  await store.addInterest(ctx.db, email, wants, dayOf(ctx.now()));
  return page(pages.joinThanks());
}

// The answer is the same whether or not the address was on the list, so the page cannot be
// used to find out who is on it.
async function leaveSent(ctx) {
  const email = emailOf(new URLSearchParams(await readText(ctx.request, MAX_JOIN_FORM_BYTES)));
  if (!email) return page(pages.leavePage('That does not look like an email address. Check it and try again.'), 422);
  await store.dropInterest(ctx.db, email);
  return page(pages.leftPage());
}

const testState = (at) => page(at.state === 'ready' ? pages.testPage(at) : pages.testState(at), at.state === 'unknown' ? 404 : 200);

function evidenceList(ctx) {
  const q = (ctx.url.searchParams.get('q') ?? '').slice(0, 100);
  return json({ count: CARD_COUNT, licence: 'CC-BY-4.0', credit: CREDIT, strengths: STRENGTHS, strands: catalogue(q) }, 200, { 'cache-control': 'public, max-age=300' });
}

function evidenceOne(ctx) {
  const card = CARDS.get(ctx.params.id);
  if (!card) throw new Problem(404, 'There is no evidence card with that id.');
  return json({ licence: 'CC-BY-4.0', credit: CREDIT, card }, 200, { 'cache-control': 'public, max-age=300' });
}

// Every address, in the order it is tried. `:name` matches one part of the path.
const ROUTES = [
  ['GET', '/', () => staticPage(pages.home())],
  ['GET', '/build', () => staticPage(buildPage())],
  ['GET', '/build/example', exampleHandler],
  ['GET', '/build/example/debrief', debriefExampleHandler],
  ['GET', '/build/tried', triedHandler],
  ['POST', '/build/turn', turnHandler],
  ['GET', '/find', findIndex],
  ['GET', '/find/:id', findCheck],
  ['POST', '/find/:id', findShown],
  ['GET', '/join', () => staticPage(pages.joinPage())],
  ['POST', '/join', joinSent],
  ['GET', '/join/leave', () => staticPage(pages.leavePage())],
  ['POST', '/join/leave', leaveSent],
  ['GET', '/trials', async (ctx) => page(pages.registry(await api.registryRows(ctx.db)))],
  ['GET', '/trials/:id', trialPage],
  ['GET', '/trials/:id/report', reportForm],
  ['POST', '/trials/:id/report', reportPage],
  ['GET', '/trials/:id/debrief', debriefForm],
  ['POST', '/trials/:id/debrief', debriefSheet],
  ['GET', '/d/:id', debriefPrompts],
  ['GET', '/t/:trial/:learner/:test', async (ctx) => testState(await api.openTest(ctx))],
  ['POST', '/t/:trial/:learner/:test', async (ctx) => testState(await api.submitTest(ctx))],
  ['GET', '/evidence', (ctx) => staticPage(pages.evidenceIndex((ctx.url.searchParams.get('q') ?? '').slice(0, 100)))],
  ['GET', '/evidence/:id', (ctx) => (CARDS.has(ctx.params.id) ? staticPage(pages.evidenceCard(CARDS.get(ctx.params.id))) : page(pages.notFound(), 404))],
  ['GET', '/protocol', () => staticPage(protocolPage())],
  ['GET', '/plug', (ctx) => staticPage(plugPage(ctx.origin))],
  ['GET', '/prices', () => staticPage(pricesPage())],
  ['GET', '/privacy', () => staticPage(privacyPage())],
  ['GET', '/approval', () => staticPage(approvalPage())],
  ['GET', '/assets/site.css', () => text(STYLE, 'text/css', 'public, max-age=3600')],
  ['GET', '/assets/test.js', () => text(TEST_SCRIPT, 'text/javascript', 'public, max-age=3600')],
  ['GET', '/assets/debrief.js', () => text(DEBRIEF_SCRIPT, 'text/javascript', 'public, max-age=3600')],
  ['GET', '/assets/build.js', () => text(BUILD_SCRIPT, 'text/javascript', 'public, max-age=300')],
  ['GET', '/llms.txt', (ctx) => text(llmsTxt(ctx.origin))],
  ['GET', '/robots.txt', () => text('User-agent: *\nDisallow: /t/\nDisallow: /d/\nDisallow: /v1/admin/\n')],
  ['GET', '/v1/openapi.json', (ctx) => json(openapi(ctx.origin), 200, { 'cache-control': 'public, max-age=300' })],
  ['GET', '/v1/registry', api.registry],
  ['GET', '/v1/prices', api.prices],
  ['GET', '/v1/evidence', evidenceList],
  ['GET', '/v1/evidence/:id', evidenceOne],
  ['POST', '/v1/plans/check', checkHandler],
  ['POST', '/v1/trials', api.register],
  ['GET', '/v1/trials/:id', api.trial],
  ['POST', '/v1/trials/:id/learners', api.enrol],
  ['POST', '/v1/trials/:id/statements', api.statements],
  ['POST', '/v1/trials/:id/close', api.close],
  ['GET', '/v1/trials/:id/result', api.result],
  ['GET', '/v1/trials/:id/report', api.report],
  ['GET', '/v1/admin/held', api.adminHeld],
  ['POST', '/v1/admin/trials/:id/listing', api.adminDecide],
  ['GET', '/v1/admin/interest', api.adminInterest],
].map(([method, pattern, handler]) => ({ method, pattern, parts: pattern.split('/'), handler }));

export const ROUTE_PATTERNS = ROUTES.map((route) => `${route.method} ${route.pattern}`);

function match(route, parts) {
  if (route.parts.length !== parts.length) return null;
  const params = {};
  for (let at = 0; at < parts.length; at += 1) {
    const want = route.parts[at];
    if (want.startsWith(':')) {
      if (parts[at] === '') return null;
      try {
        params[want.slice(1)] = decodeURIComponent(parts[at]);
      } catch {
        return null;
      }
    } else if (want !== parts[at]) return null;
  }
  return params;
}

// Headers on every answer. Pages load nothing from anywhere else. Only the test page may be
// shown inside another site or app, because that is its job: it carries no rule about who may
// frame it, so that it also works inside phone apps whose pages are not served over HTTPS. No
// address is ever passed on as a referrer, since a test address contains a learner's code.
// Three pages run a script of ours: the test page, the builder, which also sends each answer
// back to this site, and the page of prompts in a debrief. That last page is the strictest
// of all. Its script copies what the learner typed to their own clipboard. No form can be
// posted from the page, and it may not fetch, open a socket, or load a picture or a frame.
// These rules are a second line of defence and not a proof: they would not stop a script of
// ours from passing text along inside the address of a stylesheet or a script, or by moving
// to another address. So a test reads that script: see test/debrief.test.mjs.
function secure(response, path) {
  const headers = new Headers(response.headers);
  const prompts = path.startsWith('/d/');
  const framed = path.startsWith('/t/') || prompts;
  const builder = (path.length > 1 ? path.replace(/\/+$/, '') : path) === '/build';
  const extra = framed ? "; script-src 'self'" : `; frame-ancestors 'none'${builder ? "; script-src 'self'; connect-src 'self'" : ''}`;
  headers.set('content-security-policy', `default-src 'none'; style-src 'self'; form-action ${prompts ? "'none'" : "'self'"}; base-uri 'none'${extra}`);
  headers.set('x-content-type-options', 'nosniff');
  headers.set('referrer-policy', 'no-referrer');
  headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
  if (framed) headers.set('x-robots-tag', 'noindex');
  return new Response(response.body, { status: response.status, headers });
}

async function answer(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;
  const parts = path.split('/');
  const method = request.method === 'HEAD' ? 'GET' : request.method;
  const isApi = path.startsWith('/v1/') || path.startsWith('/build/');
  let known = false;
  try {
    for (const route of ROUTES) {
      const params = match(route, parts);
      if (!params) continue;
      known = true;
      if (route.method !== method) continue;
      const ctx = { request, env, url, params, db: env.DB, origin: url.origin, now: env.now ?? Date.now, judge: env.judge ?? null };
      return await route.handler(ctx);
    }
    if (known) throw new Problem(405, 'That address does not take this kind of request.');
    throw new Problem(404, 'There is nothing at this address.');
  } catch (error) {
    if (error instanceof Problem) {
      if (isApi) return json({ error: error.message, ...error.extra }, error.status, error.headers);
      return page(error.status === 404 ? pages.notFound() : pages.layout({ title: 'That did not work', body: html`<h1>That did not work</h1><p>${error.message}</p>` }), error.status);
    }
    console.error('Unexpected error:', error?.message ?? error);
    if (isApi) return json({ error: 'Something went wrong on our side. Nothing was stored.' }, 500);
    return page(pages.layout({ title: 'Something went wrong', body: html`<h1>Something went wrong on our side</h1><p>Nothing was stored. Try again in a moment.</p>` }), 500);
  }
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const response = secure(await answer(request, env), path);
    return request.method === 'HEAD' ? new Response(null, { status: response.status, headers: response.headers }) : response;
  },
};
