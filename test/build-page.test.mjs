// The builder page: what it is allowed to load, what its addresses answer, that nothing sent
// to it is kept, and that the script it runs in the browser does what the page promises.
// The browser is played by a stand-in made of plain objects. Every lesson here is made up.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';
import { EXAMPLE } from '../src/builder/example.mjs';
import { stepOf, tidyDraft, turn } from '../src/builder/script.mjs';
import { CHECKLIST } from '../src/protocol/approval.mjs';
import { checkPlan } from '../src/protocol/plan.mjs';
import { BUILD_SCRIPT } from '../src/worker/build-script.mjs';
import worker from '../src/worker/index.mjs';
import { CARDS } from '../src/worker/knowledge.mjs';
import { examplePlan, makeWorld } from '../tools/world.mjs';

const BUILDER_RULE = "default-src 'none'; style-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'; script-src 'self'; connect-src 'self'";
const ATTACK = '<img src=x onerror=alert(1)>"\'&';
const SHOWN = '&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;';
const KEY = 'ktp-builder-v1';
const DOUBLES = 'doubles-a-fraction-correctly';
const BOTTOM = 'treats-the-bottom-number-like-the-top-number';

// The made-up lesson, played through the script: the finished draft, and the draft as it
// stands when the first test is about to be written.
function drafts() {
  let out = turn({});
  let firstTest = null;
  for (const say of EXAMPLE) {
    if (firstTest === null && out.step.startsWith('first-test/')) firstTest = out.draft;
    out = turn({ draft: out.draft, say, step: out.step });
  }
  return { finished: out.draft, firstTest, plan: out.plan };
}

async function rowsKept(world) {
  let rows = 0;
  for (const table of ['trials', 'learners', 'sittings', 'observations', 'use_records']) rows += await world.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first('n');
  return rows;
}

// Run something and collect whatever it writes to the console.
async function listening(run) {
  const names = ['log', 'info', 'warn', 'error', 'debug'];
  const originals = names.map((name) => console[name]);
  const written = [];
  for (const name of names) console[name] = (...parts) => written.push(parts.join(' '));
  try {
    await run();
  } finally {
    names.forEach((name, at) => {
      console[name] = originals[at];
    });
  }
  return written;
}

