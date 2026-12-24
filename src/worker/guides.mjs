// The pages that explain: the protocol, the plug, prices, what we keep, and approval.
// Each is a short version of a document in the docs folder of the repository.

import { JUDGEMENT, RULES, SPOT_CHECK_ONE_IN } from '../protocol/approval.mjs';
import { MAX_PRIMARY, PROTOCOL } from '../protocol/plan.mjs';
import { MARKUP_PERCENT, PLANS, PRICES_CHECKED_ON, TRIAL_KINDS, planPrice, priceList } from '../protocol/price.mjs';
import { MIN_GROUP } from '../protocol/result.mjs';
import { VERB_COMPLETED, VERB_EXPERIENCED, X_CLOCK, X_OBSERVATIONS } from '../protocol/statements.mjs';
import { html } from './html.mjs';
import { layout, REPO } from './pages.mjs';

const pretty = (value) => JSON.stringify(value, null, 2);

export const protocolPage = () =>
  layout({
    title: 'The trial protocol',
    description: 'One way to find out whether teaching worked, for any subject, at any table, in any app.',
    body: html`
<h1>The trial protocol</h1>
<p class="lead">One way to find out whether teaching worked, for any subject, at any table, in any app. Version 0.1.</p>
<p>This page is the short version. <a href="${REPO}/blob/main/docs/PROTOCOL.md">The full protocol</a> is in the repository, with the reasons for each rule and the evidence cards behind it.</p>

<h2>1. The plan comes first</h2>
<p>Before anyone is tested, the author writes a plan. It holds:</p>
<ul>
<li><strong>The lesson</strong> and its family: which version this is, which version it was made from, and the one change that separates them, written as "I changed X because I expect Y." A lesson started from someone else's listed trial names that trial, which is the credit to its author.</li>
<li><strong>The codes</strong>: the author's own map of what a test can show. Each code is one thing a learner gets right (more is better) or one kind of mistake (fewer is better).</li>
<li><strong>The claim</strong>: one sentence, and up to ${MAX_PRIMARY} codes the author expects to move. Only these get a verdict.</li>
<li><strong>The table</strong>: age band, setting, language of teaching, device and planned size. Facts about the group, never about a person.</li>
<li><strong>The tests</strong>: two forms with different questions, each giving every claimed code the same number of chances.</li>
<li>Or, where the skill cannot be tested on a screen, <strong>the prompts of a debrief</strong>. Section 9 says how.</li>
</ul>

<h2>2. The plan is frozen</h2>
<p>On arrival the plan is dated and given a fingerprint: the SHA-256 of the plan and the day, written out in a fixed way. The test questions are sealed, and their own fingerprint is inside the plan. Change a word afterwards and the fingerprint no longer matches.</p>

<h2>3. Two tests, on different questions</h2>
<p>Half the table takes form A first and form B second. The other half takes them the other way round. If one form is easier, it helps both tests equally. Who takes which is decided by a shuffle the author cannot see.</p>

<h2>4. Codes are kept. Answers are not.</h2>
<p>For each learner and each test, what is kept is this and nothing more: for each code, how many chances the test gave, and how many times the code showed. A learner is a code number. There is no place to put a name or an answer, and a record that carries one is refused, not trimmed.</p>

<h2>5. The result is counts of learners</h2>
<p>For each code: how many learners did better at Test 2, how many did worse, and how many stayed the same. Then one question: if the teaching made no difference, how often would a split this uneven turn up? For each claimed code the verdict is one of three.</p>
<ul>
<li><strong>Improved</strong> or <strong>got worse</strong>: chance alone would do this less than 1 time in 20, after allowing for the number of codes claimed.</li>
<li><strong>Cannot tell</strong>: anything else. For a small table this is the usual answer, and it is an honest one.</li>
</ul>
<p>Beside each verdict is the worst case: what the verdict would be if every learner who left before Test 2 had got worse. With fewer than ${MIN_GROUP} finishers no breakdown is shown in public at all.</p>

<h2>6. Nobody sees the result early</h2>
<p>The result is worked out once, when the trial is closed. Until then nobody can see how it is going, the author included, so nobody can stop at a lucky moment. Once published it is never changed. A mistake is put right by a new trial that names the old one.</p>

<h2>7. What stuck</h2>
<p>A plan can ask for a third test after a gap of days. It is reported beside the first result, with one extra line: of the learners who were better at Test 2, how many were still better after the gap.</p>

<h2>8. Two versions, one table</h2>
<p>A plan can set a new version against its parent. A shuffle gives half the table each, everyone takes the same tests, and the result says whether more learners improved with one than with the other.</p>

<h2>9. A debrief in place of a test</h2>
<p>Some skills cannot be tested on a screen: casting on a row of knitting, tying a bandage, holding a conversation. For those a plan can put a debrief in the place of each test.</p>
<ul>
<li>The plan fixes a short list of prompts before anyone is taught. Each prompt names the codes an answer could show, and each claimed code is named by at least two prompts.</li>
<li>Every learner is asked the same prompts, in the same words, before the teaching and after it. They answer aloud, or type on a page that sends nothing and saves nothing.</li>
<li>A person other than the learner listens or reads, and ticks the codes each answer showed. Only the ticks are kept.</li>
<li>The result is worked out in the same way, and it is labelled <strong>Told, not tested</strong>. It shows what learners could say, which is not the same as what they can do, and nobody yet checks the ticks.</li>
</ul>

<h2>What the protocol cannot do</h2>
<ul>
<li>A trial with no comparison shows that something changed between two tests. It cannot show what caused it.</li>
<li>It cannot stop someone inventing learners. It can only make every step public enough that inventing them is risky.</li>
<li>Codes are only as good as the questions. A badly written question measures the wrong thing however carefully it is counted.</li>
<li>A debrief shows what a learner can say. It cannot show what they can do.</li>
<li>One trial is one trial. Trust comes when a different table repeats it.</li>
</ul>
<p class="small">The protocol's name in data is <code>${PROTOCOL}</code>.</p>
`,
  });

