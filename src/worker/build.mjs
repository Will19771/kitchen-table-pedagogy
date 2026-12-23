// The builder: a page where an educator answers one question at a time, in a chat panel, and
// watches the plan take shape on the page behind it.
//
// The questions come from a script (src/builder/script.mjs). There is no AI behind it. The
// draft lives in the educator's browser: it is sent here with each answer, used for that one
// reply and not stored or written to a log. Nothing is registered from this page.

import { EXAMPLE } from '../builder/example.mjs';
import { AGE_WORDS, DEVICE_WORDS, SETTING_WORDS, canReopen, codesOf, emptyDraft, stepOf, testedSkills, turn } from '../builder/script.mjs';
import { review } from '../protocol/approval.mjs';
import { checkPlan } from '../protocol/plan.mjs';
import { html } from './html.mjs';
import { json, readJson } from './http.mjs';
import { CARDS } from './knowledge.mjs';
import { languageName, layout } from './pages.mjs';

// A draft with forty long questions on each test fits in this many bytes.
const MAX_TURN_BYTES = 300_000;
const NOTHING_KEPT = 'Nothing was registered or stored.';

// Check a plan the way registration does, and stop there. The lines of the approval
// checklist that a rule can check are run. The lines that need judgement are not.
export async function dryRun(input) {
  const { errors, warnings, plan, tests } = checkPlan(input);
  if (errors.length > 0) return { ok: false, problems: errors, warnings, note: NOTHING_KEPT };
  const verdict = await review(plan, tests, { judge: null, randomByte: () => 1 });
  return {
    ok: true,
    problems: [],
    warnings,
    review: { checklist: verdict.checklist, checks: verdict.checks.filter((check) => check.by === 'rule') },
    not_checked: ['The lines of the checklist that need judgement are checked when a plan is registered.', 'Whether a trial named in "supersedes" exists is checked when a plan is registered.'],
    note: NOTHING_KEPT,
  };
}

const notYet = (words = 'Not yet') => html`<span class="not-yet">${words}</span>`;
const change = (step, what) => html` <button type="button" class="link" data-step="${step}" aria-label="Change ${what}">Change</button>`;
const fact = (label, value, step, what) => html`<dt>${label}</dt><dd>${value === null ? notYet() : html`${value}${change(step, what)}`}</dd>`;
const OUTCOME_WORDS = { pass: 'Passes', doubt: 'A person would look at this' };

function questionList(draft, form, labels) {
  const list = draft.forms[form];
  const which = form === 'A' ? 'first' : 'second';
  if (list.length === 0) return html`<p>${notYet('No questions yet.')}</p>`;
  return html`<ol class="questions">${list.map(
    (question, at) => html`
<li>
<p><strong>${question.prompt}</strong></p>
<ul>${question.options.map(
      (option, n) =>
        html`<li>${option}${n === question.key ? html` <span class="tag right">right answer</span>` : question.wrong[n] ? html` <span class="tag">shows: ${labels[question.wrong[n]]}</span>` : ''}</li>`,
    )}</ul>
<p class="small">Tests: ${labels[question.skill]} <button type="button" class="link" data-remove-form="${form}" data-remove-at="${at}" aria-label="Remove question ${at + 1} from the ${which} test">Remove</button></p>
</li>`,
  )}</ol>`;
}

function checkPart(done) {
  if (!done) return html`<p>${notYet('The plan is checked when the last question has been answered.')}</p>`;
  if (!done.ok) {
    return html`<p class="fails">The plan does not pass the registration check yet.</p>
<ul>${done.problems.map((problem) => html`<li>${problem}</li>`)}</ul>
<p>Use the Change buttons above to put these right.</p>`;
  }
  return html`<p class="passes">The plan passes the same check that registration uses.</p>
<p>Nothing has been registered. Registration is not open to everyone yet, so for now the plan is yours to keep.</p>
${done.warnings.length > 0 ? html`<p>Worth knowing:</p><ul>${done.warnings.map((warning) => html`<li>${warning}</li>`)}</ul>` : ''}
<p>The lines of the <a href="/approval">approval checklist</a> that a rule can check:</p>
<ul class="checks">${done.review.checks.map(
    (check) => html`<li><strong>${OUTCOME_WORDS[check.outcome] ?? check.outcome}.</strong> ${check.title}${check.reasons.length > 0 ? html` <span class="small">${check.reasons.join(' ')}</span>` : ''}</li>`,
  )}</ul>
<p class="small">The other lines need judgement, and are checked when a plan is registered.</p>
<p><a class="button download-plan" id="download" download="trial-plan.json" href="#plan-json">Download the plan</a></p>
<details><summary>See the plan as it would be registered</summary><pre id="plan-json">${JSON.stringify(done.plan, null, 2)}</pre></details>`;
}

