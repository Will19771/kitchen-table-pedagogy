// The pages people read: home, the registry, a trial and its result, the test a learner
// takes, the debrief that can take a test's place, the educator's report and the evidence cards.

import { showCode } from '../protocol/canonical.mjs';
import { CLAIM_WORDS, COMPARISON_WORDS, VERDICT_WORDS, codeSentence, comparisonSentence, namesFor, ratesSentence } from '../protocol/result.mjs';
import { html } from './html.mjs';
import { CARD_COUNT, CARDS, CREDIT, SOURCE_COUNT, STRENGTHS, catalogue } from './knowledge.mjs';

export const REPO = 'https://github.com/Will19771/kitchen-table-pedagogy';

// A language's name in English, from its tag: "en" is English. A tag with no known name is
// shown as it was written.
export function languageName(tag) {
  try {
    return new Intl.DisplayNames(['en-GB'], { type: 'language' }).of(tag) ?? tag;
  } catch {
    return tag;
  }
}

// A card sometimes names another card by its id. Each id that exists becomes a link that
// shows the other card's title.
function withCardLinks(text) {
  return String(text)
    .split(/\b([a-z0-9]+(?:-[a-z0-9]+){2,})\b/)
    .map((piece, at) => (at % 2 === 1 && CARDS.has(piece) ? html`<a href="/evidence/${piece}">${CARDS.get(piece).title}</a>` : piece));
}
const DESCRIPTION = 'Teach anything with test, teach, test, and find out what worked. Every trial is registered before it runs and every result is published.';

export function layout({ title, body, framed = false, data = {}, description = DESCRIPTION, script = null, served = 'This test is served by Kitchen Table Pedagogy.' }) {
  const attributes = Object.entries(data).map(([name, value]) => html` data-${name}="${value}"`);
  return html`<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Kitchen Table Pedagogy</title>
<meta name="description" content="${description}">
<link rel="stylesheet" href="/assets/site.css">
</head>
<body${framed ? html` class="framed"` : ''}${attributes}>
${framed
  ? ''
  : html`<header class="site">
<a class="name" href="/">Kitchen Table Pedagogy</a>
<nav aria-label="Main"><a href="/build">Build</a><a href="/find">Find</a><a href="/trials">Trials</a><a href="/evidence">Evidence</a><a href="/protocol">Protocol</a><a href="/plug">The plug</a><a href="/prices">Prices</a></nav>
</header>`}
<main>
${body}
</main>
${framed
  ? html`<footer class="site"><p>${served}</p></footer>${data['ktp-event'] ? html`
<script src="/assets/test.js"></script>` : ''}${script ? html`
<script src="${script}" defer></script>` : ''}`
  : html`<footer class="site">
<p>Code under the Apache License 2.0. Knowledge under CC BY 4.0. <a href="${REPO}">Source on GitHub</a>. <a href="/privacy">What we keep</a>. <a href="/approval">How trials are approved</a>.</p>
</footer>${script ? html`
<script src="${script}" defer></script>` : ''}`}
</body>
</html>
`.toString();
}

export const home = () =>
  layout({
    title: 'Teach anything. Find out what worked',
    body: html`
<h1>Teach anything. Find out what worked.</h1>
<p class="lead">Kitchen Table Pedagogy is an open place to teach with test, teach, test. A short test comes first. The teaching aims at what that test showed. A second test, on fresh questions, shows what changed.</p>
<p>Every trial is registered before it runs. Every result is published, including the ones that did not work.</p>
<div class="card"><p><strong>This is an early build.</strong> The trial protocol is version 0.1 and will change as people use it. Registration is not open to everyone yet.</p></div>

<h2>How a trial works</h2>
<ol class="steps">
<li><strong>Say what you expect.</strong> Write down what you think will change. The plan is frozen and dated before anyone is tested, so nobody can move the goalposts afterwards.</li>
<li><strong>Test first.</strong> A short test, marked at once. It is not marked into a score. It is marked into codes: the things learners got right, and the kinds of mistake they made.</li>
<li><strong>Teach to what the test showed.</strong> Not to what the book says comes next.</li>
<li><strong>Test again, on fresh questions.</strong> Half the table took form A first and half took form B, so an easier second test cannot pass for learning.</li>
<li><strong>Publish.</strong> For each code: how many learners did better, how many did worse, how many stayed the same, and how often chance alone would do that. "Cannot tell" is a proper answer.</li>
<li><strong>Test once more after a gap.</strong> What a learner can do at the end of a lesson is not the same as what stuck.</li>
</ol>
<p>Some skills cannot be tested on a screen, such as knitting. For those a debrief takes the place of each test: fixed prompts, answered aloud or in writing, and coded by a person other than the learner. The result says plainly that it was told, not tested.</p>
<p><a href="/protocol">Read the protocol</a></p>

<h2>Who it is for</h2>
<div class="card"><h3>Families who teach at home</h3><p>An open research project that families take part in is coming: lessons tried at real kitchen tables, with every result published. Leave an email address and we will tell you when it opens.</p><p><a href="/join">For families who teach at home</a></p></div>
<div class="card"><h3>At your own table</h3><p>A teacher, a parent teaching at home, a student teaching other students. Take a lesson someone has already tried and run it as it is, or change one thing and say why: "I changed X because I expect Y." Your result joins theirs.</p><p><a href="/build">Build a lesson and its test</a></p></div>
<div class="card"><h3>In your app</h3><p>Any app, on a phone or on the web, can plug in. Your learners take the test inside your app, on a page we serve. You never hold the questions, and nobody can pay for a better result.</p><p><a href="/plug">How the plug works</a></p></div>
<div class="card"><h3>With your AI assistant</h3><p>The plug and the evidence cards are written so that an AI assistant can read them. Point yours at <a href="/llms.txt">/llms.txt</a> and ask it to design a trial with you.</p></div>

<h2>What is known</h2>
<p>${CARD_COUNT} evidence cards, each with its sources, short quotations and a note of how each source was checked: ${SOURCE_COUNT} sources in all. Where researchers disagree, the card says so. Anyone may copy and adapt them.</p>
<p><a href="/evidence">Read the evidence cards</a></p>

<h2>What is kept</h2>
<p>A learner is a code number. Their answers are marked, turned into codes and thrown away. We keep no names, and we never hold the list that says whose code is whose.</p>
<p><a href="/privacy">What we keep, in full</a></p>
`,
  });

