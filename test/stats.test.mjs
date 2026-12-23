import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fisherExact, holm, median, oneIn, signTest } from '../src/protocol/stats.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} is not ${expected}`);

test('the sign test gives values that can be checked by hand', () => {
  near(signTest(0, 0), 1);
  near(signTest(3, 3), 1);
  near(signTest(5, 0), 2 / 32);
  near(signTest(6, 0), 2 / 64);
  near(signTest(0, 6), 2 / 64);
  near(signTest(8, 1), (2 * (1 + 9)) / 512);
  near(signTest(7, 2), (2 * (1 + 9 + 36)) / 512);
});

test('the sign test never passes the threshold with fewer than six who changed', () => {
  for (let changed = 1; changed < 6; changed += 1) assert.ok(signTest(changed, 0) >= 0.05, `${changed} changed`);
  assert.ok(signTest(6, 0) < 0.05);
});

test('the sign test stays exact for a large table', () => {
  assert.ok(signTest(1000, 1000) > 0.98);
  assert.ok(signTest(1100, 900) < 0.0001);
  assert.ok(signTest(2000, 0) >= 0);
});

test('Fisher\'s exact test matches known tables', () => {
  near(fisherExact(4, 4, 0, 4), 2 / 70);
  near(fisherExact(3, 3, 0, 3), 2 / 20);
  near(fisherExact(2, 4, 2, 4), 1);
  near(fisherExact(0, 0, 0, 0), 1);
});

// The same test worked out a second way, with whole numbers only, so that the two can be
// compared. Slow, and exact.
function fisherByCounting(a, n1, b, n2) {
  const choose = (n, k) => {
    let out = 1n;
    for (let i = 1n; i <= BigInt(k); i += 1n) out = (out * (BigInt(n) - BigInt(k) + i)) / i;
    return out;
  };
  const successes = a + b;
  const ways = (x) => choose(n1, x) * choose(n2, successes - x);
  const seen = ways(a);
  let extreme = 0n;
  for (let x = Math.max(0, successes - n2); x <= Math.min(n1, successes); x += 1) if (ways(x) <= seen) extreme += ways(x);
  return Number((extreme * 10n ** 15n) / choose(n1 + n2, successes)) / 1e15;
}

test('Fisher\'s exact test agrees with a count in whole numbers', () => {
  for (const [a, n1, b, n2] of [[1, 12, 9, 12], [7, 10, 2, 9], [0, 5, 5, 5], [12, 20, 9, 25], [30, 40, 18, 38], [3, 3, 3, 3]]) {
    const exact = fisherByCounting(a, n1, b, n2);
    assert.ok(Math.abs(fisherExact(a, n1, b, n2) - exact) < 1e-9, `${a} of ${n1} against ${b} of ${n2}: ${fisherExact(a, n1, b, n2)} is not ${exact}`);
  }
});

test('Holm\'s correction makes each of several claims work harder', () => {
  const adjusted = holm([0.01, 0.04, 0.03]);
  near(adjusted[0], 0.03);
  near(adjusted[1], 0.06);
  near(adjusted[2], 0.06);
  assert.deepEqual(holm([0.5]), [0.5]);
  assert.deepEqual(holm([]), []);
  assert.ok(holm([0.9, 0.9]).every((value) => value === 1));
});

test('the median and the words for a chance', () => {
  assert.equal(median([]), null);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(oneIn(0.8), 'more often than not');
  assert.equal(oneIn(0.25), 'about 1 time in 4');
  assert.equal(oneIn(0.03125), 'about 1 time in 32');
  assert.equal(oneIn(0.0000001), 'less than 1 time in 1,000');
});
