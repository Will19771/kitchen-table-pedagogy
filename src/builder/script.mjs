// The builder's script: the questions an educator is asked, one at a time, and what each
// answer does to the draft of a plan.
//
// There is no AI here, no network and nothing stored. A turn takes the draft and what was
// said, and gives back the new draft, what to say in reply and what to ask next. The step is
// worked out from the draft, so the draft is the whole state.
//
// Everything that comes in is untrusted. A draft is tidied before it is used, and no answer
// can make a turn throw.

import { promptFlaw } from '../protocol/approval.mjs';
import { isCode, slug } from '../protocol/canonical.mjs';
import { AGE_BANDS, checkPlan, COPYING_LICENCES, DEVICES, isRerun, MAX_CODES_PER_PROMPT, MAX_PRIMARY, MAX_PROMPTS, PROTOCOL, SETTINGS, TRIAL_ID_LENGTH } from '../protocol/plan.mjs';
import { FEWEST_WHO_CAN_TELL } from '../protocol/report.mjs';
import { MIN_GROUP } from '../protocol/result.mjs';

export const MAX_SKILLS = 8;
export const MAX_MISTAKES = 8;
export const MAX_QUESTIONS_A_FORM = 40;
export const MAX_TEACHING_STEPS = 12;
// A code with a claim on it needs this many chances on each test. The plan checker says so.
export const FEWEST_QUESTIONS = 2;
// In a debrief, a code with a claim on it needs this many prompts that could show it.
export const FEWEST_PROMPTS = 2;
// The licences the builder offers. Each lets another person copy and change the lesson, with credit.
export const LICENCES = COPYING_LICENCES;
// The most one answer may hold, and the most one line of it. Longer text is cut before it is read.
const MAX_SAY = 20_000;
const MAX_LINE = 700;

const FORM_NAMES = ['A', 'B'];
const LANGUAGE_TAG = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?$/;

export const AGE_WORDS = { 'under-13': 'Children under 13', '13-17': 'Teenagers, 13 to 17', adult: 'Adults', mixed: 'A mix of ages' };
export const SETTING_WORDS = { home: 'At home', school: 'At a school', university: 'At a university or college', work: 'At work', community: 'In a community group', online: 'Online' };
export const DEVICE_WORDS = { phone: 'A phone', computer: 'A computer', mixed: 'A mix of both' };
// How a lesson is checked: two tests on a screen or, for a skill no screen can test, a debrief.
export const WAY_WORDS = { tests: 'Yes, with questions on a screen', debrief: 'No, it is done by hand or aloud' };
const VERSION_WORDS = { new: 'A new lesson', changed: 'A changed version of an earlier lesson' };
// For a lesson started from one that has been tried, the two ways to go on.
const FROM_VERSION_WORDS = { same: 'Run it as it was', changed: 'Change one thing' };
const LICENCE_WORDS = { 'CC-BY-4.0': 'Yes, with credit to me (CC BY 4.0)', undecided: 'Not decided yet' };

// The parts of the page that shows the plan. Each step fills in one of them. A plan has two
// tests or, where a debrief stands in for them, a list of prompts.
export const PARTS = ['lesson', 'aims', 'first-test', 'second-test', 'prompts', 'teaching', 'check'];
const PART_OF = {
  topic: 'lesson', way: 'lesson', age: 'lesson', setting: 'lesson', size: 'lesson', device: 'lesson', language: 'lesson', version: 'lesson', parent: 'lesson', twist: 'lesson', licence: 'lesson', author: 'lesson',
  skills: 'aims', mistakes: 'aims', claim: 'aims', statement: 'aims', balance: 'aims',
  'first-test': 'first-test', 'second-test': 'second-test', prompts: 'prompts', teaching: 'teaching', retest: 'teaching', done: 'check',
};
// With tests, the steps from "first-test" to "balance" are asked. With a debrief, "prompts" is.
const ORDER = ['topic', 'way', 'age', 'setting', 'size', 'device', 'language', 'skills', 'mistakes', 'claim', 'statement', 'version', 'parent', 'twist', 'first-test', 'second-test', 'balance', 'prompts', 'teaching', 'retest', 'licence', 'author', 'done'];

// The evidence cards behind each question, by step. The page links to them beside the
// question, and the tests check that every one exists.
const WHY = {
  size: ['small-runs-that-find-effects-overstate-them', 'report-a-range-in-plain-counts-and-allow-cannot-tell'],
  skills: ['test-teach-test-lesson-shape'],
  mistakes: ['diagnostic-questions-wrong-answers-carry-information', 'count-errors-per-opportunity-and-check-coder-agreement'],
  claim: ['preregister-before-seeing-results', 'register-every-run-before-it-starts'],
  version: ['replication-rare-recipe-plus-one-twist'],
  twist: ['replication-rare-recipe-plus-one-twist'],
  'first-test': ['diagnostic-questions-wrong-answers-carry-information'],
  'second-test': ['counterbalance-test-forms-across-learners', 'pretest-sensitisation-and-retest-gains'],
  teaching: ['test-teach-test-lesson-shape'],
  retest: ['delayed-retest-shows-real-learning', 'practice-scores-mislead-test-after-a-delay'],
};
// A debrief has no wrong answers to choose between, so these two questions rest on other cards.
const WHY_TOLD = {
  mistakes: ['count-errors-per-opportunity-and-check-coder-agreement'],
  prompts: ['count-errors-per-opportunity-and-check-coder-agreement', 'pretest-sensitisation-and-retest-gains'],
};
export const CITED = [...new Set([...Object.values(WHY), ...Object.values(WHY_TOLD)].flat())];

const told = (draft) => draft.way === 'debrief';
const whyFor = (name, draft) => (told(draft) && WHY_TOLD[name]) || WHY[name];
// What a learner does before the teaching and again after it.
const roundsOf = (draft) => (told(draft) ? 'debriefs' : 'tests');

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const tidy = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const text = (value, min, max) => {
  if (typeof value !== 'string') return null;
  const made = tidy(value);
  return made.length >= min && made.length <= max ? made : null;
};
const count = (number, word) => `${number} ${word}${number === 1 ? '' : 's'}`;
const yes = (...reply) => ({ ok: true, reply: reply.filter(Boolean) });
const no = (...reply) => ({ ok: false, reply });

function hashNumber(value) {
  let hash = 0x811c9dc5;
  for (const letter of value) {
    hash ^= letter.codePointAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

// An id made from a label: "Doubles a fraction correctly" gives "doubles-a-fraction-correctly".
// A label with no Latin letters or digits gets an id made from its hash, so any language works.
function slugOf(value, fallback) {
  const made = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/, '');
  return made || `${fallback}-${hashNumber(value).toString(36)}`;
}

function uniqueId(base, taken) {
  let id = base;
  for (let n = 2; taken.has(id); n += 1) id = `${base.slice(0, 44)}-${n}`;
  taken.add(id);
  return id;
}

const BULLET = /^\s*(?:[-*\u2022\u00b7]|\d{1,2}[.)]|[a-z][.)])\s+/i;
const linesOf = (say) =>
  String(say ?? '')
    .split(/\r?\n|;/)
    .map((line) => tidy(line.slice(0, MAX_LINE).replace(BULLET, '')))
    .filter((line) => line !== '');

export const emptyDraft = () => ({
  from: null, // the tried lesson this one was started from, filled in by the service: see seedFrom
  title: null,
  way: null, // "tests", or "debrief" for a skill that cannot be tested on a screen
  age_band: null,
  setting: null,
  size: null,
  device: null,
  language: null,
  skills: null, // [{ id, label }]: what a learner should be able to do
  mistakes: null, // [{ id, label }]: an empty list means "none given"
  claimed: null, // the ids the lesson is expected to change
  statement: null,
  statement_auto: false, // true while the sentence is the one the script wrote
  kind: null, // "new" or "changed"; for a lesson started from another, "same" or "changed"
  parent: null,
  twist: null,
  forms: { A: [], B: [] }, // each question: { prompt, options, key, skill, wrong }
  enough: [], // skills whose first-test questions the author has called enough
  prompts: [], // for a debrief, each prompt: { prompt, codes }
  prompts_done: false, // true once the author has called the prompts enough
  teaching: null, // [{ text, move, minutes }]: an empty list means "not said"; a step kept from another lesson has its codes too
  retest: null, // days, or 0 for no later test
  licence: null, // a licence, or "" for not decided
  author: null, // a name, or "" for left out
});

function codeList(input, max, taken, fallback) {
  if (!Array.isArray(input)) return null;
  const out = [];
  const seen = new Set();
  for (const entry of input.slice(0, 60)) {
    if (out.length >= max) break;
    const label = text(isObject(entry) ? entry.label : entry, 3, 120);
    if (!label || seen.has(label.toLowerCase())) continue;
    seen.add(label.toLowerCase());
    out.push({ id: uniqueId(slugOf(label, fallback), taken), label });
  }
  return out;
}

function tidyQuestion(entry, skills, mistakes) {
  if (!isObject(entry)) return null;
  const prompt = text(entry.prompt, 3, 600);
  if (!prompt || !skills.has(entry.skill)) return null;
  if (!Array.isArray(entry.options) || entry.options.length < 2 || entry.options.length > 6) return null;
  const options = entry.options.map((option) => text(option, 1, 300));
  if (options.includes(null) || new Set(options.map((option) => option.toLowerCase())).size !== options.length) return null;
  if (!Number.isInteger(entry.key) || entry.key < 0 || entry.key >= options.length) return null;
  const given = Array.isArray(entry.wrong) ? entry.wrong : [];
  const wrong = options.map((_, at) => (at !== entry.key && typeof given[at] === 'string' && mistakes.has(given[at]) ? given[at] : null));
  if (new Set(wrong.filter(Boolean)).size > 3) return null;
  return { prompt, options, key: entry.key, skill: entry.skill, wrong };
}

function tidyStep(entry) {
  if (!isObject(entry)) return null;
  const said = text(entry.text, 3, 120);
  if (!said) return null;
  const minutes = Number.isInteger(entry.minutes) && entry.minutes >= 1 && entry.minutes <= 600 ? entry.minutes : null;
  return { text: said, move: slugOf(said, 'step'), minutes };
}

