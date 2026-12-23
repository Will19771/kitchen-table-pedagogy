// A whole made-up trial, from registration to the educator's report, run on this computer.
//
//   node examples/demo.mjs
//
// It uses the real Worker and the real SQL, in memory. Nothing leaves this computer, and
// every learner is invented: twelve made-up learners answer by a rule, with a fixed seed, so
// the story comes out the same on every run. Only the trial id, the code numbers and the
// fingerprints differ, because those are made at random each time.
//
// The story is rigged on purpose. In it the lesson teaches doubling well and halving hardly
// at all, so that the output shows what a mixed result looks like. Nothing here is evidence
// about any real lesson.

import { CLAIM_WORDS, VERDICT_WORDS, codeSentence, ratesSentence } from '../src/protocol/result.mjs';
import { examplePlan, makeWorld, seeded } from '../tools/world.mjs';

const say = (text = '') => console.log(text);
const heading = (text) => say(`\n${text}\n${'-'.repeat(text.length)}`);

// How a made-up learner answers. `skill` gives the chance of getting a doubling question and a
// halving question right. A learner who does not know the answer mostly makes the mistake
// the lesson is about.
function learnerWho(random, skill) {
  return (item) => {
    const knows = item.codes.includes('doubles-a-fraction') ? skill.doubles : skill.halves;
    if (random() < knows) return item.key;
    const mistake = (item.wrong_codes ?? []).indexOf('treats-bottom-like-top');
    if (mistake >= 0 && random() < 0.7) return mistake;
    const others = item.options.map((_, at) => at).filter((at) => at !== item.key);
    return others[Math.floor(random() * others.length)];
  };
}

const world = makeWorld({ startDay: '2026-12-23' });
const plan = examplePlan();
const random = seeded(20261223);

heading('1. Register the plan, before anyone is tested');
const trial = await world.register(plan);
say(`Trial ${trial.trial_id}, registered on ${trial.registered_on}.`);
say(`Fingerprint of the plan: ${trial.registration_hash}`);
say(`Claim: ${plan.claim.statement}`);
say(`The one change from version ${plan.lesson.parent}: ${plan.lesson.twist}`);

heading('2. Approval');
for (const check of trial.review.checks) say(`  ${check.outcome.padEnd(11)} ${check.id}${check.reasons.length > 0 ? `: ${check.reasons[0]}` : ''}`);
say(`Decision: ${trial.listing}. The trial can run at once. It is shown in public when a person lists it.`);
await world.list(trial);
say('A person listed it.');

heading('3. Twelve code numbers. No names');
const learners = await world.enrol(trial, 12);
say(learners.map((learner) => `${learner.shown_as} (form ${learner.first_form} first)`).join('\n'));

heading('4. Test 1, the teaching, Test 2');
const before = learners.map(() => ({ doubles: 0.15 + random() * 0.25, halves: 0.2 + random() * 0.25 }));
const after = before.map((skill) => ({ doubles: skill.doubles + 0.45 + random() * 0.15, halves: skill.halves + 0.05 }));
const later = after.map((skill, at) => ({ doubles: (skill.doubles + before[at].doubles) / 2 + 0.1, halves: before[at].halves }));
const minutes = () => 60 + Math.floor(random() * 240);
for (const [at, learner] of learners.entries()) await world.sit(plan, learner.tests[1], learnerWho(random, before[at]), minutes());
say('Test 1 done by 12. The teaching happens here, away from this service.');
const back = learners.slice(0, 11);
for (const [at, learner] of back.entries()) await world.sit(plan, learner.tests[2], learnerWho(random, after[at]), minutes());
say('Test 2 done by 11, on the form each had not seen. One learner did not come back.');

heading('5. Close. The result is worked out once and fixed');
const closed = (await world.call(`/v1/trials/${trial.trial_id}/close`, { method: 'POST', key: trial.trial_key })).data;
const result = closed.result;
say(`Fingerprint of the result: ${closed.result_hash}`);
say(`Finished both tests: ${result.people.finished} of ${result.people.took_test_1}.`);
say(`\n${CLAIM_WORDS[result.claim.verdict]}`);
for (const code of result.codes.filter((entry) => entry.primary)) {
  say(`\n  ${code.label}: ${VERDICT_WORDS[code.verdict]}`);
  say(`    ${codeSentence(code, result.claim.codes_claimed)}`);
  say(`    ${ratesSentence(code)}`);
  say(`    If the learner who left had got worse on this: ${VERDICT_WORDS[code.worst_case.verdict].toLowerCase()}.`);
}
for (const code of result.codes.filter((entry) => !entry.primary)) {
  say(`\n  ${code.label} (watched, not claimed): ${code.improved} better, ${code.same} the same, ${code.worse} worse.`);
}
say('\nWhat this result cannot show:');
for (const caution of result.cautions) say(`  - ${caution.text}`);

heading('6. The educator\'s private report');
const report = (await world.call(`/v1/trials/${trial.trial_id}/report`, { key: trial.trial_key })).data;
say(report.headline);
for (const suggestion of report.suggestions) {
  say(`\n${suggestion.rank}. ${suggestion.title}`);
  say(`   Why: ${suggestion.why}`);
  say(`   Try: ${suggestion.try}`);
  say(`   Evidence cards: ${suggestion.evidence.join(', ')}`);
}
say(`\n${report.reminder}`);

heading('7. A week later, the test of what stuck');
world.advance(7);
for (const [at, learner] of back.slice(0, 9).entries()) await world.sit(plan, learner.tests[3], learnerWho(random, later[at]), minutes());
const { retest } = (await world.call(`/v1/trials/${trial.trial_id}/close`, { method: 'POST', key: trial.trial_key, body: { part: 'later-test' } })).data;
say(`Took the later test: ${retest.people.took_test_3} of ${retest.people.took_test_1}.`);
say('Each line compares Test 1 with the later test.');
for (const code of retest.codes.filter((entry) => entry.primary)) {
  const kept = code.kept.still_better;
  say(`  ${code.label}: ${VERDICT_WORDS[code.verdict].toLowerCase()}.`);
  say(`    Of the ${code.kept.better_at_test_2} who were better at Test 2, ${kept} ${kept === 1 ? 'was' : 'were'} still better a week on.`);
}
const second = (await world.call(`/v1/trials/${trial.trial_id}/report`, { key: trial.trial_key })).data;
say('\nThe educator\'s report now takes the later test into account. Its suggestions:');
for (const suggestion of second.suggestions) say(`  ${suggestion.rank}. ${suggestion.title}`);

heading('8. What the database holds about the learners');
const tables = { learners: 'code numbers', sittings: 'tests taken', observations: 'counts of codes', use_records: 'records of time spent on an app (this plan asks for none)' };
for (const [table, meaning] of Object.entries(tables)) {
  const { n } = await world.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first();
  say(`  ${String(n).padStart(4)} ${meaning}`);
}
const sample = await world.db.prepare('SELECT learner, test, code, opportunities, count FROM observations LIMIT 1').first();
say(`One row, in full: ${JSON.stringify(sample)}`);
say('No name, no answer and no time of day is stored anywhere.');
