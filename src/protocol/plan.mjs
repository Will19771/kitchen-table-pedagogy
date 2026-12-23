// A trial's plan: what is checked before a trial is registered, how the plan is frozen, and
// how answers to a test we serve, or a coder's ticks on a debrief, become codes.
//
// The check is strict on purpose. A plan may hold only the parts named here, so there is no
// loose field where a learner's name or work could travel.

import { hashOf, isCode, readCode, slug } from './canonical.mjs';

export const PROTOCOL = 'ktp-trial/0.1';
// A trial's id has this many letters and digits.
export const TRIAL_ID_LENGTH = 10;
// The licences under which a listed lesson may be copied and changed by someone else, with
// credit to its author. One for now: the one the builder offers.
export const COPYING_LICENCES = ['CC-BY-4.0'];
export const AGE_BANDS = ['under-13', '13-17', 'adult', 'mixed'];
export const SETTINGS = ['home', 'school', 'university', 'work', 'community', 'online'];
export const DEVICES = ['phone', 'computer', 'mixed'];
export const CLOCKS = ['phone', 'app', 'estimate'];
export const FORMS = ['A', 'B', 'C'];
export const MAX_PRIMARY = 5;

// A debrief is coded by hand, one learner at a time, so it has to stay short. Starting values.
export const MAX_PROMPTS = 20;
export const MAX_CODES_PER_PROMPT = 6;
// A taster is a few public questions that help a learner find a lesson. It is not a test.
export const FEWEST_TASTER = 2;
export const MAX_TASTER = 8;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value, min, max) => typeof value === 'string' && value.trim().length >= min && value.length <= max;
const isWhole = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const tidy = (value) => value.trim().replace(/\s+/g, ' ');