// A prompt names things from the author's lists. They are kept in the order of those lists.
function tidyPrompt(entry, order) {
  if (!isObject(entry)) return null;
  const prompt = text(entry.prompt, 3, 300);
  if (!prompt || !Array.isArray(entry.codes)) return null;
  const codes = order.filter((id) => entry.codes.includes(id)).slice(0, MAX_CODES_PER_PROMPT);
  return codes.length > 0 ? { prompt, codes } : null;
}

// --- Starting from a lesson that has been tried ---------------------------------------------
//
// A listed lesson whose author has said it may be copied can be started from. What a learner
// should be able to do, the mistakes, the claim and, for a debrief, the prompts are carried
// over as they are, so that the new result can be set beside the earlier one. Test questions
// are sealed and are never carried over.

const copyCode = (code) => ({ id: code.id, label: code.label, ...(code.description ? { description: code.description } : {}) });
const copyStep = (step) => ({ text: step.text, move: step.move, minutes: step.minutes, codes: [...step.codes] });
const copyPrompt = (prompt) => ({ id: prompt.id, prompt: prompt.prompt, codes: [...prompt.codes] });
// Text that is already as the plan check leaves it: trimmed, single-spaced and of a fitting length.
const isTidy = (value, min, max) => typeof value === 'string' && text(value, min, max) === value;
// A teaching step as one line, the way it is typed: "worked example, 15".
const lineOf = (step) => (step.minutes ? `${step.text}, ${step.minutes}` : step.text);

// Read from the plan of a listed trial what the builder carries over. `source` is { trial,
// plan }. Gives { seed } or, when the builder cannot make a plan from that lesson, { problem }:
// "rerun", "licence", "marking" or "shape". The plan passed the registration check when it was
// registered. It is still read with care, because a turn must never throw.
function readSource(source) {
  const shape = { problem: 'shape' };
  if (!isObject(source) || !isCode(source.trial, TRIAL_ID_LENGTH) || !isObject(source.plan)) return shape;
  const { lesson, taxonomy, claim, table, design, marking, debrief, teaching } = source.plan;
  if (![lesson, taxonomy, claim, table, design, marking].every(isObject)) return shape;
  if (isRerun(source.plan)) return { problem: 'rerun' };
  if (!COPYING_LICENCES.includes(lesson.licence)) return { problem: 'licence' };
  if (marking.method !== 'self' && marking.method !== 'debrief') return { problem: 'marking' };

  const title = text(source.plan.title, 3, 140);
  const statement = text(claim.statement, 10, 400);
  const codes = Array.isArray(taxonomy.codes) ? taxonomy.codes : [];
  const sound = codes.every(
    (code) => isObject(code) && slug(code.id) && isTidy(code.label, 3, 120) && (code.kind === 'success' || code.kind === 'error') && (code.description === undefined || isTidy(code.description, 1, 400)),
  );
  if (!title || !statement || !sound) return shape;
  const ids = new Set(codes.map((code) => code.id));
  const skills = codes.filter((code) => code.kind === 'success');
  const mistakes = codes.filter((code) => code.kind === 'error');
  const claimed = Array.isArray(claim.primary_codes) ? claim.primary_codes : [];
  if (ids.size !== codes.length || skills.length < 1 || skills.length > MAX_SKILLS || mistakes.length > MAX_MISTAKES) return shape;
  if (claimed.length < 1 || claimed.length > MAX_PRIMARY || new Set(claimed).size !== claimed.length || !claimed.every((id) => ids.has(id))) return shape;
  const isVersion = (value) => typeof value === 'string' && value.trim() !== '' && value.length <= 40;
  if (!slug(lesson.id) || !slug(taxonomy.id) || !isVersion(lesson.version) || !isVersion(taxonomy.version) || !isVersion(nextVersion(lesson.version))) return shape;

  const way = marking.method === 'debrief' ? 'debrief' : 'tests';
  let prompts = [];
  if (way === 'debrief') {
    const given = isObject(debrief) && Array.isArray(debrief.prompts) ? debrief.prompts : [];
    const fine = given.every(
      (prompt) =>
        isObject(prompt) &&
        slug(prompt.id) &&
        isTidy(prompt.prompt, 3, 300) &&
        Array.isArray(prompt.codes) &&
        prompt.codes.length >= 1 &&
        prompt.codes.length <= MAX_CODES_PER_PROMPT &&
        new Set(prompt.codes).size === prompt.codes.length &&
        prompt.codes.every((id) => ids.has(id)),
    );
    if (given.length < 1 || given.length > MAX_PROMPTS || !fine || new Set(given.map((prompt) => prompt.id)).size !== given.length) return shape;
    prompts = given.map(copyPrompt);
    if (claimed.some((id) => prompts.filter((prompt) => prompt.codes.includes(id)).length < FEWEST_PROMPTS)) return shape;
  }

  // A plan records each teaching step as a named move. The builder shows a move as words, and
  // a step is kept only if those words lead back to the same move when they are typed again.
  const steps = [];
  const taught = teaching === undefined ? [] : teaching;
  if (!Array.isArray(taught) || taught.length > MAX_TEACHING_STEPS) return shape;
  for (const step of taught) {
    if (!isObject(step) || !slug(step.move) || !Array.isArray(step.codes) || step.codes.length < 1 || step.codes.length > 10 || !step.codes.every((id) => ids.has(id))) return shape;
    const made = { text: step.move.replaceAll('-', ' '), move: step.move, minutes: step.minutes ?? null, codes: step.codes };
    const back = readStep(lineOf(made));
    if (!back || back.move !== made.move || back.minutes !== made.minutes) return shape;
    steps.push(copyStep(made));
  }
  const gap = design.retest_after_days;
  if (gap !== undefined && !(Number.isInteger(gap) && gap >= 1 && gap <= 365)) return shape;

  return {
    seed: {
      trial: source.trial,
      title,
      author: text(source.plan.author, 1, 80),
      way,
      language: typeof table.language_of_teaching === 'string' && table.language_of_teaching.length <= 12 && LANGUAGE_TAG.test(table.language_of_teaching) ? table.language_of_teaching : null,
      lesson: { id: lesson.id, version: lesson.version },
      taxonomy: { id: taxonomy.id, version: taxonomy.version },
      skills: skills.map(copyCode),
      mistakes: mistakes.map(copyCode),
      claimed: codes.filter((code) => claimed.includes(code.id)).map((code) => code.id),
      statement,
      prompts,
      teaching: steps,
      retest: gap ?? 0,
    },
  };
}

// What the builder carries over from a listed lesson, or null if it cannot start from it.
export const seedFrom = (source) => readSource(source).seed ?? null;
// Why the builder cannot start from a listed lesson, or null if it can.
export const seedProblem = (source) => readSource(source).problem ?? null;

// The steps a lesson started from another cannot open again. They were carried over, and stay
// as they were so that the two results can be set side by side.
const CARRIED = ['way', 'skills', 'mistakes', 'claim', 'statement', 'parent', 'prompts'];
export const isCarried = (draft, name) => draft.from !== null && (CARRIED.includes(name) || (name === 'teaching' && draft.kind === 'same'));

// The answers that belong to the author's own table. They are kept when the lesson a draft
// was started from can no longer be read.
const OWN = ['title', 'way', 'age_band', 'setting', 'size', 'device', 'language', 'retest', 'licence', 'author'];

// Make a sound draft out of anything at all. Whatever does not fit is dropped: a claim on a
// code that is gone, a question for a skill that is gone, a number out of range.
//
// `seed` is what was read from the lesson the draft says it was started from, or null. What
// was carried over is filled in from the seed every time and never taken from the draft, so a
// browser cannot change it. If the draft names a lesson and there is no seed for it, the parts
// that were carried over are dropped and the draft goes on as an ordinary one.
export function tidyDraft(input, seed = null) {
  const sent = isObject(input) ? input : {};
  const start = seed !== null && isObject(sent.from) && sent.from.trial === seed.trial ? seed : null;
  const lost = start === null && isObject(sent.from);
  const from = lost ? Object.fromEntries(OWN.filter((name) => Object.hasOwn(sent, name)).map((name) => [name, sent[name]])) : sent;
  const draft = emptyDraft();
  if (start) {
    draft.from = {
      trial: start.trial,
      title: start.title,
      author: start.author,
      way: start.way,
      language: start.language,
      lesson: { ...start.lesson },
      taxonomy: { ...start.taxonomy },
      retest: start.retest,
      teaching: start.teaching.map(copyStep),
    };
  }
  draft.title = text(from.title, 3, 140) ?? (start ? start.title : null);
  draft.way = start ? start.way : from.way === 'tests' || from.way === 'debrief' ? from.way : null;
  draft.age_band = AGE_BANDS.includes(from.age_band) ? from.age_band : null;
  draft.setting = SETTINGS.includes(from.setting) ? from.setting : null;
  draft.size = Number.isInteger(from.size) && from.size >= 1 && from.size <= 2000 ? from.size : null;
  draft.device = DEVICES.includes(from.device) ? from.device : null;
  draft.language = typeof from.language === 'string' && from.language.length <= 12 && LANGUAGE_TAG.test(from.language) ? from.language : null;

  if (start) {
    draft.skills = start.skills.map(copyCode);
    draft.mistakes = start.mistakes.map(copyCode);
    draft.claimed = [...start.claimed];
    draft.statement = start.statement;
    draft.kind = from.kind === 'same' || from.kind === 'changed' ? from.kind : null;
    draft.parent = draft.kind === 'changed' ? start.lesson.version : null;
  } else {
    const taken = new Set();
    const skills = codeList(from.skills, MAX_SKILLS, taken, 'skill');
    draft.skills = skills && skills.length > 0 ? skills : null;
    draft.mistakes = codeList(from.mistakes, MAX_MISTAKES, taken, 'mistake');
    const claimed = Array.isArray(from.claimed) ? codesOf(draft).filter((code) => from.claimed.includes(code.id)).map((code) => code.id) : [];
    draft.claimed = claimed.length > 0 ? claimed.slice(0, MAX_PRIMARY) : null;
    draft.statement_auto = from.statement_auto === true;
    draft.statement = draft.statement_auto ? suggestedStatement(draft) : text(from.statement, 10, 400);
    draft.kind = from.kind === 'new' || from.kind === 'changed' ? from.kind : null;
    draft.parent = draft.kind === 'changed' ? text(from.parent, 1, 36) : null;
  }
  const skillIds = new Set((draft.skills ?? []).map((code) => code.id));
  const mistakeIds = new Set((draft.mistakes ?? []).map((code) => code.id));
  draft.twist = draft.kind === 'changed' ? text(from.twist, 10, 400) : null;

  const prompts = new Set();
  for (const name of FORM_NAMES) {
    const list = isObject(from.forms) && Array.isArray(from.forms[name]) ? from.forms[name] : [];
    for (const entry of list.slice(0, 200)) {
      if (draft.forms[name].length >= MAX_QUESTIONS_A_FORM) break;
      const question = tidyQuestion(entry, skillIds, mistakeIds);
      if (!question || prompts.has(question.prompt.toLowerCase())) continue;
      prompts.add(question.prompt.toLowerCase());
      draft.forms[name].push(question);
    }
  }
  draft.enough = Array.isArray(from.enough) ? [...skillIds].filter((id) => from.enough.includes(id)) : [];
  if (start) {
    // The prompts of a debrief are carried over whole. A tested lesson has none.
    draft.prompts = start.prompts.map(copyPrompt);
    draft.prompts_done = draft.prompts.length > 0;
  } else {
    const order = codesOf(draft).map((code) => code.id);
    const asked = new Set();
    for (const entry of (Array.isArray(from.prompts) ? from.prompts : []).slice(0, 100)) {
      if (draft.prompts.length >= MAX_PROMPTS) break;
      const prompt = tidyPrompt(entry, order);
      if (!prompt || asked.has(prompt.prompt.toLowerCase())) continue;
      asked.add(prompt.prompt.toLowerCase());
      draft.prompts.push(prompt);
    }
    draft.prompts_done = from.prompts_done === true && draft.prompts.length > 0;
  }
  draft.teaching = Array.isArray(from.teaching) ? from.teaching.slice(0, MAX_TEACHING_STEPS).map(tidyStep).filter(Boolean) : null;
  if (start) {
    // Run as it was, the teaching is the earlier lesson's. With one thing changed it is the
    // author's own, and a step that is still the earlier lesson's keeps the codes it taught.
    // Until that choice is made there is no teaching to show.
    const kept = new Map(start.teaching.map((step) => [step.move, step.codes]));
    if (draft.kind === 'same') draft.teaching = start.teaching.map(copyStep);
    else if (draft.kind === null) draft.teaching = null;
    else if (draft.teaching) draft.teaching = draft.teaching.map((step) => (kept.has(step.move) ? { ...step, codes: [...kept.get(step.move)] } : step));
  }
  draft.retest = Number.isInteger(from.retest) && from.retest >= 0 && from.retest <= 365 ? from.retest : null;
  draft.licence = from.licence === '' || LICENCES.includes(from.licence) ? from.licence : null;
  draft.author = from.author === '' ? '' : text(from.author, 1, 80);
  return draft;
}

