// The pages and the machine-readable descriptions: what they say, what they load, and that
// they agree with the code.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkPlan } from '../src/protocol/plan.mjs';
import { MARKUP_PERCENT } from '../src/protocol/price.mjs';
import { ROUTE_PATTERNS } from '../src/worker/index.mjs';
import { CARD_COUNT, CARDS } from '../src/worker/knowledge.mjs';
import { debriefPlan, examplePlan, makeWorld } from '../tools/world.mjs';

const PAGES = ['/', '/join', '/join/leave', '/trials', '/evidence', '/protocol', '/plug', '/prices', '/privacy', '/approval'];
const passAll = async ({ lines }) => Object.fromEntries(lines.map((line) => [line.id, { outcome: 'pass' }]));

function adultPlan(change = () => {}) {
  const plan = examplePlan();
  plan.table.age_band = 'adult';
  plan.design = { forms: 'crossed', comparison: 'none' };
  change(plan);
  return plan;
}

test('every page answers, in British English, with the headers that keep it to itself', async () => {
  const world = makeWorld();
  for (const path of PAGES) {
    const page = await world.call(path);
    assert.equal(page.status, 200, path);
    assert.match(page.headers.get('content-type'), /^text\/html; charset=utf-8$/);
    assert.match(page.text, /^<!doctype html>\n<html lang="en-GB">/);
    assert.equal(page.headers.get('content-security-policy'), "default-src 'none'; style-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'", path);
    assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
    assert.match(page.headers.get('permissions-policy'), /camera=\(\), microphone=\(\), geolocation=\(\)/);
    assert.equal(page.text.match(/<h1[ >]/g).length, 1, `${path} has one main heading`);
    assert.doesNotMatch(page.text, /\u2014|\u2013/, `${path} uses no long dashes`);
    assert.doesNotMatch(page.text, /\bundefined\b|\[object Object\]|\bNaN\b/, `${path} has a hole in it`);
  }
});

test('pages load nothing from anywhere else and run no script of their own', async () => {
  const world = makeWorld({ judge: passAll });
  const plan = adultPlan();
  const trial = await world.register(plan);
  const [learner] = await world.enrol(trial, 1);
  const testPage = `/t/${trial.trial_id}/${learner.code}/1`;
  // A second trial, which uses a debrief in place of a test, and its coding sheet.
  const told = await world.register(debriefPlan());
  await world.enrol(told, 2);
  const sheet = await world.call(`/trials/${told.trial_id}/debrief`, { method: 'POST', form: { key: told.trial_key } });
  assert.equal(sheet.status, 200);
  const pages = [...PAGES, `/trials/${trial.trial_id}`, `/trials/${trial.trial_id}/report`, '/evidence/retrieval-practice-beats-restudy', testPage, `/trials/${told.trial_id}`, `/trials/${told.trial_id}/debrief`, `/d/${told.trial_id}`, '/no-such-page'];
  for (const path of [...pages, 'the coding sheet']) {
    const { text } = path === 'the coding sheet' ? sheet : await world.call(path);
    assert.doesNotMatch(text, /<style|\sstyle="|\son[a-z]+="|javascript:/i, `${path} has inline style or script`);
    assert.doesNotMatch(text, /<(img|iframe|object|embed|video|audio|font)\b/i, path);
    for (const [, tag, address] of text.matchAll(/<(link|script)\b[^>]*?(?:href|src)="([^"]*)"/g)) {
      assert.match(address, /^\/assets\/(site\.css|test\.js|debrief\.js)$/, `${path} loads ${address} with <${tag}>`);
    }
    assert.doesNotMatch(text, /<script(?![^>]*\ssrc=)/, `${path} has a script written into the page`);
  }
  const done = await world.sit(plan, `https://ktp.example${testPage}`, (item) => item.key);
  assert.equal(done.text.match(/<script/g).length, 1);
  const script = await world.call('/assets/test.js');
  assert.match(script.headers.get('content-type'), /^text\/javascript/);
  assert.match(script.text, /source: 'kitchen-table-pedagogy'/);
  assert.doesNotMatch(script.text, /learner/i, 'the message to the host app never carries a learner code');
  assert.match((await world.call('/assets/site.css')).headers.get('content-type'), /^text\/css/);
});

