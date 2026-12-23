// What AI help costs when it is bought through us.
//
// The rule is one line: what the model's maker charges, plus 90 per cent. Money is counted in
// millionths of a US dollar, in whole numbers, so that nothing is lost to rounding.
//
// The list prices below are the makers' published prices per million tokens on the day shown.
// They change. Check them against the makers' own pages before relying on them.

export const MARKUP_PERCENT = 90;
export const PRICES_CHECKED_ON = '2026-12-23';
export const MICROS = 1_000_000;

export const MODELS = [
  { id: 'terra', name: 'Terra', maker: 'OpenAI', list_in: 1, list_out: 5, source: 'https://developers.openai.com/api/docs/pricing' },
  { id: 'sonnet', name: 'Sonnet', maker: 'Anthropic', list_in: 2, list_out: 10, source: 'https://platform.claude.com/docs/en/about-claude/pricing' },
  { id: 'opus', name: 'Opus', maker: 'Anthropic', list_in: 4, list_out: 20, source: 'https://platform.claude.com/docs/en/about-claude/pricing' },
  { id: 'astra', name: 'Astra', maker: 'OpenAI', list_in: 8, list_out: 40, source: 'https://developers.openai.com/api/docs/pricing' },
];

// The two paid plans. They are for work kept private, and both go on sale when the service
// opens. Whole US dollars a month.
export const PLANS = [
  { id: 'personal', name: 'Personal', usd_a_month: 9, each: 'person', purpose: 'For one person who wants to keep courses and rehearsal trials private.' },
  { id: 'organisation', name: 'Organisation or app maker', usd_a_month: 20, each: 'seat', purpose: 'For a team that wants a private space to share, or to hold a trial back until a date.' },
];

// The three kinds of trial. Only an open trial is built: the other two belong to the paid
// plans and need accounts first. A trial held back is still registered in the open, because
// its fingerprint and the day its result is due are public from the first day.
export const TRIAL_KINDS = [
  { id: 'open', name: 'Open', plans: [], built: true, who: 'Anyone. Free.', public: 'The plan as soon as the trial is listed, and the result when it closes.' },
  {
    id: 'held-back',
    name: 'Held back until a date',
    plans: ['organisation'],
    built: false,
    who: 'The organisation plan',
    public: 'From the first day: that the trial exists, its fingerprint and the day its result is due. On that day: the plan and the result, whatever the result shows.',
  },
  { id: 'rehearsal', name: 'Rehearsal', plans: ['personal', 'organisation'], built: false, who: 'Either paid plan', public: 'Nothing. A rehearsal never earns a public result page.' },
];

// A plan's price as it is written everywhere: "$9 a month", "$20 a month for each seat".
export const planPrice = (plan) => `$${plan.usd_a_month} a month${plan.each === 'seat' ? ' for each seat' : ''}`;

export const modelOf = (id) => MODELS.find((model) => model.id === id) ?? null;

// What the maker charges us for one piece of work, in millionths of a dollar. A price of one
// dollar per million tokens is exactly one millionth of a dollar per token.
export function listCost(model, tokensIn, tokensOut) {
  for (const count of [tokensIn, tokensOut]) {
    if (!Number.isSafeInteger(count) || count < 0) throw new RangeError('Token counts must be whole numbers, zero or more.');
  }
  return tokensIn * model.list_in + tokensOut * model.list_out;
}

// What we charge for it. Rounded up to the next millionth, never down.
export const priceOf = (listMicros) => Math.ceil((listMicros * (100 + MARKUP_PERCENT)) / 100);

// Prices per million tokens as they are shown to an educator: the maker's and ours.
export const priceList = () =>
  MODELS.map((model) => ({
    id: model.id,
    name: model.name,
    maker: model.maker,
    source: model.source,
    list: { in: model.list_in, out: model.list_out },
    ours: { in: priceOf(model.list_in * MICROS) / MICROS, out: priceOf(model.list_out * MICROS) / MICROS },
  }));

// A prepaid balance. Work is refused before it starts if the balance cannot cover the most it
// could cost, and the real cost is taken afterwards. The balance never goes below zero.
export function canStart(balanceMicros, model, maxTokensIn, maxTokensOut) {
  return balanceMicros >= priceOf(listCost(model, maxTokensIn, maxTokensOut));
}

export function settle(balanceMicros, model, tokensIn, tokensOut) {
  const list = listCost(model, tokensIn, tokensOut);
  const price = priceOf(list);
  if (price > balanceMicros) throw new RangeError('The balance does not cover this work.');
  return { list, price, balance: balanceMicros - price };
}

export const dollars = (micros) => '$' + (micros / MICROS).toFixed(micros % 10_000 === 0 ? 2 : 4);