export const codesOf = (draft) => [
  ...(draft.skills ?? []).map((code) => ({ ...code, kind: 'success' })),
  ...(draft.mistakes ?? []).map((code) => ({ ...code, kind: 'error' })),
];

// The skills that need questions: the ones with a claim on them. If only mistakes are
// claimed, the first skill carries the questions.
export function testedSkills(draft) {
  const skills = draft.skills ?? [];
  const claimed = skills.filter((code) => (draft.claimed ?? []).includes(code.id));
  return claimed.length > 0 ? claimed : skills.slice(0, 1);
}

const countFor = (draft, form, skill) => draft.forms[form].filter((question) => question.skill === skill).length;
const showing = (draft, form, mistake) => draft.forms[form].filter((question) => question.wrong.includes(mistake)).length;

// Claimed mistakes that the two tests do not treat alike, or that have too few chances.
export function uneven(draft) {
  return (draft.mistakes ?? [])
    .filter((code) => (draft.claimed ?? []).includes(code.id))
    .map((code) => ({ ...code, a: showing(draft, 'A', code.id), b: showing(draft, 'B', code.id) }))
    .filter((code) => code.a !== code.b || code.a < FEWEST_QUESTIONS);
}

const promptsFor = (draft, code) => draft.prompts.filter((prompt) => prompt.codes.includes(code)).length;

// In a debrief, each thing in the claim with the number of prompts that give a chance to show it.
export function claimChances(draft) {
  return codesOf(draft)
    .filter((code) => (draft.claimed ?? []).includes(code.id))
    .map((code) => ({ ...code, prompts: promptsFor(draft, code.id) }));
}

// The things in the claim that too few prompts give a chance to show.
export const tooFew = (draft) => claimChances(draft).filter((code) => code.prompts < FEWEST_PROMPTS);

export function suggestedStatement(draft) {
  const claimed = codesOf(draft).filter((code) => (draft.claimed ?? []).includes(code.id));
  if (claimed.length === 0) return null;
  const bare = (label) => label.replace(/[.;:!?\s]+$/, '');
  const up = claimed.filter((code) => code.kind === 'success').map((code) => bare(code.label));
  const down = claimed.filter((code) => code.kind === 'error').map((code) => bare(code.label));
  const mistakes = `${down.length === 1 ? 'this mistake' : 'these mistakes'}: ${down.join('; ')}.`;
  const parts = [];
  if (told(draft)) {
    // A debrief records what was said, so the sentence claims no more than that.
    if (up.length > 0) parts.push(`After the lesson, more learners' answers show ${up.length === 1 ? 'this' : 'these'}: ${up.join('; ')}.`);
    if (down.length > 0) parts.push(up.length > 0 ? `Fewer show ${mistakes}` : `After the lesson, fewer learners' answers show ${mistakes}`);
  } else {
    if (up.length > 0) parts.push(`After the lesson, more learners get ${up.length === 1 ? 'this' : 'these'} right: ${up.join('; ')}.`);
    if (down.length > 0) parts.push(up.length > 0 ? `Fewer make ${mistakes}` : `After the lesson, fewer learners make ${mistakes}`);
  }
  const sentence = parts.join(' ');
  return sentence.length <= 400 ? sentence : `After the lesson, learners do better on the ${claimed.length} things this plan makes a claim about.`;
}

// Which step comes next, worked out from the draft alone.
export function stepOf(draft) {
  if (draft.title === null) return 'topic';
  if (draft.way === null) return 'way';
  if (draft.age_band === null) return 'age';
  if (draft.setting === null) return 'setting';
  if (draft.size === null) return 'size';
  if (draft.device === null) return 'device';
  if (draft.language === null) return 'language';
  if (draft.skills === null) return 'skills';
  if (draft.mistakes === null) return 'mistakes';
  if (draft.claimed === null) return 'claim';
  if (draft.statement === null) return 'statement';
  if (draft.kind === null) return 'version';
  if (draft.kind === 'changed' && draft.parent === null) return 'parent';
  if (draft.kind === 'changed' && draft.twist === null) return 'twist';
  if (told(draft)) {
    if (draft.prompts.length === 0 || tooFew(draft).length > 0 || !draft.prompts_done) return 'prompts';
  } else {
    const tested = testedSkills(draft);
    for (const skill of tested) {
      const a = countFor(draft, 'A', skill.id);
      if (a < FEWEST_QUESTIONS || !draft.enough.includes(skill.id) || a < countFor(draft, 'B', skill.id)) return `first-test/${skill.id}`;
    }
    for (const skill of tested) if (countFor(draft, 'B', skill.id) < countFor(draft, 'A', skill.id)) return `second-test/${skill.id}`;
    if (uneven(draft).length > 0) return 'balance';
  }
  if (draft.teaching === null) return 'teaching';
  if (draft.retest === null) return 'retest';
  if (draft.licence === null) return 'licence';
  if (draft.author === null) return 'author';
  return 'done';
}

const ANSWERED = {
  topic: (draft) => draft.title !== null,
  way: (draft) => draft.way !== null,
  age: (draft) => draft.age_band !== null,
  setting: (draft) => draft.setting !== null,
  size: (draft) => draft.size !== null,
  device: (draft) => draft.device !== null,
  language: (draft) => draft.language !== null,
  skills: (draft) => draft.skills !== null,
  mistakes: (draft) => draft.mistakes !== null,
  claim: (draft) => draft.claimed !== null,
  statement: (draft) => draft.statement !== null && draft.claimed !== null,
  version: (draft) => draft.kind !== null,
  parent: (draft) => draft.kind === 'changed' && draft.parent !== null,
  twist: (draft) => draft.kind === 'changed' && draft.twist !== null,
  teaching: (draft) => draft.teaching !== null,
  retest: (draft) => draft.retest !== null,
  licence: (draft) => draft.licence !== null,
  author: (draft) => draft.author !== null,
};

const nameOf = (step) => step.split('/')[0];

// A step that has been answered can be opened again from the page. Nothing can be opened
// ahead of its turn.
export function canReopen(draft, step) {
  if (typeof step !== 'string' || step.length > 80) return false;
  const [name, id, more] = step.split('/');
  if (more !== undefined || isCarried(draft, name)) return false;
  const reached = (first) => ORDER.indexOf(nameOf(stepOf(draft))) >= ORDER.indexOf(first);
  if (name === 'first-test') return !told(draft) && reached('first-test') && testedSkills(draft).some((code) => code.id === id);
  if (name === 'prompts') return id === undefined && told(draft) && reached('prompts');
  return id === undefined && Object.hasOwn(ANSWERED, name) && ANSWERED[name](draft);
}

function choose(say, words, patterns = {}) {
  const said = tidy(say).toLowerCase();
  for (const [value, label] of Object.entries(words)) if (said === value.toLowerCase() || said === label.toLowerCase()) return value;
  for (const [value, list] of Object.entries(patterns)) if (list.some((pattern) => pattern.test(said))) return value;
  return null;
}

const isSkip = (say) => /^(skip|skip this|none|no|nothing|not yet|leave it out|n\/a|-)?\.?$/i.test(tidy(say));

let names = null;
// The names of languages in English, read from the runtime's own list: "portuguese" gives "pt".
function languageNames() {
  if (names) return names;
  names = new Map();
  try {
    const known = new Intl.DisplayNames(['en-GB'], { type: 'language', fallback: 'none' });
    const letters = 'abcdefghijklmnopqrstuvwxyz';
    for (const one of letters) {
      for (const two of letters) {
        const name = known.of(one + two);
        if (name && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), one + two);
      }
    }
  } catch {
    // No list of names here, so only short tags are understood.
  }
  return names;
}

