// The documents in the repository: that they agree with the code, that their links lead
// somewhere, and that they follow the house style.

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CHECKLIST, JUDGEMENT, RULES, SPOT_CHECK_ONE_IN } from '../src/protocol/approval.mjs';
import { FEWEST_TASTER, MAX_TASTER, COPYING_LICENCES, MAX_CODES_PER_PROMPT, MAX_PRIMARY, MAX_PROMPTS, PROTOCOL } from '../src/protocol/plan.mjs';
import { MARKUP_PERCENT, PLANS, planPrice, priceList, TRIAL_KINDS } from '../src/protocol/price.mjs';
import { FEWEST_WHO_CAN_TELL } from '../src/protocol/report.mjs';
import { MIN_GROUP, QUICK_SECONDS_PER_ITEM } from '../src/protocol/result.mjs';
import { LEARNER_CODE_LENGTH, VERB_COMPLETED, VERB_EXPERIENCED, X_CLOCK, X_FORM, X_OBSERVATIONS } from '../src/protocol/statements.mjs';
import { THRESHOLD } from '../src/protocol/stats.mjs';
import { CITED, FEWEST_PROMPTS, FEWEST_QUESTIONS } from '../src/builder/script.mjs';
import { LIMITS } from '../src/worker/api.mjs';
import { MOST_TRIED } from '../src/worker/build.mjs';
import { BUILD_SCRIPT } from '../src/worker/build-script.mjs';
import { ROUTE_PATTERNS } from '../src/worker/index.mjs';
import { CARDS } from '../src/worker/knowledge.mjs';
import { LATER_SHOWN } from '../src/worker/pages.mjs';

const ROOT = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const flat = (path) => read(path).replace(/\s+/g, ' ');
const DOCS = readdirSync(new URL('docs/', ROOT))
  .filter((name) => name.endsWith('.md'))
  .map((name) => `docs/${name}`);
const PROSE = ['README.md', 'CONTRIBUTING.md', 'LICENSING.md', 'TRADEMARKS.md', 'knowledge/README.md', 'knowledge/evidence/README.md', ...DOCS];
const words = (count) => ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][count];

test('the documents the pages point to are all there', () => {
  assert.deepEqual(DOCS.toSorted(), ['docs/APPROVAL.md', 'docs/BUILDER.md', 'docs/PLUG.md', 'docs/PRICING.md', 'docs/PRIVACY.md', 'docs/PROTOCOL.md']);
  const source = ['src/worker/guides.mjs', 'src/worker/machine.mjs', 'src/worker/pages.mjs'].map(read).join('\n');
  const linked = [...source.matchAll(/\/blob\/main\/([\w./-]+)/g)].map((match) => match[1]);
  assert.ok(linked.length >= 3);
  for (const path of linked) assert.ok(existsSync(new URL(path, ROOT)), `a page links to ${path}, which is not in the repository`);
});