const STATUS_WORDS = { open: 'Running', 'main-closed': 'Result published, later test still open', closed: 'Closed' };
const statusWords = (status, marking) => (status === 'main-closed' && marking === 'debrief' ? 'Result published, later debrief still open' : STATUS_WORDS[status]);

// The page of a trial shows at most this many of the trials started from it.
export const LATER_SHOWN = 100;

// Where a trial stands, in one sentence. `row` is a line of the list of trials.
export const standingWords = (row) =>
  row.claim ? CLAIM_WORDS[row.claim] : row.status === 'open' ? 'Its trial is still running, so there is no result yet.' : 'Its result is published, with too few finishers to show.';

// The label on every trial whose result rests on debriefs. A debrief is never called a test.
const TOLD = 'Told, not tested';
const capital = (text) => text[0].toUpperCase() + text.slice(1);

export const registry = (rows) =>
  layout({
    title: 'Trials',
    body: html`
<h1>Trials</h1>
<p>Every listed trial, running or closed, whatever its result. A trial that found nothing stays on this list beside the ones that worked. That is the point of the list.</p>
${rows.length === 0
  ? html`<div class="card"><p>No trials are listed yet.</p></div>`
  : html`<div class="scroll"><table>
<thead><tr><th>Trial</th><th>Lesson</th><th>Registered</th><th>Where it is</th><th class="n">Finished</th><th>The claim</th></tr></thead>
<tbody>${rows.map(
      (row) => html`<tr>
<td><a href="/trials/${row.trial_id}">${row.title}</a>${row.marking === 'debrief' ? html` <span class="tag">${TOLD}</span>` : ''}</td>
<td>${row.lesson.id} <span class="small">version ${row.lesson.version}</span></td>
<td class="d">${row.registered_on}</td>
<td>${statusWords(row.status, row.marking)}</td>
<td class="n">${row.finished ?? ''}</td>
<td>${row.claim ? CLAIM_WORDS[row.claim] : row.status === 'open' ? 'Not known yet' : 'Too few to show'}</td>
</tr>`,
    )}</tbody></table></div>`}
`,
  });

const evidenceLinks = (ids) => html`<span class="small">Evidence: ${ids.map((id, at) => html`${at > 0 ? ', ' : ''}<a href="/evidence/${id}">${CARDS.get(id)?.title ?? id}</a>`)}</span>`;

function claimedCode(code, claimed, missing, names) {
  return html`<div class="card">
<h3>${code.label}</h3>
<p class="verdict ${code.verdict}">${VERDICT_WORDS[code.verdict]}</p>
<p>${codeSentence(code, claimed, null, names)}</p>
<p>${ratesSentence(code, 'test_2', names)}</p>
${missing > 0 ? html`<p class="small">${missing === 1 ? `One learner ${names.took} ${names.one} and not ${names.two}. If that learner` : `${missing} learners ${names.took} ${names.one} and not ${names.two}. If every one of them`} had got worse on this, the verdict would be: ${VERDICT_WORDS[code.worst_case.verdict].toLowerCase()}.</p>` : ''}
</div>`;
}

function resultBlock(result) {
  const names = namesFor(result.marking);
  const toldLine = result.marking === 'debrief' ? html`<p><span class="tag">${TOLD}</span> This result rests on what learners said in a debrief. Nobody was tested.</p>` : '';
  const people = html`<dl class="facts">
<dt>Planned</dt><dd>${result.people.planned}</dd>
<dt>Joined</dt><dd>${result.people.enrolled}</dd>
<dt>${capital(names.took)} ${names.one}</dt><dd>${result.people.took_test_1}</dd>
<dt>Finished ${names.both}</dt><dd>${result.people.finished}</dd>
<dt>${capital(names.took)} ${names.one} only</dt><dd>${result.people.missing}</dd>
</dl>`;
  if (!result.enough) return html`<h2>The result</h2>${toldLine}<div class="card"><p>${result.note}</p></div><h2>Who took part</h2>${people}`;
  const claimed = result.codes.filter((code) => code.primary);
  const rest = result.codes.filter((code) => !code.primary);
  return html`
<h2>The result</h2>
${toldLine}<p class="lead verdict ${result.claim.verdict}">${CLAIM_WORDS[result.claim.verdict]}</p>
${claimed.map((code) => claimedCode(code, result.claim.codes_claimed, result.people.missing, names))}
${rest.length > 0
  ? html`<h3>Codes that were watched and not claimed</h3>
<div class="scroll"><table><thead><tr><th>Code</th><th>Kind</th><th class="n">Better</th><th class="n">Same</th><th class="n">Worse</th></tr></thead>
<tbody>${rest.map((code) => html`<tr><td>${code.label}</td><td>${code.kind === 'success' ? 'more is better' : 'fewer is better'}</td><td class="n">${code.improved}</td><td class="n">${code.same}</td><td class="n">${code.worse}</td></tr>`)}</tbody></table></div>
<p class="small">No verdict is given on these. The author made no claim about them, and looking for a pattern afterwards finds one too easily.</p>`
  : ''}
${result.comparison
  ? html`<h2>The two versions, side by side</h2>
<p>${result.comparison.finished.twist} learners finished with the new version and ${result.comparison.finished.parent} with its parent. Who got which was decided by a shuffle, not by the teacher.</p>
${result.comparison.codes.map((row) => html`<div class="card"><h3>${row.label}</h3><p class="verdict ${row.verdict}">${COMPARISON_WORDS[row.verdict]}</p><p>${comparisonSentence(row, result.claim.codes_claimed)}</p></div>`)}`
  : result.comparison_note
    ? html`<p class="small">${result.comparison_note}</p>`
    : ''}
<h2>Who took part</h2>
${people}
${result.use
  ? html`<h2>Time spent</h2><p>${result.use.learners_with_records} learners have time on record, measured by ${{ phone: 'the phone\'s own record', app: 'the app\'s own count', estimate: 'the learner\'s estimate' }[result.use.clock]}. Half of them spent ${result.use.median_minutes} minutes or more.${result.use.dose ? html` ${result.use.dose.met} reached the ${result.use.dose.min_minutes} minutes the plan asked for.` : ''}</p>`
  : ''}
<h2>What this does and does not show</h2>
<ul>${result.cautions.map((caution) => html`<li>${caution.text}<br>${evidenceLinks(caution.evidence)}</li>`)}</ul>
`;
}

