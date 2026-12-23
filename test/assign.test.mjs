import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formFor, placeOf } from '../src/protocol/assign.mjs';

const crossed = { design: { forms: 'crossed', comparison: 'none' } };
const compared = { design: { forms: 'crossed', comparison: 'parent' } };
const fixed = { design: { forms: 'fixed', comparison: 'none' } };
const places = (plan, secret, count) => Promise.all(Array.from({ length: count }, (_, position) => placeOf(plan, secret, position)));
const tally = (list, key) => list.reduce((counts, place) => ({ ...counts, [place[key]]: (counts[place[key]] ?? 0) + 1 }), {});

test('half the table takes each form first, however many join', async () => {
  for (const count of [2, 6, 12, 40]) assert.deepEqual(tally(await places(crossed, 'secret-one', count), 'first_form'), { A: count / 2, B: count / 2 });
  const odd = tally(await places(crossed, 'secret-one', 7), 'first_form');
  assert.equal(Math.abs(odd.A - odd.B), 1);
  assert.ok((await places(crossed, 'secret-one', 6)).every((place) => place.arm === null));
});

test('with two versions, each version and each form gets a quarter of the table', async () => {
  const list = await places(compared, 'secret-two', 24);
  assert.deepEqual(tally(list, 'arm'), { twist: 12, parent: 12 });
  assert.deepEqual(tally(list, 'first_form'), { A: 12, B: 12 });
  assert.equal(list.filter((place) => place.arm === 'twist' && place.first_form === 'A').length, 6);
});

test('the same secret gives the same places, and a different secret a different order', async () => {
  assert.deepEqual(await places(compared, 'secret-two', 16), await places(compared, 'secret-two', 16));
  const orders = new Set();
  for (let at = 0; at < 30; at += 1) orders.add((await places(compared, `secret-${at}`, 4)).map((place) => place.arm[0] + place.first_form).join(''));
  assert.ok(orders.size > 8, `only ${orders.size} different orders in 30 trials`);
});

test('fixed forms put everyone on form A first', async () => {
  assert.deepEqual(tally(await places(fixed, 'secret-three', 5), 'first_form'), { A: 5 });
});

test('the second test is always the form not yet seen', () => {
  assert.equal(formFor('A', 1, false), 'A');
  assert.equal(formFor('A', 2, false), 'B');
  assert.equal(formFor('B', 2, false), 'A');
  assert.equal(formFor('B', 3, false), 'B');
  assert.equal(formFor('B', 3, true), 'C');
});