test('every link inside the site leads somewhere', async () => {
  const world = makeWorld({ judge: passAll });
  const trial = await world.register(adultPlan());
  const told = await world.register(debriefPlan());
  const seen = new Set();
  const queue = [...PAGES, `/trials/${trial.trial_id}`, `/trials/${told.trial_id}`, `/trials/${told.trial_id}/debrief`, `/d/${told.trial_id}`, '/llms.txt'];
  let checked = 0;
  while (queue.length > 0) {
    const path = queue.shift();
    if (seen.has(path)) continue;
    seen.add(path);
    const page = await world.call(path);
    assert.notEqual(page.status, 404, `a page links to ${path}, which is not there`);
    assert.ok(page.status < 500, `${path} answered ${page.status}`);
    checked += 1;
    if (!(page.headers.get('content-type') ?? '').includes('html')) continue;
    for (const [, address] of page.text.matchAll(/href="(\/[^"#]*)/g)) if (!seen.has(address)) queue.push(address.replaceAll('&amp;', '&'));
  }
  assert.ok(checked > CARD_COUNT, `only ${checked} addresses were reached`);
});

test('text from a plan is shown as text, never as markup', async () => {
  const world = makeWorld({ judge: passAll });
  const attack = '<img src=x onerror=alert(1)>"\'&';
  const plan = adultPlan((input) => {
    input.title = `Fractions ${attack}`;
    input.author = `Sam ${attack}`;
    input.claim.statement = `Learners improve ${attack}`;
    input.lesson.twist = `I changed the cups ${attack} because I expect a change.`;
    input.taxonomy.codes[0].label = `Doubles ${attack}`;
    input.tests.A.items[0].prompt = `Double it ${attack}`;
    input.tests.A.items[0].options[0] = `2/6 ${attack}`;
    input.tests.B.items[0].prompt = `Double it again ${attack}`;
  });
  const trial = await world.register(plan);
  const learners = await world.enrol(trial, 6);
  for (const learner of learners) await world.sit(plan, learner.tests[1], () => 0);
  for (const learner of learners) await world.sit(plan, learner.tests[2], (item) => item.key);
  await world.call(`/v1/trials/${trial.trial_id}/close`, { method: 'POST', key: trial.trial_key });

  const pages = ['/trials', `/trials/${trial.trial_id}`, `/t/${trial.trial_id}/${learners[0].code}/1`];
  const report = await world.call(`/trials/${trial.trial_id}/report`, { method: 'POST', form: { key: trial.trial_key } });
  for (const text of [report.text, ...(await Promise.all(pages.map(async (path) => (await world.call(path)).text)))]) {
    assert.doesNotMatch(text, /<img/);
    assert.doesNotMatch(text, /onerror=alert\(1\)>"/);
  }
  assert.match((await world.call(`/trials/${trial.trial_id}`)).text, /Fractions &lt;img src=x onerror=alert\(1\)&gt;&quot;&#39;&amp;/);
  // The same for a trial that uses a debrief: its prompts are shown to learners and to the coder.
  const told = debriefPlan();
  told.title = `Knitting ${attack}`;
  told.taxonomy.codes[1].label = `Loose ${attack}`;
  told.debrief.prompts[0].prompt = `Tell me ${attack}`;
  const second = await world.register(told);
  await world.enrol(second, 1);
  const sheet = await world.call(`/trials/${second.trial_id}/debrief`, { method: 'POST', form: { key: second.trial_key } });
  const prompts = await world.call(`/d/${second.trial_id}`);
  for (const text of [sheet.text, prompts.text, (await world.call(`/trials/${second.trial_id}`)).text, (await world.call(`/trials/${second.trial_id}/debrief`)).text]) {
    assert.doesNotMatch(text, /<img/);
    assert.doesNotMatch(text, /onerror=alert\(1\)>"/);
  }
  assert.match(prompts.text, /Tell me &lt;img src=x onerror=alert\(1\)&gt;&quot;&#39;&amp;/);
  assert.match(sheet.text, /Loose &lt;img src=x onerror=alert\(1\)&gt;&quot;&#39;&amp;/);
  const search = await world.call(`/evidence?q=${encodeURIComponent('"><script>alert(1)</script>')}`);
  assert.doesNotMatch(search.text, /<script>alert/);
  assert.match(search.text, /0 cards mention/);
});

test('the OpenAPI description lists every public address of the plug, and no other', async () => {
  const world = makeWorld();
  const { data } = await world.call('/v1/openapi.json');
  assert.equal(data.openapi, '3.1.0');
  assert.equal(data.servers[0].url, 'https://ktp.example');
  const described = Object.entries(data.paths).flatMap(([path, methods]) => Object.keys(methods).map((method) => `${method.toUpperCase()} ${path}`));
  const served = ROUTE_PATTERNS.filter((route) => route.includes(' /v1/') && !route.includes('/v1/admin/') && !route.endsWith('/v1/openapi.json')).map((route) => route.replace(/:(\w+)/g, '{$1}'));
  assert.deepEqual(described.toSorted(), served.toSorted());
  for (const [path, methods] of Object.entries(data.paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      assert.ok(operation.operationId && operation.summary, `${method} ${path} needs an id and a summary`);
      for (const name of path.matchAll(/\{(\w+)\}/g)) assert.ok(operation.parameters?.some((parameter) => parameter.name === name[1] && parameter.in === 'path'), `${method} ${path} does not describe {${name[1]}}`);
    }
  }
  const text = JSON.stringify(data);
  for (const [, name] of text.matchAll(/#\/components\/schemas\/(\w+)/g)) assert.ok(data.components.schemas[name], `the schema ${name} is used and not defined`);
  for (const route of ['registerTrial', 'addLearners', 'sendStatements', 'closeTrial', 'getReport']) assert.ok(text.includes(`"operationId":"${route}"`));
  const close = data.paths['/v1/trials/{id}/close'].post;
  assert.equal(close.requestBody.required, false);
  assert.equal(close.requestBody.content['application/json'].schema.properties.part.const, 'later-test');
  assert.ok(!text.includes('admin'), 'the admin addresses are not advertised');
});

test('the example plan fits the published schema for a plan', async () => {
  const world = makeWorld();
  const { data } = await world.call('/v1/openapi.json');
  const schemas = data.components.schemas;
  // A small checker for the parts of JSON Schema that the description uses.
  const check = (value, schema, at) => {
    if (schema.$ref) return check(value, schemas[schema.$ref.split('/').at(-1)], at);
    if (schema.const !== undefined) return assert.deepEqual(value, schema.const, at);
    if (schema.enum) return assert.ok(schema.enum.includes(value), `${at}: ${value}`);
    if (schema.type === 'object') {
      assert.equal(typeof value, 'object', at);
      for (const name of schema.required ?? []) assert.ok(name in value, `${at} needs "${name}"`);
      for (const [name, part] of Object.entries(value)) {
        if (schema.properties?.[name]) check(part, schema.properties[name], `${at}.${name}`);
        else assert.notEqual(schema.additionalProperties, false, `${at} has "${name}", which the schema does not allow`);
      }
    } else if (schema.type === 'array') {
      assert.ok(Array.isArray(value), at);
      value.forEach((part, index) => check(part, schema.items, `${at}[${index}]`));
    } else if (schema.type === 'string') assert.equal(typeof value, 'string', at);
    else if (schema.type === 'integer') assert.ok(Number.isInteger(value), at);
  };
  check(examplePlan(), schemas.Plan, 'plan');
  check(debriefPlan(), schemas.Plan, 'debrief plan');
  // A plan that names the trial its lesson was started from fits too.
  const started = examplePlan();
  started.lesson = { id: started.lesson.id, version: started.lesson.version, made_from: 'ABCDEFGH12', licence: 'CC-BY-4.0' };
  assert.deepEqual(checkPlan(started).errors, []);
  check(started, schemas.Plan, 'plan started from a listed trial');
  assert.deepEqual(Object.keys(schemas.Plan.properties.lesson.properties).toSorted(), ['id', 'licence', 'made_from', 'parent', 'twist', 'url', 'version']);
  assert.deepEqual(schemas.Plan.properties.marking.properties.method.enum, ['self', 'external', 'debrief']);
});

test('the guide for AI assistants names every address it can use, and the rule about learner work', async () => {
  const world = makeWorld();
  const guide = await world.call('/llms.txt');
  assert.match(guide.headers.get('content-type'), /^text\/plain/);
  assert.match(guide.text, /^# Kitchen Table Pedagogy\n/);
  for (const route of ROUTE_PATTERNS.filter((pattern) => pattern.includes(' /v1/') && !pattern.includes('/admin/'))) {
    const path = route.split(' ')[1].replace(/:(\w+)/g, '{$1}');
    assert.ok(guide.text.includes(`https://ktp.example${path}`), `the guide does not mention ${path}`);
  }
  assert.match(guide.text, /Never send learner work here\. Turn it into codes first\./);
  assert.match(guide.text, /- marking: \{ method: "self" \| "external" \| "debrief", second_marker_share\? \}/);
  assert.match(guide.text, /- debrief: \{ prompts: \[\{ id, prompt, codes: \[code ids\] \}\] \}, only when marking is "debrief"/);
  assert.match(guide.text, /Call them debriefs when you report them, never tests/);
  assert.match(guide.text, /- lesson: \{ id, version, parent\?, twist\?, made_from\?, licence\?, url\? \}/);
  assert.match(guide.text, /put that trial's id in "lesson\.made_from"/);
  assert.match(guide.text, /Never copy its test questions: they are sealed, so write your own on the same codes\./);
  assert.match(guide.text, /\{ "part": "later-test" \}/, 'the guide says how to close the later test');
  const plug = await world.call('/plug');
  assert.match(plug.text, /later-test/);
  assert.match(plug.text, /an iOS message handler called <code>ktp<\/code>/);
  assert.match(guide.text, new RegExp(`${CARD_COUNT} evidence cards`));
  assert.doesNotMatch(guide.text, /\u2014|\u2013/);
  const robots = await world.call('/robots.txt');
  assert.match(robots.text, /Disallow: \/t\//);
  assert.match(robots.text, /Disallow: \/d\//);
});

test('the evidence cards can be read as pages and as data, and searched', async () => {
  const world = makeWorld();
  const all = await world.call('/v1/evidence');
  assert.equal(all.data.count, CARD_COUNT);
  assert.equal(all.data.licence, 'CC-BY-4.0');
  assert.equal(all.data.strands.reduce((sum, strand) => sum + strand.cards.length, 0), CARD_COUNT);

  assert.match((await world.call('/evidence')).text, /More drafted cards wait for a person to read them[^<]*<a href="https:\/\/github\.com\/[^"]+\/issues\/7">the list of waiting cards<\/a>/, 'the page says where the cards that are not here yet can be found');
  const some = await world.call('/v1/evidence?q=Spacing%20retention');
  const found = some.data.strands.flatMap((strand) => strand.cards);
  assert.ok(found.length > 0 && found.length < CARD_COUNT);
  for (const card of found) {
    const full = CARDS.get(card.id);
    const text = [full.title, full.claim, full.plain_english, full.origin_discipline, ...full.mechanisms, ...full.applies_to].join(' ').toLowerCase();
    assert.ok(text.includes('spacing') && text.includes('retention'), `${card.id} does not mention both words`);
  }
  assert.equal((await world.call('/v1/evidence?q=zzzznotaword')).data.strands.length, 0);

  const one = await world.call('/v1/evidence/retrieval-practice-beats-restudy');
  assert.equal(one.data.card.id, 'retrieval-practice-beats-restudy');
  assert.ok(one.data.card.sources.length > 0);
  assert.equal((await world.call('/v1/evidence/no-such-card')).status, 404);
  assert.equal((await world.call('/evidence/no-such-card')).status, 404);

  const page = await world.call('/evidence/retrieval-practice-beats-restudy');
  assert.match(page.text, /What its critics say|Criticisms|critic/i);
  assert.match(page.text, /<blockquote/);
  assert.match(page.text, /rel="noopener nofollow"/, 'links to sources do not pass on standing');
  // A card that names another card by its id links to it and shows its title.
  const pointing = await world.call('/evidence/low-effort-on-tests-that-do-not-count');
  const other = 'keep-practice-tests-low-stakes';
  assert.ok(pointing.text.includes(`<a href="/evidence/${other}">${CARDS.get(other).title}</a>`), `the card links to ${other}`);
  assert.ok(!pointing.text.includes(`the card ${other}`), 'the bare id is not shown');
});

test('the prices page shows the rule, both prices for AI help, and the two paid plans', async () => {
  const world = makeWorld();
  const page = await world.call('/prices');
  assert.match(page.text, /These prices are a proposal/);
  assert.match(page.text, new RegExp(`plus ${MARKUP_PERCENT} per cent`));
  assert.match(page.text, /<td>Personal<\/td><td>\$9 a month<\/td>/);
  assert.match(page.text, /<td>Organisation or app maker<\/td><td>\$20 a month for each seat<\/td>/);
  assert.match(page.text, /Neither is on sale yet/, 'the page does not suggest that a plan can be bought today');
  assert.match(page.text, /What else each plan includes is not decided/);
  assert.match(page.text, /<td>Held back until a date<\/td><td>The organisation plan<\/td>/);
  assert.match(page.text, /whatever the result shows/);
  assert.match(page.text, /Only open trials are built/, 'the page does not suggest that a trial can be held back today');
  const { data } = await world.call('/v1/prices');
  assert.deepEqual(data.plans.map((plan) => [plan.id, plan.usd_a_month, plan.each, plan.on_sale]), [['personal', 9, 'person', false], ['organisation', 20, 'seat', false]]);
  assert.equal(data.status, 'proposed');
  assert.deepEqual(data.trial_kinds.map((kind) => [kind.id, kind.built]), [['open', true], ['held-back', false], ['rehearsal', false]]);
  const sonnet = data.models.find((model) => model.id === 'sonnet');
  assert.deepEqual([sonnet.list.in, sonnet.list.out], [2, 10]);
  assert.ok(Math.abs(sonnet.ours.in - 3.8) < 1e-9 && Math.abs(sonnet.ours.out - 19) < 1e-9);
  assert.match(page.text, /\$3\.80/);
  assert.match(page.text, /\$19\.00/);
});

test('wrong addresses and wrong methods are answered plainly', async () => {
  const world = makeWorld();
  const missing = await world.call('/v1/nothing-here');
  assert.equal(missing.status, 404);
  assert.match(missing.headers.get('content-type'), /json/);
  assert.equal(missing.data.error, 'There is nothing at this address.');
  const method = await world.call('/v1/registry', { method: 'DELETE' });
  assert.equal(method.status, 405);
  assert.equal((await world.call('/', { method: 'POST', form: {} })).status, 405);
  const page = await world.call('/no-such-page');
  assert.equal(page.status, 404);
  assert.match(page.headers.get('content-type'), /html/);
  assert.match(page.headers.get('content-security-policy'), /default-src 'none'/, 'even an error carries the headers');
  assert.equal((await world.call('/trials/')).status, 200, 'a trailing slash is forgiven');
  assert.equal((await world.call('/trials/not-a-trial-id')).status, 404);
  assert.equal((await world.call('/trials/%E0%A4%A')).status, 404, 'an address that cannot be decoded is simply not found');
  const head = await world.call('/v1/registry', { method: 'HEAD' });
  assert.deepEqual([head.status, head.text], [200, '']);
});

test('a fault on our side says so and gives nothing away', async () => {
  const world = makeWorld();
  world.env.DB = { prepare: () => { throw new Error('secret detail about the database'); } };
  const logged = [];
  const original = console.error;
  console.error = (...parts) => logged.push(parts.join(' '));
  try {
    const api = await world.call('/v1/registry');
    assert.equal(api.status, 500);
    assert.deepEqual(api.data, { error: 'Something went wrong on our side. Nothing was stored.' });
    const page = await world.call('/trials');
    assert.equal(page.status, 500);
    assert.doesNotMatch(page.text, /secret detail/);
  } finally {
    console.error = original;
  }
  assert.equal(logged.length, 2);
});
