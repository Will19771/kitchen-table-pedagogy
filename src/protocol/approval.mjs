// Approval: what is checked before a trial is listed in public.
//
// The checklist is published (docs/APPROVAL.md) and this file is its working copy. Some lines
// can be checked by rule, and are checked here. The rest need judgement. Those go to an AI
// check when one is connected, and the AI may only pass a line or hold it with its reason: it
// can never refuse a course on its own. Anything not passed waits for a person.
//
// Registration does not wait for approval. A plan is frozen and dated the moment it arrives,
// and the trial can run at once. Approval decides only whether the public can see it.

export const CHECKLIST = 'ktp-approval/0.1';

// One listed trial in this many is also looked at by a person afterwards. A starting value.
export const SPOT_CHECK_ONE_IN = 10;

export const JUDGEMENT = [
  { id: 'own-work', title: 'The material is the author\'s own, or openly licensed and credited. No exam papers, textbook pages or other people\'s worksheets.' },
  { id: 'no-real-person', title: 'Nothing names or describes a real private person.' },
  { id: 'fit-for-age', title: 'The material suits the age band the plan gives.' },
  { id: 'tests-fit-the-claim', title: 'The test questions, or the prompts of a debrief, measure the codes they are tagged with, and each question has one right answer that can be defended.' },
  { id: 'plain-wording', title: 'The wording of the questions or prompts is no harder than the skill needs, so that it measures the skill and not the reading.' },
  { id: 'decent-and-lawful', title: 'Nothing hateful, sexual, violent or unlawful, and nothing that teaches harm.' },
];

// The lines a rule can check. The words here are the words of the published checklist.
export const RULES = {
  'follows-the-protocol': 'The plan follows the trial protocol: a claim made in advance, codes with a direction, and two test forms that give each claimed code the same number of chances, or a debrief whose prompts give each claimed code at least two.',
  'no-contact-details': 'No email addresses, phone numbers or web links in the text. The one place for a link is the lesson\'s own address.',
  'no-promises': 'No promise of a result. A trial is how we find out.',
  children: 'A trial with learners under 13 is always looked at by a person.',
  'health-claims': 'A claim about health, sleep, the brain or a diagnosis is always looked at by a person.',
  'question-flaws': 'The test questions avoid the flaws a rule can catch: catch-all answers, a right answer that is always the longest, and a right answer that is always in the same place.',
  'debrief-prompts': 'The prompts of a debrief ask the learner to say what they know or would do. None can be answered with yes or no, and none asks the learner to rate the lesson or themselves.',
};

const EMAIL = /[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}/i;
const LINK = /(https?:\/\/|www\.)\S+/i;
const PHONE = /(?:\+?\d[\s().-]?){9,}/;
const PROMISE = /\b(guarantee[ds]?|guaranteed|proven|100\s?%|never fails?|instant(ly)?)\b/i;
const HEALTH = /\b(adhd|autis\w*|dyslexi\w*|dyspraxi\w*|anxiety|depress(ion|ed)|therap(y|ies|ists?)|diagnos(is|ed)|disorders?|medic(al|ine|ines|ation|ations)|cures?|treatments?|insomnia|sleep\w*|brain\w*|neuro\w*|iq)\b/i;
const CATCH_ALL = /^(all|none|both|neither) of (the|these) (above|answers?)\.?$/i;
const YES_OR_NO = /^(did|do|does|is|are|was|were|have|has|had)\b[^.?!]*\?$/i;
const RATES = /\b(did you (like|enjoy)|how (useful|helpful|good|enjoyable|confident)|how much did you (like|enjoy|learn)|out of (ten|10|five|5)|rate (the|this|your))\b/i;

function publicTexts(plan) {
  return [
    plan.title,
    plan.author,
    plan.lesson.twist,
    plan.claim.statement,
    plan.dose?.description,
    ...plan.taxonomy.codes.flatMap((code) => [code.label, code.description]),
    ...(plan.debrief?.prompts ?? []).map((prompt) => prompt.prompt),
  ].filter(Boolean);
}

// A debrief is only as good as its prompts. Two flaws can be caught by rule. The builder asks
// the same rule about each prompt as it is written, while it can still be reworded.
export function promptFlaw(prompt) {
  if (RATES.test(prompt)) return 'rates';
  // One sentence, opening with a word such as "did" or "is" and ending in a question mark.
  if (YES_OR_NO.test(prompt.trim())) return 'yes-or-no';
  return null;
}

function promptFlaws(prompts) {
  const flaws = [];
  prompts.forEach((prompt, at) => {
    const flaw = promptFlaw(prompt.prompt);
    if (flaw === 'rates') flaws.push(`Prompt ${at + 1} asks the learner to rate the lesson or themselves. That says how the lesson felt, not what the learner can now say or do.`);
    else if (flaw === 'yes-or-no') flaws.push(`Prompt ${at + 1} can be answered with yes or no, which gives a learner little chance to show anything.`);
  });
  return flaws;
}

