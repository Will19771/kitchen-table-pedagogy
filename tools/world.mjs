// A whole Kitchen Table Pedagogy in memory: the real Worker on the real SQL, with a clock that
// can be moved. The tests and the demonstration both use it. Every learner here is made up.

import { readFileSync } from 'node:fs';
import worker from '../src/worker/index.mjs';
import { localD1 } from './local-d1.mjs';

export const ORIGIN = 'https://ktp.example';
export const ADMIN_KEY = 'made-up-admin-key-for-tests-only-0000';
export const examplePlan = () => JSON.parse(readFileSync(new URL('../examples/recipe-fractions/plan.json', import.meta.url), 'utf8'));
// A second made-up plan, for a skill that cannot be tested on a screen: it uses a debrief.
export const debriefPlan = () => JSON.parse(readFileSync(new URL('../examples/knitting-cast-on/plan.json', import.meta.url), 'utf8'));

export function makeWorld({ open = true, startDay = '2026-12-23', judge = null } = {}) {
  const db = localD1();
  let now = Date.parse(`${startDay}T09:00:00Z`);
  const env = { DB: db, now: () => now, judge, KTP_ADMIN_KEY: ADMIN_KEY, ...(open ? { OPEN_REGISTRATION: 'yes' } : {}) };

  async function call(path, { method = 'GET', body, key, admin, form, headers = {} } = {}) {
    const init = { method, headers: { ...headers } };
    if (key) init.headers.authorization = `Bearer ${key}`;
    if (admin) init.headers['x-ktp-admin-key'] = admin === true ? ADMIN_KEY : admin;
    if (body !== undefined) {
      init.body = typeof body === 'string' ? body : JSON.stringify(body);
      init.headers['content-type'] = 'application/json';
    }
    if (form !== undefined) {
      init.body = new URLSearchParams(form).toString();
      init.headers['content-type'] = 'application/x-www-form-urlencoded';
    }
    const response = await worker.fetch(new Request(ORIGIN + path, init), env);
    const text = await response.text();
    let data = null;
    if (text !== '' && (response.headers.get('content-type') ?? '').includes('json')) data = JSON.parse(text);
    return { status: response.status, headers: response.headers, text, data };
  }

  return {
    db,
    env,
    call,
    advance: (days = 0, seconds = 0) => {
      now += days * 86_400_000 + seconds * 1000;
    },
    async register(plan = examplePlan()) {
      const answer = await call('/v1/trials', { method: 'POST', body: plan });
      if (answer.status !== 201) throw new Error(`Registration failed: ${answer.text}`);
      return answer.data;
    },
    async enrol(trial, count) {
      const answer = await call(`/v1/trials/${trial.trial_id}/learners`, { method: 'POST', key: trial.trial_key, body: { count } });
      if (answer.status !== 201) throw new Error(`Enrolment failed: ${answer.text}`);
      return answer.data.learners;
    },
    list: (trial, decision = 'listed') => call(`/v1/admin/trials/${trial.trial_id}/listing`, { method: 'POST', admin: true, body: { decision } }),
    // Code one debrief on the coding page, the way a person holding the trial key would.
    // `shown` is given each prompt as the author wrote it, and returns the codes to tick.
    code(plan, trial, learner, which, shown = () => [], extra = []) {
      const form = [['key', trial.trial_key], ['learner', learner], ['which', String(which)], ['confirm', 'yes'], ...extra];
      for (const prompt of plan.debrief.prompts) for (const code of shown(prompt)) form.push(['tick', `${prompt.id}.${code}`]);
      return call(`/trials/${trial.trial_id}/debrief`, { method: 'POST', form });
    },
    // Take a test on the page the way a learner would. `choose` is given each question as the
    // author wrote it, and returns the position of the answer to tick.
    async sit(plan, address, choose, seconds = 90) {
      const path = address.replace(ORIGIN, '');
      const shown = await call(path);
      if (!shown.text.includes('<form class="test"')) return shown;
      now += seconds * 1000;
      const formName = Object.keys(plan.tests).find((name) => shown.text.includes(`name="${plan.tests[name].items[0].id}"`));
      const answers = {};
      for (const item of plan.tests[formName].items) {
        const picked = choose(item, formName);
        if (picked !== null && picked !== undefined) answers[item.id] = String(picked);
      }
      const done = await call(path, { method: 'POST', form: answers });
      return { ...done, form: formName };
    },
  };
}

// Ways for a made-up learner to answer.
export const right = (item) => item.key;
export const wrongWith = (code) => (item) => {
  const at = (item.wrong_codes ?? []).indexOf(code);
  return at >= 0 ? at : (item.key + 1) % item.options.length;
};
export const rightOn = (code, otherwise) => (item) => (item.codes.includes(code) ? item.key : otherwise(item));

// A small seeded generator, so that a made-up table gives the same answers on every run.
export function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Records for a made-up table, written by hand. Each row is one learner:
// { t1: { code: [count, chances] }, t2: {...}, t3: {...}, arm, minutes, seconds, form }.
export function tableOf(rows, clock = 'app') {
  const records = { learners: [], sittings: [], observations: [], uses: [] };
  rows.forEach((row, at) => {
    const learner = `LEARNER${String(at + 1).padStart(2, '0')}`;
    records.learners.push({ code: learner, arm: row.arm ?? null });
    for (const test of [1, 2, 3]) {
      const seen = row[`t${test}`];
      if (!seen) continue;
      records.sittings.push({ learner, test, form: row.form ?? (test === 2 ? 'B' : 'A'), seconds: row.seconds ?? 120 });
      for (const [code, [count, opportunities]] of Object.entries(seen)) records.observations.push({ learner, test, code, opportunities, count });
    }
    if (row.minutes !== undefined) records.uses.push({ learner, clock, seconds: row.minutes * 60 });
  });
  return records;
}

export const repeat = (count, row) => Array.from({ length: count }, () => structuredClone(row));
