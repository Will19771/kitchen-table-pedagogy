// The one stylesheet. No web fonts, no images and no scripts: a page is its text.
//
// The colours: a cream page, peach cards, deep blue for links and buttons, and sky blue for
// second buttons. Text is dark grey, never black. test/style.test.mjs checks every pair of
// text and background for contrast, in light and in dark.

export const STYLE = `
:root {
  color-scheme: light dark;
  --paper: #fff8f1; --ink: #374151; --soft: #5b6178; --line: #f2c9a5; --card: #ffffff; --blush: #ffdfc2;
  --accent: #2f5aa8; --deep: #244a8c; --sky: #d6e6ff; --sky-ink: #1e3a6e; --button: #2f5aa8; --button-ink: #ffffff;
  --good: #166534; --bad: #991b1b; --unsure: #8a4b12;
}
@media (prefers-color-scheme: dark) {
  :root {
    --paper: #10122a; --ink: #e8ebfa; --soft: #aab1d1; --line: #2f3566; --card: #191c3b; --blush: #1e2247;
    --accent: #b5cdf5; --deep: #d6e6ff; --sky: #26315c; --sky-ink: #d6e6ff;
    --good: #86d9a7; --bad: #fca5a5; --unsure: #f2c9a5;
  }
}
* { box-sizing: border-box; }
html { font-size: 106.25%; -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 1rem/1.6 system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", sans-serif; }
a { color: var(--accent); text-underline-offset: 0.15em; }
a:hover { color: var(--deep); }
a:focus-visible, button:focus-visible, input:focus-visible, textarea:focus-visible, select:focus-visible, summary:focus-visible, [tabindex]:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
header.site, footer.site, main { max-width: 46rem; margin: 0 auto; padding: 0 1.25rem; }
header.site { padding-top: 1.25rem; padding-bottom: 0.75rem; display: flex; flex-wrap: wrap; gap: 0.5rem 1.5rem; align-items: baseline; border-bottom: 1px solid var(--line); }
header.site .name { font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; font-size: 1.15rem; font-weight: 700; color: var(--ink); text-decoration: none; }
header.site nav { display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; font-size: 0.95rem; }
main { padding-top: 1.5rem; padding-bottom: 3rem; }
footer.site { padding-top: 1rem; padding-bottom: 2rem; border-top: 1px solid var(--line); color: var(--soft); font-size: 0.9rem; }
h1, h2, h3 { font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; line-height: 1.2; margin: 2rem 0 0.6rem; }
h1 { font-size: 2.1rem; margin-top: 0.5rem; color: var(--accent); }
h2 { font-size: 1.45rem; }
h3 { font-size: 1.15rem; }
p, ul, ol, dl, table, blockquote { margin: 0 0 1rem; }
.lead { font-size: 1.2rem; }
.small, small { font-size: 0.88rem; color: var(--soft); }
p.bad { color: var(--bad); font-weight: 600; }
.aside { position: absolute; left: -200rem; }
.card { background: var(--blush); border: 1px solid var(--line); border-radius: 10px; padding: 1rem 1.15rem; margin: 0 0 1rem; }
.card > :last-child { margin-bottom: 0; }
.card h3 { margin-top: 0; }
.steps { counter-reset: step; list-style: none; padding: 0; }
.steps li { counter-increment: step; position: relative; padding: 0 0 0.9rem 2.6rem; }
.steps li::before { content: counter(step); position: absolute; left: 0; top: 0.05rem; width: 1.8rem; height: 1.8rem; border-radius: 50%; background: var(--button); color: var(--button-ink); font-weight: 700; text-align: center; line-height: 1.8rem; }
.verdict { font-weight: 700; }
.verdict.improved, .verdict.held, .verdict.twist-better { color: var(--good); }
.verdict.worse, .verdict.went-the-wrong-way { color: var(--bad); }
.verdict.cannot-tell, .verdict.not-shown, .verdict.partly-held, .verdict.parent-better { color: var(--unsure); }
.tag { display: inline-block; border: 1px solid var(--line); border-radius: 0.9rem; padding: 0.05rem 0.6rem; font-size: 0.82rem; color: var(--soft); margin: 0 0.25rem 0.25rem 0; }
table { border-collapse: collapse; width: 100%; font-size: 0.95rem; }
th, td { text-align: left; padding: 0.45rem 0.6rem 0.45rem 0; border-bottom: 1px solid var(--line); vertical-align: top; }
th { font-weight: 600; }
td.n, th.n { text-align: right; font-variant-numeric: tabular-nums; }
td.d { white-space: nowrap; font-variant-numeric: tabular-nums; }
.scroll { overflow-x: auto; }
code, .mono { font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; font-size: 0.88em; overflow-wrap: anywhere; }
pre { background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 0.85rem 1rem; overflow-x: auto; font-size: 0.85rem; line-height: 1.5; }
blockquote { border-left: 3px solid var(--line); padding: 0.1rem 0 0.1rem 0.9rem; color: var(--soft); }
dl.facts { display: grid; grid-template-columns: minmax(8rem, max-content) 1fr; gap: 0.3rem 1rem; }
dl.facts dt { color: var(--soft); }
dl.facts dd { margin: 0; }
form.test fieldset { border: 1px solid var(--line); border-radius: 10px; background: var(--card); margin: 0 0 1rem; padding: 0.9rem 1rem; }
form.test legend { float: left; width: 100%; font-weight: 600; padding: 0; margin: 0 0 0.3rem; }
form.test legend + label { clear: both; }
form.test label { display: flex; gap: 0.7rem; align-items: center; padding: 0.65rem 0.5rem; border-radius: 8px; cursor: pointer; min-height: 2.75rem; }
form.test label:hover { background: var(--paper); }
form.test input[type="radio"], form.test input[type="checkbox"] { width: 1.25rem; height: 1.25rem; flex: none; accent-color: var(--accent); }
.debrief label { font-weight: 600; }
.debrief textarea { display: block; resize: vertical; margin-top: 0.3rem; }
button, .button { font: inherit; font-weight: 600; background: var(--button); color: var(--button-ink); border: 0; border-radius: 8px; padding: 0.75rem 1.4rem; cursor: pointer; text-decoration: none; display: inline-block; }
button:hover, .button:hover { filter: brightness(0.93); }
a.button:hover { color: var(--button-ink); }
a.button.quiet:hover { color: var(--sky-ink); }
button.quiet, .button.quiet { background: var(--sky); color: var(--sky-ink); }
input[type="text"], input[type="email"], input[type="password"], input[type="search"], textarea, select { font: inherit; width: 100%; padding: 0.65rem 0.75rem; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); }
.framed main { padding-top: 1rem; }
[hidden] { display: none !important; }
button.mini, .button.mini { padding: 0.3rem 0.7rem; font-size: 0.85rem; min-height: 2rem; }
button.link { background: none; color: var(--accent); padding: 0.25rem 0.3rem; font-size: 0.88rem; text-decoration: underline; text-underline-offset: 0.15em; }
button.link:hover { color: var(--deep); filter: none; }
button:disabled { opacity: 0.6; cursor: default; }
.not-yet { color: var(--soft); font-style: italic; }
.passes { color: var(--good); font-weight: 700; }
.fails { color: var(--bad); font-weight: 700; }
.tag.right { color: var(--good); border-color: var(--good); }
.tag.claim { color: var(--sky-ink); background: var(--sky); border-color: var(--sky); }
.plan .part { border: 1px solid var(--line); border-radius: 10px; background: var(--card); padding: 0.9rem 1.1rem; margin: 0 0 1rem; scroll-margin: 1rem; }
.plan .part > :first-child { margin-top: 0; }
.plan .part > :last-child { margin-bottom: 0; }
.plan .part h3 { margin-top: 1.2rem; }
.plan .part.fresh { border-color: var(--accent); box-shadow: 0 0 0 3px var(--sky); }
.plan dl.facts dd, .plan h2, .plan p { overflow-wrap: anywhere; }
.questions > li { margin-bottom: 0.8rem; }
.questions p, .questions ul { margin-bottom: 0.3rem; }
body[data-page="build"] footer.site { padding-bottom: 5.5rem; }
.bubble { position: fixed; right: 1rem; bottom: 1rem; z-index: 3; border-radius: 999px; box-shadow: 0 4px 14px color-mix(in srgb, var(--ink) 25%, transparent); }
.chat { position: fixed; right: 1rem; bottom: 4.6rem; z-index: 2; width: min(26rem, calc(100vw - 2rem)); height: min(48rem, calc(100vh - 6rem)); display: flex; flex-direction: column; background: var(--paper); border: 1px solid var(--line); border-radius: 14px; box-shadow: 0 8px 28px color-mix(in srgb, var(--ink) 25%, transparent); overflow: hidden; }
.chat-head { display: flex; align-items: baseline; gap: 0.75rem; padding: 0.6rem 0.9rem; border-bottom: 1px solid var(--line); background: var(--card); }
.chat-head h2 { font-size: 1.05rem; margin: 0; }
.chat-head p { margin: 0; flex: 1; }
.chat-body { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; position: relative; }
.log { flex: 1 0 auto; padding: 0.8rem 0.9rem; display: flex; flex-direction: column; justify-content: flex-end; gap: 0.5rem; }
.msg { max-width: 92%; border-radius: 12px; padding: 0.5rem 0.8rem; }
.msg p { margin: 0 0 0.35rem; overflow-wrap: anywhere; }
.msg p:last-child { margin-bottom: 0; }
.msg .who { display: block; font-size: 0.75rem; font-weight: 700; }
.msg.from-script { background: var(--blush); align-self: flex-start; }
.msg.from-you { background: var(--sky); color: var(--sky-ink); align-self: flex-end; }
.answer { border-top: 1px solid var(--line); padding: 0.6rem 0.9rem 0.8rem; background: var(--card); }
.answer > :last-child { margin-bottom: 0; }
.answer label { display: block; font-weight: 600; font-size: 0.92rem; margin: 0.4rem 0 0.2rem; }
.answer .label-small { font-weight: 400; font-size: 0.85rem; color: var(--soft); }
.answer textarea { resize: vertical; display: block; }
.answer button[type="submit"] { margin-top: 0.6rem; }
.answer p { margin: 0.3rem 0 0; }
.chips { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0.5rem 0 0; }
.chips .chip { padding: 0.5rem 0.9rem; border-radius: 999px; }
.tried { display: grid; gap: 0.7rem; margin: 0.5rem 0 0; }
.tried button { text-align: left; }
.pick, .wrong { border: 1px solid var(--line); border-radius: 8px; padding: 0.3rem 0.7rem 0.6rem; margin: 0.5rem 0 0; }
.pick legend, .wrong legend { font-weight: 600; font-size: 0.92rem; padding: 0 0.3rem; }
.pick label { display: flex; gap: 0.5rem; align-items: baseline; font-weight: 400; }
.pick input { flex: none; width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
.wrong-row.with-shows { display: grid; grid-template-columns: 1fr 1fr; column-gap: 0.5rem; align-items: end; }
.wrong-row.with-shows > :nth-child(1) { grid-area: 1 / 1; }
.wrong-row.with-shows > :nth-child(2) { grid-area: 2 / 1; }
.wrong-row.with-shows > :nth-child(3) { grid-area: 1 / 2; }
.wrong-row.with-shows > :nth-child(4) { grid-area: 2 / 2; }
.paste { margin-top: 0.7rem; }
.paste summary { cursor: pointer; color: var(--accent); }
.paste button { margin-top: 0.5rem; }
.chat-tools { display: flex; flex-wrap: wrap; gap: 0.4rem; padding: 0.5rem 0.9rem; border-top: 1px solid var(--line); background: var(--card); }
.chat-tools:not(:has(button:not([hidden]))) { display: none; }
@media (min-width: 60rem) { body.chat-open { padding-right: 28rem; } }
@media (max-width: 40rem) {
  .chat { left: 0; right: 0; bottom: 0; width: auto; height: 72vh; border-radius: 14px 14px 0 0; border-width: 1px 0 0; }
  body.chat-open { padding-bottom: 72vh; }
  body.chat-open .bubble { display: none; }
}
`;