test('the builder page may run its own script and talk to its own site, and nothing more', async () => {
  const world = makeWorld();
  for (const path of ['/build', '/build/']) {
    const page = await world.call(path);
    assert.equal(page.status, 200, path);
    assert.match(page.headers.get('content-type'), /^text\/html; charset=utf-8$/);
    assert.equal(page.headers.get('content-security-policy'), BUILDER_RULE, path);
    assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
  }
  const { text } = await world.call('/build');
  assert.match(text, /^<!doctype html>\n<html lang="en-GB">/);
  assert.equal(text.match(/<h1[ >]/g).length, 1);
  assert.doesNotMatch(text, /\u2014|\u2013/);
  assert.doesNotMatch(text, /\bundefined\b|\[object Object\]|\bNaN\b/);
  assert.doesNotMatch(text, /<style|\sstyle="|\son[a-z]+="|javascript:/i);
  assert.doesNotMatch(text, /<(img|iframe|object|embed|video|audio|font)\b/i);
  const loaded = [...text.matchAll(/<(?:link|script)\b[^>]*?(?:href|src)="([^"]*)"/g)].map((found) => found[1]);
  assert.deepEqual(loaded.filter((address) => address.startsWith('/assets/')).toSorted(), ['/assets/build.js', '/assets/site.css']);
  assert.ok(loaded.every((address) => address.startsWith('/')), 'nothing is loaded from another site');
  assert.match(text, /<script src="\/assets\/build\.js" defer><\/script>/);
  assert.doesNotMatch(text, /<script(?![^>]*\ssrc=)/, 'no script is written into the page');
  assert.match(text, /<strong>The builder is a script, not an AI\.<\/strong>/);
  assert.match(text, /It is not stored here and not written to a log\. Nothing is registered from this page\./);
  assert.match(text, /<noscript>.*The builder needs JavaScript\./s);
  for (const part of ['lesson', 'aims', 'first-test', 'second-test', 'teaching', 'check']) assert.ok(text.includes(`data-part="${part}"`), part);
  assert.match(text, /<button type="button" id="bubble" class="bubble" aria-expanded="false" aria-controls="chat" hidden>/, 'the bubble is shown only once the script runs');

  for (const path of ['/', '/plug', '/trials']) {
    const other = await world.call(path);
    assert.doesNotMatch(other.headers.get('content-security-policy'), /script-src|connect-src/, `${path} runs no script`);
    assert.match(other.text, /<a href="\/build">Build<\/a>/, `${path} links to the builder`);
  }

  const script = await world.call('/assets/build.js');
  assert.match(script.headers.get('content-type'), /^text\/javascript/);
  assert.equal(script.text, BUILD_SCRIPT);
  assert.ok(!BUILD_SCRIPT.includes('`'));
  assert.doesNotThrow(() => new vm.Script(BUILD_SCRIPT));
  assert.equal(BUILD_SCRIPT.match(/innerHTML/g).length, 1, 'markup reaches the page in one place only');
  assert.match(BUILD_SCRIPT, /preview\.innerHTML = out\.preview;/);
  assert.doesNotMatch(BUILD_SCRIPT, /\beval\(|new Function|document\.write|insertAdjacentHTML|outerHTML|document\.cookie|sessionStorage/);
  assert.deepEqual([...new Set([...BUILD_SCRIPT.matchAll(/fetch\('([^']+)'/g)].map((found) => found[1]))].toSorted(), ['/build/example', '/build/turn'], 'the script talks to two addresses, both on this site');
});

test('one answer in, the next question and the plan so far out, and nothing kept or logged', async () => {
  const world = makeWorld({ open: false });
  const written = await listening(async () => {
    let out = (await world.call('/build/turn', { method: 'POST', body: {} })).data;
    assert.deepEqual([out.step, out.ok, out.done, out.plan, out.note], ['topic', true, false, null, 'Not stored.']);
    assert.match(out.preview, /<h2>Your lesson<\/h2>/);
    assert.deepEqual(out.ask.cards, []);
    assert.ok(!('evidence' in out.ask));
    const empty = await world.call('/build/turn', { method: 'POST' });
    assert.deepEqual([empty.status, empty.data.step, empty.headers.get('cache-control')], [200, 'topic', 'no-store']);

    for (const say of EXAMPLE) {
      const answer = await world.call('/build/turn', { method: 'POST', body: { draft: out.draft, say, step: out.step } });
      assert.equal(answer.status, 200);
      assert.equal(answer.data.ok, true, say);
      out = answer.data;
      for (const card of out.ask.cards) assert.deepEqual([card.title, card.strength], [CARDS.get(card.id).title, CARDS.get(card.id).evidence_strength]);
      if (out.step === 'size') assert.equal(out.ask.cards.length, 2);
    }
    assert.deepEqual([out.step, out.done, out.progress.done], ['done', true, 12]);
    assert.deepEqual(checkPlan(out.plan).errors, []);
    assert.match(out.preview, /class="part fresh" data-part="check"/);
    assert.match(out.preview, /<p class="passes">The plan passes the same check that registration uses\.<\/p>/);
    assert.match(out.preview, /<strong>A person would look at this\.<\/strong> A trial with learners under 13 is always looked at by a person\./);
    assert.match(out.preview, /<a class="button download-plan" id="download" download="trial-plan\.json" href="#plan-json">Download the plan<\/a>/);
    assert.match(out.preview, /data-step="topic"/);
    assert.match(out.preview, /data-remove-form="A" data-remove-at="0"/);
    assert.match(out.preview, new RegExp(`data-step="first-test/${DOUBLES}">Add a question on: Doubles a fraction correctly<`));
    assert.doesNotMatch(out.preview, /<script|\son[a-z]+=|javascript:/i);

    const checked = await world.call('/v1/plans/check', { method: 'POST', body: out.plan });
    assert.equal(checked.data.ok, true, 'the plan the builder makes passes the plug\'s own check');
    const gone = (await world.call('/build/turn', { method: 'POST', body: { draft: out.draft, remove: { form: 'B', at: 0 } } })).data;
    assert.deepEqual([gone.done, gone.plan], [false, null]);
    assert.doesNotMatch(gone.preview, /download-plan/, 'a plan with a question missing cannot be downloaded');
  });
  assert.deepEqual(written, [], 'the builder writes nothing to a log');
  assert.equal(await rowsKept(world), 0, 'the builder writes nothing to the database');
  assert.deepEqual((await world.call('/v1/registry')).data.trials, []);

  const example = await world.call('/build/example');
  assert.deepEqual(example.data.answers, EXAMPLE);
  assert.match(example.data.about, /made-up/);
});

test('a plan made in the builder registers, and its trial can be run', async () => {
  const world = makeWorld();
  const { plan } = drafts();
  const trial = await world.register(plan);
  assert.match(trial.trial_id, /^[0-9A-Z]{10}$/);
  const [learner] = await world.enrol(trial, 1);
  const sat = await world.sit(plan, learner.tests[1], (item) => item.key);
  assert.equal(sat.status, 200);
  assert.match((await world.call(`/v1/trials/${trial.trial_id}`, { key: trial.trial_key })).text, /Halving and doubling a recipe/);
});

test('what is typed into the builder is shown as text, never as markup', async () => {
  const world = makeWorld();
  const send = async (body) => (await world.call('/build/turn', { method: 'POST', body })).data;
  let out = await send({});
  const answers = [`Fractions ${ATTACK}`, 'Adults', 'Online', '12', 'A computer', 'en', `Doubles ${ATTACK}`, `Halves ${ATTACK}`, 'all', `Learners improve ${ATTACK}`, 'A changed version of an earlier lesson', `1 ${ATTACK}`, `I changed the cups ${ATTACK} because I expect a change.`];
  for (const say of answers) {
    out = await send({ draft: out.draft, say, step: out.step });
    assert.equal(out.ok, true, say);
    assert.doesNotMatch(out.preview, /<img/);
  }
  out = await send({ draft: out.draft, step: out.step, question: { prompt: `Double it ${ATTACK}`, right: `2/6 ${ATTACK}`, wrong: [{ text: `1/6 ${ATTACK}`, shows: out.draft.mistakes[0].id }] } });
  assert.equal(out.ok, true);
  out = await send({ draft: { ...out.draft, author: `Sam ${ATTACK}`, teaching: [{ text: `Step ${ATTACK}`, minutes: 5 }] } });
  assert.doesNotMatch(out.preview, /<img|onerror=alert\(1\)>"/);
  for (const words of ['Fractions', 'Doubles', 'Halves', 'Learners improve', 'I changed the cups', 'Double it', '2/6', '1/6', 'Sam', 'Step']) {
    assert.ok(out.preview.includes(`${words} ${SHOWN}`), `the preview does not show "${words}" with its markup made safe`);
  }
  assert.ok(out.preview.includes(`1 ${SHOWN}`));
  assert.ok(out.preview.includes(`shows: Halves ${SHOWN}`));
  assert.ok(out.preview.includes(`aria-label="Change the topic"`));
});

test('the turn address refuses what it cannot read, in JSON', async () => {
  const world = makeWorld();
  const notJson = await world.call('/build/turn', { method: 'POST', body: 'not json' });
  assert.deepEqual([notJson.status, notJson.data], [400, { error: 'The request body is not valid JSON.' }]);
  const large = await world.call('/build/turn', { method: 'POST', body: { say: 'x'.repeat(300_001) } });
  assert.equal(large.status, 413);
  assert.match(large.data.error, /The most this address accepts is 300,000 bytes\./);
  const method = await world.call('/build/turn');
  assert.deepEqual([method.status, method.data.error], [405, 'That address does not take this kind of request.']);
  assert.match(method.headers.get('content-type'), /json/);
  assert.equal((await world.call('/build/nothing-here')).status, 404);
  assert.equal((await world.call('/build', { method: 'POST', body: {} })).status, 405);
  const odd = await world.call('/build/turn', { method: 'POST', body: [1, 2, 3] });
  assert.deepEqual([odd.status, odd.data.step], [200, 'topic']);
});

test('the plug checks a plan without registering it', async () => {
  const world = makeWorld({ open: false });
  const good = await world.call('/v1/plans/check', { method: 'POST', body: examplePlan() });
  assert.equal(good.status, 200);
  assert.deepEqual(Object.keys(good.data), ['ok', 'problems', 'warnings', 'review', 'not_checked', 'note']);
  assert.deepEqual([good.data.ok, good.data.problems, good.data.note], [true, [], 'Nothing was registered or stored.']);
  assert.equal(good.data.review.checklist, CHECKLIST);
  assert.ok(good.data.review.checks.length >= 5);
  for (const check of good.data.review.checks) {
    assert.equal(check.by, 'rule');
    assert.ok(['pass', 'doubt'].includes(check.outcome), check.id);
  }
  assert.equal(good.data.review.checks.find((check) => check.id === 'children').outcome, 'doubt', 'the example is for children under 13');
  assert.ok(!JSON.stringify(good.data).includes('spot_check') && !JSON.stringify(good.data).includes('decision'), 'no decision is given: nothing was reviewed in full');

  const bad = await world.call('/v1/plans/check', { method: 'POST', body: { ...examplePlan(), title: 'x', extra: true } });
  assert.equal(bad.status, 200, 'a plan that would be refused is still answered with 200');
  assert.equal(bad.data.ok, false);
  assert.ok(bad.data.problems.length >= 2 && bad.data.problems.every((problem) => typeof problem === 'string'));
  assert.ok(!('review' in bad.data));
  assert.equal(bad.data.note, 'Nothing was registered or stored.');

  const { data } = await world.call('/v1/openapi.json');
  const described = data.paths['/v1/plans/check'].post;
  assert.equal(described.security, undefined, 'the check needs no key');
  const shape = data.components.schemas.PlanCheck;
  for (const answer of [good.data, bad.data]) {
    for (const name of shape.required) assert.ok(name in answer, name);
    for (const name of Object.keys(answer)) assert.ok(name in shape.properties, `the description does not mention "${name}"`);
  }

  assert.equal((await world.call('/v1/plans/check', { method: 'POST', body: 'not json' })).status, 400);
  assert.equal((await world.call('/v1/plans/check', { method: 'POST' })).status, 400);
  assert.equal((await world.call('/v1/plans/check', { method: 'POST', body: { title: 'x'.repeat(300_001) } })).status, 413);
  assert.equal((await world.call('/v1/plans/check')).status, 405);
  assert.equal(await rowsKept(world), 0);
  assert.equal((await world.call('/v1/trials', { method: 'POST', body: examplePlan() })).status, 403, 'registration itself is still closed in this world');
});

// --- A stand-in for the browser -------------------------------------------------------------

const IDS = ['preview', 'bubble', 'chat', 'progress', 'close', 'scroll', 'log', 'answer', 'undo', 'example', 'again'];
const matches = (node, selector) =>
  selector
    .split(',')
    .map((part) => part.trim())
    .some((part) => (/^[a-z0-9]+$/.test(part) ? node.tag === part : /^\.[\w-]+$/.test(part) ? node.classes.has(part.slice(1)) : false));

// A page made of plain objects: enough of a browser for the builder's script to run in. It
// does not read markup. It records which elements were given markup, and by whom.
function makePage({ wide = true, kept, respond, fetchMissing = false } = {}) {
  const page = { markupSetOn: [], focused: null, calls: [], blobs: [], store: new Map(), listeners: {} };
  class Node {
    constructor(tag) {
      Object.assign(this, { tag, attributes: {}, children: [], listeners: {}, own: '', value: '', checked: false, disabled: false, hidden: false, scrollTop: 0, scrollHeight: 0, markup: '', classes: new Set() });
      this.classList = { add: (name) => this.classes.add(name), remove: (name) => this.classes.delete(name), contains: (name) => this.classes.has(name) };
    }
    get id() {
      return this.attributes.id ?? '';
    }
    setAttribute(name, value) {
      this.attributes[name] = String(value);
      if (name === 'class') this.classes = new Set(String(value).split(/\s+/).filter(Boolean));
    }
    getAttribute(name) {
      return Object.hasOwn(this.attributes, name) ? this.attributes[name] : null;
    }
    removeAttribute(name) {
      delete this.attributes[name];
    }
    appendChild(child) {
      this.children.push(child);
      return child;
    }
    get textContent() {
      return this.own + this.children.map((child) => child.textContent).join('');
    }
    set textContent(value) {
      this.own = String(value);
      this.children = [];
    }
    get innerHTML() {
      return this.markup;
    }
    set innerHTML(value) {
      this.markup = String(value);
      page.markupSetOn.push(this.id);
    }
    addEventListener(type, listener) {
      (this.listeners[type] ??= []).push(listener);
    }
    focus() {
      page.focused = this;
    }
    all() {
      return this.children.flatMap((child) => [child, ...child.all()]);
    }
    querySelectorAll(selector) {
      return this.all().filter((node) => matches(node, selector));
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] ?? null;
    }
  }
  const body = new Node('body');
  const put = (parent, tag, id, hidden = false) => {
    const node = parent.appendChild(new Node(tag));
    node.setAttribute('id', id);
    node.hidden = hidden;
    return node;
  };
  put(body, 'div', 'preview');
  put(body, 'button', 'bubble', true);
  const chat = put(body, 'section', 'chat', true);
  put(chat, 'p', 'progress');
  put(chat, 'button', 'close');
  const scroll = put(chat, 'div', 'scroll');
  put(scroll, 'div', 'log');
  put(scroll, 'form', 'answer');
  put(chat, 'button', 'undo', true);
  put(chat, 'button', 'example', true);
  put(chat, 'button', 'again', true);

  const document = {
    body,
    getElementById: (id) => body.all().find((node) => node.id === id) ?? null,
    createElement: (tag) => new Node(tag),
    createTextNode: (words) => ({ tag: '#text', textContent: String(words), classes: new Set(), all: () => [] }),
    querySelectorAll: (selector) => body.querySelectorAll(selector),
    addEventListener: (type, listener) => (page.listeners[type] ??= []).push(listener),
  };
  if (kept !== undefined) page.store.set(KEY, typeof kept === 'string' ? kept : JSON.stringify(kept));
  const window = {
    localStorage: { getItem: (key) => (page.store.has(key) ? page.store.get(key) : null), setItem: (key, value) => page.store.set(key, String(value)), removeItem: (key) => page.store.delete(key) },
    // The first question is the width of the screen. The second is whether to go without pauses.
    matchMedia: (query) => ({ matches: query.includes('min-width') ? wide : true }),
    Blob,
    URL: {
      createObjectURL: (blob) => {
        page.blobs.push(blob);
        return `blob:made-up-${page.blobs.length}`;
      },
      revokeObjectURL: () => {},
    },
    setTimeout: (run) => setTimeout(run, 0),
  };
  if (!fetchMissing) {
    window.fetch = (path, init = {}) => {
      page.calls.push({ path, method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : null });
      return respond(path, init);
    };
  }
  const get = (id) => document.getElementById(id);
  return Object.assign(page, {
    document,
    window,
    get,
    fire(node, type, event = {}) {
      for (const listener of node.listeners?.[type] ?? []) listener({ preventDefault() {}, target: node, ...event });
    },
    key(event) {
      for (const listener of page.listeners.keydown ?? []) listener(event);
    },
    target(attributes) {
      const node = new Node('button');
      for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
      return node;
    },
    kept: () => JSON.parse(page.store.get(KEY) ?? 'null'),
    said: () => get('log').children.map((box) => [box.classes.has('from-you') ? 'you' : 'script', ...box.children.filter((child) => child.tag === 'p').map((line) => line.textContent)]),
    idle: () => get('answer').getAttribute('aria-busy') === null,
  });
}

async function until(check, what) {
  for (let tries = 0; tries < 2000; tries += 1) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
  assert.fail(`this never happened: ${what}`);
}

// Open the builder page in the stand-in browser, with the real service behind it.
async function open(options = {}) {
  const world = options.world ?? makeWorld();
  const respond = options.respond ?? ((path, init) => worker.fetch(new Request(`https://ktp.example${path}`, init), world.env));
  const page = makePage({ ...options, respond });
  vm.runInNewContext(BUILD_SCRIPT, { window: page.window, document: page.document });
  if (!options.fetchMissing) await until(() => page.calls.length >= 1 && page.idle(), 'the first turn');
  page.turns = async (count, what) => until(() => page.calls.filter((call) => call.path === '/build/turn').length >= count && page.idle(), what);
  return page;
}

test('the stand-in page has the parts the real page has', async () => {
  const { text } = await makeWorld().call('/build');
  for (const id of IDS) assert.match(text, new RegExp(`\\sid="${id}"`), `the real page has no element with the id "${id}"`);
  assert.match(text, /<section id="chat" class="chat" role="dialog" aria-labelledby="chat-title" hidden>/);
  assert.match(text, /<div id="log" class="log" role="log" aria-live="polite"><\/div>/);
  for (const id of ['undo', 'example', 'again']) assert.match(text, new RegExp(`id="${id}" class="quiet mini" hidden>`));
});

test('in the browser: the page opens with the first question, and markup reaches it in one place only', async () => {
  const page = await open({ wide: true });
  assert.deepEqual(page.calls, [{ path: '/build/turn', method: 'POST', body: { draft: null, step: null } }]);
  assert.equal(page.get('bubble').hidden, false);
  assert.equal(page.get('chat').hidden, false, 'on a wide screen the panel opens by itself');
  assert.ok(page.document.body.classes.has('chat-open'));
  assert.equal(page.get('bubble').textContent, 'Hide the builder');
  assert.equal(page.get('bubble').getAttribute('aria-expanded'), 'true');
  assert.equal(page.focused, null, 'the page does not take the keyboard when it loads');
  assert.match(page.get('preview').innerHTML, /<h2>Your lesson<\/h2>/);
  assert.equal(page.get('progress').textContent, '0 of 12 parts done');
  assert.deepEqual(page.said(), [['script', 'What do you want to teach? A few words will do.']]);
  const field = page.get('field');
  assert.equal(field.tag, 'input');
  assert.equal(page.get('answer').children[0].getAttribute('for'), 'field', 'the field has a label');
  assert.deepEqual([page.get('undo').hidden, page.get('again').hidden, page.get('example').hidden], [true, true, false]);
  assert.equal(page.kept().draft.title, null);

  page.fire(page.get('answer'), 'submit');
  assert.equal(page.calls.length, 1, 'an empty answer is not sent');
  assert.deepEqual(page.said().at(-1), ['script', 'Nothing has been typed yet.']);
  assert.equal(page.focused, field);

  field.value = `Fractions ${ATTACK}`;
  page.fire(page.get('answer'), 'submit');
  await page.turns(2, 'the answer about the topic');
  assert.deepEqual(page.calls[1].body.say, `Fractions ${ATTACK}`);
  assert.equal(page.calls[1].body.step, 'topic');
  assert.equal(page.calls[1].body.draft.title, null);
  assert.deepEqual(page.said().at(-2), ['you', `Fractions ${ATTACK}`], 'what was typed is put on the page as text');
  assert.equal(page.said().at(-1)[1], `Who is at your table for "Fractions ${ATTACK}"?`);
  assert.ok(page.get('preview').innerHTML.includes(`Fractions ${SHOWN}`));
  assert.doesNotMatch(page.get('preview').innerHTML, /<img/);
  assert.deepEqual([...new Set(page.markupSetOn)], ['preview'], 'only the plan, made and escaped by the service, is put on the page as markup');
  assert.equal(page.kept().draft.title, `Fractions ${ATTACK}`);
  assert.equal(page.kept().history.length, 1);
  assert.deepEqual([page.get('undo').hidden, page.get('again').hidden, page.get('example').hidden], [false, false, true]);

  const chip = page.get('answer').querySelectorAll('.chip').find((node) => node.getAttribute('data-say') === 'under-13');
  assert.equal(chip.textContent, 'Children under 13');
  page.fire(page.get('chat'), 'click', { target: chip });
  await page.turns(3, 'the answer about age');
  assert.equal(page.calls[2].body.say, 'under-13');
  assert.deepEqual(page.said().at(-3), ['you', 'Children under 13']);
  assert.match(page.said().at(-2)[1], /always looked at by a person/);
  assert.equal(page.kept().draft.age_band, 'under-13');

  page.fire(page.get('undo'), 'click');
  await page.turns(4, 'undo');
  assert.deepEqual([page.calls[3].body.draft.age_band, page.calls[3].body.step, 'say' in page.calls[3].body], [null, null, false]);
  assert.deepEqual([page.kept().draft.age_band, page.kept().history.length], [null, 1]);

  page.key({ key: 'Escape', target: field });
  assert.equal(page.get('chat').hidden, true);
  assert.equal(page.focused, page.get('bubble'), 'Escape closes the panel and returns to the button that opens it');
  assert.ok(!page.document.body.classes.has('chat-open'));
});

test('in the browser: on a small screen the panel waits to be opened', async () => {
  const page = await open({ wide: false });
  assert.equal(page.get('chat').hidden, true);
  assert.equal(page.get('bubble').hidden, false);
  assert.ok(!page.document.body.classes.has('chat-open'));
  assert.equal(page.said().length, 1, 'the first question is ready behind the button');
  page.fire(page.get('bubble'), 'click');
  assert.equal(page.get('chat').hidden, false);
  assert.equal(page.focused, page.get('field'));
  page.fire(page.get('close'), 'click');
  assert.equal(page.get('chat').hidden, true);
  assert.equal(page.focused, page.get('bubble'));

  // A button inside the plan opens the panel and asks the script to open that step again.
  page.fire(page.get('preview'), 'click', { target: page.target({ 'data-step': 'topic', 'aria-label': 'Change the topic' }) });
  await page.turns(2, 'a step opened from the plan');
  assert.equal(page.get('chat').hidden, false);
  assert.equal(page.calls[1].body.step, 'topic');
  assert.deepEqual(page.said().at(-2), ['you', 'Change the topic']);
});

test('in the browser: the example plays to the end and gives a plan to download', async () => {
  const world = makeWorld();
  const page = await open({ world });
  page.fire(page.get('example'), 'click');
  assert.equal(page.get('example').textContent, 'Stop the example');
  await until(() => page.get('progress').textContent === '12 of 12 parts done' && page.get('example').textContent === 'Play the example' && page.idle(), 'the example reaching its end');
  assert.equal(page.calls.filter((call) => call.path === '/build/example').length, 1);
  assert.equal(page.calls.filter((call) => call.path === '/build/turn').length, 1 + EXAMPLE.length);
  assert.match(page.get('preview').innerHTML, /The plan passes the same check that registration uses\./);
  assert.deepEqual(page.said().at(-1).slice(0, 2), ['script', 'That is a whole plan, and it passes the same check that registration uses.']);
  assert.equal(stepOf(tidyDraft(page.kept().draft)), 'done');

  const [link] = page.get('answer').querySelectorAll('.download-plan');
  assert.deepEqual([link.tag, link.getAttribute('download'), link.getAttribute('href')], ['a', 'trial-plan.json', `blob:made-up-${page.blobs.length}`]);
  const plan = JSON.parse(await page.blobs.at(-1).text());
  assert.deepEqual(checkPlan(plan).errors, []);
  assert.equal(plan.title, 'Halving and doubling a recipe');
  assert.deepEqual(plan, drafts().plan, 'the page gives the same plan as the script');
  assert.deepEqual([...new Set(page.markupSetOn)], ['preview']);
  assert.equal(await rowsKept(world), 0);

  // A question removed from the plan: the download goes, and the script asks for the one missing.
  const turnsSoFar = page.calls.filter((call) => call.path === '/build/turn').length;
  page.fire(page.get('preview'), 'click', { target: page.target({ 'data-remove-form': 'B', 'data-remove-at': '0', 'aria-label': 'Remove question 1 from the second test' }) });
  await page.turns(turnsSoFar + 1, 'a question removed');
  assert.deepEqual(page.calls.at(-1).body.remove, { form: 'B', at: 0 });
  assert.equal(page.calls.at(-1).body.step, null);
  assert.deepEqual(page.get('answer').querySelectorAll('.download-plan'), []);
  assert.equal(page.get('progress').textContent, '11 of 12 parts done');
  assert.match(page.said().at(-1)[1], /The second test needs 1 more for this skill/);
  page.fire(page.get('undo'), 'click');
  await page.turns(turnsSoFar + 2, 'undo');
  assert.equal(page.get('progress').textContent, '12 of 12 parts done');

  // Start again empties the plan, and the old one can still be had back.
  page.fire(page.get('again'), 'click');
  await page.turns(turnsSoFar + 3, 'starting again');
  assert.deepEqual(page.said(), [['script', 'What do you want to teach? A few words will do.']]);
  assert.equal(page.kept().draft.title, null);
  assert.deepEqual([page.get('again').hidden, page.get('example').hidden, page.get('undo').hidden], [true, false, false]);
  assert.ok(page.kept().history.length <= 30, 'the list of earlier versions has an end');
  page.fire(page.get('undo'), 'click');
  await page.turns(turnsSoFar + 4, 'undo after starting again');
  assert.equal(page.get('progress').textContent, '12 of 12 parts done');
});

test('in the browser: a draft kept from an earlier visit is picked up, and a spoiled one is not a problem', async () => {
  const { finished } = drafts();
  const back = await open({ kept: { draft: finished, history: [] } });
  assert.deepEqual(back.calls[0].body.draft, finished);
  assert.equal(back.get('progress').textContent, '12 of 12 parts done');
  assert.equal(back.get('answer').querySelectorAll('.download-plan').length, 1);
  for (const kept of ['not json', 'null', '5', '{"draft":5,"history":"x"}', '[]']) {
    const page = await open({ kept });
    assert.equal(page.calls[0].body.draft, null, kept);
    assert.equal(page.get('progress').textContent, '0 of 12 parts done');
  }
  const long = await open({ kept: { draft: finished, history: Array.from({ length: 80 }, () => finished) } });
  long.fire(long.get('undo'), 'click');
  await long.turns(2, 'undo');
  assert.ok(long.kept().history.length < 30);
});

test('in the browser: a question is written in a form with a label on every field, or pasted', async () => {
  const { firstTest } = drafts();
  const page = await open({ kept: { draft: firstTest, history: [] } });
  const form = page.get('answer');
  assert.match(page.said().at(-1).join(' '), /Use questions you wrote yourself\./);
  const labelled = new Set(form.querySelectorAll('label').map((label) => label.getAttribute('for')));
  for (const field of form.querySelectorAll('input, textarea, select')) {
    assert.ok(labelled.has(field.id) || field.getAttribute('aria-label'), `the field "${field.id}" has no label`);
  }
  assert.deepEqual(form.querySelectorAll('input').map((field) => field.id), ['q-right', 'q-wrong-1', 'q-wrong-2']);
  assert.deepEqual(page.get('q-shows-1').children.map((option) => option.value), ['', BOTTOM, 'changes-the-top-and-the-bottom-together']);

  const more = page.get('more-wrong');
  for (let at = 3; at <= 5; at += 1) {
    page.fire(page.get('chat'), 'click', { target: more });
    assert.equal(page.focused, page.get(`q-wrong-${at}`), 'the new box takes the keyboard');
  }
  assert.equal(more.hidden, true, 'five wrong answers is the most');
  page.fire(page.get('chat'), 'click', { target: more });
  assert.equal(page.get('q-wrong-6'), null);

  page.get('q-prompt').value = 'A recipe needs 1/3 cup of oil. You are making double. How much oil do you need?';
  page.get('q-right').value = '2/3 cup';
  page.get('q-wrong-1').value = '1/6 cup';
  page.get('q-shows-1').value = BOTTOM;
  page.get('q-wrong-3').value = '1/3 cup';
  page.fire(form, 'submit');
  await page.turns(2, 'a question sent from the form');
  assert.deepEqual(page.calls[1].body.question, {
    prompt: 'A recipe needs 1/3 cup of oil. You are making double. How much oil do you need?',
    right: '2/3 cup',
    wrong: [{ text: '1/6 cup', shows: BOTTOM }, { text: '1/3 cup', shows: null }],
  });
  assert.equal(page.calls[1].body.step, `first-test/${DOUBLES}`);
  assert.equal(page.kept().draft.forms.A.length, 1);
  assert.equal(page.get('q-prompt').value, '', 'the form is empty again for the next question');
  assert.deepEqual(page.said().at(-3).slice(0, 3), ['you', 'A recipe needs 1/3 cup of oil. You are making double. How much oil do you need?', 'Right: 2/3 cup']);

  page.get('q-paste').value = 'What is double 1/4?\n* 1/2\n1/8 >> 1\n2/8';
  page.fire(page.get('chat'), 'click', { target: page.get('send-paste') });
  await page.turns(3, 'a pasted question');
  assert.equal(page.calls[2].body.say, 'What is double 1/4?\n* 1/2\n1/8 >> 1\n2/8');
  assert.equal(page.kept().draft.forms.A.length, 2);
  const enough = form.querySelectorAll('.chip').find((chip) => chip.getAttribute('data-say') === 'enough');
  assert.equal(enough.textContent, 'That is enough for this skill');
});

test('in the browser: when a request fails the page says so and the draft is safe', async () => {
  const { firstTest } = drafts();
  const down = await open({ kept: { draft: firstTest, history: [] }, respond: () => Promise.reject(new Error('offline')) });
  assert.deepEqual(down.said(), [['script', 'That did not get through. Your draft is safe in this browser. Try again in a moment.']]);
  assert.deepEqual(down.kept().draft, firstTest);
  assert.equal(down.get('bubble').hidden, false);

  const refused = await open({ respond: () => Promise.resolve(new Response(JSON.stringify({ error: 'The request is too large.' }), { status: 413, headers: { 'content-type': 'application/json' } })) });
  assert.deepEqual(refused.said(), [['script', 'The request is too large.']]);

  const old = await open({ fetchMissing: true });
  assert.equal(old.get('bubble').hidden, true, 'a browser that cannot send answers is left with the plain page');
  assert.deepEqual(old.said(), []);
});
