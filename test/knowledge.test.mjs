// The evidence cards: their format, and that the site, the index and the software agree with
// the files. These tests cannot tell whether a card is true.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { slug } from '../src/protocol/canonical.mjs';
import { CARD_COUNT, CARDS, SOURCE_COUNT, STRANDS, STRENGTHS } from '../src/worker/knowledge.mjs';
import { FOLDER, INDEX, indexText, strandFiles } from '../tools/knowledge-index.mjs';

const CARD_PARTS = ['id', 'title', 'claim', 'plain_english', 'mechanisms', 'origin_discipline', 'applies_to', 'effect_note', 'evidence_strength', 'boundary_conditions', 'criticisms', 'use_in_test_teach_test', 'kitchen_table_experiment', 'cross_pollination', 'sources'];
const OUR_WORDS = ['title', 'claim', 'plain_english', 'origin_discipline', 'effect_note', 'boundary_conditions', 'criticisms', 'use_in_test_teach_test', 'kitchen_table_experiment', 'cross_pollination'];
const SOURCE_NEEDS = ['authors', 'year', 'title', 'venue', 'url', 'kind', 'how_checked'];
const SOURCE_MAY = ['doi', 'quote', 'quote_url'];
const KINDS = ['meta-analysis', 'systematic-review', 'review', 'randomised-trial', 'quasi-experiment', 'observational', 'single-case', 'theory', 'standard', 'report', 'book', 'historical'];
const LONGEST_QUOTE = 300;
const CARD_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const files = strandFiles();
const cards = files.flatMap((file) => file.strand.cards.map((card) => ({ card, file: file.name })));

test('the site reads every file in the folder, and no other', () => {
  assert.deepEqual(STRANDS.map((strand) => `${strand.strand}.json`).toSorted(), files.map((file) => file.name));
  assert.equal(CARD_COUNT, cards.length);
  assert.equal(SOURCE_COUNT, cards.reduce((sum, { card }) => sum + card.sources.length, 0));
  assert.deepEqual(readdirSync(FOLDER).filter((name) => !name.endsWith('.json')).toSorted(), ['INDEX.md', 'README.md']);
});

test('every strand says who made it, under what licence, and how it was checked', () => {
  for (const { name, strand } of files) {
    assert.deepEqual(Object.keys(strand), ['strand', 'title', 'author', 'licence', 'own_work', 'how_made', 'checked_on', 'cards'], name);
    assert.equal(`${strand.strand}.json`, name);
    assert.ok(slug(strand.strand), name);
    assert.equal(strand.author, 'Kitchen Table Pedagogy');
    assert.equal(strand.licence, 'CC-BY-4.0');
    assert.match(strand.own_work, /own writing/);
    assert.match(strand.how_made, /Not yet read in full by a person/, `${name} must say that no person has read it in full`);
    assert.match(strand.checked_on, /^\d{4}-\d\d-\d\d$/);
    assert.ok(strand.cards.length > 0);
  }
});

test('every card has every part, in the same order, with an id that is unique', () => {
  const seen = new Set();
  for (const { card, file } of cards) {
    assert.deepEqual(Object.keys(card), CARD_PARTS, `${file}: ${card.id}`);
    assert.match(card.id, CARD_ID, `${card.id} is not a plain id`);
    assert.ok(card.id.length <= 80, `${card.id} is too long`);
    assert.ok(!seen.has(card.id), `${card.id} appears twice`);
    seen.add(card.id);
    assert.ok(Object.hasOwn(STRENGTHS, card.evidence_strength), `${card.id}: "${card.evidence_strength}" is not one of the five labels`);
    for (const part of OUR_WORDS) assert.ok(typeof card[part] === 'string' && card[part].trim().length > 0, `${card.id} has no ${part}`);
    assert.ok(card.title.length <= 80, `${card.id}: the title is too long for a headline`);
    assert.ok(card.mechanisms.length > 0 && card.mechanisms.every((tag) => slug(tag)), `${card.id}: mechanisms are short tags`);
    assert.ok(card.applies_to.length > 0 && card.applies_to.every((place) => typeof place === 'string' && place.trim().length > 0), card.id);
  }
  assert.equal(seen.size, CARDS.size);
});