function languageTag(say) {
  const said = tidy(say);
  if (!LANGUAGE_TAG.test(said)) return languageNames().get(said.toLowerCase()) ?? null;
  const [language, region] = said.split('-');
  const tag = language.toLowerCase() + (region ? `-${region.length === 2 ? region.toUpperCase() : region}` : '');
  try {
    // A tag the runtime has no name for is probably a slip of the keyboard.
    if (languageNames().size > 0 && !new Intl.DisplayNames(['en-GB'], { type: 'language', fallback: 'none' }).of(tag)) return null;
  } catch {
    return null;
  }
  return tag;
}

function readCodes(say, max, taken, fallback, what) {
  const lines = linesOf(say);
  const fits = lines.filter((line) => line.length >= 3 && line.length <= 120);
  const codes = codeList(fits, max, taken, fallback);
  const notes = [];
  if (fits.length < lines.length) notes.push(`${count(lines.length - fits.length, 'line')} did not fit and ${lines.length - fits.length === 1 ? 'was' : 'were'} left out: each ${what} needs 3 to 120 characters.`);
  if (new Set(fits.map((line) => line.toLowerCase())).size > max) notes.push(`Only the first ${max} were kept. A short list reads better than a long one.`);
  return { codes, notes };
}

// A question as it was typed or pasted: the question on the first line and one answer on each
// line after it. The right answer starts with a star. A wrong answer may end with ">>" and
// the mistake it shows.
function readBlock(lines, mistakes) {
  if (lines.length < 3) return { parsed: null, problems: ['write the question on the first line, then at least two answers, one on each line, with a star in front of the right one.'] };
  const prompt = lines[0].replace(/^(?:q(?:uestion)?\s*\d*\s*[:.)]|\d{1,2}\s*[.)])\s*/i, '');
  let right = null;
  const wrong = [];
  const problems = [];
  let stars = 0;
  for (const line of lines.slice(1)) {
    let rest = line;
    let starred = false;
    for (let pass = 0; pass < 2; pass += 1) {
      if (rest.startsWith('*')) {
        starred = true;
        rest = rest.slice(1).trim();
      }
      rest = rest.replace(/^(?:[-\u2022\u00b7]\s+|\(?[a-f][.)]\s+)/i, '');
    }
    const tagged = /^(.*?)\s+>>\s+(.+)$/.exec(rest);
    if (starred) {
      stars += 1;
      right = rest;
      if (tagged) problems.push('the right answer cannot show a mistake.');
    } else if (tagged) {
      const said = tidy(tagged[2]).toLowerCase();
      const found = /^\d{1,2}$/.test(said) ? mistakes[Number(said) - 1] : mistakes.find((code) => code.id === said || code.label.toLowerCase() === said);
      if (!found) problems.push(`"${tidy(tagged[2])}" is not one of your mistakes.`);
      wrong.push({ text: tagged[1], shows: found?.id ?? null });
    } else wrong.push({ text: rest, shows: null });
  }
  if (stars !== 1) problems.unshift(stars === 0 ? 'put a star in front of the right answer.' : 'only one answer can have the star.');
  return { parsed: { prompt, right, wrong }, problems };
}

// Check one question, however it arrived. Returns the problems, in plain words.
function questionProblems(parsed, draft) {
  const problems = [];
  const prompt = text(parsed.prompt, 3, 600);
  if (!prompt) problems.push('the question needs 3 to 600 characters.');
  else if ([...draft.forms.A, ...draft.forms.B].some((question) => question.prompt.toLowerCase() === prompt.toLowerCase())) problems.push('that question is already in one of your tests. The second test needs different questions from the first.');
  const right = text(parsed.right, 1, 300);
  if (!right) problems.push('the right answer needs 1 to 300 characters.');
  const wrong = Array.isArray(parsed.wrong) ? parsed.wrong.filter((entry) => isObject(entry) && tidy(entry.text) !== '') : [];
  if (wrong.length < 1 || wrong.length > 5) problems.push('give one to five wrong answers.');
  if (wrong.some((entry) => text(entry.text, 1, 300) === null)) problems.push('an answer can have at most 300 characters.');
  const all = [right, ...wrong.map((entry) => tidy(entry.text))].filter(Boolean).map((answer) => answer.toLowerCase());
  if (new Set(all).size !== all.length) problems.push('two of the answers are the same.');
  const known = new Set((draft.mistakes ?? []).map((code) => code.id));
  const shown = wrong.map((entry) => (typeof entry.shows === 'string' && known.has(entry.shows) ? entry.shows : null));
  if (new Set(shown.filter(Boolean)).size > 3) problems.push('one question can show at most three different mistakes.');
  return { problems, question: { prompt, right, wrong: wrong.map((entry, at) => ({ text: tidy(entry.text), shows: shown[at] })) } };
}

// Put the right answer where it has been least often on this test, so that its place gives
// nothing away. Among equal places the question's own text decides, so the same answers
// always give the same plan.
function place(existing, question, skill) {
  const size = question.wrong.length + 1;
  const used = Array.from({ length: size }, (_, at) => existing.filter((other) => other.key === at).length);
  const least = Math.min(...used);
  const open = used.flatMap((times, at) => (times === least ? [at] : []));
  const key = open[hashNumber(question.prompt) % open.length];
  const options = question.wrong.map((entry) => entry.text);
  const wrong = question.wrong.map((entry) => entry.shows);
  options.splice(key, 0, question.right);
  wrong.splice(key, 0, null);
  return { prompt: question.prompt, options, key, skill, wrong };
}

function addQuestions(draft, form, skill, from) {
  const a = countFor(draft, 'A', skill.id);
  const b = countFor(draft, 'B', skill.id);
  const said = typeof from.say === 'string' ? tidy(from.say).toLowerCase() : '';
  if (!isObject(from.question) && /^(next|enough|that is enough|that is enough for this skill|done|move on)\.?$/.test(said)) {
    if (form === 'B') return no(`The second test needs ${a - b} more for this skill, so that it matches the first.`);
    if (a < FEWEST_QUESTIONS) return no(`This skill has ${count(a, 'question')} on the first test. It needs at least ${FEWEST_QUESTIONS}.`);
    if (!draft.enough.includes(skill.id)) draft.enough.push(skill.id);
    const thin = uneven(draft).filter((code) => code.a < FEWEST_QUESTIONS);
    const last = testedSkills(draft).every((code) => draft.enough.includes(code.id));
    return yes(
      ...(last
        ? thin.map((code) => `One thing to know before the second test. You expect fewer learners to make this mistake: "${code.label}". On the first test ${count(code.a, 'question')} ${code.a === 1 ? 'has' : 'have'} a wrong answer that shows it, and a claim needs at least ${FEWEST_QUESTIONS}. You can add a question to the first test from the page, or carry on and settle it later.`)
        : []),
    );
  }

  const found = [];
  const problems = [];
  if (isObject(from.question)) {
    const checked = questionProblems(from.question, draft);
    if (checked.problems.length > 0) problems.push(...checked.problems.map((problem) => problem[0].toUpperCase() + problem.slice(1)));
    else found.push(checked.question);
  } else {
    const blocks = String(from.say ?? '')
      .replace(/\r/g, '')
      .split(/\n\s*\n/)
      .map((block) => block.split('\n').map((line) => tidy(line.slice(0, MAX_LINE))).filter(Boolean))
      .filter((lines) => lines.length > 0)
      .slice(0, MAX_QUESTIONS_A_FORM);
    const held = { ...draft, forms: { A: [...draft.forms.A], B: [...draft.forms.B] } };
    blocks.forEach((lines, at) => {
      const where = blocks.length > 1 ? `Question ${at + 1}: ` : '';
      const block = readBlock(lines, draft.mistakes ?? []);
      const checked = block.problems.length > 0 ? { problems: [] } : questionProblems(block.parsed, held);
      const all = [...block.problems, ...checked.problems];
      if (all.length > 0) problems.push(...all.map((problem) => (where ? where + problem : problem[0].toUpperCase() + problem.slice(1))));
      else {
        found.push(checked.question);
        // Later blocks in the same paste are checked against this one too.
        held.forms.A.push({ prompt: checked.question.prompt });
      }
    });
  }
  if (found.length === 0) {
    return no(...(problems.length > 0 ? problems : ['Write the question on the first line, then one answer on each line after it, with a star in front of the right one.']));
  }

  const room = form === 'B' ? a - b : MAX_QUESTIONS_A_FORM - draft.forms.A.length;
  const taking = found.slice(0, Math.max(room, 0));
  const reply = [];
  if (draft.forms.A.length + draft.forms.B.length === 0 && taking.length > 0) reply.push('The right answer is moved to a different place in each question, so that its place gives nothing away.');
  for (const question of taking) draft.forms[form].push(place(draft.forms[form], question, skill.id));
  if (taking.length < found.length) {
    const left = found.length - taking.length;
    reply.push(form === 'B' ? `${count(left, 'question')} ${left === 1 ? 'was' : 'were'} left out: the second test has to match the first, which has ${a} for this skill.` : `${count(left, 'question')} ${left === 1 ? 'was' : 'were'} left out: a test can have at most ${MAX_QUESTIONS_A_FORM}.`);
  }
  reply.push(...problems);
  const now = countFor(draft, form, skill.id);
  if (form === 'A') reply.push(now < FEWEST_QUESTIONS ? `That is ${now} for this skill on the first test. It needs at least ${FEWEST_QUESTIONS}.` : `That is ${now} for this skill on the first test. Add another, or say that is enough.`);
  else {
    reply.push(`That is ${now} of ${a} for this skill on the second test.`);
    for (const code of (draft.mistakes ?? []).filter((entry) => (draft.claimed ?? []).includes(entry.id))) {
      reply.push(`Questions with a wrong answer that shows "${code.label}": ${showing(draft, 'B', code.id)} on this test so far, ${showing(draft, 'A', code.id)} on the first.`);
    }
  }
  return { ok: taking.length > 0, reply };
}

const findCode = (codes, said) => (/^\d{1,2}$/.test(said) ? codes[Number(said) - 1] : codes.find((code) => code.id === said || code.label.toLowerCase() === said.toLowerCase())) ?? null;
const clipped = (words) => (words.length > 80 ? `${words.slice(0, 77)}...` : words);