// Tells the app that holds the test page that the learner has finished. It carries the trial
// and the test number, which the app already knows, and nothing about the learner.
export const TEST_SCRIPT = `
(function () {
  var data = document.body.dataset;
  if (!data.ktpEvent) return;
  var message = { source: 'kitchen-table-pedagogy', event: data.ktpEvent, trial: data.ktpTrial, test: Number(data.ktpTest) };
  var text = JSON.stringify(message);
  // A page inside a frame.
  if (window.parent && window.parent !== window) window.parent.postMessage(message, '*');
  // A React Native web view.
  if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) window.ReactNativeWebView.postMessage(text);
  // An iOS web view whose app registered a message handler called "ktp".
  var ios = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.ktp;
  if (ios && ios.postMessage) ios.postMessage(message);
  // An Android web view whose app added a JavaScript interface called "ktp".
  if (window.ktp && window.ktp.postMessage) window.ktp.postMessage(text);
})();
`;

// The page of prompts in a debrief. This copies what the learner typed to their own clipboard,
// so that they can paste it into a message to the person running the trial. It sends nothing
// and stores nothing, and a test reads it to hold it to that (test/debrief.test.mjs). The
// rules sent with the page are a second line of defence: see `secure` in index.mjs.
export const DEBRIEF_SCRIPT = `
(function () {
  var button = document.getElementById('copy');
  var said = document.getElementById('copied');
  var byHand = document.getElementById('by-hand');
  var all = document.getElementById('all');
  if (!button || !said || !byHand || !all) return;
  function gather() {
    var boxes = document.querySelectorAll('.debrief textarea[id^="p"]');
    var parts = [];
    for (var at = 0; at < boxes.length; at += 1) {
      var label = document.querySelector('label[for="' + boxes[at].id + '"]');
      parts.push((label ? label.textContent : String(at + 1) + '.') + '\\n' + (boxes[at].value.trim() || '(no answer)'));
    }
    return parts.join('\\n\\n');
  }
  // If the device will not let a page copy, show everything in one box to copy by hand.
  function showByHand(text) {
    said.textContent = '';
    all.value = text;
    byHand.hidden = false;
    all.focus();
    all.select();
  }
  button.hidden = false;
  button.addEventListener('click', function () {
    var text = gather();
    if (!navigator.clipboard || !navigator.clipboard.writeText) return showByHand(text);
    navigator.clipboard.writeText(text).then(
      function () {
        byHand.hidden = true;
        said.textContent = 'Copied. Now paste it into a message to the person running this.';
      },
      function () {
        showByHand(text);
      }
    );
  });
})();
`;
