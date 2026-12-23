// The demonstration in examples/demo.mjs: that it runs from start to finish and tells the
// same story every time.

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const DEMO = fileURLToPath(new URL('../examples/demo.mjs', import.meta.url));

// The trial id, the code numbers and the fingerprints are made at random on every run.
const story = (output) =>
  output
    .split('\n')
    .filter((line) => !/^Trial |Fingerprint|form [AB] first|One row, in full/.test(line))
    .join('\n');

test('the demonstration runs, and its made-up lesson comes out the same each time', async () => {
  const [first, second] = await Promise.all([run(process.execPath, [DEMO]), run(process.execPath, [DEMO])]);
  assert.equal(first.stderr, '');
  assert.equal(story(first.stdout), story(second.stdout));

  const text = first.stdout;
  for (const heading of ['1. Register the plan', '2. Approval', '3. Twelve code numbers', '4. Test 1', '5. Close', "6. The educator's private report", '7. A week later', '8. What the database holds']) {
    assert.ok(text.includes(heading), `the demonstration has no part called "${heading}"`);
  }
  // The story is rigged to give a mixed result: doubling improves and halving cannot be told.
  assert.match(text, /The claim held in part/);
  assert.match(text, /Doubles a fraction correctly: Improved/);
  assert.match(text, /Halves a fraction correctly: Cannot tell/);
  assert.match(text, /Finished both tests: 11 of 12\./);
  assert.match(text, /Took the later test: 9 of 12\./);
  assert.match(text, /No name, no answer and no time of day is stored anywhere\./);
  assert.doesNotMatch(text, /undefined|NaN|\[object Object\]/);
});