// A prompt as it was typed or pasted: the prompt on the first line and, on each line after
// it, one thing from the author's lists that an answer could show.
function readPrompt(lines, codes) {
  const prompt = lines[0].replace(/^(?:prompt\s*\d*\s*[:.)]|\d{1,2}\s*[.)])\s*/i, '');
  const named = [];
  const problems = [];
  if (lines.length < 2) problems.push('under the prompt, write what an answer could show: one thing from your lists on each line.');
  for (const line of lines.slice(1)) {
    const said = line.replace(/^[-*\u2022\u00b7]\s+/, '');
    const whole = findCode(codes, said);
    // One line may also hold several, with commas between them.
    const found = whole ? [whole] : said.split(/[,;]/).map(tidy).filter(Boolean).map((part) => findCode(codes, part));
    if (found.length === 0 || found.includes(null)) problems.push(`"${clipped(said)}" is not on your lists.`);
    else named.push(...found.map((code) => code.id));
  }
  return { parsed: { prompt, codes: named }, problems };
}

// Check one prompt, however it arrived. Returns the problems, in plain words.
function promptProblems(parsed, draft) {
  const problems = [];
  const prompt = text(parsed.prompt, 3, 300);
  if (!prompt) problems.push('the prompt needs 3 to 300 characters.');
  else if (draft.prompts.some((other) => other.prompt.toLowerCase() === prompt.toLowerCase())) problems.push('that prompt is already on your list.');
  const given = Array.isArray(parsed.codes) ? parsed.codes : [];
  const codes = codesOf(draft).map((code) => code.id).filter((id) => given.includes(id));
  if (codes.length === 0) problems.push('say what an answer could show: pick at least one thing from your lists.');
  else if (codes.length > MAX_CODES_PER_PROMPT) problems.push(`one prompt can name at most ${MAX_CODES_PER_PROMPT} things an answer could show. A prompt that wide is better as two.`);
  return { problems, prompt: { prompt, codes } };
}

// The two flaws a rule can catch, in the words the author is told. The approval check
// catches the same two when a plan is registered.
const FLAW_WORDS = {
  rates: 'asks the learner to rate the lesson or themselves. That says how the lesson felt, and not what the learner can now say or do.',
  'yes-or-no': 'can be answered with yes or no, which gives a learner little chance to show anything. A prompt that opens "Tell me how" or "Talk me through" gets more.',
};

function addPrompts(draft, from) {
  const said = typeof from.say === 'string' ? tidy(from.say).toLowerCase() : '';
  if (!isObject(from.prompt) && /^(next|enough|that is enough|that is all|that is all my prompts|done|move on)\.?$/.test(said)) {
    if (draft.prompts.length === 0) return no('There is no prompt yet. A debrief needs at least one.');
    const few = tooFew(draft);
    if (few.length > 0) return no(...few.map((code) => `"${code.label}" is in your claim, and ${count(code.prompts, 'prompt')} could show it. It needs at least ${FEWEST_PROMPTS}.`));
    draft.prompts_done = true;
    return yes(
      ...codesOf(draft)
        .filter((code) => promptsFor(draft, code.id) === 0)
        .map((code) => `No prompt gives a chance to show "${code.label}", so the result will have nothing to say about it. You can add a prompt for it from the page.`),
    );
  }

  const found = [];
  const problems = [];
  if (isObject(from.prompt)) {
    const checked = promptProblems(from.prompt, draft);
    if (checked.problems.length > 0) problems.push(...checked.problems.map((problem) => problem[0].toUpperCase() + problem.slice(1)));
    else found.push(checked.prompt);
  } else {
    const blocks = String(from.say ?? '')
      .replace(/\r/g, '')
      .split(/\n\s*\n/)
      .map((block) => block.split('\n').map((line) => tidy(line.slice(0, MAX_LINE))).filter(Boolean))
      .filter((lines) => lines.length > 0)
      .slice(0, MAX_PROMPTS * 2);
    const held = { ...draft, prompts: [...draft.prompts] };
    blocks.forEach((lines, at) => {
      const where = blocks.length > 1 ? `Prompt ${at + 1}: ` : '';
      const block = readPrompt(lines, codesOf(draft));
      const checked = block.problems.length > 0 ? { problems: [] } : promptProblems(block.parsed, held);
      const all = [...block.problems, ...checked.problems];
      if (all.length > 0) problems.push(...all.map((problem) => (where ? where + problem : problem[0].toUpperCase() + problem.slice(1))));
      else {
        found.push(checked.prompt);
        // Later blocks in the same paste are checked against this one too.
        held.prompts.push(checked.prompt);
      }
    });
  }
  if (found.length === 0) {
    return no(...(problems.length > 0 ? problems : ['Write the prompt on the first line. Then, on each line after it, write one thing from your lists that an answer could show.']));
  }

  const taking = found.slice(0, Math.max(MAX_PROMPTS - draft.prompts.length, 0));
  const reply = [];
  draft.prompts.push(...taking);
  if (taking.length < found.length) {
    const left = found.length - taking.length;
    reply.push(`${count(left, 'prompt')} ${left === 1 ? 'was' : 'were'} left out: a debrief can have at most ${MAX_PROMPTS}.`);
  }
  reply.push(...problems);
  for (const prompt of taking) {
    const flaw = promptFlaw(prompt.prompt);
    if (flaw) reply.push(`"${clipped(prompt.prompt)}" ${FLAW_WORDS[flaw]} It is kept for now. A person would look at a plan with a prompt like this before it is listed, and you can remove it on the page.`);
  }
  if (taking.length > 0) reply.push(`That is ${count(draft.prompts.length, 'prompt')}.`);
  return { ok: taking.length > 0, reply };
}

function readStep(line) {
  const found = /^(.*?)[\s,:-]+(\d{1,3})\s*(?:min(?:ute)?s?\.?)?$/i.exec(line);
  const minutes = found ? Number(found[2]) : null;
  return tidyStep({ text: (found ? found[1] : line).replace(/\s+for$/i, ''), minutes });
}

