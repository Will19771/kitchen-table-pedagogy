import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canonical, hashOf, isCode, randomCode, readCode, sha256Hex, showCode, slug } from '../src/protocol/canonical.mjs';

test('canonical JSON sorts keys, drops white space and keeps arrays in order', () => {
  assert.equal(canonical({ b: 1, a: [3, { d: null, c: 'x' }] }), '{"a":[3,{"c":"x","d":null}],"b":1}');
  assert.equal(canonical({ a: undefined, b: true }), '{"b":true}');
});

test('the same plan gives the same hash whatever order it was written in', async () => {
  assert.equal(await hashOf({ title: 'T', claim: { a: 1, b: 2 } }), await hashOf({ claim: { b: 2, a: 1 }, title: 'T' }));
  assert.notEqual(await hashOf({ title: 'T' }), await hashOf({ title: 'T.' }));
});

test('accented letters hash the same however they were typed', async () => {
  assert.equal(await hashOf({ t: 'caf\u00e9' }), await hashOf({ t: 'cafe\u0301' }));
});

test('SHA-256 matches the published test vector for "abc"', async () => {
  assert.equal(await sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('numbers that JSON cannot hold are refused', () => {
  assert.throws(() => canonical({ a: Number.NaN }), TypeError);
  assert.throws(() => canonical({ a: Infinity }), TypeError);
  assert.throws(() => canonical({ a: () => 1 }), TypeError);
});

test('codes use an alphabet with no letters that look like digits', () => {
  const code = randomCode(2000);
  assert.match(code, /^[0-9A-HJKMNP-TV-Z]+$/);
  assert.ok(isCode(code.slice(0, 8), 8));
  assert.ok(!isCode('ABCDEFGI', 8), 'I is not in the alphabet');
  assert.ok(!isCode('ABC', 8));
});

test('every letter of the alphabet has the same chance', () => {
  const bytes = () => Uint8Array.from({ length: 256 }, (_, at) => at);
  const counts = new Map();
  for (const letter of randomCode(256, bytes)) counts.set(letter, (counts.get(letter) ?? 0) + 1);
  assert.equal(counts.size, 32);
  assert.ok([...counts.values()].every((count) => count === 8));
});

test('a code typed back by hand is forgiven its dashes, spaces, case and look-alikes', () => {
  assert.equal(showCode('4K7Q2XMD'), '4K7Q-2XMD');
  assert.equal(readCode(' 4k7q-2xmd '), '4K7Q2XMD');
  assert.equal(readCode('oOiIlL'), '001111');
});

test('ids are lower-case words joined by dashes', () => {
  assert.ok(slug('halves-a-fraction'));
  for (const bad of ['Halves', 'a--b', '-a', 'a b', '', 5, 'x'.repeat(61)]) assert.ok(!slug(bad), String(bad));
});