test('every source can be found, and says how it was checked', () => {
  for (const { card } of cards) {
    assert.ok(card.sources.length >= 1, `${card.id} has no source`);
    for (const source of card.sources) {
      const at = `${card.id}: ${String(source.title).slice(0, 50)}`;
      for (const part of Object.keys(source)) assert.ok(SOURCE_NEEDS.includes(part) || SOURCE_MAY.includes(part), `${at} has an unknown part "${part}"`);
      for (const part of SOURCE_NEEDS) assert.ok(source[part] !== undefined && source[part] !== '', `${at} has no ${part}`);
      assert.ok(Number.isInteger(source.year) && source.year > 1600 && source.year <= 2026, `${at}: year ${source.year}`);
      assert.ok(KINDS.includes(source.kind), `${at}: kind "${source.kind}"`);
      assert.match(source.url, /^https?:\/\/[^\s]+$/, at);
      if (source.doi !== undefined) assert.match(source.doi, /^10\.\d{4,9}\/\S+$/, at);
      assert.ok(source.how_checked.trim().length >= 20, `${at}: how_checked says too little`);
    }
  }
});

test('a quotation is short and names the page it was read on', () => {
  let quotes = 0;
  for (const { card } of cards) {
    for (const source of card.sources) {
      if (source.quote === undefined) {
        assert.equal(source.quote_url, undefined, `${card.id}: a quote_url with no quote`);
        continue;
      }
      quotes += 1;
      assert.ok(source.quote.trim().length > 0 && source.quote.length <= LONGEST_QUOTE, `${card.id}: a quotation of ${source.quote.length} characters`);
      assert.match(source.quote_url ?? '', /^https?:\/\/[^\s]+$/, `${card.id}: a quotation needs the address it was read at`);
    }
  }
  assert.ok(quotes > cards.length, 'most sources carry a quotation');
});

test('our own words follow the house style and hold no contact details', () => {
  // Words about how a card was made that a reader cannot follow, and the checker speaking as
  // "I" in a note. (A card's own text may quote a learner saying "I", so it is not checked.)
  const workshop = /\bthis run\b|\bfetch tool\b|\bcurl\b|\bWebFetch\b/i;
  const speaksAsI = /\bI (found|read|could|was|did|checked|have|opened)\b/;
  for (const { card } of cards) {
    for (const part of OUR_WORDS) {
      assert.doesNotMatch(card[part], /\u2014|\u2013/, `${card.id}: ${part} uses a long dash`);
      assert.doesNotMatch(card[part], /[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}/i, `${card.id}: ${part} holds an email address`);
      assert.doesNotMatch(card[part], workshop, `${card.id}: ${part} talks about how it was made in words a reader cannot follow`);
    }
    // A source's title and quotation are other people's words and stay as they were written.
    // The note on how it was checked is ours.
    for (const source of card.sources) {
      assert.doesNotMatch(source.how_checked, /\u2014|\u2013/, `${card.id}: a how_checked note uses a long dash`);
      assert.doesNotMatch(source.how_checked, workshop, `${card.id}: a how_checked note uses words a reader cannot follow`);
      assert.doesNotMatch(source.how_checked, speaksAsI, `${card.id}: a how_checked note speaks as "I"`);
    }
  }
});

test('a card that points at another card points at one that is in the folder', () => {
  for (const { card } of cards) {
    for (const [, id] of JSON.stringify(card).matchAll(/the card ([a-z0-9]+(?:-[a-z0-9]+){2,})/g)) {
      assert.ok(CARDS.has(id), `${card.id} points at the card "${id}", which is not in the folder`);
    }
  }
});

test('the index lists every card and is up to date', () => {
  const current = readFileSync(INDEX, 'utf8');
  assert.equal(current, indexText(files), 'run: node tools/knowledge-index.mjs');
  for (const { card } of cards) assert.ok(current.includes(`(\`${card.id}\`)`), card.id);
  for (const [, link] of current.matchAll(/\]\(([^)]+)\)/g)) assert.ok(readdirSync(FOLDER).includes(link), `the index links to ${link}`);
});

test('the labels in the folder\'s README are the labels the site uses', () => {
  const readme = readFileSync(new URL('README.md', FOLDER), 'utf8');
  for (const label of Object.keys(STRENGTHS)) assert.match(readme, new RegExp(`\\| ${label} \\|`), label);
  assert.match(readme, /A person has not yet read every card/);
});