export function checkPlan(input) {
  const errors = [];
  const warnings = [];
  const need = (ok, message) => {
    if (!ok) errors.push(message);
    return ok;
  };
  const known = (where, object, allowed) => {
    for (const key of Object.keys(object)) {
      need(allowed.includes(key), `${where} has a part the protocol does not know: "${key}".`);
    }
  };
  const part = (name, allowed) => {
    if (!need(isObject(input[name]), `"${name}" is missing.`)) return {};
    known(`"${name}"`, input[name], allowed);
    return input[name];
  };

  if (!isObject(input)) return { errors: ['The plan must be a JSON object.'], warnings, plan: null, tests: null };
  known('The plan', input, [
    'protocol', 'title', 'author', 'lesson', 'taxonomy', 'claim', 'table', 'design', 'marking', 'dose', 'teaching', 'tests', 'debrief', 'taster', 'supersedes',
  ]);
  need(input.protocol === PROTOCOL, `"protocol" must be "${PROTOCOL}".`);
  need(isText(input.title, 3, 140), '"title" must be 3 to 140 characters.');
  if (input.author !== undefined) {
    need(isText(input.author, 1, 80), '"author" must be 1 to 80 characters. It is shown in public, so a pen name is fine.');
  }
  if (input.supersedes !== undefined) need(isText(input.supersedes, 4, 40), '"supersedes" must be the id of an earlier trial.');

  // The lesson and its place in the family tree.
  const lesson = part('lesson', ['id', 'version', 'parent', 'twist', 'made_from', 'licence', 'url']);
  need(slug(lesson.id), '"lesson.id" must be lower-case words joined by dashes, such as "fractions-as-division".');
  need(isText(lesson.version, 1, 40), '"lesson.version" is missing.');
  if (lesson.parent !== undefined) {
    need(isText(lesson.parent, 1, 40), '"lesson.parent" must name the version this one was made from.');
    need(isText(lesson.twist, 10, 400), 'A version with a parent needs "lesson.twist": one sentence saying what changed and what you expect, 10 to 400 characters.');
  } else if (lesson.twist !== undefined) {
    need(isText(lesson.twist, 10, 400), '"lesson.twist" must be 10 to 400 characters.');
  }
  // The listed trial this lesson was started from, if it was started from one. Naming it is
  // how the first author is credited. The shape is checked here. Whether that trial is listed
  // and may be copied is checked against the registry: see madeFromProblems below.
  let madeFrom;
  if (lesson.made_from !== undefined) {
    madeFrom = typeof lesson.made_from === 'string' && lesson.made_from.length <= 40 ? readCode(lesson.made_from) : '';
    need(isCode(madeFrom, TRIAL_ID_LENGTH), `"lesson.made_from" must be the id of the listed trial this lesson was started from: ${TRIAL_ID_LENGTH} letters and digits.`);
    if (lesson.parent === undefined) need(lesson.twist === undefined, 'A plan with "lesson.made_from" and no "lesson.parent" is a lesson run again as it was, so "lesson.twist" must be left out.');
  }
  if (lesson.licence !== undefined) need(isText(lesson.licence, 2, 40), '"lesson.licence" must name a licence, such as "CC-BY-4.0".');
  if (lesson.url !== undefined) need(isText(lesson.url, 9, 300) && /^https:\/\//.test(lesson.url), '"lesson.url" must start with https://.');

  // The author's taxonomy of success: the things a test can show, each with a direction.
  const taxonomy = part('taxonomy', ['id', 'version', 'codes']);
  need(slug(taxonomy.id), '"taxonomy.id" must be lower-case words joined by dashes.');
  need(isText(taxonomy.version, 1, 40), '"taxonomy.version" is missing.');
  const kinds = new Map();
  const codes = [];
  if (need(Array.isArray(taxonomy.codes) && taxonomy.codes.length >= 1 && taxonomy.codes.length <= 60, '"taxonomy.codes" must list 1 to 60 codes.')) {
    taxonomy.codes.forEach((code, index) => {
      const where = `Code ${index + 1}`;
      if (!need(isObject(code), `${where} must be an object.`)) return;
      known(where, code, ['id', 'label', 'kind', 'description']);
      const fine = [
        need(slug(code.id), `${where}: "id" must be lower-case words joined by dashes.`),
        need(isText(code.label, 3, 120), `${where}: "label" must be 3 to 120 characters.`),
        need(code.kind === 'success' || code.kind === 'error', `${where}: "kind" must be "success" (more is better) or "error" (fewer is better).`),
        need(code.description === undefined || isText(code.description, 1, 400), `${where}: "description" must be at most 400 characters.`),
      ].every(Boolean);
      if (!fine) return;
      if (!need(!kinds.has(code.id), `The code "${code.id}" is listed twice.`)) return;
      kinds.set(code.id, code.kind);
      codes.push({ id: code.id, label: tidy(code.label), kind: code.kind, ...(code.description ? { description: tidy(code.description) } : {}) });
    });
  }
  const isCodeList = (list, min, max) =>
    Array.isArray(list) && list.length >= min && list.length <= max && new Set(list).size === list.length && list.every((id) => kinds.has(id));

  // The claim, made before anyone is tested.
  const claim = part('claim', ['statement', 'primary_codes']);
  need(isText(claim.statement, 10, 400), '"claim.statement" must say in 10 to 400 characters what you expect to change.');
  const primaryFine = need(
    isCodeList(claim.primary_codes, 1, MAX_PRIMARY),
    `"claim.primary_codes" must name 1 to ${MAX_PRIMARY} codes from the taxonomy. These are the codes the result will give a verdict on.`,
  );
  const primary = primaryFine ? claim.primary_codes : [];

  // The table: plain facts about the group, never about a person.
  const table = part('table', ['age_band', 'setting', 'language_of_teaching', 'planned_size', 'device']);
  need(AGE_BANDS.includes(table.age_band), `"table.age_band" must be one of: ${AGE_BANDS.join(', ')}.`);
  need(SETTINGS.includes(table.setting), `"table.setting" must be one of: ${SETTINGS.join(', ')}.`);
  need(isText(table.language_of_teaching, 2, 12) && /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(table.language_of_teaching), '"table.language_of_teaching" must be a language tag such as "en" or "pt-BR".');
  need(isWhole(table.planned_size, 1, 2000), '"table.planned_size" must be a whole number from 1 to 2000.');
  need(DEVICES.includes(table.device), `"table.device" must be one of: ${DEVICES.join(', ')}.`);

  const design = input.design === undefined ? {} : part('design', ['forms', 'retest_after_days', 'comparison']);
  // A debrief has no forms: the same prompts are asked each time.
  const told = isObject(input.marking) && input.marking.method === 'debrief';
  const forms = design.forms ?? (told ? 'same' : 'crossed');
  if (told) need(forms === 'same', 'A debrief asks the same prompts each time, so "design.forms" must be left out, or be "same".');
  else need(forms === 'crossed' || forms === 'fixed', '"design.forms" must be "crossed" (half the table takes each form first) or "fixed".');
  if (design.retest_after_days !== undefined) need(isWhole(design.retest_after_days, 1, 365), '"design.retest_after_days" must be a whole number of days from 1 to 365.');
  const comparison = design.comparison ?? 'none';
  need(comparison === 'none' || comparison === 'parent', '"design.comparison" must be "none" or "parent".');
  if (comparison === 'parent') need(lesson.parent !== undefined, 'A comparison with the parent needs "lesson.parent".');

  const marking = part('marking', ['method', 'second_marker_share']);
  need(
    marking.method === 'self' || marking.method === 'external' || marking.method === 'debrief',
    '"marking.method" must be "self" (questions with a key, marked by the test page), "external" (a marker or an app sends codes) or "debrief" (fixed prompts, answered aloud or in writing and coded by a person other than the learner).',
  );
  if (marking.second_marker_share !== undefined) {
    need(marking.method === 'external', '"marking.second_marker_share" only applies to external marking.');
    need(typeof marking.second_marker_share === 'number' && marking.second_marker_share >= 0 && marking.second_marker_share <= 1, '"marking.second_marker_share" must be a share from 0 to 1.');
  }

  let dose;
  if (input.dose !== undefined) {
    const given = part('dose', ['description', 'min_minutes', 'clock']);
    need(isText(given.description, 3, 200), '"dose.description" must say in 3 to 200 characters how much use is intended.');
    need(isWhole(given.min_minutes, 1, 100000), '"dose.min_minutes" must be a whole number of minutes.');
    need(CLOCKS.includes(given.clock), `"dose.clock" must say which clock counts: ${CLOCKS.join(', ')}.`);
    dose = { description: given.description, min_minutes: given.min_minutes, clock: given.clock };
  }

  let teaching;
  if (input.teaching !== undefined && need(Array.isArray(input.teaching) && input.teaching.length <= 30, '"teaching" must be a list of at most 30 steps.')) {
    teaching = [];
    input.teaching.forEach((step, index) => {
      const where = `Teaching step ${index + 1}`;
      if (!need(isObject(step), `${where} must be an object.`)) return;
      known(where, step, ['codes', 'move', 'minutes']);
      const fine = [
        need(isCodeList(step.codes, 1, 10), `${where}: "codes" must name codes from the taxonomy.`),
        need(slug(step.move), `${where}: "move" must be lower-case words joined by dashes, such as "worked-example".`),
        need(step.minutes === undefined || isWhole(step.minutes, 1, 6000), `${where}: "minutes" must be a whole number.`),
      ].every(Boolean);
      if (fine) teaching.push({ codes: step.codes, move: step.move, ...(step.minutes ? { minutes: step.minutes } : {}) });
    });
  }

  // The tests. Sealed: they are stored, hashed and served, and never shown with the plan.
  let tests = null;
  if (marking.method === 'self') {
    if (need(isObject(input.tests), 'Self-marked trials need "tests" with a form A and a form B.')) {
      known('"tests"', input.tests, FORMS);
      need(isObject(input.tests.A) && isObject(input.tests.B), '"tests" needs both form A and form B, so that the second test is on fresh material.');
      tests = {};
      for (const name of FORMS) {
        if (input.tests[name] === undefined) continue;
        const form = checkForm(input.tests[name], `Form ${name}`, kinds, need, known);
        if (form) tests[name] = form;
      }
      const chances = summarise(tests);
      const names = Object.keys(tests);
      for (const code of kinds.keys()) {
        const counts = names.map((name) => chances[name].chances[code] ?? 0);
        const same = counts.every((count) => count === counts[0]);
        const spelled = names.map((name, index) => `form ${name} gives ${counts[index]}`).join(', ');
        if (primary.includes(code)) {
          need(same && counts[0] >= 2, `For "${code}", ${spelled} chances. A code you make a claim about needs the same number on every form, and at least 2.`);
        } else if (!same) {
          warnings.push(`For "${code}", ${spelled} chances. The forms are not parallel for this code, so read its result with care.`);
        }
      }
    }
  } else if (marking.method === 'external') {
    need(input.tests === undefined, 'With external marking the tests stay with the marker or the app, so "tests" must be left out.');
  }

  // A debrief in place of a test, for a skill that cannot be tested on a screen. Its prompts
  // are fixed here, before anyone is taught, and are part of the public plan: every learner
  // hears them before the teaching, so there is nothing to seal.
  let debrief;
  if (marking.method === 'debrief') {
    need(input.tests === undefined, 'A debrief has prompts, not questions with a key, so "tests" must be left out.');
    const given = part('debrief', ['prompts']);
    debrief = isObject(input.debrief) ? checkPrompts(given.prompts, kinds, need, known) : null;
    if (debrief) {
      const chances = chancesOf(debrief.prompts);
      for (const code of kinds.keys()) {
        const count = chances[code] ?? 0;
        if (primary.includes(code)) {
          need(count >= 2, `For "${code}", ${count} ${count === 1 ? 'prompt gives' : 'prompts give'} a chance to show it. A code you make a claim about needs at least 2.`);
        } else if (count === 0) {
          warnings.push(`No prompt gives a chance to show "${code}", so the result will have nothing to say about it.`);
        }
      }
    }
  } else {
    need(input.debrief === undefined, '"debrief" belongs only in a plan whose "marking.method" is "debrief".');
  }

  // A taster: a few public questions on the plan's own codes, which anyone may answer to see
  // whether this lesson is for them. It is shown to everyone, so it is no part of the measure,
  // and it may not give away a sealed question.
  let taster;
  if (input.taster !== undefined) {
    if (need(isObject(input.taster), '"taster" must be an object with "items".')) {
      const form = checkForm(input.taster, 'The taster', kinds, need, known);
      if (form && need(form.items.length >= FEWEST_TASTER && form.items.length <= MAX_TASTER, `The taster must have ${FEWEST_TASTER} to ${MAX_TASTER} questions.`)) {
        const sealed = new Set(Object.values(tests ?? {}).flatMap((sealedForm) => sealedForm.items.map((item) => item.prompt.toLowerCase())));
        const given = form.items.filter((item) => sealed.has(item.prompt.toLowerCase())).length;
        if (need(given === 0, `${given === 1 ? '1 taster question is' : `${given} taster questions are`} also in a test. A taster is public, so it must not repeat a sealed question.`)) taster = form;
      }
    }
  }

  if (errors.length > 0) return { errors, warnings, plan: null, tests: null };

  const plan = {
    protocol: PROTOCOL,
    title: tidy(input.title),
    ...(input.author ? { author: tidy(input.author) } : {}),
    ...(input.supersedes ? { supersedes: input.supersedes } : {}),
    lesson: {
      id: lesson.id,
      version: lesson.version,
      ...(lesson.parent ? { parent: lesson.parent } : {}),
      ...(lesson.twist ? { twist: tidy(lesson.twist) } : {}),
      ...(madeFrom ? { made_from: madeFrom } : {}),
      ...(lesson.licence ? { licence: lesson.licence } : {}),
      ...(lesson.url ? { url: lesson.url } : {}),
    },
    taxonomy: { id: taxonomy.id, version: taxonomy.version, codes },
    claim: { statement: tidy(claim.statement), primary_codes: primary },
    table: {
      age_band: table.age_band,
      setting: table.setting,
      language_of_teaching: table.language_of_teaching,
      planned_size: table.planned_size,
      device: table.device,
    },
    design: { forms, comparison, ...(design.retest_after_days ? { retest_after_days: design.retest_after_days } : {}) },
    marking: { method: marking.method, ...(marking.second_marker_share !== undefined ? { second_marker_share: marking.second_marker_share } : {}) },
    ...(dose ? { dose } : {}),
    ...(teaching ? { teaching } : {}),
    ...(debrief ? { debrief } : {}),
    ...(taster ? { taster } : {}),
  };
  return { errors, warnings, plan, tests };
}

const sameCodes = (one, other) => {
  if (one.length !== other.length) return false;
  const byId = new Map(other.map((code) => [code.id, code]));
  return one.every((code) => {
    const twin = byId.get(code.id);
    return twin !== undefined && twin.kind === code.kind && twin.label === code.label && (twin.description ?? '') === (code.description ?? '');
  });
};

// A lesson run again as it was: its plan names the trial it was started from and no parent.
export const isRerun = (plan) => plan.lesson.made_from !== undefined && plan.lesson.parent === undefined;

// A plan that names the trial it was started from is checked against that trial. `source` is
// the plan of the listed trial with that id, or null if there is none. The trial has to be
// listed, its author has to have said that the lesson may be copied, and the two plans have
// to be about the same lesson: either the same version run again as it was, or a new version
// that names the old one as its parent. Returns what to put right, in plain words.
export function madeFromProblems(plan, source) {
  if (!source) return ['"lesson.made_from" must name a trial that is listed in public.'];
  // Every run of a lesson names the trial that first set it out, so that the credit goes to
  // the person who made the lesson and every run of it can be found from one page.
  if (isRerun(source)) {
    return [`The trial named in "lesson.made_from" was itself a lesson run again as it was. Name the trial it was started from instead: "${source.lesson.made_from}".`];
  }
  const problems = [];
  const { lesson, taxonomy } = plan;
  if (!COPYING_LICENCES.includes(source.lesson.licence)) {
    problems.push('The author of the trial named in "lesson.made_from" has not said that the lesson may be copied, so a plan cannot be made from it.');
  }
  if (lesson.id !== source.lesson.id) problems.push(`"lesson.id" must be "${source.lesson.id}", the lesson of the trial named in "lesson.made_from".`);
  if (lesson.parent === undefined) {
    if (lesson.version !== source.lesson.version) {
      problems.push(`A lesson run again as it was keeps its version, so "lesson.version" must be "${source.lesson.version}". A changed version needs "lesson.parent" and "lesson.twist" as well.`);
    }
  } else {
    if (lesson.parent !== source.lesson.version) problems.push(`"lesson.parent" must be "${source.lesson.version}", the version of the trial named in "lesson.made_from".`);
    if (lesson.version === source.lesson.version) problems.push('A changed version needs a "lesson.version" of its own, different from the one it was made from.');
  }
  if (taxonomy.id === source.taxonomy.id && taxonomy.version === source.taxonomy.version && !sameCodes(taxonomy.codes, source.taxonomy.codes)) {
    problems.push('The taxonomy has the id and version of the one it was made from, so it must list the same codes, with the same labels, kinds and descriptions. A changed list needs a "taxonomy.version" of its own.');
  }
  return problems;
}

function checkPrompts(input, kinds, need, known) {
  if (!need(Array.isArray(input) && input.length >= 1 && input.length <= MAX_PROMPTS, `"debrief.prompts" must list 1 to ${MAX_PROMPTS} prompts.`)) return null;
  const seen = new Set();
  const prompts = [];
  input.forEach((prompt, index) => {
    const at = `Prompt ${index + 1}`;
    if (!need(isObject(prompt), `${at} must be an object.`)) return;
    known(at, prompt, ['id', 'prompt', 'codes']);
    const codesFine =
      Array.isArray(prompt.codes) && prompt.codes.length >= 1 && prompt.codes.length <= MAX_CODES_PER_PROMPT && new Set(prompt.codes).size === prompt.codes.length && prompt.codes.every((id) => kinds.has(id));
    const fine = [
      need(slug(prompt.id) && !seen.has(prompt.id), `${at}: "id" must be lower-case words joined by dashes, and different from the other prompts.`),
      need(isText(prompt.prompt, 3, 300), `${at}: "prompt" must be 3 to 300 characters.`),
      need(codesFine, `${at}: "codes" must name 1 to ${MAX_CODES_PER_PROMPT} codes from the taxonomy: the things an answer to this prompt could show.`),
    ].every(Boolean);
    if (!fine) return;
    seen.add(prompt.id);
    prompts.push({ id: prompt.id, prompt: tidy(prompt.prompt), codes: prompt.codes });
  });
  return prompts.length === input.length ? { prompts } : null;
}

// How many prompts give a chance to show each code.
export function chancesOf(prompts) {
  const chances = {};
  for (const prompt of prompts) for (const code of prompt.codes) chances[code] = (chances[code] ?? 0) + 1;
  return chances;
}

// Turn one coded debrief into counts. `shown` holds, for each prompt, the codes the coder
// ticked. Each prompt gives one chance for each code it names, and a tick is one showing.
// Nothing the learner said comes near this function: it is given ticks and returns counts.
export function codeDebrief(prompts, shown) {
  const tally = new Map();
  for (const prompt of prompts) {
    const ticked = new Set(shown[prompt.id] ?? []);
    for (const code of prompt.codes) {
      const entry = tally.get(code) ?? { code, opportunities: 0, count: 0 };
      entry.opportunities += 1;
      if (ticked.has(code)) entry.count += 1;
      tally.set(code, entry);
    }
  }
  return [...tally.values()];
}

function checkForm(input, where, kinds, need, known) {
  known(where, input, ['items']);
  if (!need(Array.isArray(input.items) && input.items.length >= 1 && input.items.length <= 80, `${where} must have 1 to 80 items.`)) return null;
  const seen = new Set();
  const items = [];
  input.items.forEach((item, index) => {
    const at = `${where}, item ${index + 1}`;
    if (!need(isObject(item), `${at} must be an object.`)) return;
    known(at, item, ['id', 'prompt', 'options', 'key', 'codes', 'wrong_codes']);
    const optionsFine = Array.isArray(item.options) && item.options.length >= 2 && item.options.length <= 6 && item.options.every((option) => isText(option, 1, 300));
    const codesFine = Array.isArray(item.codes) && item.codes.length >= 1 && item.codes.length <= 4 && new Set(item.codes).size === item.codes.length && item.codes.every((id) => kinds.has(id));
    const fine = [
      need(slug(item.id) && !seen.has(item.id), `${at}: "id" must be lower-case words joined by dashes, and different from the other items on the form.`),
      need(isText(item.prompt, 3, 600), `${at}: "prompt" must be 3 to 600 characters.`),
      need(optionsFine, `${at}: "options" must be 2 to 6 answers of 1 to 300 characters.`),
      need(optionsFine && new Set(item.options.map(tidy)).size === item.options.length, `${at}: two options are the same.`),
      need(optionsFine && isWhole(item.key, 0, item.options.length - 1), `${at}: "key" must be the position of the right answer, counting from 0.`),
      need(codesFine, `${at}: "codes" must name 1 to 4 codes from the taxonomy.`),
    ].every(Boolean);
    if (!fine) return;
    seen.add(item.id);
    let wrong;
    if (item.wrong_codes !== undefined) {
      const shaped = Array.isArray(item.wrong_codes) && item.wrong_codes.length === item.options.length;
      const sound = shaped && item.wrong_codes.every((code, position) =>
        code === null ? true : position !== item.key && item.codes.includes(code) && kinds.get(code) === 'error');
      if (!need(sound, `${at}: "wrong_codes" must give, for each option, null or one of the item's error codes, and null for the right answer.`)) return;
      wrong = item.wrong_codes;
    }
    items.push({ id: item.id, prompt: tidy(item.prompt), options: item.options.map(tidy), key: item.key, codes: item.codes, ...(wrong ? { wrong_codes: wrong } : {}) });
  });
  return items.length === input.items.length ? { items } : null;
}

// What the public may know about sealed tests: how many items, and how many chances each
// form gives to show each code.
export function summarise(tests) {
  const summary = {};
  for (const [name, form] of Object.entries(tests)) {
    const chances = {};
    for (const item of form.items) for (const code of item.codes) chances[code] = (chances[code] ?? 0) + 1;
    summary[name] = { items: form.items.length, chances };
  }
  return summary;
}

// Freeze a checked plan. The hash covers the plan, the hash of the sealed tests and the day
// of registration. Change any of them afterwards and the hash no longer matches.
// Whether two frozen plans measure with the same questions or the same prompts: 'same',
// 'different', or 'unknown' when the tests of either are marked outside this site, so that
// their questions are not held here to be compared.
export function sameMeasure(plan, other) {
  if (plan.marking.method !== other.marking.method) return 'different';
  if (plan.marking.method === 'debrief') {
    const asked = (given) =>
      given.debrief.prompts
        .map((prompt) => `${prompt.prompt}\n${[...prompt.codes].sort().join(' ')}`)
        .sort()
        .join('\n\n');
    return asked(plan) === asked(other) ? 'same' : 'different';
  }
  if (!plan.tests_hash || !other.tests_hash) return 'unknown';
  return plan.tests_hash === other.tests_hash ? 'same' : 'different';
}

export async function freeze(plan, tests, registeredOn) {
  const frozen = { ...plan, tests_summary: tests ? summarise(tests) : null, tests_hash: tests ? await hashOf(tests) : null };
  return { plan: frozen, registration_hash: await hashOf({ plan: frozen, registered_on: registeredOn }) };
}

export const kindsOf = (plan) => new Map(plan.taxonomy.codes.map((code) => [code.id, code.kind]));

// Mark one learner's answers to one form. What comes back is codes and counts, and how many
// were right so the learner can be told at once. The answers themselves are not returned.
export function mark(form, answers, kinds) {
  const tally = new Map();
  let right = 0;
  for (const item of form.items) {
    const picked = answers[item.id];
    const correct = picked === item.key;
    if (correct) right += 1;
    const shown = !correct && item.wrong_codes && Number.isInteger(picked) ? item.wrong_codes[picked] : null;
    for (const code of item.codes) {
      const entry = tally.get(code) ?? { code, opportunities: 0, count: 0 };
      entry.opportunities += 1;
      if (kinds.get(code) === 'success') entry.count += correct ? 1 : 0;
      else if (!correct) entry.count += item.wrong_codes ? (shown === code ? 1 : 0) : 1;
      tally.set(code, entry);
    }
  }
  return { observations: [...tally.values()], right, items: form.items.length };
}