test('every link from one document to another file leads somewhere', () => {
  for (const path of PROSE) {
    for (const [, target] of read(path).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(https?:|mailto:|#)/.test(target)) continue;
      const file = new URL(target.split('#')[0], new URL(path, ROOT));
      assert.ok(existsSync(file), `${path} links to ${target}, which is not there`);
    }
  }
});

test('every evidence card a document leans on exists', () => {
  let named = 0;
  for (const path of DOCS) {
    for (const [, list] of flat(path).matchAll(/Evidence cards: ([^.]+)\./g)) {
      for (const [, id] of list.matchAll(/`([^`]+)`/g)) {
        named += 1;
        assert.ok(CARDS.has(id), `${path} names the card "${id}", which does not exist`);
      }
    }
  }
  assert.ok(named >= 10, `only ${named} cards are named, so the pattern above may have stopped matching`);
});

test('the protocol document gives the numbers the code uses', () => {
  const text = flat('docs/PROTOCOL.md');
  assert.ok(text.includes(`\`${PROTOCOL}\``));
  assert.ok(text.includes(`1 to ${MAX_PRIMARY} claimed codes`));
  assert.ok(text.includes(`limit of ${words(MAX_PRIMARY)}`));
  assert.equal(1 / THRESHOLD, 20);
  assert.ok(text.includes('under 1 in 20'));
  assert.ok(text.includes(`With fewer than ${words(FEWEST_WHO_CAN_TELL)} learners who changed`));
  assert.ok(text.includes(`With fewer than ${MIN_GROUP} learners who finished both tests`));
  assert.ok(text.includes(`at least ${MIN_GROUP} finishers`));
  assert.ok(text.includes(`under ${QUICK_SECONDS_PER_ITEM} seconds a question`));
});

test('the documents describe a debrief with the numbers, addresses and words the code uses', () => {
  const protocol = flat('docs/PROTOCOL.md');
  assert.ok(protocol.includes(`A plan has 1 to ${MAX_PROMPTS} prompts, and each names 1 to ${MAX_CODES_PER_PROMPT} codes`));
  assert.ok(protocol.includes(`| 1 to ${MAX_PROMPTS} prompts. Debrief trials only. |`));
  assert.ok(protocol.includes('Each claimed code is named by at least two prompts.'));
  assert.ok(protocol.includes('labelled "Told, not tested"'));
  assert.ok(read('src/protocol/result.mjs').includes('Told, not tested.'));
  assert.match(protocol, /Dictating with a phone's keyboard has not been tried on a real phone\./, 'the document does not claim more than was tried');
  for (const route of ['GET /d/:id', 'GET /trials/:id/debrief', 'POST /trials/:id/debrief', 'GET /assets/debrief.js']) assert.ok(ROUTE_PATTERNS.includes(route), route);
  const plug = flat('docs/PLUG.md');
  assert.ok(plug.includes('`debrief_prompts`: `/d/{id}`'));
  assert.ok(plug.includes('`debrief_coding`: `/trials/{id}/debrief`'));
  const api = read('src/worker/api.mjs');
  assert.ok(api.includes('debrief_prompts: `${ctx.origin}/d/${id}`') && api.includes('debrief_coding: `${ctx.origin}/trials/${id}/debrief`'));
  const privacy = flat('docs/PRIVACY.md');
  assert.ok(privacy.includes('**What a learner says or types in a debrief.** The page of prompts sends nothing and saves nothing'));
  assert.ok(privacy.includes('Those rules are a second line of defence and not a proof.'), 'the privacy document does not promise more than a browser can enforce');
  assert.ok(privacy.includes('A learner who would sooner not rely on that can say their answers aloud.'));
  assert.ok(read('src/worker/guides.mjs').includes('That rests on the code we serve, which is public, and not on anything a browser can prove.'), 'the privacy page says the same');
  assert.ok(privacy.includes('It never shows what was ticked.'));
  assert.match(privacy, /A debrief on its way to the person who codes it\.\*\* The service never receives a learner's words/);
  for (const path of ['README.md', 'docs/PROTOCOL.md', 'docs/PLUG.md']) assert.ok(read(path).includes('examples/knitting-cast-on/plan.json') || path === 'README.md', path);
  assert.ok(existsSync(new URL('examples/knitting-cast-on/plan.json', ROOT)));
});

test('the approval document is the checklist the code applies, word for word', () => {
  const text = flat('docs/APPROVAL.md');
  assert.ok(text.includes(`\`${CHECKLIST}\``));
  assert.ok(text.includes(`about 1 listed trial in ${SPOT_CHECK_ONE_IN}`));
  const lines = [...Object.values(RULES), ...JUDGEMENT.map((entry) => entry.title)];
  for (const line of lines) assert.ok(text.includes(line), `the document does not carry the line: ${line}`);
  const numbered = read('docs/APPROVAL.md')
    .split('\n')
    .filter((line) => /^\d+\. /.test(line));
  assert.equal(numbered.length, lines.length, 'the document lists a different number of lines from the code');
});

test('the prices document shows the prices the code charges', () => {
  const text = read('docs/PRICING.md');
  assert.ok(text.includes(`plus ${MARKUP_PERCENT} per cent`));
  const money = (value) => `$${value.toFixed(2)}`;
  for (const model of priceList()) {
    const row = `| ${model.name} | ${model.maker} | ${money(model.list.in)} | ${money(model.list.out)} | ${money(model.ours.in)} | ${money(model.ours.out)} |`;
    assert.ok(text.includes(row), `the table should have the row: ${row}`);
    assert.ok(text.includes(model.source), `the document should link to ${model.source}`);
  }
  for (const plan of PLANS) {
    const row = `| ${plan.name} | ${planPrice(plan)} | ${plan.purpose} |`;
    assert.ok(text.includes(row), `the plans table should have the row: ${row}`);
  }
  for (const kind of TRIAL_KINDS) {
    const row = `| ${kind.name} | ${kind.who} | ${kind.public} |`;
    assert.ok(text.includes(row), `the kinds of trial should have the row: ${row}`);
  }
  assert.match(flat('docs/PRICING.md'), /Only open trials are built\./, 'the document does not suggest that a trial can be held back today');
  assert.match(flat('docs/PROTOCOL.md'), /Rehearsals, and trials held back until a date\. Both belong to the paid plans/);
  assert.match(text, /Neither is on sale yet/, 'the document does not suggest that a plan can be bought today');
  assert.match(text, /Nothing is charged yet/);
});

test('the plug document names the real addresses, verbs and limits', () => {
  const text = flat('docs/PLUG.md');
  for (const value of [VERB_COMPLETED, VERB_EXPERIENCED, X_CLOCK, X_FORM, X_OBSERVATIONS]) assert.ok(text.includes(`"${value}"`), value);
  assert.ok(text.includes(`At most ${LIMITS.statements} statements and ${LIMITS.observations.toLocaleString('en-GB')} code counts`));
  assert.ok(text.includes(`Each code number has ${LEARNER_CODE_LENGTH} characters`));
  assert.ok(text.includes(`With fewer than ${MIN_GROUP} finishers`));
  const served = ROUTE_PATTERNS.filter((route) => route.includes(' /v1/') && !route.includes('/admin/') && !route.endsWith('openapi.json'));
  for (const route of served) {
    const [method, path] = route.replace(/:(\w+)/g, '{$1}').split(' ');
    assert.ok(text.includes(`\`${method} ${path}\``), `the document does not list ${method} ${path}`);
  }
});

test('the builder document gives the numbers, addresses and cards the code uses', () => {
  const text = flat('docs/BUILDER.md');
  assert.ok(text.includes(`up to ${MAX_PRIMARY}, and the claim as one sentence`));
  assert.ok(text.includes(`at least ${FEWEST_QUESTIONS} questions for each skill in the claim`));
  assert.ok(text.includes(`fewer than ${FEWEST_QUESTIONS} chances to show`));
  assert.ok(text.includes(`With fewer than ${MIN_GROUP} learners the public result shows only how many took part.`));
  assert.ok(text.includes(`With fewer than ${FEWEST_WHO_CAN_TELL} the answer will be "cannot tell".`));

  const inBrowser = (name) => Number(new RegExp(`var ${name} = (\\d+);`).exec(BUILD_SCRIPT)[1]);
  assert.ok(text.includes(`the last ${inBrowser('MOST_UNDO')} changes can be undone`));
  assert.ok(text.includes(`one right answer and one to ${words(inBrowser('MOST_WRONG'))} wrong ones`));

  // The debrief path, with the numbers the protocol sets.
  assert.ok(text.includes(`1 to ${MAX_CODES_PER_PROMPT} for each prompt`));
  assert.ok(text.includes(`A debrief can have up to ${MAX_PROMPTS} prompts.`));
  assert.ok(text.includes(`Each thing in the claim needs at least ${FEWEST_PROMPTS} prompts that could show it.`));
  assert.ok(text.includes('The page says that the result will be labelled "Told, not tested".'));
  assert.ok(read('src/worker/build.mjs').includes('The result will be labelled "Told, not tested".'), 'the page says what the document says it says');
  assert.ok(!flat('docs/PROTOCOL.md').includes('debrief plan is written as JSON'), 'the protocol no longer lists a debrief plan in the builder as not built');
  assert.ok(flat('docs/PROTOCOL.md').includes('can also be made in [the builder](BUILDER.md)'));

  const served = ROUTE_PATTERNS.filter((route) => /^[A-Z]+ \/build(\/|$)/.test(route));
  assert.deepEqual(served.toSorted(), ['GET /build', 'GET /build/example', 'GET /build/example/debrief', 'GET /build/tried', 'POST /build/turn']);
  for (const route of served) assert.ok(text.includes(`| \`${route}\` |`), `the document does not list ${route}`);
  assert.ok(ROUTE_PATTERNS.includes('POST /v1/plans/check'));
  assert.ok(text.includes('`POST /v1/plans/check` checks a plan and registers nothing'));
  for (const field of ['draft', 'say', 'question', 'prompt', 'step', 'remove', 'start']) {
    assert.ok(text.includes(`\`${field}\``), `the document does not name the field "${field}"`);
    assert.ok(read('src/builder/script.mjs').includes(`from.${field}`), `the script does not read "${field}"`);
  }

  const [, list] = /Evidence cards: ([^.]+)\./.exec(text);
  const named = [...list.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
  assert.deepEqual(named.toSorted(), CITED.toSorted(), 'the document names the cards the script cites, and no others');

  for (const file of ['src/builder/script.mjs', 'src/builder/example.mjs', 'src/worker/build.mjs', 'src/worker/build-script.mjs']) {
    assert.ok(read('docs/BUILDER.md').includes(`(../${file})`), `the document does not point to ${file}`);
  }
  assert.match(text, /\*\*The builder is a script, not an AI\.\*\*/);
  assert.match(text, /\*\*Nothing is registered from the builder\.\*\*/);
  assert.ok(flat('docs/PRIVACY.md').includes('No table holds drafts, and the builder writes nothing to a log.'));
  assert.ok(text.includes('No table holds drafts, and the builder writes nothing to a log.'));
});

test('the documents describe starting from a tried lesson with the words, fields and limits the code uses', () => {
  const builder = flat('docs/BUILDER.md');
  const protocol = flat('docs/PROTOCOL.md');
  // The two buttons are named as the pages show them.
  assert.ok(builder.includes('The button "Start from a tried lesson" in the builder'));
  assert.ok(read('src/worker/build.mjs').includes('>Start from a tried lesson</button>'));
  assert.ok(builder.includes('has a button, "Start from this lesson", that opens the builder on it'));
  assert.ok(read('src/worker/pages.mjs').includes('>Start from this lesson</a>'));
  assert.match(builder, /\*\*Test questions are never carried over\.\*\*/);
  assert.ok(builder.includes('The plan names the trial it was started from, in `lesson.made_from`.'));
  // The same limits in the documents and in the code that reads the lists.
  assert.ok(builder.includes(`The list looks at the newest ${MOST_TRIED} lessons, and says so when there are more.`));
  assert.ok(protocol.includes(`A trial's page lists up to ${LATER_SHOWN} of the trials started from it, one step down, says so when there are more, and goes no further.`));
  // The field, and the one licence that allows a lesson to be started from.
  for (const path of ['docs/PROTOCOL.md', 'docs/PLUG.md']) assert.ok(flat(path).includes('`lesson.made_from`'), `${path} does not name the field`);
  assert.deepEqual(COPYING_LICENCES, ['CC-BY-4.0']);
  assert.ok(protocol.includes('The one licence that says so here is `CC-BY-4.0`.'));
  assert.ok(protocol.includes('### Starting from a listed trial'));
  // What is not built is said, not left to be assumed.
  assert.ok(protocol.includes('nobody can tell whether a second run was done by someone else or by the same person'));
  assert.ok(read('src/worker/pages.mjs').includes('this page cannot tell whether a later trial was run by someone else or by the same person'));
  assert.ok(!protocol.includes("- A page that draws a lesson's family tree from its versions."), 'the list of what is not built was brought up to date');
  // The database column is added by a migration of its own, which adds nothing about a learner
  // and which the privacy document names.
  const added = read('migrations/0002_made_from.sql').split('\n').filter((line) => line.trim() !== '' && !line.startsWith('--'));
  assert.deepEqual(added, ['ALTER TABLE trials ADD COLUMN made_from TEXT;', 'CREATE INDEX trials_by_made_from ON trials (made_from);']);
  assert.ok(flat('docs/PRIVACY.md').includes('adds one column to the table of trials: the id of the trial a lesson was started from. It adds nothing about a learner.'));
  assert.deepEqual(readdirSync(new URL('migrations/', ROOT)).toSorted(), ['0001_init.sql', '0002_made_from.sql', '0003_interest.sql'], 'a new migration needs a line in the privacy document and in this test');
});

test('the privacy document lists every column that concerns a learner', () => {
  const text = read('docs/PRIVACY.md');
  const sql = read('migrations/0001_init.sql');
  for (const table of ['learners', 'sittings', 'observations', 'use_records']) {
    const start = sql.indexOf(`CREATE TABLE ${table} (`);
    assert.ok(start >= 0, table);
    const body = sql.slice(start, sql.indexOf('\n);', start));
    const columns = body
      .split('\n')
      .map((line) => /^\s+([a-z_]+)\s+(TEXT|INTEGER)/.exec(line)?.[1])
      .filter(Boolean);
    assert.ok(columns.length >= 5, table);
    const section = text.split(`### \`${table}\``)[1].split('\n## ')[0].split('\n### ')[0];
    for (const column of columns) assert.ok(section.includes(`\`${column}\``), `the document does not mention ${table}.${column}`);
  }
  assert.ok(flat('docs/PRIVACY.md').includes(`With fewer than ${MIN_GROUP} finishers`));
});

test('the documents count the evidence cards correctly and name the real admin header', () => {
  for (const path of ['README.md', 'knowledge/README.md', 'knowledge/evidence/README.md']) {
    assert.ok(flat(path).includes(`${CARDS.size}`), `${path} should say there are ${CARDS.size} cards`);
  }
  const api = read('src/worker/api.mjs');
  assert.ok(api.includes("'x-ktp-admin-key'"));
  assert.ok(flat('docs/PLUG.md').includes('the header `x-ktp-admin-key`'));
  for (const setting of ['KTP_ADMIN_KEY', 'OPEN_REGISTRATION']) {
    assert.ok(api.includes(`env.${setting}`), setting);
    assert.ok(read('wrangler.toml').includes(setting), `wrangler.toml should explain ${setting}`);
  }
  assert.match(read('wrangler.toml'), /database_id = "00000000-0000-0000-0000-000000000000"/, 'the database id stays a placeholder in the repository');
  assert.match(read('wrangler.toml'), /\[observability\]\nenabled = false/, 'request logs stay off: a test address holds a learner code');
});

test('the documents follow the house style', () => {
  for (const path of [...PROSE, 'CLAUDE.md']) {
    const text = read(path);
    assert.doesNotMatch(text, /\u2014|\u2013/, `${path} uses a long dash`);
    assert.doesNotMatch(text, /\p{Extended_Pictographic}/u, `${path} uses an emoji`);
  }
});

test('the documents describe finding a lesson with the numbers and words the code uses', () => {
  const protocol = flat('docs/PROTOCOL.md');
  assert.ok(protocol.includes(`A plan may carry a **taster**: ${FEWEST_TASTER} to ${MAX_TASTER} public questions on the plan's own codes`));
  assert.ok(protocol.includes('A few questions are a pointer and not a diagnosis.'));
  assert.ok(flat('docs/PRIVACY.md').includes('No answer, no code and no count that anyone took a check is written anywhere.'));
  for (const route of ['GET /find', 'GET /find/:id', 'POST /find/:id']) assert.ok(ROUTE_PATTERNS.includes(route), route);
  const pages = read('src/worker/pages.mjs');
  assert.ok(pages.includes('A few questions are a pointer and not a diagnosis.'));
});
