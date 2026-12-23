// Finding a lesson by what a learner gets wrong.
//
// A plan may carry a taster: a few public questions on the plan's own codes. Anyone can
// answer them, with no code and no account. This file turns the answers into the things a
// lesson would have to change, and puts listed lessons in order by whether their trials
// changed them. Nothing here keeps anything.

import { kindsOf, mark } from './plan.mjs';
import { publicResult } from './result.mjs';

// What the answers showed: a mistake made at least once, or a skill not shown every time.
export function needsOf(plan, answers) {
  const kinds = kindsOf(plan);
  const labels = new Map(plan.taxonomy.codes.map((code) => [code.id, code.label]));
  const marked = mark(plan.taster, answers, kinds);
  const needs = [];
  for (const seen of marked.observations) {
    const error = kinds.get(seen.code) === 'error';
    if (error ? seen.count > 0 : seen.count < seen.opportunities) {
      needs.push({ code: seen.code, label: labels.get(seen.code), kind: kinds.get(seen.code), count: seen.count, chances: seen.opportunities });
    }
  }
  return { right: marked.right, items: marked.items, needs };
}

// Lessons in order for these needs. A trial counts for a need only when its published result
// has enough finishers to show and says that code improved. Trials with nothing to count are
// left out, so the list never suggests a lesson on hope.
export function lessonsFor(needs, rows) {
  const wanted = needs.map((need) => need.code);
  const found = [];
  for (const row of rows) {
    if (!row.result) continue;
    const shown = publicResult(row.result);
    if (!shown.enough) continue;
    const verdicts = new Map(shown.codes.map((code) => [code.code, code.verdict]));
    const improved = wanted.filter((code) => verdicts.get(code) === 'improved');
    const worse = wanted.filter((code) => verdicts.get(code) === 'worse');
    if (improved.length === 0) continue;
    found.push({ trial_id: row.id, title: row.plan.title, author: row.plan.author ?? null, version: row.plan.lesson.version, finished: shown.people.finished, improved, worse });
  }
  return found.sort((a, b) => b.improved.length - a.improved.length || a.worse.length - b.worse.length || b.finished - a.finished || (a.trial_id < b.trial_id ? -1 : 1));
}
