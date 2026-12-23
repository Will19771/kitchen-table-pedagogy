// The colours: every pair of text and background that the pages use must be easy to read, in
// light and in dark. The numbers are the WCAG 2 contrast ratio: 4.5 is the level AA for text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STYLE } from '../src/worker/style.mjs';

const light = STYLE.slice(STYLE.indexOf(':root {'), STYLE.indexOf('@media (prefers-color-scheme: dark)'));
const dark = STYLE.slice(STYLE.indexOf('@media (prefers-color-scheme: dark)'), STYLE.indexOf('* { box-sizing'));
const colours = (block) => Object.fromEntries([...block.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})\b/g)].map((found) => [found[1], found[2]]));

const LIGHT = colours(light);
const DARK = { ...LIGHT, ...colours(dark) };

const luminance = (hex) => {
  const [red, green, blue] = [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((part) => (part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};
const contrast = (one, other) => {
  const [lighter, darker] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
};

// Text colours, and the backgrounds each of them is drawn on.
const SURFACES = ['paper', 'card', 'blush'];
const TEXT = ['ink', 'soft', 'accent', 'deep', 'good', 'bad', 'unsure'];

test('both sets of colours name the same things', () => {
  for (const name of [...SURFACES, ...TEXT, 'line', 'sky', 'sky-ink', 'button', 'button-ink']) {
    assert.match(LIGHT[name] ?? '', /^#[0-9a-f]{6}$/, `light: --${name}`);
    assert.match(DARK[name] ?? '', /^#[0-9a-f]{6}$/, `dark: --${name}`);
  }
  assert.notDeepEqual(colours(dark), {}, 'there is a dark set');
});

for (const [mode, set] of [['light', LIGHT], ['dark', DARK]]) {
  test(`${mode}: every text colour is easy to read on every background it meets`, () => {
    for (const text of TEXT) {
      for (const surface of SURFACES) {
        const ratio = contrast(set[text], set[surface]);
        assert.ok(ratio >= 4.5, `${mode}: --${text} on --${surface} is ${ratio.toFixed(2)} to 1`);
      }
    }
    assert.ok(contrast(set['button-ink'], set.button) >= 4.5, `${mode}: the words on a button`);
    assert.ok(contrast(set['sky-ink'], set.sky) >= 4.5, `${mode}: the words on a second button`);
    assert.ok(contrast(set.ink, set.paper) >= 7, `${mode}: ordinary text reaches the higher level, 7 to 1`);
  });
}

test('text is dark grey on a light page and never solid black', () => {
  assert.ok(luminance(LIGHT.ink) > luminance('#111111'), 'the light page does not use black text');
  assert.ok(luminance(DARK.ink) < luminance('#ffffff'), 'the dark page does not use pure white text');
  assert.doesNotMatch(STYLE, /color:\s*(#000\b|#000000\b|black\b)/i);
});

test('every colour in the stylesheet comes from the named set', () => {
  const body = STYLE.slice(STYLE.indexOf('* { box-sizing'));
  assert.deepEqual(body.match(/#[0-9a-f]{3,8}\b/gi) ?? [], [], 'a rule uses a colour that is not one of the named ones');
  for (const used of body.matchAll(/var\(--([a-z-]+)\)/g)) {
    assert.ok(LIGHT[used[1]], `--${used[1]} is used and not defined`);
  }
});