export function plugPage(origin) {
  const plan = { protocol: PROTOCOL, title: 'Halving and doubling a recipe', lesson: { id: 'halving-and-doubling-a-recipe', version: '1' }, taxonomy: { id: 'recipe-fractions', version: '1', codes: ['...'] }, claim: { statement: '...', primary_codes: ['...'] }, table: { '...': '...' }, marking: { method: 'self' }, tests: { A: { items: ['...'] }, B: { items: ['...'] } } };
  const use = {
    actor: { account: { homePage: 'https://your-app.example', name: '4K7Q2XMD' } },
    verb: { id: VERB_EXPERIENCED },
    object: { id: 'urn:ktp:trial:TRIALID000:use' },
    result: { duration: 'PT25M', extensions: { [X_CLOCK]: 'app' } },
  };
  const test = {
    actor: { account: { homePage: 'https://your-app.example', name: '4K7Q2XMD' } },
    verb: { id: VERB_COMPLETED },
    object: { id: 'urn:ktp:trial:TRIALID000:test:1' },
    result: { completion: true, extensions: { [X_OBSERVATIONS]: [{ code: 'doubles-a-fraction', opportunities: 4, count: 3 }] } },
  };
  return layout({
    title: 'The plug',
    description: 'How any app, on a phone or on the web, runs a registered trial through Kitchen Table Pedagogy.',
    body: html`
<h1>The plug</h1>
<p class="lead">How an app, on a phone or on the web, runs a trial. Plain JSON over HTTPS, and nothing to install.</p>
<p>If you build with an AI assistant, give it <a href="/llms.txt">/llms.txt</a> or <a href="/v1/openapi.json">/v1/openapi.json</a> and ask it to wire this up. <a href="${REPO}/blob/main/docs/PLUG.md">The full guide</a> is in the repository.</p>

<h2>What you hold and what you never hold</h2>
<ul>
<li>You hold <strong>the trial key</strong>, on your server. It lets you add learners, send time spent, close the trial and read your report.</li>
<li>You hold <strong>the list of who has which code number</strong>. We never see it.</li>
<li>You never hold <strong>the test questions</strong> once they are registered. Learners take the test inside your app, on a page we serve, and it is marked here.</li>
</ul>

<h2>The steps</h2>
<ol class="steps">
<li><strong>Register the plan.</strong> <code>POST ${origin}/v1/trials</code>. You get back the trial's id, its fingerprint and the trial key. The key is shown once.
<pre><code>${pretty(plan)}</code></pre>
<p>To check a plan first, send the same JSON to <code>POST ${origin}/v1/plans/check</code>. It needs no key, registers nothing and says in plain words what to put right. <a href="/build">The builder</a> makes a plan like this one from your answers.</p></li>
<li><strong>Ask for code numbers.</strong> <code>POST ${origin}/v1/trials/{id}/learners</code> with <code>{ "count": 12 }</code>. Each code comes back with the addresses of its tests.</li>
<li><strong>Show Test 1.</strong> Open the learner's first test address in a frame or a web view. There is nothing to sign in to.</li>
<li><strong>Listen for the end.</strong> When the learner hands in, the page sends your app a message: <code>{ "source": "kitchen-table-pedagogy", "event": "test-completed", "trial": "...", "test": 1 }</code>. It says nothing about how they did.</li>
<li><strong>Teach.</strong> That part is yours.</li>
<li><strong>Show Test 2</strong> the same way. It uses the form the learner has not seen.</li>
<li><strong>Send time spent, if you claimed it matters.</strong> <code>POST ${origin}/v1/trials/{id}/statements</code>:
<pre><code>${pretty(use)}</code></pre></li>
<li><strong>Close the trial.</strong> <code>POST ${origin}/v1/trials/{id}/close</code>. The result is worked out, fixed and published. Then read your report at <code>${origin}/trials/{id}/report</code>.</li>
<li><strong>If you planned a later test,</strong> show Test 3 once the gap has passed, then close that part as well: <code>POST ${origin}/v1/trials/{id}/close</code> with <code>{ "part": "later-test" }</code>. The first result does not change. The later one is added beside it.</li>
</ol>

<h2>On a phone</h2>
<p>A web view is enough. The test page needs no sign-in and no cookies, and it loads nothing from any other site. When the test is handed in it tells the app in whichever way the app offers: a frame's parent page, a React Native web view, an iOS message handler called <code>ktp</code> or an Android interface called <code>ktp</code>. The full guide gives each one. None has been tried on a real phone yet.</p>

<h2>If your tests cannot be marked by a key</h2>
<p>Writing, speaking and anything else that needs a marker: register the plan with <code>"marking": { "method": "external" }</code> and no tests. Your marker turns each piece of work into codes, and you send the codes, never the work:</p>
<pre><code>${pretty(test)}</code></pre>
<p>The result page will say that the codes were sent in and not marked here.</p>

<h2>If the skill cannot be tested on a screen</h2>
<p>Knitting, first aid, a conversation: register the plan with <code>"marking": { "method": "debrief" }</code>, a list of prompts in <code>debrief</code>, and no tests. Each learner answers the prompts aloud, or types on a page we serve at <code>${origin}/d/{id}</code>, which sends nothing and saves nothing. A person other than the learner then ticks the codes each answer showed, on the coding sheet at <code>${origin}/trials/{id}/debrief</code>, which asks for the trial key. Nothing is sent as a statement, and you close the trial in the same way.</p>
<p>The result page will say that the result was told and not tested.</p>

<h2>What is refused</h2>
<p>The records follow the shape of <a href="https://github.com/adlnet/xAPI-Spec" rel="noopener">xAPI</a> statements, so tools that speak xAPI can speak to the plug. What is accepted is narrower than xAPI on purpose. A statement that carries a learner's answer, a name, an email address or any field not listed in the guide is refused whole. Send one and you get back the reason.</p>
`,
  });
}