function retestBlock(retest, names) {
  if (!retest) return '';
  if (!retest.enough) return html`<h2>What stuck</h2><div class="card"><p>${retest.note}</p></div>`;
  const claimed = retest.codes.filter((code) => code.primary);
  return html`<h2>What stuck</h2>
<p>${retest.people.took_test_3} of the ${retest.people.took_test_1} learners who ${names.took} ${names.one} were ${names.again}, at least ${retest.planned_after_days} days later.${retest.same_form_as_test_1 ? ' They took the form they had taken first, so some of them may have remembered the questions.' : ''}</p>
${claimed.map(
    (code) => html`<div class="card"><h3>${code.label}</h3><p class="verdict ${code.verdict}">${VERDICT_WORDS[code.verdict]}</p>
<p>${codeSentence(code, claimed.length, names.later, names)}</p><p>${ratesSentence(code, 'test_3', names)}</p>
<p class="small">Of the ${code.kept.better_at_test_2} who were better at ${names.two}, ${code.kept.still_better} were still better after the gap.</p></div>`,
  )}`;
}

// `family` is what the list of trials says about this trial's relations: `source`, the trial
// its lesson was started from; `later`, the listed trials started from it, oldest first, with
// `more` when there are more of them than are given here; and `start`, the id of the trial
// the builder would start from, or null if it cannot.
export function trialPage(found, shown, family = null) {
  if (found.listing !== 'listed') {
    return layout({
      title: `Trial ${showCode(found.id)}`,
      body: html`<h1>Trial ${showCode(found.id)}</h1>
<p>This trial is registered and its plan is frozen. It is shown here once it has been approved.</p>
<dl class="facts"><dt>Registered on</dt><dd>${found.registered_on}</dd><dt>Fingerprint</dt><dd class="mono">${found.registration_hash}</dd></dl>
<p><a href="/approval">How trials are approved</a></p>`,
    });
  }
  const plan = found.plan;
  const claimed = new Set(plan.claim.primary_codes);
  const told = plan.marking.method === 'debrief';
  const names = namesFor(plan.marking.method);
  const labels = new Map(plan.taxonomy.codes.map((code) => [code.id, code.label]));
  return layout({
    title: plan.title,
    description: `${plan.title}: a registered ${told ? 'debrief, teach, debrief' : 'test, teach, test'} trial. ${plan.claim.statement}`,
    body: html`
<p class="small"><a href="/trials">Trials</a> / ${showCode(found.id)}</p>
<h1>${plan.title}</h1>
<p><span class="tag">${statusWords(found.status, plan.marking.method)}</span><span class="tag">Registered before it ran</span>${told ? html`<span class="tag">${TOLD}</span>` : ''}${plan.author ? html`<span class="tag">By ${plan.author}</span>` : ''}</p>

<h2>The claim, made before anyone was ${told ? 'debriefed' : 'tested'}</h2>
<blockquote><p>${plan.claim.statement}</p></blockquote>
<p>The codes the author claimed would move:</p>
<ul>${plan.taxonomy.codes.filter((code) => claimed.has(code.id)).map((code) => html`<li>${code.label} <span class="small">(${code.kind === 'success' ? 'more is better' : 'fewer is better'})</span></li>`)}</ul>

<h2>The lesson</h2>
<dl class="facts">
<dt>Lesson</dt><dd>${plan.lesson.url ? html`<a href="${plan.lesson.url}" rel="noopener nofollow">${plan.lesson.id}</a>` : plan.lesson.id}, version ${plan.lesson.version}</dd>
${plan.lesson.made_from
  ? html`<dt>Started from</dt><dd>${plan.lesson.parent ? `Version ${plan.lesson.parent}, with one change.` : 'Run again as it was.'} ${family?.source
      ? html`<a href="/trials/${family.source.trial_id}">${family.source.title}</a>${family.source.author ? ` by ${family.source.author}` : ''}`
      : `Trial ${showCode(plan.lesson.made_from)}`}</dd>`
  : plan.lesson.parent
    ? html`<dt>Made from</dt><dd>version ${plan.lesson.parent}</dd>`
    : ''}
${plan.lesson.twist ? html`<dt>The one change</dt><dd>${plan.lesson.twist}</dd>` : ''}
<dt>The table</dt><dd>${plan.table.age_band}, ${plan.table.setting}, taught in ${languageName(plan.table.language_of_teaching)}, on a ${plan.table.device === 'mixed' ? 'mix of devices' : plan.table.device}</dd>
${told
  ? html`<dt>Debriefs</dt><dd>Told to a person, who ticked the codes; the same prompts each time${plan.design.retest_after_days ? `; debriefed again after ${plan.design.retest_after_days} days` : ''}</dd>`
  : html`<dt>Tests</dt><dd>${plan.marking.method === 'self' ? 'Marked on a page we serve' : 'Marked by the maker or a marker'}; ${plan.design.forms === 'crossed' ? 'half the table took each form first' : 'everyone took the same form first'}${plan.design.retest_after_days ? `; tested again after ${plan.design.retest_after_days} days` : ''}</dd>`}
${plan.tests_summary ? html`<dt>Questions</dt><dd>${Object.entries(plan.tests_summary).map(([name, form]) => `form ${name}: ${form.items}`).join(', ')}. The questions stay sealed so that they can be used again.</dd>` : ''}
</dl>${told
  ? html`
<h2>The prompts</h2>
<p>Every learner is asked these, in these words, before the teaching and after it. Beside each prompt are the codes an answer could show. A person other than the learner listens or reads, and ticks the ones it did show.</p>
<ol>${plan.debrief.prompts.map((prompt) => html`<li>${prompt.prompt} <span class="small">(${prompt.codes.map((id) => labels.get(id)).join('; ')})</span></li>`)}</ol>`
  : ''}

${family?.start ? html`<p><a class="button" href="/build?from=${family.start}">Start from this lesson</a></p>
<p class="small">Run it as it was at your own table, or change one thing and say why. Your plan will name this lesson's trial as the one it was started from.</p>` : ''}

${shown.result ? resultBlock(shown.result) : html`<h2>The result</h2><div class="card"><p>${shown.note}</p></div>`}
${retestBlock(shown.retest, names)}
${family && family.later.length > 0
  ? html`
<h2>Trials started from this one</h2>
<p>Listed trials whose plans name this trial as the one their lesson was started from. Trials are run without accounts, so this page cannot tell whether a later trial was run by someone else or by the same person.</p>
<ul>${family.later.map(
      (row) => html`<li><a href="/trials/${row.trial_id}">${row.title}</a>${row.author ? ` by ${row.author}` : ''}: ${row.lesson.parent ? `version ${row.lesson.version}, with one change` : 'run again as it was'}. ${standingWords(row)}</li>`,
    )}</ul>
${family.more ? html`<p class="small">These are the first ${family.later.length} of them. There are more.</p>` : ''}`
  : ''}

<h2>Check it yourself</h2>
<dl class="facts">
<dt>Registered on</dt><dd>${found.registered_on}</dd>
<dt>Plan fingerprint</dt><dd class="mono">${found.registration_hash}</dd>
${found.closed_on ? html`<dt>Closed on</dt><dd>${found.closed_on}</dd><dt>Result fingerprint</dt><dd class="mono">${found.result_hash}</dd>` : ''}
${found.retest_hash ? html`<dt>${told ? 'Later debrief' : 'Later test'} fingerprint</dt><dd class="mono">${found.retest_hash}</dd>` : ''}
</dl>
<p class="small">A fingerprint is the SHA-256 of the plan or the result, written out in a fixed way. Change one letter and it no longer matches. <a href="/protocol">The protocol</a> says how to work it out. The same facts as data: <a href="/v1/trials/${found.id}">the plan</a>, <a href="/v1/trials/${found.id}/result">the result</a>.</p>
${found.status !== 'open' ? html`<p>A published result is never changed. <a href="/trials/${found.id}/report">The educator's report</a> is private to whoever holds the trial key.</p>` : ''}
`,
  });
}

// The test a learner takes. Built to sit inside another app, so it carries no site header.

const testShell = (title, body, data = {}) => layout({ title, body, framed: true, data });

export function testPage(at) {
  return testShell(
    `Test ${at.test}`,
    html`<h1>${at.test === 1 ? 'A short test before you start' : at.test === 2 ? 'A short test now you have finished' : 'A short test to see what stuck'}</h1>
<p>${at.test === 1 ? 'This shows what to teach you. It does not count towards a grade, so an honest try is worth more than a lucky guess.' : 'It does not count towards a grade. Take your time.'}</p>
<p class="small">Your answers are marked and then thrown away. What is kept is a code number and a count of the kinds of mistake, with no name.</p>
<form class="test" method="post" action="/t/${at.trial.id}/${at.learner.code}/${at.test}">
${at.items.map(
      (item, number) => html`<fieldset><legend>${number + 1}. ${item.prompt}</legend>
${item.options.map((option, value) => html`<label><input type="radio" name="${item.id}" value="${value}" required> <span>${option}</span></label>`)}
</fieldset>`,
    )}
<p><button type="submit">Hand in</button></p>
</form>`,
  );
}

export function testState(at) {
  const code = at.learner ? showCode(at.learner.code) : '';
  switch (at.state) {
    case 'finished':
      return testShell(
        'Thank you',
        html`<h1>Thank you</h1>
<p class="lead">You got ${at.right} of ${at.total}.</p>
<p>${at.test === 1 ? 'That is what the lesson is for. Whoever is teaching you can now see what to work on.' : 'You can close this page.'}</p>`,
        { 'ktp-event': 'test-completed', 'ktp-trial': at.trial.id, 'ktp-test': at.test },
      );
    case 'already':
      return testShell('Already done', html`<h1>You have already done this test</h1><p>Each test can be taken once. You can close this page.</p>`, { 'ktp-event': 'test-already-done', 'ktp-trial': at.trial.id, 'ktp-test': at.test });
    case 'test-1-first':
      return testShell('Test 1 comes first', html`<h1>Test 1 comes first</h1><p><a class="button" href="/t/${at.trial.id}/${at.learner.code}/1">Go to Test 1</a></p>`);
    case 'too-soon':
      return testShell('Not yet', html`<h1>Not yet</h1><p>This test is meant to come after a gap, to see what stuck. It opens in ${at.wait} ${at.wait === 1 ? 'day' : 'days'}.</p><p class="small">Your code is ${code}.</p>`);
    case 'closed':
      return testShell('This trial has finished', html`<h1>This trial has finished</h1><p>It is not taking any more tests. You can close this page.</p>`);
    default:
      return testShell('This link is not right', html`<h1>This link is not right</h1><p>Check it with whoever gave it to you.</p>`);
  }
}

// The educator's report. The key is typed into a form and sent in the body of the request,
// so that it never becomes part of an address that could be saved or shared by accident.

export const reportForm = (found, problem = null) =>
  layout({
    title: 'The educator\'s report',
    body: html`<p class="small"><a href="/trials/${found.id}">Trial ${showCode(found.id)}</a> / report</p>
<h1>The educator's report</h1>
<p>What ${namesFor(found.plan.marking.method).first} showed, what moved, what did not, and up to three changes to try next. It is about the lesson, never about a learner, and it is private to whoever holds the trial key.</p>
${problem ? html`<div class="card"><p><strong>${problem}</strong></p></div>` : ''}
<form method="post" action="/trials/${found.id}/report" autocomplete="off">
<p><label for="key">Trial key</label><br><input id="key" name="key" type="password" required autocomplete="off" spellcheck="false"></p>
<p><button type="submit">Show the report</button></p>
</form>`,
  });

export function reportPage(found, report) {
  const boxes = report.use?.boxes;
  const told = found.plan.marking.method === 'debrief';
  const names = namesFor(found.plan.marking.method);
  return layout({
    title: 'The educator\'s report',
    body: html`<p class="small"><a href="/trials/${found.id}">Trial ${showCode(found.id)}</a> / report</p>
<h1>The educator's report</h1>
<p class="lead">${report.headline}</p>
<p>${report.people.finished} of the ${report.people.took_test_1} learners who ${names.took} ${names.one} finished ${names.both}.</p>

<h2>What to try next</h2>
${report.suggestions.map(
      (suggestion) => html`<div class="card"><h3>${suggestion.rank}. ${suggestion.title}</h3>
<p><strong>Why:</strong> ${suggestion.why}</p>
<p><strong>Try:</strong> ${suggestion.try}</p>
<p>${evidenceLinks(suggestion.evidence)}</p></div>`,
    )}
<p><strong>${report.reminder}</strong></p>

<h2>What ${names.first} showed</h2>
<p>Most room to improve first. This is what the teaching had to aim at.</p>
<div class="scroll"><table><thead><tr><th>Code</th><th>Kind</th><th class="n">At ${names.one}</th></tr></thead>
<tbody>${report.first_test.map((code) => html`<tr><td>${code.label}${code.primary ? html` <span class="tag">claimed</span>` : ''}</td><td>${code.kind === 'success' ? (told ? 'showed it on' : 'got it right on') : told ? 'showed this error on' : 'made this error on'}</td><td class="n">${code.count} of ${code.chances} chances</td></tr>`)}</tbody></table></div>

<h2>What changed, code by code</h2>
${report.changes.map(
      (change) => html`<div class="card"><h3>${change.label}</h3>
${change.verdict ? html`<p class="verdict ${change.verdict}">${VERDICT_WORDS[change.verdict]}</p>` : ''}
<p>${change.split}</p><p>${change.rates}</p>
${change.taught_with ? html`<p class="small">Taught with the move "${change.taught_with}".</p>` : ''}</div>`,
    )}

${boxes
  ? html`<h2>Did using it as intended go with improving?</h2>
<p>The plan asked for ${report.use.dose.min_minutes} minutes: ${report.use.dose.description}</p>
<div class="scroll"><table><thead><tr><th></th><th class="n">Improved</th><th class="n">Did not improve</th></tr></thead>
<tbody><tr><th>Used it as intended</th><td class="n">${boxes.used_improved}</td><td class="n">${boxes.used_not_improved}</td></tr>
<tr><th>Did not</th><td class="n">${boxes.not_used_improved}</td><td class="n">${boxes.not_used_not_improved}</td></tr></tbody></table></div>
<ul>${Object.values(report.use.meaning).map((line) => html`<li>${line}</li>`)}</ul>
<p class="small">${report.use.note}</p>`
  : ''}

${report.comparison
  ? html`<h2>How other trials of this lesson came out</h2>
<p>${report.comparison.note} Trials counted: ${report.comparison.trials}.</p>
<div class="scroll"><table><thead><tr><th>Code</th><th>Here: better, same, worse</th><th>Elsewhere: better, same, worse</th></tr></thead>
<tbody>${report.comparison.codes.map((row) => html`<tr><td>${row.label}</td><td>${row.here.improved}, ${row.here.same}, ${row.here.worse}</td><td>${row.elsewhere.improved}, ${row.elsewhere.same}, ${row.elsewhere.worse}</td></tr>`)}</tbody></table></div>`
  : ''}

${report.started_from
  ? html`<h2>Beside the trial you started from</h2>
<p>${report.started_from.note} <a href="/trials/${report.started_from.trial_id}">See that trial</a>.</p>
${report.started_from.codes
  ? html`<div class="scroll"><table><thead><tr><th>Code</th><th>Here: better, same, worse</th><th>There: better, same, worse</th></tr></thead>
<tbody>${report.started_from.codes.map(
      (row) => html`<tr><td>${row.label}</td><td>${row.here.improved}, ${row.here.same}, ${row.here.worse}</td><td>${row.there ? `${row.there.improved}, ${row.there.same}, ${row.there.worse}` : 'Not counted there'}</td></tr>`,
    )}</tbody></table></div>`
  : ''}`
  : ''}

<h2>Keep in mind</h2>
<ul>${report.cautions.map((caution) => html`<li>${caution.text}</li>`)}</ul>
`,
  });
}

// A debrief in place of a test, for a skill that cannot be tested on a screen.

const debriefShell = (title, body, script = null) => layout({ title, body, framed: true, script, served: 'This page is served by Kitchen Table Pedagogy.' });

// The prompts, for a learner. The boxes have no name and sit in no form, so a browser has
// nothing to send, and the rules this page is served under forbid sending anything at all.
// The address carries no learner code: every learner of a trial sees the same page.
export function debriefPrompts(found) {
  return debriefShell(
    'In your own words',
    html`<h1>In your own words</h1>
<p class="lead">${found.plan.title}</p>
<p>Answer each one as fully as you can, in your own words. This is not a test and nothing here is marked. It helps the person teaching you see what to work on, and later what changed.</p>
<p>You can say your answers aloud to the person running this, or type them here. On a phone you can also tap the microphone on your keyboard and speak.</p>
<div class="card"><p><strong>Nothing you type here is sent or saved.</strong> It stays on this screen until you close the page. To pass your answers on, copy them and send them to the person running this, in the way they asked.</p></div>
<div class="debrief">
${found.plan.debrief.prompts.map((prompt, at) => html`<p><label for="p${at + 1}">${at + 1}. ${prompt.prompt}</label><textarea id="p${at + 1}" rows="5" autocomplete="off"></textarea></p>`)}
<p><button type="button" id="copy" hidden>Copy my answers</button> <span id="copied" class="small" role="status"></span></p>
<p id="by-hand" hidden><label for="all">This device would not copy for you. Press and hold the words below, choose "Select all", then "Copy".</label><textarea id="all" rows="8" readonly></textarea></p>
</div>`,
    '/assets/debrief.js',
  );
}

export function debriefState(state) {
  if (state === 'closed') return debriefShell('This trial has finished', html`<h1>This trial has finished</h1><p>It is not taking any more debriefs. You can close this page.</p>`);
  return debriefShell('This link is not right', html`<h1>This link is not right</h1><p>Check it with whoever gave it to you.</p>`);
}

// The door to the coding sheet. As with the report, the key is typed into a form and sent in
// the body of the request, so that it never becomes part of an address.
export const debriefForm = (found, problem = null) =>
  layout({
    title: 'Code a debrief',
    body: html`<p class="small"><a href="/trials/${found.id}">Trial ${showCode(found.id)}</a> / debrief</p>
<h1>Code a debrief</h1>
<p>For the person who listens to, or reads, what a learner said in a debrief and ticks the codes it showed. That person must not be the learner. Only the ticks are sent. There is nowhere here to put a learner's words.</p>
${problem ? html`<div class="card"><p><strong>${problem}</strong></p></div>` : ''}
<form method="post" action="/trials/${found.id}/debrief" autocomplete="off">
<p><label for="key">Trial key</label><br><input id="key" name="key" type="password" required autocomplete="off" spellcheck="false"></p>
<p><button type="submit">Open the coding sheet</button></p>
</form>
<p class="small">Learners read the prompts at <a href="/d/${found.id}">this address</a>, or hear them from you.</p>`,
  });

// The coding sheet. It is shown only to someone who has just sent the trial key, and it
// carries the key forward in a hidden field so that a table of learners can be coded without
// typing it again for each one. The page is never stored by a browser or a cache, runs no
// script, and can post only to this site.
export function debriefSheet(found, key, sheet, { said = null, problem = null, kept = null } = {}) {
  const plan = found.plan;
  const codes = new Map(plan.taxonomy.codes.map((code) => [code.id, code]));
  const gap = plan.design.retest_after_days;
  const which = [
    [1, 'Debrief 1, before the teaching'],
    [2, 'Debrief 2, after the teaching'],
    [3, `Debrief 3, at least ${gap} days later`],
  ].filter(([test]) => sheet.planned.includes(test) && (test === 3 || found.status === 'open'));
  const ticked = new Set(kept?.ticks ?? []);
  const form =
    found.status === 'closed'
      ? html`<div class="card"><p>This trial is closed. It takes no more debriefs.</p></div>`
      : sheet.learners.length === 0
        ? html`<div class="card"><p>No learner codes have been given out yet. Whoever registered this trial asks for them through <a href="/plug">the plug</a>.</p></div>`
        : html`<form class="test" method="post" action="/trials/${found.id}/debrief" autocomplete="off">
<input type="hidden" name="key" value="${key}">
<p><label for="learner">Learner code</label><br><select id="learner" name="learner" required>
<option value="">Choose a code</option>
${sheet.learners.map((learner) => html`<option value="${learner.code}"${kept?.learner === learner.code ? html` selected` : ''}>${showCode(learner.code)}</option>`)}
</select></p>
<fieldset><legend>Which debrief was it?</legend>
${which.map(([test, words]) => html`<label><input type="radio" name="which" value="${test}" required${kept?.which === String(test) ? html` checked` : ''}> <span>${words}</span></label>`)}
</fieldset>
${plan.debrief.prompts.map(
          (prompt, at) => html`<fieldset><legend>${at + 1}. ${prompt.prompt}</legend>
${prompt.codes.map((id) => html`<label><input type="checkbox" name="tick" value="${prompt.id}.${id}"${ticked.has(`${prompt.id}.${id}`) ? html` checked` : ''}> <span>${codes.get(id).label}${codes.get(id).kind === 'error' ? html` <span class="tag">a mistake</span>` : ''}</span></label>`)}
</fieldset>`,
        )}
<fieldset><legend>Before you send</legend>
<label><input type="checkbox" name="confirm" value="yes" required> <span>I am not this learner, and I ticked only what they said or wrote.</span></label>
</fieldset>
<p><button type="submit">Record this debrief</button></p>
</form>`;
  return layout({
    title: 'Code a debrief',
    body: html`<p class="small"><a href="/trials/${found.id}">Trial ${showCode(found.id)}</a> / debrief</p>
<h1>Code a debrief</h1>
<p class="lead">${plan.title}</p>
${said ? html`<div class="card"><p><strong>${said}</strong></p></div>` : ''}
${problem ? html`<div class="card"><p><strong>${problem}</strong></p></div>` : ''}
<h2>How to code</h2>
<ul>
<li>Ask every learner the same prompts, in the same words, before the teaching and after it. They can read them at <a href="/d/${found.id}">this address</a>, or hear them from you.</li>
<li>Tick a code only where the learner's own words showed it at that prompt. If you are not sure, leave it unticked. A code marked "a mistake" is ticked when the learner showed that mistake.</li>
<li>The person who ticks must not be the learner.</li>
<li>Type nothing a learner said. There is nowhere here to put it, and only the ticks are sent.</li>
<li>A coded debrief cannot be changed once it is recorded.</li>
</ul>
<h2>Code one debrief</h2>
${form}
<h2>Recorded so far</h2>
${sheet.learners.length === 0
  ? html`<p>Nothing yet.</p>`
  : html`<div class="scroll"><table><thead><tr><th>Learner code</th>${sheet.planned.map((test) => html`<th>Debrief ${test}</th>`)}</tr></thead>
<tbody>${sheet.learners.map((learner) => html`<tr><td class="mono">${showCode(learner.code)}</td>${learner.done.map((day) => html`<td class="d">${day ?? 'not yet'}</td>`)}</tr>`)}</tbody></table></div>`}
<p class="small">The key for this trial is held in this page so that you need not type it for each learner. Close the page when you have finished.</p>
`,
  });
}

// The evidence cards.

export function evidenceIndex(q) {
  const strands = catalogue(q);
  const found = strands.reduce((sum, strand) => sum + strand.cards.length, 0);
  return layout({
    title: 'Evidence cards',
    description: `${CARD_COUNT} evidence cards about teaching and learning, each with its sources and how they were checked.`,
    body: html`<h1>Evidence cards</h1>
<p>One finding, method or standard on each card, written so that someone could act on it at a kitchen table. Each card gives its sources, a short quotation where one could be found, how each source was checked, and what its critics say.</p>
<div class="card"><p><strong>Read these as a careful first draft.</strong> They were drafted by an AI research assistant and then checked by a second pass that opened each source again. A person has not yet read every card. If you find a mistake, <a href="${REPO}/issues">tell us</a>.</p><p>These are the cards the software leans on. More drafted cards wait for a person to read them before they are added: <a href="${REPO}/issues/7">the list of waiting cards</a>.</p></div>
<form method="get" action="/evidence" role="search"><p><label for="q">Search the cards</label><br><input id="q" name="q" type="search" value="${q}"></p></form>
${q ? html`<p>${found} ${found === 1 ? 'card mentions' : 'cards mention'} "${q}". <a href="/evidence">Show all ${CARD_COUNT}</a></p>` : ''}
<h2>What the labels mean</h2>
<dl class="facts">${Object.entries(STRENGTHS).map(([name, meaning]) => html`<dt>${name}</dt><dd>${meaning}</dd>`)}</dl>
${strands.map(
      (strand) => html`<h2>${strand.title}</h2>
<ul>${strand.cards.map((card) => html`<li><a href="/evidence/${card.id}">${card.title}</a> <span class="tag">${card.evidence_strength}</span></li>`)}</ul>`,
    )}
<p class="small">${CREDIT} The same cards as data: <a href="/v1/evidence">/v1/evidence</a>.</p>`,
  });
}

export function evidenceCard(card) {
  const part = (title, text) => (text ? html`<h2>${title}</h2><p>${withCardLinks(text)}</p>` : '');
  return layout({
    title: card.title,
    description: card.claim,
    body: html`<p class="small"><a href="/evidence">Evidence</a> / ${card.strand_title}</p>
<h1>${card.title}</h1>
<p><span class="tag">${card.evidence_strength}</span> <span class="small">${STRENGTHS[card.evidence_strength]}</span></p>
<p class="lead">${card.plain_english}</p>
<h2>The claim</h2><p>${card.claim}</p>
${part('How big, and how sure', card.effect_note)}
${part('Where it stops working', card.boundary_conditions)}
${part('What its critics say', card.criticisms)}
${part('How to use it in test, teach, test', card.use_in_test_teach_test)}
${part('An experiment for your own table', card.kitchen_table_experiment)}
${part('Where else the idea could travel', card.cross_pollination)}
<p>${card.mechanisms.map((name) => html`<span class="tag">${name}</span>`)}</p>
<p class="small">Comes from: ${card.origin_discipline}.${card.applies_to?.length ? ` Studied in: ${card.applies_to.join('; ')}.` : ''}</p>
<h2>Sources</h2>
${card.sources.map(
      (source) => html`<div class="card">
<p>${source.authors} (${source.year}). <a href="${source.url}" rel="noopener nofollow">${source.title}</a>. ${source.venue}. <span class="tag">${source.kind}</span></p>
${source.quote ? html`<blockquote><p>"${source.quote}"</p><p class="small">Quotation from the source${source.quote_url && source.quote_url !== source.url ? html`, read at <a href="${source.quote_url}" rel="noopener nofollow">this address</a>` : ''}. It belongs to its authors or publisher.</p></blockquote>` : ''}
<p class="small">How it was checked: ${source.how_checked}</p></div>`,
    )}
<p class="small">${CREDIT} This card as data: <a href="/v1/evidence/${card.id}">/v1/evidence/${card.id}</a>.</p>`,
  });
}

export const notFound = () => layout({ title: 'Not found', body: html`<h1>There is nothing at this address</h1><p><a href="/">Go to the front page</a></p>` });

// Finding a lesson by what a learner gets wrong: the checks there are, one check, and what
// its answers showed. A check is a plan's public taster. Nothing a learner does here is kept.
export const FIND_SHOWN = 100;

const FIND_KEPT = 'Your answers are marked and thrown away. Nothing is kept: no answers, no codes, and no count that anyone took this check.';

export function findIndex(rows, more = false) {
  return layout({
    title: 'Find a lesson',
    body: html`<h1>Find a lesson by what you get wrong</h1>
<p>Answer a few questions. You are then shown the lessons whose trials improved the things your answers showed. You need no code and no account.</p>
<p class="small">${FIND_KEPT}</p>
${rows.length === 0
      ? html`<p>No listed lesson has a short check yet. <a href="/trials">The list of trials</a> shows every listed lesson.</p>`
      : html`<ul class="plain">
${rows.map((row) => html`<li><a href="/find/${row.id}">${row.plan.title}</a>${row.plan.author ? html` by ${row.plan.author}` : ''}: ${row.plan.taster.items.length} questions.</li>`)}
</ul>`}
${more ? html`<p class="small">These are the newest ${rows.length}. There are more.</p>` : ''}`,
  });
}

export function findCheck(found) {
  return layout({
    title: `A short check: ${found.plan.title}`,
    body: html`<p class="small"><a href="/find">Find a lesson</a> / ${found.plan.title}</p>
<h1>A short check</h1>
<p>These ${found.plan.taster.items.length} questions go with the lesson "${found.plan.title}". They are not a test and do not count towards anything, so an honest try is worth more than a lucky guess.</p>
<p class="small">${FIND_KEPT}</p>
<form class="test" method="post" action="/find/${found.id}">
${found.plan.taster.items.map(
      (item, number) => html`<fieldset><legend>${number + 1}. ${item.prompt}</legend>
${item.options.map((option, value) => html`<label><input type="radio" name="${item.id}" value="${value}" required> <span>${option}</span></label>`)}
</fieldset>`,
    )}
<p><button type="submit">See what it shows</button></p>
</form>`,
  });
}

export function findShown(found, shown, lessons, more = false) {
  const labels = new Map(found.plan.taxonomy.codes.map((code) => [code.id, code.label]));
  const named = (codes) => codes.map((code) => labels.get(code) ?? code).join('; ');
  return layout({
    title: `What the check showed: ${found.plan.title}`,
    body: html`<p class="small"><a href="/find">Find a lesson</a> / <a href="/find/${found.id}">${found.plan.title}</a></p>
<h1>What your answers showed</h1>
<p>You got ${shown.right} of ${shown.items} right.</p>
${shown.needs.length === 0
      ? html`<p>These questions found nothing for a lesson to change. That is a few questions, so it does not show that there is nothing to learn here.</p>`
      : html`<ul class="plain">
${shown.needs.map((need) => html`<li><strong>${need.label}.</strong> ${need.kind === 'error' ? `You made this mistake in ${need.count} of the ${need.chances} questions that could show it.` : `You showed this in ${need.count} of the ${need.chances} questions that asked for it.`}</li>`)}
</ul>
<p class="small">A few questions are a pointer and not a diagnosis.</p>
<h2>Lessons whose trials improved these</h2>
${lessons.length === 0
        ? html`<p>No listed lesson on this list of codes has a published result that improved any of these yet. <a href="/trials">The list of trials</a> shows every listed lesson.</p>`
        : html`<ol>
${lessons.map((lesson) => html`<li><a href="/trials/${lesson.trial_id}">${lesson.title}</a>${lesson.author ? html` by ${lesson.author}` : ''}, version ${lesson.version}. Improved ${lesson.improved.length} of your ${shown.needs.length}: ${named(lesson.improved)}.${lesson.worse.length > 0 ? ` Got worse: ${named(lesson.worse)}.` : ''} ${lesson.finished} learners finished its trial.</li>`)}
</ol>
<p class="small">In order of how many of your ${shown.needs.length} each one improved. Only codes a trial made a claim about are counted, and only results with enough learners to show. A trial says what happened at one table. It does not promise the same for you.</p>`}
${more ? html`<p class="small">Only the newest ${FIND_SHOWN} results on this list of codes were looked at.</p>` : ''}`}
<p><a href="/find/${found.id}">Answer again</a></p>
<p class="small">${FIND_KEPT}</p>`,
  });
}

// The page for home educating families, shown before the site opens to them, and the form on
// which an adult leaves an email address to be told when it does.
const WANTS = [
  ['use', 'Use lessons that other families have tried'],
  ['make', 'Make lessons and share them'],
  ['both', 'Both'],
];
export const WANT_IDS = WANTS.map(([id]) => id);

const joinForm = (problem, kept) => html`<form method="post" action="/join">
${problem ? html`<p class="bad" role="alert">${problem}</p>` : ''}
<p><label for="email">Your email address</label><br><input id="email" name="email" type="email" required maxlength="254" autocomplete="email" spellcheck="false" value="${kept.email ?? ''}"></p>
<fieldset class="pick"><legend>What would you mostly like to do? You can leave this out.</legend>
${WANTS.map(([id, words]) => html`<label><input type="radio" name="wants" value="${id}"${kept.wants === id ? html` checked` : ''}> <span>${words}</span></label>`)}
</fieldset>
<p class="pick"><label><input type="checkbox" name="adult" value="yes" required> <span>I am 18 or over.</span></label></p>
<p class="aside"><label for="website">Leave this box empty</label> <input id="website" name="website" type="text" tabindex="-1" autocomplete="off"></p>
<p><button type="submit">Tell me when it opens</button></p>
</form>`;

export const joinPage = (problem = null, kept = {}) =>
  layout({
    title: 'An open research project for families who teach at home',
    description: 'An open research project that families who teach at home take part in: lessons tried at real kitchen tables, with every result published. Leave an email address to be told when it opens.',
    body: html`
<h1>An open research project for families who teach at home</h1>
<p class="lead">Families at kitchen tables in many countries, finding out together what helps a child learn. Every lesson that is tried adds to an answer anyone can read.</p>
<div class="card"><p><strong>Coming soon.</strong> This part of Kitchen Table Pedagogy is not open yet. Leave an email address and we will tell you when it is.</p></div>

<h2>How a family takes part</h2>
<ol class="steps">
<li><strong>Pick a lesson another family has tried,</strong> or make your own.</li>
<li><strong>A short test, the lesson, then a second test</strong> on fresh questions. You see what changed for your child, and only you see it.</li>
<li><strong>Your table's result joins the others,</strong> as counts with no name. A lesson shows how many tables tried it and what changed, including the times nothing did.</li>
<li><strong>Change one thing and say why.</strong> Your version keeps the name of the lesson it came from, so a good idea can be followed from table to table.</li>
</ol>

<h2>Why it is open</h2>
<ul>
<li><strong>Everything can be read, copied and built on:</strong> the lessons, the results, the evidence and the code. Nobody owns what families find out.</li>
<li><strong>Every result is published,</strong> whatever it shows. That is what makes it research and not advertising.</li>
<li><strong>Nobody can pay for a better result.</strong></li>
</ul>

<h2>What is kept about a child</h2>
<ul>
<li>Children have no accounts and nobody can message a child.</li>
<li>We keep no child's name and no child's work. <a href="/privacy">What we keep, in full</a>.</li>
</ul>

<h2>Tell me when it opens</h2>
${joinForm(problem, kept)}
<p class="small">We keep your address and the day you left it, and use them only to tell you about the opening. We do not pass them on. <a href="/join/leave">Take my address off the list</a>.</p>
`,
  });

export const joinThanks = () =>
  layout({
    title: 'Thank you',
    body: html`
<h1>Thank you</h1>
<p class="lead">We will write to you when the site opens to families.</p>
<p>Until then you can <a href="/">read how a trial works</a> or <a href="/evidence">read the evidence cards</a>.</p>
<p class="small">Changed your mind? <a href="/join/leave">Take my address off the list</a>.</p>
`,
  });

export const leavePage = (problem = null) =>
  layout({
    title: 'Take my address off the list',
    body: html`
<h1>Take my address off the list</h1>
<p>Type the address you left. If it is on the list it is removed at once.</p>
<form method="post" action="/join/leave">
${problem ? html`<p class="bad" role="alert">${problem}</p>` : ''}
<p><label for="email">Your email address</label><br><input id="email" name="email" type="email" required maxlength="254" autocomplete="email" spellcheck="false"></p>
<p><button type="submit">Remove it</button></p>
</form>
`,
  });

export const leftPage = () =>
  layout({
    title: 'Done',
    body: html`
<h1>Done</h1>
<p class="lead">If that address was on the list, it has been removed.</p>
<p><a href="/">Back to the first page</a></p>
`,
  });
