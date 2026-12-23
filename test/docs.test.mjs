// The documents in the repository: that they agree with the code, that their links lead
// somewhere, and that they follow the house style.

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CHECKLIST, JUDGEMENT, RULES, SPOT_CHECK_ONE_IN } from '../src/protocol/approval.mjs';
import { MAX_PRIMARY, PROTOCOL } from '../src/protocol/plan.mjs';
import { MARKUP_PERCENT, PLANS, planPrice, priceList, TRIAL_KINDS } from '../src/protocol/price.mjs';
import { FEWEST_WHO_CAN_TELL } from '../src/protocol/report.mjs';
import { MIN_GROUP, QUICK_SECONDS_PER_ITEM } from '../src/protocol/result.mjs';
import { LEARNER_CODE_LENGTH, VERB_COMPLETED, VERB_EXPERIENCED, X_CLOCK, X_FORM, X_OBSERVATIONS } from '../src/protocol/statements.mjs';
import { THRESHOLD } from '../src/protocol/stats.mjs';
import { LIMITS } from '../src/worker/api.mjs';
import { ROUTE_PATTERNS } from '../src/worker/index.mjs';
import { CARDS } from '../src/worker/knowledge.mjs';

const ROOT = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const flat = (path) => read(path).replace(/\s+/g, ' ');
const DOCS = readdirSync(new URL('docs/', ROOT))
  .filter((name) => name.endsWith('.md'))
  .map((name) => `docs/${name}`);
const PROSE = ['README.md', 'CONTRIBUTING.md', 'LICENSING.md', 'TRADEMARKS.md', 'knowledge/README.md', 'knowledge/evidence/README.md', ...DOCS];
const words = (count) => ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][count];

test('the documents the pages point to are all there', () => {
  assert.deepEqual(DOCS.toSorted(), ['docs/APPROVAL.md', 'docs/PLUG.md', 'docs/PRICING.md', 'docs/PRIVACY.md', 'docs/PROTOCOL.md']);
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
