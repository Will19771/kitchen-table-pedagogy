// The page for families who teach at home, and the list of adults who asked for news.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { makeWorld } from '../tools/world.mjs';

const list = async (world) => (await world.call('/v1/admin/interest', { admin: true })).data;
const join = (world, form) => world.call('/join', { method: 'POST', form });

test('the page says it is coming soon, asks for an address and nothing about a child', async () => {
  const world = makeWorld();
  const page = await world.call('/join');
  assert.equal(page.status, 200);
  assert.match(page.text, /Coming soon/);
  assert.match(page.text, /<form method="post" action="\/join">/);
  const fields = [...page.text.matchAll(/<input[^>]*\sname="([a-z]+)"/g)].map((found) => found[1]);
  assert.deepEqual([...new Set(fields)].toSorted(), ['adult', 'email', 'wants', 'website']);
  assert.match(page.text, /href="\/join\/leave"/);
  assert.match((await world.call('/')).text, /href="\/join"/);
});

test('an address is kept once, in lower case, with the day and the choice', async () => {
  const world = makeWorld();
  const done = await join(world, { email: '  Ada@Example.org ', wants: 'make', adult: 'yes' });
  assert.equal(done.status, 200);
  assert.match(done.text, /<h1>Thank you<\/h1>/);
  assert.equal(done.headers.get('cache-control'), 'no-store');
  await join(world, { email: 'ada@example.org', wants: 'use', adult: 'yes' });
  await join(world, { email: 'bo@example.org', wants: 'something else', adult: 'yes' });
  const { count, people } = await list(world);
  assert.equal(count, 2);
  assert.deepEqual(Object.keys(people[0]).toSorted(), ['day', 'email', 'wants']);
  assert.deepEqual(people.map((one) => [one.email, one.wants]), [['ada@example.org', 'make'], ['bo@example.org', null]]);
  assert.match(people[0].day, /^\d{4}-\d{2}-\d{2}$/);
});

test('a bad address, a missing tick and a program are each turned away without storing', async () => {
  const world = makeWorld();
  for (const email of ['', 'ada', 'ada@example', 'a b@example.org', 'ada@@example.org', `${'a'.repeat(250)}@example.org`]) {
    const answer = await join(world, { email, adult: 'yes' });
    assert.equal(answer.status, 422, email);
    assert.match(answer.text, /does not look like an email address/);
  }
  const unticked = await join(world, { email: 'ada@example.org', wants: 'both' });
  assert.equal(unticked.status, 422);
  assert.match(unticked.text, /18 or over/);
  assert.match(unticked.text, /value="ada@example\.org"/, 'the address is kept in the box');
  // The box that people cannot see was filled in: thanked, and not stored.
  const robot = await join(world, { email: 'robot@example.org', adult: 'yes', website: 'https://example.org' });
  assert.equal(robot.status, 200);
  assert.equal((await list(world)).count, 0);
  // What was typed is shown as text.
  const sly = await join(world, { email: '"><b>x</b>', adult: 'yes' });
  assert.doesNotMatch(sly.text, /<b>x<\/b>/);
  assert.equal((await join(world, { email: `${'a'.repeat(3000)}@example.org` })).status, 413);
});

test('an address can be taken off, and the answer does not say whether it was there', async () => {
  const world = makeWorld();
  await join(world, { email: 'ada@example.org', adult: 'yes' });
  const gone = await world.call('/join/leave', { method: 'POST', form: { email: 'ADA@example.org' } });
  const never = await world.call('/join/leave', { method: 'POST', form: { email: 'nobody@example.org' } });
  assert.equal(gone.status, 200);
  assert.equal(gone.text, never.text);
  assert.equal((await list(world)).count, 0);
  assert.equal((await world.call('/join/leave', { method: 'POST', form: { email: 'nope' } })).status, 422);
});

test('the list is read only with the admin key', async () => {
  const world = makeWorld();
  await join(world, { email: 'ada@example.org', adult: 'yes' });
  const closed = await world.call('/v1/admin/interest');
  assert.equal(closed.status, 404);
  assert.doesNotMatch(closed.text, /ada@example\.org/);
});

test('the privacy page and document say what the list holds', () => {
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const doc = read('docs/PRIVACY.md');
  const sql = read('migrations/0003_interest.sql');
  const columns = [...sql.slice(sql.indexOf('CREATE TABLE interest (')).matchAll(/^\s+([a-z_]+)\s+TEXT/gm)].map((found) => found[1]);
  assert.deepEqual(columns, ['email', 'wants', 'day']);
  const section = doc.split('### `interest`')[1].split('\n## ')[0];
  for (const column of columns) assert.ok(section.includes(`\`${column}\``), column);
  assert.ok(read('src/worker/guides.mjs').includes('It is the one contact detail the service holds'));
});
