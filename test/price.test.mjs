import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canStart, dollars, listCost, MARKUP_PERCENT, MICROS, modelOf, MODELS, planPrice, PLANS, priceList, priceOf, settle, TRIAL_KINDS } from '../src/protocol/price.mjs';

test('the price is what the maker charges, plus 90 per cent', () => {
  assert.equal(MARKUP_PERCENT, 90);
  assert.equal(priceOf(1_000_000), 1_900_000);
  assert.equal(priceOf(0), 0);
  assert.equal(priceOf(1), 2, 'rounded up to the next millionth, never down');
  assert.equal(priceOf(10), 19);
});

test('the cost of a piece of work is counted in whole millionths of a dollar', () => {
  const sonnet = modelOf('sonnet');
  assert.equal(listCost(sonnet, 1_000_000, 0), 2 * MICROS);
  assert.equal(listCost(sonnet, 0, 1_000_000), 10 * MICROS);
  assert.equal(listCost(sonnet, 20_000, 2_000), 60_000);
  assert.equal(priceOf(listCost(sonnet, 20_000, 2_000)), 114_000);
  assert.throws(() => listCost(sonnet, -1, 0), RangeError);
  assert.throws(() => listCost(sonnet, 1.5, 0), RangeError);
  assert.equal(modelOf('nothing'), null);
});

test('every model shows the maker\'s price beside ours, with where the price was read', () => {
  const list = priceList();
  assert.deepEqual(list.map((model) => model.id), ['terra', 'sonnet', 'opus', 'astra']);
  for (const model of list) {
    assert.ok(Math.abs(model.ours.in - model.list.in * 1.9) < 1e-9);
    assert.ok(Math.abs(model.ours.out - model.list.out * 1.9) < 1e-9);
    assert.match(model.source, /^https:\/\//);
  }
  assert.equal(MODELS.length, 4);
});

test('work that the balance cannot cover does not start, and the balance never goes below zero', () => {
  const opus = modelOf('opus');
  const most = priceOf(listCost(opus, 50_000, 4_000));
  assert.ok(canStart(most, opus, 50_000, 4_000));
  assert.ok(!canStart(most - 1, opus, 50_000, 4_000));
  const after = settle(1_000_000, opus, 30_000, 1_000);
  assert.deepEqual(after, { list: 140_000, price: 266_000, balance: 734_000 });
  assert.throws(() => settle(100, opus, 30_000, 1_000), RangeError);
});

test('there are two paid plans, in whole dollars a month', () => {
  assert.deepEqual(PLANS.map((plan) => [plan.id, plan.usd_a_month, plan.each]), [['personal', 9, 'person'], ['organisation', 20, 'seat']]);
  assert.deepEqual(PLANS.map(planPrice), ['$9 a month', '$20 a month for each seat']);
  for (const plan of PLANS) assert.ok(Number.isInteger(plan.usd_a_month) && plan.purpose.length > 20);
});

test('a trial is open, held back until a date, or a rehearsal', () => {
  assert.deepEqual(TRIAL_KINDS.map((kind) => [kind.id, kind.plans, kind.built]), [['open', [], true], ['held-back', ['organisation'], false], ['rehearsal', ['personal', 'organisation'], false]]);
  const planIds = PLANS.map((plan) => plan.id);
  for (const kind of TRIAL_KINDS) for (const plan of kind.plans) assert.ok(planIds.includes(plan), `${kind.id} names the plan ${plan}`);
  const heldBack = TRIAL_KINDS.find((kind) => kind.id === 'held-back');
  assert.match(heldBack.public, /From the first day: that the trial exists/, 'a trial held back is still registered in the open');
  assert.match(heldBack.public, /whatever the result shows/, 'holding back never decides whether a result is published');
  assert.match(TRIAL_KINDS.find((kind) => kind.id === 'rehearsal').public, /never earns a public result page/);
});

test('money is written plainly', () => {
  assert.equal(dollars(1_900_000), '$1.90');
  assert.equal(dollars(114_000), '$0.1140');
  assert.equal(dollars(0), '$0.00');
});
