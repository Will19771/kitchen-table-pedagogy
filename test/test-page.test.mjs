// The one script the site runs: the few lines on a finished test page that tell the app
// holding the page that the test was handed in. Each kind of app is played by a stand-in.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';
import { TEST_SCRIPT } from '../src/worker/style.mjs';

const MESSAGE = { source: 'kitchen-table-pedagogy', event: 'test-completed', trial: 'TRIALID000', test: 2 };
const FINISHED = { ktpEvent: 'test-completed', ktpTrial: 'TRIALID000', ktpTest: '2' };
const plain = (value) => JSON.parse(typeof value === 'string' ? value : JSON.stringify(value));

// Runs the script in a made-up page. `build` adds whatever the app offers to the window.
function run(build, dataset = FINISHED) {
  const got = [];
  const window = {};
  window.parent = window; // a page that is not inside a frame is its own parent
  build(window, got);
  vm.runInNewContext(TEST_SCRIPT, { window, document: { body: { dataset } } });
  return got;
}

test('a page inside a frame tells the page that holds it', () => {
  const got = run((window, seen) => {
    window.parent = { postMessage: (message, target) => seen.push([plain(message), target]) };
  });
  assert.deepEqual(got, [[MESSAGE, '*']]);
});

test('a React Native web view is told in JSON text', () => {
  const got = run((window, seen) => {
    window.ReactNativeWebView = { postMessage: (text) => seen.push([typeof text, plain(text)]) };
  });
  assert.deepEqual(got, [['string', MESSAGE]]);
});

test('an iOS web view with a handler called "ktp" is told', () => {
  const got = run((window, seen) => {
    window.webkit = { messageHandlers: { ktp: { postMessage: (message) => seen.push(plain(message)) } } };
  });
  assert.deepEqual(got, [MESSAGE]);
});

test('an Android web view with an interface called "ktp" is told in JSON text', () => {
  const got = run((window, seen) => {
    window.ktp = { postMessage: (text) => seen.push([typeof text, plain(text)]) };
  });
  assert.deepEqual(got, [['string', MESSAGE]]);
});

test('a page opened on its own does nothing and does not fail', () => {
  assert.deepEqual(run(() => {}), []);
  assert.deepEqual(
    run((window) => {
      window.webkit = { messageHandlers: {} }; // an iOS web view whose app registered no handler
    }),
    [],
  );
});

test('a page that is not a finished test says nothing, even inside a frame', () => {
  const got = run(
    (window, seen) => {
      window.parent = { postMessage: (message) => seen.push(message) };
    },
    {},
  );
  assert.deepEqual(got, []);
});

test('the message says which test ended and nothing about the learner', () => {
  const [[message]] = run((window, seen) => {
    window.parent = { postMessage: (sent) => seen.push([plain(sent)]) };
  });
  assert.deepEqual(Object.keys(message).toSorted(), ['event', 'source', 'test', 'trial']);
  assert.doesNotMatch(TEST_SCRIPT, /learner|right|score|cookie|localStorage|fetch|XMLHttpRequest/i);
});