export const pricesPage = () =>
  layout({
    title: 'Prices',
    description: 'What Kitchen Table Pedagogy costs: free to teach, learn and publish in the open.',
    body: html`
<h1>Prices</h1>
<div class="card"><p><strong>These prices are a proposal.</strong> Nothing is charged yet, and they may change before anything is sold.</p></div>
<p class="lead">Teaching, learning and publishing in the open are free. You pay when we spend money on your behalf, or when you want to keep your work private.</p>

<h2>Free</h2>
<ul>
<li>Registering a trial, running it and publishing its result.</li>
<li>Taking a test.</li>
<li>Reading every result, every lesson published in the open and every evidence card.</li>
<li>Connecting your own AI assistant through <a href="/plug">the plug</a>. You pay its maker as you already do. We charge nothing.</li>
</ul>

<h2>AI help bought through us</h2>
<p>The rule is one line: what the model's maker charges, plus ${MARKUP_PERCENT} per cent. The extra pays for hosting and for keeping this place running. Both prices are shown so that you can see what you are paying for.</p>
<div class="scroll"><table>
<thead><tr><th>Model</th><th>Made by</th><th class="n">Maker's price, in</th><th class="n">Maker's price, out</th><th class="n">Our price, in</th><th class="n">Our price, out</th></tr></thead>
<tbody>${priceList().map((model) => html`<tr><td>${model.name}</td><td><a href="${model.source}" rel="noopener">${model.maker}</a></td><td class="n">$${model.list.in.toFixed(2)}</td><td class="n">$${model.list.out.toFixed(2)}</td><td class="n">$${model.ours.in.toFixed(2)}</td><td class="n">$${model.ours.out.toFixed(2)}</td></tr>`)}</tbody>
</table></div>
<p class="small">US dollars per million tokens. A token is a piece of a word: a short word is one token and a long word is several. "In" is what the model reads and "out" is what it writes. The makers' prices were read from their own pages on ${PRICES_CHECKED_ON}. They are the standard rates for ordinary requests: the makers charge more for very long requests and for faster service, and they change their prices.</p>
<p>Credit is bought in advance. Work that the balance cannot cover does not start, so there is never a bill afterwards.</p>

<h2>Never charged</h2>
<ul>
<li>Learners are never charged.</li>
<li>Nobody is charged to read a result.</li>
<li>Nothing is taken from what a teacher earns by teaching.</li>
</ul>

<h2>Paid plans, for work kept private</h2>
<p>Two plans go on sale when the service opens. Neither is on sale yet.</p>
<div class="scroll"><table>
<thead><tr><th>Plan</th><th>Price</th><th>What it is for</th></tr></thead>
<tbody>${PLANS.map((plan) => html`<tr><td>${plan.name}</td><td>${planPrice(plan)}</td><td>${plan.purpose}</td></tr>`)}</tbody>
</table></div>
<h3>Three kinds of trial</h3>
<div class="scroll"><table>
<thead><tr><th>Kind</th><th>Who can run one</th><th>What the public sees</th></tr></thead>
<tbody>${TRIAL_KINDS.map((kind) => html`<tr><td>${kind.name}</td><td>${kind.who}</td><td>${kind.public}</td></tr>`)}</tbody>
</table></div>
<p>A result counts here only if it was registered in the open first. A trial that is held back is registered in the open: its fingerprint is public from the first day, so anyone can check later that the plan published is the plan that was registered. The day is set at registration.</p>
<p>A rehearsal is for practice. It cannot be turned into a result afterwards.</p>
<p>Only open trials are built. The other two need accounts first. What else each plan includes is not decided.</p>
`,
  });