// The plan so far, as a part of a page. `touched` is the part the last answer changed.
export function preview(draft, touched = null, done = null) {
  const part = (name) => html`class="part${name === touched ? ' fresh' : ''}" data-part="${name}"`;
  const labels = Object.fromEntries(codesOf(draft).map((code) => [code.id, code.label]));
  const claimed = new Set(draft.claimed ?? []);
  const reached = (step) => canReopen(draft, step);
  const codeItems = (codes) => codes.map((code) => html`<li>${code.label}${claimed.has(code.id) ? html` <span class="tag claim">in your claim</span>` : ''}</li>`);
  const teaching = draft.teaching ?? [];
  const minutes = teaching.reduce((sum, step) => sum + (step.minutes ?? 0), 0);
  const version =
    draft.kind === null ? null : draft.kind === 'new' ? 'A new lesson' : 'A changed version of an earlier lesson';
  const sharing = draft.licence === null ? null : draft.licence === '' ? 'Not decided yet' : 'Others may copy and change it, with credit (CC BY 4.0)';

  return html`
<section ${part('lesson')}>
<h2>${draft.title ?? 'Your lesson'}${draft.title === null ? '' : change('topic', 'the topic')}</h2>
<dl class="facts">
${fact('Who', draft.age_band === null ? null : AGE_WORDS[draft.age_band], 'age', 'who is at the table')}
${fact('Where', draft.setting === null ? null : SETTING_WORDS[draft.setting], 'setting', 'where the teaching happens')}
${fact('How many', draft.size === null ? null : `About ${draft.size}`, 'size', 'how many learners')}
${fact('Tests taken on', draft.device === null ? null : DEVICE_WORDS[draft.device], 'device', 'what the tests are taken on')}
${fact('Taught in', draft.language === null ? null : languageName(draft.language), 'language', 'the language')}
${fact('Version', version, 'version', 'whether this is a new lesson')}
${draft.kind === 'changed' ? html`${fact('Earlier version', draft.parent, 'parent', 'the earlier version')}
${fact('The one change', draft.twist, 'twist', 'the change')}` : ''}
${fact('Sharing', sharing, 'licence', 'the sharing choice')}
${fact('Author', draft.author === null ? null : draft.author === '' ? 'Left out' : draft.author, 'author', 'the author')}
</dl>
</section>

<section ${part('aims')}>
<h3>What a learner should be able to do</h3>
${draft.skills === null ? html`<p>${notYet()}</p>` : html`<ul>${codeItems(draft.skills)}</ul><p>${change('skills', 'the skills')}</p>`}
<h3>Mistakes to look for</h3>
${draft.mistakes === null ? html`<p>${notYet()}</p>` : draft.mistakes.length === 0 ? html`<p>None given.${change('mistakes', 'the mistakes')}</p>` : html`<ul>${codeItems(draft.mistakes)}</ul><p>${change('mistakes', 'the mistakes')}</p>`}
<h3>The claim</h3>
${draft.statement === null ? html`<p>${notYet()}</p>` : html`<p>${draft.statement}${change('statement', 'the sentence')}</p>`}
${draft.claimed === null ? '' : html`<p class="small">A verdict is given for the ${claimed.size === 1 ? 'one thing' : `${claimed.size} things`} marked "in your claim".${reached('claim') ? change('claim', 'what the claim covers') : ''}</p>`}
</section>

<section ${part('first-test')}>
<h3>The first test</h3>
${questionList(draft, 'A', labels)}
${testedSkills(draft)
  .filter((skill) => reached(`first-test/${skill.id}`))
  .map((skill) => html`<p><button type="button" class="quiet mini" data-step="first-test/${skill.id}">Add a question on: ${skill.label}</button></p>`)}
</section>

<section ${part('second-test')}>
<h3>The second test</h3>
${questionList(draft, 'B', labels)}
</section>

<section ${part('teaching')}>
<h3>The teaching, between the tests</h3>
${draft.teaching === null
  ? html`<p>${notYet()}</p>`
  : teaching.length === 0
    ? html`<p>Not said.${change('teaching', 'the teaching')}</p>`
    : html`<ol>${teaching.map((step) => html`<li>${step.text}${step.minutes ? html` <span class="small">${step.minutes} minutes</span>` : ''}</li>`)}</ol>
<p>${minutes > 0 ? html`<span class="small">${minutes} minutes in all.</span>` : ''}${change('teaching', 'the teaching')}</p>`}
<h3>A later test</h3>
<p>${draft.retest === null ? notYet() : html`${draft.retest === 0 ? 'None.' : `After ${draft.retest} days.`}${change('retest', 'the later test')}`}</p>
</section>

<section ${part('check')}>
<h3>The check</h3>
${checkPart(done)}
</section>
`;
}