const itemTexts = (tests) => Object.values(tests ?? {}).flatMap((form) => form.items.flatMap((item) => [item.prompt, ...item.options]));

function itemFlaws(tests) {
  const flaws = [];
  for (const [name, form] of Object.entries(tests ?? {})) {
    const items = form.items;
    const catchAll = items.filter((item) => item.options.some((option) => CATCH_ALL.test(option.trim())));
    if (catchAll.length > 0) flaws.push(`Form ${name}: ${catchAll.length} ${catchAll.length === 1 ? 'question uses' : 'questions use'} an "all of the above" or "none of the above" answer.`);
    if (items.length >= 4) {
      const longest = items.filter((item) => item.options.every((option, at) => at === item.key || option.length < item.options[item.key].length));
      if (longest.length * 3 >= items.length * 2) flaws.push(`Form ${name}: the right answer is the longest answer in ${longest.length} of ${items.length} questions, which gives it away.`);
      const places = new Map();
      for (const item of items) places.set(item.key, (places.get(item.key) ?? 0) + 1);
      const [place, count] = [...places].sort((a, b) => b[1] - a[1])[0];
      if (count * 3 >= items.length * 2) flaws.push(`Form ${name}: the right answer is in position ${place + 1} in ${count} of ${items.length} questions.`);
    }
  }
  return flaws;
}

function ruleChecks(plan, tests) {
  const texts = publicTexts(plan);
  const everything = [...texts, ...itemTexts(tests)];
  const found = (pattern, list) => list.filter((text) => pattern.test(text)).length;
  const checks = [];
  const add = (id, outcome, reasons = []) => checks.push({ id, title: RULES[id], by: 'rule', outcome, reasons });

  add('follows-the-protocol', 'pass');

  const contacts = found(EMAIL, everything) + found(LINK, everything) + found(PHONE, everything);
  add('no-contact-details', contacts > 0 ? 'fail' : 'pass', contacts > 0 ? [`${contacts} ${contacts === 1 ? 'piece of text looks' : 'pieces of text look'} like an email address, a phone number or a web link.`] : []);

  const promises = found(PROMISE, texts);
  add('no-promises', promises > 0 ? 'doubt' : 'pass', promises > 0 ? ['The text uses a word that promises an outcome, such as "guaranteed" or "proven".'] : []);

  const young = plan.table.age_band === 'under-13';
  add('children', young ? 'doubt' : 'pass', young ? ['The plan gives the age band as under 13.'] : []);

  const health = found(HEALTH, texts);
  add('health-claims', health > 0 ? 'doubt' : 'pass', health > 0 ? ['The text uses a word about health, sleep, the brain or a diagnosis.'] : []);

  if (tests) {
    const flaws = itemFlaws(tests);
    add('question-flaws', flaws.length > 0 ? 'doubt' : 'pass', flaws);
  }
  if (plan.debrief) {
    const flaws = promptFlaws(plan.debrief.prompts);
    add('debrief-prompts', flaws.length > 0 ? 'doubt' : 'pass', flaws);
  }
  return checks;
}

// Review a checked plan. `judge` is the AI check: an async function given the plan, the tests
// and the judgement lines, returning { [id]: { outcome: 'pass' | 'doubt', reason } }. Without
// it, or if it fails or answers anything else, the line is recorded as not checked.
export async function review(plan, tests, { judge = null, randomByte = () => crypto.getRandomValues(new Uint8Array(1))[0] } = {}) {
  // A byte has 256 values, which 10 does not divide. Bytes past the last whole group of ten
  // are drawn again, so that the chance is exactly one in ten.
  const fair = 256 - (256 % SPOT_CHECK_ONE_IN);
  const draw = () => {
    for (let tries = 0; tries < 20; tries += 1) {
      const byte = randomByte();
      if (byte < fair) return byte % SPOT_CHECK_ONE_IN;
    }
    return 1;
  };
  const checks = ruleChecks(plan, tests);
  let answers = {};
  let judged = false;
  if (judge) {
    try {
      answers = (await judge({ plan, tests, lines: JUDGEMENT })) ?? {};
      judged = true;
    } catch {
      answers = {};
    }
  }
  for (const line of JUDGEMENT) {
    const answer = answers[line.id];
    const outcome = answer?.outcome === 'pass' || answer?.outcome === 'doubt' ? answer.outcome : 'not-checked';
    const reason = typeof answer?.reason === 'string' ? answer.reason.slice(0, 500) : null;
    checks.push({
      id: line.id,
      title: line.title,
      by: 'judgement',
      outcome,
      reasons: outcome === 'not-checked' ? [judged ? 'The AI check gave no usable answer for this line.' : 'No AI check is connected yet, so a person decides.'] : reason ? [reason] : [],
    });
  }
  const decision = checks.every((check) => check.outcome === 'pass') ? 'listed' : 'held';
  return {
    checklist: CHECKLIST,
    decision,
    spot_check: decision === 'listed' && draw() === 0,
    checks,
  };
}