export const privacyPage = () =>
  layout({
    title: 'What we keep',
    description: 'What Kitchen Table Pedagogy keeps about a learner: a code number and counts of codes. No names and no answers.',
    body: html`
<h1>What we keep</h1>
<div class="card"><p><strong>This page describes what the software does.</strong> It is not a privacy notice. A privacy notice, checked by a privacy lawyer, comes before the service opens to the public.</p></div>

<h2>About a learner</h2>
<p>A learner is a code number given out by the trial. For that code number we keep:</p>
<ul>
<li>which tests it took, which form of each, the day, and how many seconds the test took;</li>
<li>where a debrief takes the place of a test: which debriefs were coded for it, and the day;</li>
<li>while a test is open on the learner's screen, the moment it was opened, so that we can work out how long it took. That moment is erased when the test is handed in. A test that is opened and never handed in is erased when the trial closes;</li>
<li>for each code in the author's map: how many chances the test gave and how many times the code showed;</li>
<li>how many minutes of use an app reported, if the trial measured that.</li>
</ul>
<p>That is all. In particular we do not keep:</p>
<ul>
<li><strong>A learner's name, email address or any contact detail.</strong> There is nowhere to put one.</li>
<li><strong>Answers.</strong> A test taken here is marked, turned into codes, and the answers are let go. They are never written down.</li>
<li><strong>What a learner says or types in a debrief.</strong> The page of prompts sends nothing and saves nothing, and the person who codes it sends only ticks. That rests on the code we serve, which is public, and not on anything a browser can prove. A learner who would sooner not rely on it can say their answers aloud.</li>
<li><strong>The list that says whose code is whose.</strong> It stays with the teacher or the app that handed the codes out.</li>
<li><strong>Recordings, photographs or written work.</strong></li>
<li><strong>The time of day of a finished test.</strong> Only the day.</li>
</ul>

<h2>In public</h2>
<p>A result is counts for a whole table. It never shows one learner. With fewer than ${MIN_GROUP} finishers no breakdown is published at all.</p>

<h2>An adult who asks for news</h2>
<p>An adult who wants to be told when the site opens to families can leave an email address on <a href="/join">the page for families</a>. We keep that address, the day it was left and, if they chose one, which of three things they would mostly like to do. It is used only to send news of the opening and is not passed on. Anyone can <a href="/join/leave">take an address off the list</a>. It is the one contact detail the service holds, and it is about that adult, never about a learner.</p>

<h2>A draft in the builder</h2>
<p>A draft made on <a href="/build">the builder page</a> is the author's own lesson. It holds nothing about a learner. It is kept in the author's browser. Each answer is sent here with the draft so that the script can reply, and it is used for that one reply: no table holds drafts, and the builder writes nothing to a log.</p>

<h2>What is not settled</h2>
<ul>
<li><strong>The smallest group.</strong> ${MIN_GROUP} is a starting value. When every learner in a small group has the same outcome, the count says something about each of them, so the right number may be higher. That is a question for a data protection adviser.</li>
<li><strong>A table of one.</strong> A parent teaching one child sees that child's result in their private report. It is never published on its own.</li>
<li><strong>A sample of work for checking marking.</strong> Planned and not built: a small sample kept only with consent, so that a second marker can check the first.</li>
<li><strong>The host's own logs.</strong> The service runs on Cloudflare Workers. Request logging is switched off in the configuration in the repository. A test address contains the learner's code number, so anyone running their own copy should leave it off.</li>
</ul>
<p><a href="${REPO}/blob/main/docs/PRIVACY.md">The full note</a> is in the repository.</p>
`,
  });