export const buildPage = () =>
  layout({
    title: 'Build a lesson and its test',
    data: { page: 'build' },
    description: 'Answer one question at a time and watch a trial plan take shape: what you teach, the two tests, and what you expect to change.',
    script: '/assets/build.js',
    body: html`
<h1>Build a lesson and its test</h1>
<p class="lead">Answer one question at a time. The plan takes shape on this page as you go: what you teach, two short tests, and what you expect to change.</p>
<div class="card">
<p><strong>The builder is a script, not an AI.</strong> It asks the same questions of everyone and cannot read a worksheet for you. That keeps it free while this way of building is tried out.</p>
<p>Your draft stays in this browser. Each answer is sent to this site so the script can reply. It is not stored here and not written to a log. Nothing is registered from this page.</p>
</div>
<noscript><div class="card"><p>The builder needs JavaScript. Without it you can still write a plan by hand: the format is in <a href="/protocol">the protocol</a>, and <a href="/plug">the plug</a> will check a plan for you.</p></div></noscript>
<div id="preview" class="plan" aria-label="Your plan so far">${preview(emptyDraft())}</div>

<button type="button" id="bubble" class="bubble" aria-expanded="false" aria-controls="chat" hidden>Open the builder</button>
<section id="chat" class="chat" role="dialog" aria-labelledby="chat-title" hidden>
<div class="chat-head">
<h2 id="chat-title">The builder</h2>
<p id="progress" class="small"></p>
<button type="button" id="close" class="quiet mini">Close</button>
</div>
<div id="scroll" class="chat-body" role="group" tabindex="0" aria-label="The conversation and your answer">
<div id="log" class="log" role="log" aria-live="polite"></div>
<form id="answer" class="answer" novalidate></form>
</div>
<div class="chat-tools">
<button type="button" id="undo" class="quiet mini" hidden>Undo</button>
<button type="button" id="example" class="quiet mini" hidden>Play the example</button>
<button type="button" id="again" class="quiet mini" hidden>Start again</button>
</div>
</section>
`,
  });

const cardsFor = (ids = []) => ids.filter((id) => CARDS.has(id)).map((id) => ({ id, title: CARDS.get(id).title, strength: CARDS.get(id).evidence_strength }));

// POST /build/turn: one answer in, the next question and the new page part out.
export async function turnHandler(ctx) {
  const out = turn(await readJson(ctx.request, MAX_TURN_BYTES, {}));
  let done = null;
  if (out.check) {
    done = out.check.ok ? { ...(await dryRun(out.plan)), plan: out.plan } : out.check;
  }
  const { evidence, ...ask } = out.ask;
  return json({
    draft: out.draft,
    step: out.step,
    ok: out.ok,
    reply: out.reply,
    ask: { ...ask, cards: cardsFor(evidence) },
    progress: out.progress,
    reopened: out.reopened,
    done: stepOf(out.draft) === 'done',
    plan: done?.ok ? out.plan : null,
    preview: preview(out.draft, out.touched, done).toString(),
    note: 'Not stored.',
  });
}

// GET /build/example: the answers of a made-up lesson, for the page to play.
export const exampleHandler = () => json({ about: 'A made-up lesson. Nobody was taught or tested.', answers: EXAMPLE }, 200, { 'cache-control': 'public, max-age=300' });

// POST /v1/plans/check: the plug's dry run.
export async function checkHandler(ctx) {
  return json(await dryRun(await readJson(ctx.request, MAX_TURN_BYTES)));
}
