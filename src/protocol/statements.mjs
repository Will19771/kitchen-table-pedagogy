// Records in the shape of xAPI statements.
//
// An app, a marker or an AI assistant tells us what happened in a test by sending a statement:
// who (a code number), did what (completed a test, or used the app), and the result (codes
// and counts). The shape is xAPI's, so tools that already speak xAPI can speak to us.
//
// What we take is narrower than xAPI on purpose. A statement that carries a learner's answer,
// a name, an email address or any field we do not know is refused, not trimmed. We cannot
// lose what we never held.

import { isCode } from './canonical.mjs';
import { CLOCKS, FORMS } from './plan.mjs';

export const VERB_COMPLETED = 'http://adlnet.gov/expapi/verbs/completed';
export const VERB_EXPERIENCED = 'http://adlnet.gov/expapi/verbs/experienced';
export const X_OBSERVATIONS = 'urn:ktp:observations';
export const X_FORM = 'urn:ktp:form';
export const X_CLOCK = 'urn:ktp:clock';
export const LEARNER_CODE_LENGTH = 8;
export const MAX_SECONDS = 366 * 24 * 60 * 60;

export class Refused extends Error {}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const refuse = (message) => {
  throw new Refused(message);
};
const only = (where, object, allowed) => {
  for (const key of Object.keys(object)) {
    if (!allowed.includes(key)) refuse(`${where} has "${key}". We take codes and counts only, so a statement may not carry anything else.`);
  }
};

export const testActivity = (trialId, test) => `urn:ktp:trial:${trialId}:test:${test}`;
export const useActivity = (trialId) => `urn:ktp:trial:${trialId}:use`;

// An ISO 8601 duration such as "PT12M30S", in whole seconds.
export function secondsOf(duration) {
  const match = typeof duration === 'string' && /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(duration);
  if (!match || match.slice(1).every((piece) => piece === undefined) || duration.endsWith('T')) return null;
  const [weeks, days, hours, minutes, seconds] = match.slice(1).map((piece) => Number(piece ?? 0));
  const total = Math.round(((weeks * 7 + days) * 24 + hours) * 3600 + minutes * 60 + seconds);
  return total > MAX_SECONDS ? null : total;
}

export const durationOf = (seconds) => `PT${Math.max(0, Math.round(seconds))}S`;