export const approvalPage = () =>
  layout({
    title: 'How trials are approved',
    description: 'The published checklist a trial must pass before it is listed in public.',
    body: html`
<h1>How trials are approved</h1>
<p class="lead">Registration never waits. A plan is frozen and dated the moment it arrives and the trial can run at once. Approval decides one thing: whether the public can see it.</p>
<p>An AI check reads each trial against the list below and lists it straight away if every line passes. Anything it is unsure of waits for a person, with the reason. The AI can pass a line or hold it. It cannot refuse a trial on its own. A person also looks at about one listed trial in ${SPOT_CHECK_ONE_IN}, chosen at random.</p>
<div class="card"><p><strong>Not connected yet.</strong> In this early build the lines a rule can check are checked, and the AI check is not yet connected. Until it is, a person decides every trial.</p></div>

<h2>Checked by rule</h2>
<ul>${Object.values(RULES).map((line) => html`<li>${line}</li>`)}</ul>

<h2>Checked by judgement</h2>
<ul>${JUDGEMENT.map((line) => html`<li>${line.title}</li>`)}</ul>

<h2>If you disagree</h2>
<p>Every held trial is told which lines held it and why. A person makes the final decision, and <a href="${REPO}/issues">the checklist itself is open to challenge</a>.</p>
`,
  });