const HANDLERS = {
  topic(draft, { say }) {
    const title = text(say, 3, 140);
    if (!title) return no(`A topic needs 3 to 140 characters. That one has ${tidy(say).length}.`);
    draft.title = title;
    return yes();
  },
  way(draft, { say }) {
    const way = choose(say, WAY_WORDS, { debrief: [/^no\b/, /can ?not be tested/, /can't be tested/, /by hand/, /aloud/, /out loud/, /debrief/], tests: [/^y(es)?\b/, /on a screen/, /quiz/] });
    if (!way) return no('Pick one of the two.');
    const changed = draft.way !== null && draft.way !== way;
    draft.way = way;
    const kept = way === 'debrief' ? draft.forms.A.length + draft.forms.B.length : draft.prompts.length;
    return yes(
      way === 'debrief' ? 'A debrief, then. Learners can answer aloud or in writing. The result is labelled "Told, not tested", because a debrief shows what learners could say and not what they can do.' : null,
      changed && kept > 0
        ? way === 'debrief'
          ? 'Your test questions are kept in this draft in case you change back. They are not part of the plan while it uses a debrief.'
          : 'Your prompts are kept in this draft in case you change back. They are not part of the plan while it uses tests.'
        : null,
    );
  },
  age(draft, { say }) {
    const band = choose(say, AGE_WORDS, { 'under-13': [/under.?13/, /child/, /kid/, /primary/], '13-17': [/teen/, /13.{1,4}17/, /secondary/], adult: [/adult/, /grown/], mixed: [/mix/, /all ages/] });
    if (!band) return no('Pick one of the four.');
    draft.age_band = band;
    return yes(band === 'under-13' ? 'Noted. A trial with learners under 13 is always looked at by a person before it is listed.' : null);
  },
  setting(draft, { say }) {
    const setting = choose(say, SETTING_WORDS, Object.fromEntries(SETTINGS.map((name) => [name, [new RegExp(`\\b${name}\\b`), ...(name === 'university' ? [/college/] : [])]])));
    if (!setting) return no('Pick one from the list.');
    draft.setting = setting;
    return yes();
  },
  size(draft, { say }) {
    const found = /\d{1,5}/.exec(String(say ?? '').replace(/(\d),(?=\d{3}\b)/g, '$1'));
    const size = found ? Number(found[0]) : 0;
    if (size < 1 || size > 2000) return no('Give a whole number from 1 to 2000.');
    draft.size = size;
    if (size < MIN_GROUP) return yes(`With fewer than ${MIN_GROUP} learners who finish both ${roundsOf(draft)}, the public result shows how many took part and nothing more. You can still run it.`);
    if (size < FEWEST_WHO_CAN_TELL) return yes(`With fewer than ${FEWEST_WHO_CAN_TELL} learners who finish both ${roundsOf(draft)}, no pattern can be told from chance, so the answer will be "cannot tell". You can still run it.`);
    if (size < FEWEST_WHO_CAN_TELL * 2) return yes(`A table of ${size} is fine. It is small enough that "cannot tell" is a likely answer, and that is a proper answer.`);
    return yes();
  },
  device(draft, { say }) {
    const device = choose(say, DEVICE_WORDS, { phone: [/phone/, /mobile/], computer: [/computer/, /laptop/, /desktop/], mixed: [/mix/, /both/, /tablet/] });
    if (!device) return no('Pick one of the three.');
    draft.device = device;
    return yes();
  },
  language(draft, { say }) {
    const tag = languageTag(say);
    if (!tag) return no('That name is not on the list this page knows. Send the language\'s short tag, such as "en" for English or "pt-BR" for Brazilian Portuguese.');
    draft.language = tag;
    const earlier = draft.from?.language ?? null;
    const other = earlier !== null && earlier.split('-')[0].toLowerCase() !== tag.split('-')[0].toLowerCase();
    return yes(other ? `The lesson you started from was taught in ${languageWord(earlier)}. Its lists${told(draft) ? ' and prompts' : ''} stay in the words they were registered in.` : null);
  },
  skills(draft, { say }) {
    const { codes, notes } = readCodes(say, MAX_SKILLS, new Set(), 'skill', 'skill');
    if (!codes || codes.length === 0) return no('Give at least one thing a learner should be able to do, in 3 to 120 characters, one on each line.');
    draft.skills = codes;
    const double = codes.find((code) => /\s(and|&)\s/i.test(code.label));
    if (double) notes.push(`"${double.label}" may be two things. If it is, press Change beside the list and put them on separate lines.`);
    return yes(...notes);
  },
  mistakes(draft, { say }) {
    if (isSkip(say)) {
      draft.mistakes = [];
      return yes();
    }
    const { codes, notes } = readCodes(say, MAX_MISTAKES, new Set(), 'mistake', 'mistake');
    if (!codes || codes.length === 0) return no('Give each mistake in 3 to 120 characters, one on each line. Or skip this.');
    draft.mistakes = codes;
    return yes(...notes);
  },
  claim(draft, { say }) {
    const codes = codesOf(draft);
    const read = (entries) => entries.map((entry) => (/^\d{1,2}$/.test(entry) ? codes[Number(entry) - 1] : codes.find((code) => code.id === entry || code.label.toLowerCase() === entry.toLowerCase()))?.id ?? null);
    const lines = String(say ?? '').split(/\r?\n/).map(tidy).filter(Boolean);
    let ids = lines.length === 1 && /^(all|everything|all of them)\.?$/i.test(lines[0]) ? codes.map((code) => code.id) : read(lines);
    if (ids.includes(null)) ids = read(String(say ?? '').split(/\r?\n|,|;/).map(tidy).filter(Boolean));
    ids = [...new Set(ids)];
    if (ids.length === 0 || ids.includes(null)) return no('Tick the ones you expect to change, then press the button.');
    if (ids.length > MAX_PRIMARY) return no(`A claim can name at most ${MAX_PRIMARY}, so that each verdict means something. You picked ${ids.length}.`);
    draft.claimed = codes.filter((code) => ids.includes(code.id)).map((code) => code.id);
    return yes();
  },
  statement(draft, { say }) {
    const said = tidy(say);
    if (/^(keep|keep it|yes|ok|okay|fine)\.?$/i.test(said)) {
      draft.statement_auto = true;
      draft.statement = suggestedStatement(draft);
      return yes();
    }
    const own = text(say, 10, 400);
    if (!own) return no(`A claim needs 10 to 400 characters. That one has ${said.length}.`);
    draft.statement = own;
    draft.statement_auto = false;
    return yes();
  },
  version(draft, { say }) {
    if (draft.from) {
      const way = choose(say, FROM_VERSION_WORDS, { same: [/as it (was|is)/, /\bsame\b/, /unchanged/, /again/, /no change/], changed: [/chang/, /twist/, /adapt/, /one thing/] });
      if (!way) return no('Pick one of the two.');
      // The teaching goes with the choice: the earlier lesson's when run as it was, the
      // author's own when one thing is changed. So a new choice asks for it again.
      if (way !== draft.kind) draft.teaching = null;
      draft.kind = way;
      if (way === 'same') draft.twist = null;
      return yes(way === 'same' ? 'Run as it was, then. It keeps its version, so your result can be set beside the earlier one.' : 'One change, then. Your lesson becomes a new version that names the one it came from.');
    }
    const kind = choose(say, VERSION_WORDS, { changed: [/chang/, /version/, /earlier/, /twist/, /adapt/], new: [/new/, /first/] });
    if (!kind) return no('Pick one of the two.');
    draft.kind = kind;
    if (kind === 'new') {
      draft.parent = null;
      draft.twist = null;
    }
    return yes();
  },
  parent(draft, { say }) {
    const parent = text(say, 1, 36);
    if (!parent) return no('Give the earlier version a number or a short name, of at most 36 characters.');
    draft.parent = parent;
    return yes();
  },
  twist(draft, { say }) {
    const twist = text(say, 10, 400);
    if (!twist) return no(`The change needs 10 to 400 characters. That one has ${tidy(say).length}.`);
    draft.twist = twist;
    return yes(/\bbecause\b/i.test(twist) ? null : 'That is recorded. A change reads best as "I changed X because I expect Y", so that a reader can see what was being tried. Press Change beside it if you want to reword it.');
  },
  balance(draft, { say }) {
    const [first] = uneven(draft);
    const choice = choose(say, BALANCE_WORDS, { watch: [/watch/, /stop claim/], second: [/second/], both: [/both/] });
    if (choice === 'watch') {
      if (draft.from) return no('The claim was carried over from the lesson you started from, and stays as it is. Write the tests again instead.');
      if (draft.claimed.length <= 1) return no('It is the only thing with a claim on it, so it has to stay. Write the tests again instead.');
      draft.claimed = draft.claimed.filter((id) => id !== first.id);
      return yes(`"${first.label}" is still counted on every test, and shown with the result without a verdict.`);
    }
    if (choice === 'second') {
      draft.forms.B = [];
      return yes('The second test is empty again. The first test is kept.');
    }
    if (choice === 'both') {
      draft.forms = { A: [], B: [] };
      draft.enough = [];
      return yes('Both tests are empty again.');
    }
    return no('Pick one of the choices.');
  },
  teaching(draft, { say }) {
    if (isSkip(say)) {
      draft.teaching = [];
      return yes();
    }
    const steps = linesOf(say).map(readStep).filter(Boolean).slice(0, MAX_TEACHING_STEPS);
    if (steps.length === 0) return no('Give each step in a few words, with its minutes after a comma, such as "worked example, 15". Or skip this.');
    draft.teaching = steps;
    const minutes = steps.reduce((sum, step) => sum + (step.minutes ?? 0), 0);
    return yes(minutes > 0 ? `That is ${count(minutes, 'minute')} of teaching.` : null);
  },
  retest(draft, { say }) {
    const said = tidy(say).toLowerCase();
    if (/^(no|none|no later (test|debrief)|0|skip)\.?$/.test(said)) {
      draft.retest = 0;
      return yes();
    }
    const found = /\d{1,3}/.exec(said);
    const days = found ? Number(found[0]) * (/week/.test(said) ? 7 : 1) : 0;
    if (days < 1 || days > 365) return no('Give a number of days from 1 to 365, or choose no later test.');
    draft.retest = days;
    return yes();
  },
  licence(draft, { say }) {
    const choice = choose(say, LICENCE_WORDS, { 'CC-BY-4.0': [/^yes/, /credit/, /cc.?by/], undecided: [/^no/, /not/, /later/, /undecided/] });
    if (!choice) return no('Pick one of the two.');
    draft.licence = choice === 'undecided' ? '' : choice;
    return yes();
  },
  author(draft, { say }) {
    if (isSkip(say)) {
      draft.author = '';
      return yes();
    }
    const author = text(say, 1, 80);
    if (!author) return no('A name can have at most 80 characters.');
    draft.author = author;
    return yes();
  },
};

const BALANCE_WORDS = { watch: 'Watch it without a claim', second: 'Write the second test again', both: 'Write both tests again' };

const chipsOf = (words) => Object.entries(words).map(([value, label]) => ({ value, label }));
const ordinal = (form) => (form === 'A' ? 'first' : 'second');

// What to ask at a step. `value` is what is there already, for a step opened again.
export function askFor(step, draft) {
  const [name, id] = step.split('/');
  const part = PART_OF[name];
  const skill = (draft.skills ?? []).find((code) => code.id === id);
  switch (name) {
    case 'topic':
      if (draft.from) {
        return { part, kind: 'text', say: ['What should your trial be called?', 'The lesson keeps its own id, so your trial stays linked to the one you started from whatever you call it.'], label: 'The title', value: draft.title ?? '' };
      }
      return { part, kind: 'text', say: ['What do you want to teach? A few words will do.'], label: 'The topic', hint: 'For example: Halving and doubling a recipe', value: draft.title ?? '' };
    case 'way':
      return {
        part,
        kind: 'choice',
        say: [
          'Can a learner show what they have learned by answering questions on a screen?',
          'Halving a recipe can be tested that way. Casting on a row of knitting cannot. For a skill like that, you put the same few prompts to each learner before the teaching and again after it, and a person other than the learner ticks what each answer showed. That is a debrief.',
        ],
        chips: chipsOf(WAY_WORDS),
      };
    case 'age':
      return { part, kind: 'choice', say: [`Who is at your table for "${draft.title}"?`], chips: chipsOf(AGE_WORDS) };
    case 'setting':
      return { part, kind: 'choice', say: ['Where does the teaching happen?'], chips: chipsOf(SETTING_WORDS) };
    case 'size':
      return { part, kind: 'text', say: ['About how many learners will take part?'], label: 'How many learners', hint: 'A number, such as 12', value: draft.size ? String(draft.size) : '', evidence: whyFor(name, draft) };
    case 'device':
      return {
        part,
        kind: 'choice',
        say: [told(draft) ? 'What will learners read the prompts on? If you will ask the prompts aloud yourself, pick what you will read them from.' : 'What will they take the tests on?'],
        chips: chipsOf(DEVICE_WORDS),
      };
    case 'language':
      return {
        part,
        kind: 'text',
        say: ['Which language do you teach in?'],
        label: 'The language',
        hint: 'A name or a short tag, such as English or pt-BR',
        chips: [...(draft.from?.language && draft.from.language !== 'en' ? [{ value: draft.from.language, label: languageWord(draft.from.language) }] : []), { value: 'en', label: 'English' }],
        value: '',
      };
    case 'skills':
      return {
        part,
        kind: 'lines',
        say: [
          'What should a learner be able to do afterwards? Give one to three things, one on each line.',
          told(draft)
            ? 'Each one has to be something a person could hear or read in a learner\'s answer. "Says the stitches must be loose enough to slide" works. "Understands tension" is hard to tick.'
            : 'Each one has to be something a test question can show. "Doubles a fraction correctly" works. "Understands fractions" is hard to write a question for.',
        ],
        label: 'One on each line',
        value: (draft.skills ?? []).map((code) => code.label).join('\n'),
        evidence: whyFor(name, draft),
      };
    case 'mistakes':
      return {
        part,
        kind: 'lines',
        say: [
          'What mistakes do learners usually make with this? One on each line.',
          told(draft)
            ? 'The person who codes a debrief ticks a mistake when an answer shows it, so write each one as something a learner might say. Skip this if you do not know yet.'
            : 'These become wrong answers in your tests, so a test can show which mistake was made and not only that something went wrong. Skip this if you do not know yet.',
        ],
        label: 'One on each line',
        value: (draft.mistakes ?? []).map((code) => code.label).join('\n'),
        chips: [{ value: 'skip', label: 'Skip this' }],
        evidence: whyFor(name, draft),
      };
    case 'claim':
      return {
        part,
        kind: 'pick',
        say: [`Which of these do you expect your lesson to change? Pick up to ${MAX_PRIMARY}.`, 'Only the ones you pick get a verdict. The others are still counted.'],
        options: codesOf(draft).map((code) => ({ value: code.id, label: code.label, note: code.kind === 'success' ? 'more is better' : 'fewer is better', picked: (draft.claimed ?? []).includes(code.id) })),
        button: 'That is my claim',
        evidence: whyFor(name, draft),
      };
    case 'statement':
      return {
        part,
        kind: 'lines',
        say: ['Here is your claim as one sentence:', `"${suggestedStatement(draft)}"`, 'Keep it, or send your own sentence in its place.'],
        label: 'Your own sentence',
        value: draft.statement_auto ? '' : (draft.statement ?? ''),
        chips: [{ value: 'keep', label: 'Keep it' }],
      };
    case 'version':
      if (draft.from) {
        return {
          part,
          kind: 'choice',
          say: [
            `Will you run "${draft.from.title}" as it was, or change one thing?`,
            'Run as it was, it keeps its version, and your result can be set straight beside the earlier one. With one thing changed, it becomes a new version that names the one it came from.',
          ],
          chips: chipsOf(FROM_VERSION_WORDS),
          evidence: whyFor(name, draft),
        };
      }
      return { part, kind: 'choice', say: ['Is this a new lesson, or a changed version of one that has been tried before?'], chips: chipsOf(VERSION_WORDS), evidence: whyFor(name, draft) };
    case 'parent':
      return { part, kind: 'text', say: ['What was the earlier version called? A number or a short name.'], label: 'The earlier version', hint: 'Such as 1', value: draft.parent ?? '' };
    case 'twist':
      return {
        part,
        kind: 'lines',
        say: [
          'What is the one thing you changed, and what do you expect it to do?',
          'Write it as: I changed X because I expect Y. One change at a time, so that the result can be read.',
          ...(draft.from ? [`The lists and the claim stay as they were${told(draft) ? ', and so do the prompts' : ''}. Your change is in how you teach it.`] : []),
        ],
        label: 'The one change',
        value: draft.twist ?? '',
        evidence: whyFor(name, draft),
      };
    case 'first-test':
    case 'second-test': {
      const form = name === 'first-test' ? 'A' : 'B';
      const a = countFor(draft, 'A', id);
      const b = countFor(draft, 'B', id);
      const say = [];
      if (form === 'A' && a < b) say.push(`The second test has more questions for "${skill.label}" than the first. Add ${b - a} to the first test, or remove ${b - a} from the second.`);
      else if (form === 'A' && draft.forms.A.length === 0) {
        say.push(draft.from ? 'Now the first test. The questions of the lesson you started from are sealed, so these are yours to write.' : 'Now the first test.', `Write at least ${FEWEST_QUESTIONS} questions that show whether a learner can do this: "${skill.label}".`, 'Give each question one right answer and one to five wrong ones. If a wrong answer shows one of your mistakes, say which.', 'Use questions you wrote yourself. A question from an exam paper, a textbook or someone else\'s worksheet cannot be published here.');
      } else if (form === 'A') say.push(a === 0 ? `Still the first test. Now at least ${FEWEST_QUESTIONS} questions for this skill: "${skill.label}".` : `Another question for the first test, on this skill: "${skill.label}".`);
      else if (draft.forms.B.length === 0) {
        say.push('Now the second test. It needs different questions on the same things, so that nobody can pass it by remembering the first.', `The first test has ${count(a, 'question')} for "${skill.label}". Write ${a} different ${a === 1 ? 'one' : 'ones'}.`, 'Half the table takes this test first and the other one second. That way an easier test helps both sides equally.');
      } else say.push(`The second test needs ${a - b} more for this skill: "${skill.label}".`);
      return {
        part,
        kind: 'question',
        say,
        form: ordinal(form),
        mistakes: (draft.mistakes ?? []).map((code) => ({ value: code.id, label: code.label })),
        chips: form === 'A' && a >= FEWEST_QUESTIONS && a >= b && !draft.enough.includes(id) ? [{ value: 'enough', label: 'That is enough for this skill' }] : [],
        evidence: whyFor(name, draft),
      };
    }
    case 'balance': {
      const [first] = uneven(draft);
      const choices = { ...BALANCE_WORDS };
      // A claim that was carried over stays whole, so a mistake in it cannot be set aside.
      if ((draft.claimed ?? []).length <= 1 || draft.from) delete choices.watch;
      if (first.a < FEWEST_QUESTIONS) delete choices.second;
      return {
        part,
        kind: 'choice',
        say: [
          `One thing to settle. You expect fewer learners to make this mistake: "${first.label}".`,
          `The first test has ${count(first.a, 'question')} with a wrong answer that shows it, and the second has ${first.b}. A claim needs the same number on both tests, and at least ${FEWEST_QUESTIONS}.`,
          'You can also add or remove single questions on the page.',
        ],
        chips: chipsOf(choices),
      };
    }
    case 'prompts': {
      const few = tooFew(draft);
      const say = [];
      if (draft.prompts.length === 0) {
        say.push(
          'Now the prompts of the debrief. A prompt is something you ask every learner, in the same words, before the teaching and again after it.',
          'Write one that gets a learner to explain or describe, such as "Talk me through how you would start". Then say what an answer could show.',
          `Each thing in your claim needs at least ${FEWEST_PROMPTS} prompts that could show it. A debrief can have up to ${MAX_PROMPTS} prompts, and a short one is kinder to the person who codes it.`,
          'The same prompts are asked both times, so some of a gain can come from having been asked before. The result says so.',
          'Use prompts you wrote yourself. They are part of the public plan, and nothing in a debrief is sealed.',
        );
      } else {
        say.push(few.length > 0 || draft.prompts_done ? 'Another prompt for the debrief.' : 'Another prompt, or say that is all.');
        for (const code of few) say.push(`"${code.label}" is in your claim and needs ${count(FEWEST_PROMPTS - code.prompts, 'more prompt')} that could show it.`);
      }
      return {
        part,
        kind: 'prompt',
        say,
        codes: codesOf(draft).map((code) => ({ value: code.id, label: code.label, note: (draft.claimed ?? []).includes(code.id) ? 'in your claim' : '' })),
        chips: draft.prompts.length > 0 && few.length === 0 ? [{ value: 'enough', label: 'That is all my prompts' }] : [],
        evidence: whyFor(name, draft),
      };
    }
    case 'teaching':
      return {
        part,
        kind: 'lines',
        say: [
          `Now the teaching, which comes between the two ${roundsOf(draft)}. What will you do, and for how long? One step on each line, with its minutes after a comma.`,
          ...(draft.from ? [draft.from.teaching.length > 0 ? 'The steps of the lesson you started from are filled in. Rewrite the step your change touches, and leave the others as they are.' : 'The lesson you started from did not say how it was taught.'] : []),
          'Skip this if you would rather not say yet.',
        ],
        label: 'One step on each line',
        hint: 'worked example, 15',
        value: (draft.teaching ?? draft.from?.teaching ?? []).map(lineOf).join('\n'),
        chips: [{ value: 'skip', label: 'Skip this' }],
        evidence: whyFor(name, draft),
      };
    case 'retest': {
      const earlier = draft.from ? draft.from.retest : null;
      const gaps = [...new Set([...(earlier ? [earlier] : []), 7, 14, 28])];
      return {
        part,
        kind: 'text',
        say: [
          told(draft) ? 'Do you want to debrief once more after a gap? What a learner can say at the end of a lesson is not always what stuck.' : 'Do you want to test once more after a gap? What a learner can do at the end of a lesson is not always what stuck.',
          ...(earlier === null
            ? []
            : [earlier > 0 ? `The lesson you started from ${told(draft) ? 'debriefed' : 'tested'} again after ${count(earlier, 'day')}. With the same gap, the later results can be set side by side too.` : `The lesson you started from had no later ${told(draft) ? 'debrief' : 'test'}.`]),
        ],
        label: told(draft) ? 'Days before the later debrief' : 'Days before the later test',
        hint: 'Or type a number of days',
        value: '',
        chips: [...gaps.map((days) => ({ value: String(days), label: `After ${days} days` })), { value: 'none', label: told(draft) ? 'No later debrief' : 'No later test' }],
        evidence: whyFor(name, draft),
      };
    }
    case 'licence':
      return {
        part,
        kind: 'choice',
        say: [
          'May other people copy and change your lesson, as long as they credit you? That is how a lesson gets tried at another table.',
          told(draft) ? 'Your prompts are public either way: they are part of the plan.' : 'Your test questions stay sealed either way.',
          ...(draft.from ? ['The lesson you started from is credited either way: your plan names its trial.'] : []),
        ],
        chips: chipsOf(LICENCE_WORDS),
      };
    case 'author':
      return { part, kind: 'text', say: ['Last one. What name should be shown as the author? A pen name is fine.'], label: 'The author', hint: 'A name, or leave it out', value: draft.author ?? '', chips: [{ value: 'skip', label: 'Leave it out' }] };
    default:
      return { part, kind: 'done', say: ['That is every question answered.'] };
  }
}

// What the script says when a draft is begun from a lesson that has been tried.
function welcome(seed) {
  const debrief = seed.way === 'debrief';
  return [
    `You are starting from "${seed.title}"${seed.author ? `, by ${seed.author}` : ''}.`,
    `Carried over as they are: what a learner should be able to do, the mistakes to look for${debrief ? ', the claim and the prompts of the debrief' : ' and the claim'}. They stay the same so that your result can be set beside the earlier one.`,
    debrief
      ? 'The same prompts will be asked at your table.'
      : 'Its test questions are sealed and are not copied. You will write two short tests of your own on the same things, so the two results can be compared only roughly.',
    'Your plan will name the trial you started from. That is the credit to its author.',
  ];
}

// The name of a language in English, or its tag where the runtime has no name for it.
function languageWord(tag) {
  try {
    return new Intl.DisplayNames(['en-GB'], { type: 'language' }).of(tag) ?? tag;
  } catch {
    return tag;
  }
}

const nextVersion = (parent) => {
  const found = /^(.*?)(\d{1,6})$/.exec(parent);
  return found ? found[1] + String(Number(found[2]) + 1) : `${parent}-2`;
};

// The plan a draft stands for, in the shape that registration takes. A draft that is not
// finished gives a plan with holes in it, which the checker will name.
export function planOf(draft) {
  // A lesson started from another keeps that lesson's id and its list of codes, and names the
  // trial it was started from. Run as it was, it keeps the version too.
  const source = draft.from;
  const lessonId = source ? source.lesson.id : slugOf(draft.title ?? '', 'lesson');
  const version = source ? (draft.kind === 'changed' ? nextVersion(source.lesson.version) : source.lesson.version) : draft.kind === 'changed' && draft.parent ? nextVersion(draft.parent) : '1';
  const itemsOf = (form) =>
    draft.forms[form].map((question, at) => {
      const shown = [...new Set(question.wrong.filter(Boolean))];
      return { id: `${form.toLowerCase()}${at + 1}`, prompt: question.prompt, options: question.options, key: question.key, codes: [question.skill, ...shown], ...(shown.length > 0 ? { wrong_codes: question.wrong } : {}) };
    });
  return {
    protocol: PROTOCOL,
    title: draft.title,
    ...(draft.author ? { author: draft.author } : {}),
    lesson: {
      id: lessonId,
      version,
      ...(draft.kind === 'changed' ? { parent: draft.parent, twist: draft.twist } : {}),
      ...(source ? { made_from: source.trial } : {}),
      ...(draft.licence ? { licence: draft.licence } : {}),
    },
    taxonomy: {
      id: source ? source.taxonomy.id : lessonId,
      version: source ? source.taxonomy.version : '1',
      codes: codesOf(draft).map((code) => ({ id: code.id, label: code.label, kind: code.kind, ...(code.description ? { description: code.description } : {}) })),
    },
    claim: { statement: draft.statement, primary_codes: draft.claimed ?? [] },
    table: { age_band: draft.age_band, setting: draft.setting, language_of_teaching: draft.language, planned_size: draft.size, device: draft.device },
    design: { forms: told(draft) ? 'same' : 'crossed', comparison: 'none', ...(draft.retest ? { retest_after_days: draft.retest } : {}) },
    marking: { method: told(draft) ? 'debrief' : 'self' },
    ...(draft.teaching && draft.teaching.length > 0 ? { teaching: draft.teaching.map((step) => ({ codes: step.codes ?? draft.claimed ?? [], move: step.move, ...(step.minutes ? { minutes: step.minutes } : {}) })) } : {}),
    // A debrief has prompts where a tested plan has two forms of questions.
    ...(told(draft)
      ? { debrief: { prompts: draft.prompts.map((prompt, at) => ({ id: prompt.id ?? `p${at + 1}`, prompt: prompt.prompt, codes: prompt.codes })) } }
      : { tests: { A: { items: itemsOf('A') }, B: { items: itemsOf('B') } } }),
  };
}

const MILESTONES = [
  (draft) => draft.title !== null,
  (draft) => draft.way !== null && draft.age_band !== null && draft.setting !== null && draft.size !== null && draft.device !== null && draft.language !== null,
  (draft) => draft.skills !== null,
  (draft) => draft.mistakes !== null,
  (draft) => draft.claimed !== null && draft.statement !== null,
  (draft) => draft.kind === 'new' || draft.kind === 'same' || (draft.kind === 'changed' && draft.parent !== null && draft.twist !== null),
  // The first test is whole or, in a debrief, every claim has the prompts it needs.
  (draft, step) => (told(draft) ? draft.prompts.length > 0 && tooFew(draft).length === 0 : ORDER.indexOf(nameOf(step)) > ORDER.indexOf('first-test')),
  // Both tests are whole and even or, in a debrief, the author has called the prompts enough.
  (draft, step) => ORDER.indexOf(nameOf(step)) > ORDER.indexOf('prompts'),
  (draft) => draft.teaching !== null,
  (draft) => draft.retest !== null,
  (draft) => draft.licence !== null,
  (draft) => draft.author !== null,
];

// One turn of the conversation. `input` may carry:
//   draft     the draft so far
//   say       what the person typed or picked
//   question  one question from the page's form: { prompt, right, wrong: [{ text, shows }] }
//   prompt    one prompt of a debrief from the page's form: { prompt, codes: [ids] }
//   step      a step to open again, or the step being answered
//   remove    { form: "A" or "B", at: position }, to take one question out, or
//             { prompt: position }, to take one prompt out
//   start     true, to begin a new draft from the tried lesson in `source`
//   source    { trial, plan }: the listed lesson the draft was started from, or is to be
//             started from. The service reads it from the list of trials on every turn and
//             puts it here itself. Whatever a browser sends in its place is thrown away.
export function turn(input) {
  const from = isObject(input) ? { ...input } : {};
  if (typeof from.say === 'string') from.say = from.say.slice(0, MAX_SAY);
  const seed = seedFrom(from.source);
  // A turn that asks to start from a lesson does that and nothing else, whether or not it can.
  const beginning = from.start === true;
  const starting = beginning && seed !== null;
  const draft = starting ? tidyDraft({ from: { trial: seed.trial } }, seed) : tidyDraft(from.draft, seed);
  const reply = [];
  let ok = true;
  let touched = null;

  if (starting) {
    // A new draft, begun from a lesson that has been tried. Nothing else in this turn is read.
    reply.push(...welcome(seed));
    if (isObject(from.draft) && text(from.draft.title, 3, 140) !== null) reply.push('The draft you had before is set aside. Undo brings it back.');
    touched = 'lesson';
  } else if (beginning) {
    ok = false;
    reply.push('That lesson cannot be started from here.');
  } else if (draft.from === null && isObject(from.draft) && isObject(from.draft.from)) {
    reply.push(
      'The lesson this draft was started from could not be read from the list of trials. Its lists, its claim and its prompts have been taken out of the draft, with any test questions written for them, and the draft no longer names it.',
      'Your answers about your own table are kept.',
    );
  } else if (isObject(from.remove) && FORM_NAMES.includes(from.remove.form) && Number.isInteger(from.remove.at) && draft.forms[from.remove.form][from.remove.at]) {
    draft.forms[from.remove.form].splice(from.remove.at, 1);
    reply.push('That question was removed.');
    touched = from.remove.form === 'A' ? 'first-test' : 'second-test';
  } else if (isObject(from.remove) && Number.isInteger(from.remove.prompt) && draft.prompts[from.remove.prompt]) {
    if (draft.from) reply.push('The prompts were carried over from the lesson you started from, and stay as they are.');
    else {
      draft.prompts.splice(from.remove.prompt, 1);
      if (draft.prompts.length === 0) draft.prompts_done = false;
      reply.push('That prompt was removed.');
      touched = 'prompts';
    }
  }

  let step = !beginning && canReopen(draft, from.step) ? from.step : stepOf(draft);
  const answered = !beginning && (typeof from.say === 'string' || isObject(from.question) || isObject(from.prompt));
  if (answered && step !== 'done') {
    const [name, id] = step.split('/');
    const claimedBefore = (draft.claimed ?? []).join(' ');
    const questionsBefore = draft.forms.A.length + draft.forms.B.length;
    const promptsBefore = draft.prompts.length;
    const skill = (draft.skills ?? []).find((code) => code.id === id);
    const outcome =
      name === 'first-test' || name === 'second-test'
        ? addQuestions(draft, name === 'first-test' ? 'A' : 'B', skill, from)
        : name === 'prompts'
          ? addPrompts(draft, from)
          : HANDLERS[name](draft, { say: from.say ?? '' });
    ok = outcome.ok;
    reply.push(...outcome.reply);
    if (ok) {
      // An answer can leave things behind that no longer fit. Tidy them away, and say so.
      const grew = name === 'first-test' || name === 'second-test' ? draft.forms.A.length + draft.forms.B.length - questionsBefore : 0;
      const more = name === 'prompts' ? draft.prompts.length - promptsBefore : 0;
      Object.assign(draft, tidyDraft(draft, seed));
      const lost = questionsBefore + grew - (draft.forms.A.length + draft.forms.B.length);
      if (lost > 0 && !told(draft)) reply.push(`${count(lost, 'question')} belonged to a skill that is no longer on the list, so ${lost === 1 ? 'it was' : 'they were'} removed.`);
      const fewer = promptsBefore + more - draft.prompts.length;
      if (fewer > 0 && told(draft)) reply.push(`${count(fewer, 'prompt')} could show only things that are no longer on your lists, so ${fewer === 1 ? 'it was' : 'they were'} removed.`);
      if (draft.claimed === null && draft.skills !== null && draft.mistakes !== null && codesOf(draft).length === 1) {
        draft.claimed = [codesOf(draft)[0].id];
        reply.push('With one thing on the list, that one is your claim.');
      }
      if (claimedBefore !== '' && (draft.claimed ?? []).join(' ') !== claimedBefore && draft.statement !== null && !draft.statement_auto && name !== 'statement') {
        draft.statement = null;
        reply.push('The claim changed, so its sentence is asked for again.');
      }
      if (draft.statement_auto) draft.statement = suggestedStatement(draft);
      touched = PART_OF[name];
      step = stepOf(draft);
    }
  }

  const out = { draft, step, ok, reply, touched, reopened: step !== stepOf(draft), ask: askFor(step, draft), progress: { done: MILESTONES.filter((reached) => reached(draft, stepOf(draft))).length, of: MILESTONES.length } };
  if (stepOf(draft) === 'done') {
    const plan = planOf(draft);
    const { errors, warnings } = checkPlan(plan);
    out.check = { ok: errors.length === 0, problems: errors, warnings };
    if (errors.length === 0) out.plan = plan;
    if (step === 'done') {
      // The last answer is in, so the part of the page to look at is the check.
      out.touched = 'check';
      out.ask.say = errors.length === 0
        ? [
            'That is a whole plan, and it passes the same check that registration uses.',
            `Nothing has been registered: registration is not open to everyone yet. You can download the plan, or change ${draft.from ? 'your own answers' : 'any part of it'} on the page.`,
          ]
        : ['That is every question answered, but the plan does not pass the check yet. The page lists what to put right.'];
    }
  }
  return out;
}