// Read one statement for one trial. `kinds` maps each code of the trial's taxonomy to its
// kind. Returns a test record or a use record, or throws Refused with the reason.
export function readStatement(statement, { trialId, kinds, today }) {
  if (!isObject(statement)) refuse('A statement must be a JSON object.');
  only('The statement', statement, ['id', 'actor', 'verb', 'object', 'result', 'timestamp']);

  const actor = statement.actor;
  if (!isObject(actor)) refuse('"actor" is missing.');
  only('"actor"', actor, ['objectType', 'account']);
  if (actor.objectType !== undefined && actor.objectType !== 'Agent') refuse('"actor.objectType" must be "Agent".');
  if (!isObject(actor.account)) refuse('"actor.account" is missing. A learner is a code number, sent as the account name.');
  only('"actor.account"', actor.account, ['homePage', 'name']);
  if (typeof actor.account.homePage !== 'string' || actor.account.homePage.length > 300) refuse('"actor.account.homePage" must be the address of the service that gave out the code.');
  const learner = actor.account.name;
  if (!isCode(learner, LEARNER_CODE_LENGTH)) refuse('"actor.account.name" must be a learner code that this trial gave out.');

  if (!isObject(statement.verb)) refuse('"verb" is missing.');
  only('"verb"', statement.verb, ['id', 'display']);
  if (!isObject(statement.object)) refuse('"object" is missing.');
  only('"object"', statement.object, ['id', 'objectType']);
  if (statement.object.objectType !== undefined && statement.object.objectType !== 'Activity') refuse('"object.objectType" must be "Activity".');

  let id = null;
  if (statement.id !== undefined) {
    if (typeof statement.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(statement.id)) refuse('"id" must be a UUID when it is sent.');
    id = statement.id.toLowerCase();
  }

  let day = today;
  if (statement.timestamp !== undefined) {
    const when = typeof statement.timestamp === 'string' ? new Date(statement.timestamp) : null;
    if (!when || Number.isNaN(when.getTime())) refuse('"timestamp" must be a date and time in ISO 8601 form.');
    // We keep the day and drop the time: a time of day helps nobody and can point at a person.
    day = when.toISOString().slice(0, 10);
    if (day > today) refuse('"timestamp" is in the future.');
  }

  const result = statement.result;
  if (!isObject(result)) refuse('"result" is missing.');
  only('"result"', result, ['completion', 'duration', 'extensions']);
  if (result.completion !== undefined && result.completion !== true) refuse('"result.completion" must be true when it is sent.');
  const extensions = result.extensions ?? {};
  if (!isObject(extensions)) refuse('"result.extensions" must be an object.');
  let seconds = null;
  if (result.duration !== undefined) {
    seconds = secondsOf(result.duration);
    if (seconds === null) refuse('"result.duration" must be an ISO 8601 duration of at most a year, such as "PT12M30S".');
  }

  if (statement.verb.id === VERB_COMPLETED) {
    const prefix = `urn:ktp:trial:${trialId}:test:`;
    const test = typeof statement.object.id === 'string' && statement.object.id.startsWith(prefix) ? Number(statement.object.id.slice(prefix.length)) : NaN;
    if (![1, 2, 3].includes(test)) refuse(`"object.id" must be "${prefix}1", "${prefix}2" or "${prefix}3".`);
    only('"result.extensions"', extensions, [X_OBSERVATIONS, X_FORM]);
    const form = extensions[X_FORM];
    if (form !== undefined && !FORMS.includes(form)) refuse(`"${X_FORM}" must be one of: ${FORMS.join(', ')}.`);
    const sent = extensions[X_OBSERVATIONS];
    if (!Array.isArray(sent) || sent.length < 1 || sent.length > kinds.size) refuse(`"${X_OBSERVATIONS}" must list between 1 and ${kinds.size} codes.`);
    const seen = new Set();
    const observations = sent.map((entry) => {
      if (!isObject(entry)) refuse('Each observation must be an object.');
      only('An observation', entry, ['code', 'opportunities', 'count']);
      if (!kinds.has(entry.code)) refuse(`"${String(entry.code).slice(0, 60)}" is not a code of this trial's taxonomy.`);
      if (seen.has(entry.code)) refuse(`"${entry.code}" is listed twice.`);
      seen.add(entry.code);
      if (!Number.isInteger(entry.opportunities) || entry.opportunities < 1 || entry.opportunities > 10000) refuse(`"${entry.code}": "opportunities" must be a whole number from 1 to 10000.`);
      if (!Number.isInteger(entry.count) || entry.count < 0 || entry.count > entry.opportunities) refuse(`"${entry.code}": "count" must be a whole number from 0 to "opportunities".`);
      return { code: entry.code, opportunities: entry.opportunities, count: entry.count };
    });
    return { kind: 'test', id, learner, test, form: form ?? null, observations, seconds, day };
  }

  if (statement.verb.id === VERB_EXPERIENCED) {
    if (statement.object.id !== useActivity(trialId)) refuse(`"object.id" must be "${useActivity(trialId)}".`);
    only('"result.extensions"', extensions, [X_CLOCK]);
    const clock = extensions[X_CLOCK];
    if (!CLOCKS.includes(clock)) refuse(`"${X_CLOCK}" must say which clock measured the time: ${CLOCKS.join(', ')}.`);
    if (seconds === null) refuse('A statement about use needs "result.duration".');
    return { kind: 'use', id, learner, clock, seconds, day };
  }

  return refuse(`"verb.id" must be "${VERB_COMPLETED}" for a test or "${VERB_EXPERIENCED}" for time spent.`);
}

// Build the statement an app sends after a test. `host` is the address of the service that
// gave out the learner's code.
export function testStatement({ host, trialId, learner, test, form, observations, seconds, timestamp }) {
  return {
    actor: { objectType: 'Agent', account: { homePage: host, name: learner } },
    verb: { id: VERB_COMPLETED, display: { 'en-GB': 'completed' } },
    object: { objectType: 'Activity', id: testActivity(trialId, test) },
    result: {
      completion: true,
      ...(seconds !== undefined ? { duration: durationOf(seconds) } : {}),
      extensions: { [X_OBSERVATIONS]: observations, ...(form ? { [X_FORM]: form } : {}) },
    },
    ...(timestamp ? { timestamp } : {}),
  };
}

export function useStatement({ host, trialId, learner, clock, seconds, timestamp }) {
  return {
    actor: { objectType: 'Agent', account: { homePage: host, name: learner } },
    verb: { id: VERB_EXPERIENCED, display: { 'en-GB': 'experienced' } },
    object: { objectType: 'Activity', id: useActivity(trialId) },
    result: { duration: durationOf(seconds), extensions: { [X_CLOCK]: clock } },
    ...(timestamp ? { timestamp } : {}),
  };
}
