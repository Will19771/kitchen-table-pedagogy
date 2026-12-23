// The script that runs on the builder page, in the educator's browser.
//
// It keeps the draft in the browser's own storage, sends each answer to /build/turn and shows
// what comes back: the reply, the next question and the plan as it now stands. It can also
// show the list of lessons a draft can be started from, which it reads from /build/tried. It
// decides nothing itself. The plan's markup is made and escaped on the server, and is the only thing
// put on the page as markup. Everything else is put there as plain text.
//
// It is written as one string because the Worker serves it as a file. It uses no backticks.

export const BUILD_SCRIPT = String.raw`
(function () {
  'use strict';
  var KEY = 'ktp-builder-v1';
  var MOST_UNDO = 30;
  var MOST_WRONG = 5;
  var byId = function (id) { return document.getElementById(id); };
  var preview = byId('preview');
  var bubble = byId('bubble');
  var chat = byId('chat');
  var log = byId('log');
  var scroller = byId('scroll') || log;
  var form = byId('answer');
  var progress = byId('progress');
  var undoButton = byId('undo');
  var exampleButton = byId('example');
  var debriefButton = byId('example-debrief');
  var againButton = byId('again');
  var triedButton = byId('tried');
  var closeButton = byId('close');
  if (!preview || !bubble || !chat || !log || !form || !window.fetch) return;

  var state = { draft: null, history: [] };
  var current = null;
  var busy = false;
  var playing = false;
  var planUrl = null;

  function make(tag, attributes, children) {
    var node = document.createElement(tag);
    Object.keys(attributes || {}).forEach(function (name) {
      var value = attributes[name];
      if (value === null || value === undefined || value === false) return;
      if (name === 'text') node.textContent = value;
      else if (name === 'value') node.value = value;
      else node.setAttribute(name, value === true ? '' : value);
    });
    (children || []).forEach(function (child) { if (child) node.appendChild(child); });
    return node;
  }

  // The draft is kept in this browser and nowhere else.
  function load() {
    try {
      var kept = JSON.parse(window.localStorage.getItem(KEY) || 'null');
      if (kept && typeof kept === 'object') {
        state.draft = kept.draft && typeof kept.draft === 'object' ? kept.draft : null;
        state.history = Array.isArray(kept.history) ? kept.history.slice(-MOST_UNDO) : [];
      }
    } catch (error) {
      state = { draft: null, history: [] };
    }
  }
  function save() {
    try {
      if (state.draft === null && state.history.length === 0) window.localStorage.removeItem(KEY);
      else window.localStorage.setItem(KEY, JSON.stringify(state));
    } catch (error) {
      // No storage here, so the draft lasts as long as this page stays open.
    }
  }

  function tell(who, lines, cards) {
    if (!lines || lines.length === 0) return null;
    var box = make('div', { class: 'msg ' + (who === 'you' ? 'from-you' : 'from-script') });
    box.appendChild(make('span', { class: 'who', text: who === 'you' ? 'You' : 'The script' }));
    lines.forEach(function (line) { if (String(line).trim() !== '') box.appendChild(make('p', { text: line })); });
    if (cards && cards.length > 0) {
      var why = make('p', { class: 'small', text: 'Why this is asked: ' });
      cards.forEach(function (card, at) {
        if (at > 0) why.appendChild(document.createTextNode('; '));
        why.appendChild(make('a', { href: '/evidence/' + card.id, target: '_blank', rel: 'noopener', text: card.title }));
      });
      why.appendChild(document.createTextNode(' (each opens in a new tab)'));
      box.appendChild(why);
    }
    log.appendChild(box);
    return box;
  }

  // Bring a message to the top of the panel, so that it and the form under it can be read
  // together. The conversation and the form scroll as one.
  function show(box) {
    if (box && typeof box.offsetTop === 'number') scroller.scrollTop = Math.max(0, box.offsetTop - 8);
  }

  function lock(on) {
    var controls = chat.querySelectorAll('button, input, textarea, select');
    for (var i = 0; i < controls.length; i += 1) {
      if (controls[i] !== closeButton && controls[i] !== exampleButton && controls[i] !== debriefButton) controls[i].disabled = on;
    }
  }

  function post(body) {
    return window.fetch('/build/turn', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(function (response) {
      return response.json().then(function (data) {
        if (!response.ok) throw { told: data && typeof data.error === 'string' ? data.error : null };
        return data;
      });
    });
  }

  // Send one thing to the script: an answer, a question, a step to open again or a question
  // to remove. "shown" is what the person sees as their own message.
  function send(extra, shown) {
    if (busy) return Promise.resolve(false);
    busy = true;
    form.setAttribute('aria-busy', 'true');
    lock(true);
    if (shown) tell('you', shown);
    var before = extra.keepHistory ? null : state.draft;
    var body = { draft: state.draft, step: Object.prototype.hasOwnProperty.call(extra, 'step') ? extra.step : current ? current.step : null };
    if (typeof extra.say === 'string') body.say = extra.say;
    if (extra.question) body.question = extra.question;
    if (extra.prompt) body.prompt = extra.prompt;
    if (extra.remove) body.remove = extra.remove;
    if (typeof extra.start === 'string') body.start = extra.start;
    return post(body).then(function (out) {
      apply(out, before);
      return true;
    }, function (error) {
      show(tell('script', [error && error.told ? error.told : 'That did not get through. Your draft is safe in this browser. Try again in a moment.']));
      return false;
    }).then(function (worked) {
      busy = false;
      form.removeAttribute('aria-busy');
      lock(!!playing);
      return worked;
    });
  }

  function linkPlan(plan) {
    if (planUrl) {
      window.URL.revokeObjectURL(planUrl);
      planUrl = null;
    }
    var links = document.querySelectorAll('.download-plan');
    var able = !!(plan && window.Blob && window.URL && window.URL.createObjectURL);
    if (able) planUrl = window.URL.createObjectURL(new window.Blob([JSON.stringify(plan, null, 2) + '\n'], { type: 'application/json' }));
    for (var i = 0; i < links.length; i += 1) {
      if (able) links[i].setAttribute('href', planUrl);
      else links[i].removeAttribute('download');
    }
  }

  function tools() {
    var started = !!(state.draft && state.draft.title !== null && state.draft.title !== undefined);
    undoButton.hidden = !!playing || state.history.length === 0;
    againButton.hidden = !!playing || !started;
    if (triedButton) triedButton.hidden = !!playing || started;
    exampleButton.hidden = (started && !playing) || playing === 'debrief';
    exampleButton.textContent = playing === 'tests' ? 'Stop the example' : 'Play the recipe example';
    if (debriefButton) {
      debriefButton.hidden = (started && !playing) || playing === 'tests';
      debriefButton.textContent = playing === 'debrief' ? 'Stop the example' : 'Play the knitting example';
    }
  }

  function apply(out, before) {
    var same = !out.ok && current && current.step === out.step;
    if (before && JSON.stringify(before) !== JSON.stringify(out.draft)) {
      state.history.push(before);
      if (state.history.length > MOST_UNDO) state.history.shift();
    }
    state.draft = out.draft;
    save();
    current = out;
    var said = tell('script', out.reply);
    var asked = same ? null : tell('script', out.ask.say, out.ask.cards);
    preview.innerHTML = out.preview;
    progress.textContent = out.progress.done + ' of ' + out.progress.of + ' parts done';
    if (!same) buildForm(out.ask, out.plan);
    linkPlan(out.plan);
    tools();
    show(said || asked);
    var fresh = preview.querySelector('.fresh');
    if (fresh && fresh.scrollIntoView) fresh.scrollIntoView({ block: 'nearest' });
  }

  function chips(ask) {
    if (!ask.chips || ask.chips.length === 0) return null;
    var row = make('div', { class: 'chips', role: 'group', 'aria-label': 'Quick answers' });
    ask.chips.forEach(function (chip) {
      row.appendChild(make('button', { type: 'button', class: 'chip quiet', 'data-say': chip.value, text: chip.label }));
    });
    return row;
  }

  function addWrong(set, mistakes) {
    var at = set.querySelectorAll('.wrong-row').length + 1;
    if (at > MOST_WRONG) return null;
    var shows = !!(mistakes && mistakes.length > 0);
    var row = make('div', { class: shows ? 'wrong-row with-shows' : 'wrong-row' });
    var answer = make('input', { type: 'text', id: 'q-wrong-' + at, autocomplete: 'off' });
    row.appendChild(make('label', { for: 'q-wrong-' + at, class: 'label-small', text: 'Wrong answer ' + at }));
    row.appendChild(answer);
    if (shows) {
      var select = make('select', { id: 'q-shows-' + at, 'aria-label': 'The mistake that wrong answer ' + at + ' shows' });
      select.appendChild(make('option', { value: '', text: 'None on your list' }));
      mistakes.forEach(function (mistake) { select.appendChild(make('option', { value: mistake.value, text: mistake.label })); });
      row.appendChild(make('label', { for: 'q-shows-' + at, class: 'label-small', text: 'Mistake it shows' }));
      row.appendChild(select);
    }
    set.appendChild(row);
    var more = byId('more-wrong');
    if (more && at >= MOST_WRONG) more.hidden = true;
    return answer;
  }

  function add(node) {
    if (node) form.appendChild(node);
  }

  function buildForm(ask, plan) {
    form.textContent = '';
    if (ask.kind === 'text' || ask.kind === 'lines') {
      var field = ask.kind === 'text' ? make('input', { type: 'text', id: 'field', autocomplete: 'off', value: ask.value || '' }) : make('textarea', { id: 'field', rows: '4', value: ask.value || '' });
      if (ask.hint) field.setAttribute('aria-describedby', 'hint');
      add(make('label', { for: 'field', text: ask.label || 'Your answer' }));
      add(field);
      if (ask.hint) add(make('p', { class: 'small', id: 'hint', text: ask.hint }));
      add(chips(ask));
      add(make('button', { type: 'submit', text: 'Send' }));
    } else if (ask.kind === 'choice') {
      add(chips(ask));
    } else if (ask.kind === 'pick') {
      var set = make('fieldset', { class: 'pick' }, [make('legend', { text: 'Tick the ones you expect to change' })]);
      ask.options.forEach(function (option, at) {
        var box = make('input', { type: 'checkbox', id: 'pick-' + at, value: option.value });
        box.checked = !!option.picked;
        set.appendChild(make('label', { for: 'pick-' + at }, [box, make('span', { text: option.label }), make('span', { class: 'small', text: '(' + option.note + ')' })]));
      });
      add(set);
      add(make('button', { type: 'submit', text: ask.button || 'Send' }));
    } else if (ask.kind === 'question') {
      var wrong = make('fieldset', { class: 'wrong', id: 'q-wrong' }, [make('legend', { text: 'Wrong answers, one to five' })]);
      add(make('label', { for: 'q-prompt', text: 'A question for the ' + ask.form + ' test' }));
      add(make('textarea', { id: 'q-prompt', rows: '2' }));
      add(make('label', { for: 'q-right', text: 'The right answer' }));
      add(make('input', { type: 'text', id: 'q-right', autocomplete: 'off' }));
      add(wrong);
      for (var n = 0; n < 2; n += 1) addWrong(wrong, ask.mistakes);
      add(make('p', {}, [make('button', { type: 'button', class: 'quiet mini', id: 'more-wrong', text: 'Another wrong answer' })]));
      add(make('button', { type: 'submit', text: 'Add this question' }));
      add(chips(ask));
      add(make('details', { class: 'paste' }, [
        make('summary', { text: 'Paste several questions at once' }),
        make('p', { class: 'small', id: 'paste-help', text: 'One block for each question, with an empty line between blocks. Put the question on the first line and one answer on each line after it. Put a star in front of the right answer. To say which mistake a wrong answer shows, end its line with >> and the mistake.' }),
        make('label', { for: 'q-paste', text: 'Pasted questions' }),
        make('textarea', { id: 'q-paste', rows: '6', 'aria-describedby': 'paste-help' }),
        make('button', { type: 'button', class: 'quiet', id: 'send-paste', text: 'Add the pasted questions' })
      ]));
    } else if (ask.kind === 'prompt') {
      var could = make('fieldset', { class: 'pick', id: 'p-codes' }, [make('legend', { text: 'What an answer could show' })]);
      add(make('label', { for: 'p-prompt', text: 'A prompt for the debrief' }));
      add(make('textarea', { id: 'p-prompt', rows: '2' }));
      ask.codes.forEach(function (code, at) {
        var tick = make('input', { type: 'checkbox', id: 'p-code-' + at, value: code.value });
        could.appendChild(make('label', { for: 'p-code-' + at }, [tick, make('span', { text: code.label }), code.note ? make('span', { class: 'small', text: '(' + code.note + ')' }) : null]));
      });
      add(could);
      add(make('button', { type: 'submit', text: 'Add this prompt' }));
      add(chips(ask));
      add(make('details', { class: 'paste' }, [
        make('summary', { text: 'Paste several prompts at once' }),
        make('p', { class: 'small', id: 'paste-help', text: 'One block for each prompt, with an empty line between blocks. Put the prompt on the first line. On each line after it, write one thing an answer could show, in the words of your lists.' }),
        make('label', { for: 'p-paste', text: 'Pasted prompts' }),
        make('textarea', { id: 'p-paste', rows: '6', 'aria-describedby': 'paste-help' }),
        make('button', { type: 'button', class: 'quiet', id: 'send-paste', text: 'Add the pasted prompts' })
      ]));
    } else if (plan) {
      add(make('p', {}, [make('a', { class: 'button download-plan', download: 'trial-plan.json', href: '#plan-json', text: 'Download the plan' })]));
      add(make('p', { class: 'small', text: 'The whole plan is on the page, with the check it passed.' }));
    } else {
      add(make('p', { class: 'small', text: 'The page lists what to put right. Use the Change buttons there.' }));
    }
  }

  function focusField() {
    if (chat.hidden || playing) return;
    var field = form.querySelector('input, textarea, select, button');
    if (field) field.focus();
  }

  function focusPart(name) {
    var heading = preview.querySelector('[data-part="' + name + '"] h2, [data-part="' + name + '"] h3');
    if (!heading) return;
    heading.setAttribute('tabindex', '-1');
    heading.focus();
  }

  function openChat() {
    chat.hidden = false;
    bubble.setAttribute('aria-expanded', 'true');
    bubble.textContent = 'Hide the builder';
    document.body.classList.add('chat-open');
    scroller.scrollTop = scroller.scrollHeight;
  }
  function closeChat() {
    chat.hidden = true;
    bubble.setAttribute('aria-expanded', 'false');
    bubble.textContent = 'Open the builder';
    document.body.classList.remove('chat-open');
  }

  function linesOf(words) {
    return String(words).split('\n');
  }

  // The listed lessons a draft can be started from. They are shown in place of the question,
  // with a way back to it.
  function pickTried() {
    if (busy || playing) return;
    busy = true;
    form.setAttribute('aria-busy', 'true');
    lock(true);
    window.fetch('/build/tried').then(function (response) { return response.json(); }).then(function (data) {
      var lessons = data && Array.isArray(data.lessons) ? data.lessons : [];
      show(tell('script', data && Array.isArray(data.say) ? data.say : ['The list of lessons could not be read.']));
      form.textContent = '';
      var list = make('div', { class: 'tried', role: 'group', 'aria-label': 'Lessons to start from' });
      var offered = 0;
      lessons.forEach(function (lesson) {
        if (!lesson || !/^[0-9A-Z]{10}$/.test(lesson.trial_id)) return;
        offered += 1;
        list.appendChild(make('div', {}, [
          make('button', { type: 'button', class: 'quiet', 'data-start': lesson.trial_id, text: lesson.label }),
          make('p', { class: 'small' }, [
            document.createTextNode(lesson.about + ' '),
            make('a', { href: '/trials/' + lesson.trial_id, target: '_blank', rel: 'noopener', text: 'See its trial' }),
            document.createTextNode(' (opens in a new tab)')
          ])
        ]));
      });
      if (offered > 0) add(list);
      if (current) add(make('p', {}, [make('button', { type: 'button', class: 'quiet mini', id: 'tried-back', text: 'Back to the question' })]));
    }, function () {
      show(tell('script', ['The list of lessons could not be loaded. Try again in a moment.']));
    }).then(function () {
      busy = false;
      form.removeAttribute('aria-busy');
      lock(false);
      focusField();
    });
  }

  // An address can name the lesson to start from: /build?from= and the id of its trial.
  function wanted() {
    try {
      var found = /[?&]from=([0-9A-Za-z-]{1,40})(?:&|$)/.exec(window.location.search || '');
      if (!found) return null;
      if (window.history && window.history.replaceState) window.history.replaceState(null, '', window.location.pathname);
      return found[1];
    } catch (error) {
      return null;
    }
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (!current || busy) return;
    var kind = current.ask.kind;
    if (kind === 'text' || kind === 'lines') {
      var field = byId('field');
      if (!field || field.value.trim() === '') {
        show(tell('script', ['Nothing has been typed yet.']));
        if (field) field.focus();
        return;
      }
      send({ say: field.value }, linesOf(field.value)).then(focusField);
    } else if (kind === 'pick') {
      var picked = [];
      var labels = [];
      current.ask.options.forEach(function (option, at) {
        var box = byId('pick-' + at);
        if (box && box.checked) {
          picked.push(option.value);
          labels.push(option.label);
        }
      });
      send({ say: picked.join('\n') }, labels.length > 0 ? labels : ['Nothing ticked']).then(focusField);
    } else if (kind === 'question') {
      var wrong = [];
      for (var n = 1; n <= MOST_WRONG; n += 1) {
        var answer = byId('q-wrong-' + n);
        var shows = byId('q-shows-' + n);
        if (answer && answer.value.trim() !== '') wrong.push({ text: answer.value, shows: shows && shows.value ? shows.value : null });
      }
      var question = { prompt: byId('q-prompt').value, right: byId('q-right').value, wrong: wrong };
      var shown = [question.prompt, 'Right: ' + question.right].concat(wrong.map(function (entry) { return 'Wrong: ' + entry.text; }));
      send({ question: question }, shown).then(focusField);
    } else if (kind === 'prompt') {
      var could = [];
      var named = [];
      current.ask.codes.forEach(function (code, at) {
        var tick = byId('p-code-' + at);
        if (tick && tick.checked) {
          could.push(code.value);
          named.push(code.label);
        }
      });
      var asked = byId('p-prompt').value;
      send({ prompt: { prompt: asked, codes: could } }, [asked, 'An answer could show: ' + (named.length > 0 ? named.join('; ') : 'nothing ticked')]).then(focusField);
    }
  });

  chat.addEventListener('click', function (event) {
    var target = event.target;
    if (!target || !target.getAttribute || busy) return;
    if (target.getAttribute('data-say') !== null) {
      send({ say: target.getAttribute('data-say') }, [target.textContent]).then(focusField);
    } else if (target.id === 'more-wrong' && current) {
      var added = addWrong(byId('q-wrong'), current.ask.mistakes);
      if (added) added.focus();
    } else if (target.id === 'send-paste') {
      var pasted = byId('q-paste') || byId('p-paste');
      if (pasted && pasted.value.trim() !== '') send({ say: pasted.value }, linesOf(pasted.value)).then(focusField);
    } else if (target.getAttribute('data-start') !== null) {
      send({ step: null, start: target.getAttribute('data-start') }, ['Start from: ' + target.textContent]).then(focusField);
    } else if (target.id === 'tried-back' && current) {
      buildForm(current.ask, current.plan);
      focusField();
    }
  });

  // The buttons inside the plan: change an answer, add or remove a question, add or remove a prompt.
  preview.addEventListener('click', function (event) {
    var target = event.target;
    if (!target || !target.getAttribute || busy || playing) return;
    var step = target.getAttribute('data-step');
    var removeFrom = target.getAttribute('data-remove-form');
    var removePrompt = target.getAttribute('data-remove-prompt');
    var said = [target.getAttribute('aria-label') || target.textContent];
    if (step) {
      openChat();
      send({ step: step }, said).then(focusField);
    } else if (removeFrom) {
      send({ step: null, remove: { form: removeFrom, at: Number(target.getAttribute('data-remove-at')) } }, said).then(function () {
        focusPart(removeFrom === 'A' ? 'first-test' : 'second-test');
      });
    } else if (removePrompt !== null) {
      send({ step: null, remove: { prompt: Number(removePrompt) } }, said).then(function () {
        focusPart('prompts');
      });
    }
  });

  bubble.addEventListener('click', function () {
    if (chat.hidden) {
      openChat();
      focusField();
    } else closeChat();
  });
  closeButton.addEventListener('click', function () {
    closeChat();
    bubble.focus();
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !chat.hidden) {
      closeChat();
      bubble.focus();
    } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && event.target && event.target.id === 'field' && form.requestSubmit) {
      form.requestSubmit();
    }
  });

  undoButton.addEventListener('click', function () {
    if (busy || state.history.length === 0) return;
    state.draft = state.history.pop();
    save();
    send({ step: null, keepHistory: true }, ['Undo']).then(focusField);
  });
  againButton.addEventListener('click', function () {
    if (busy) return;
    if (state.draft) state.history.push(state.draft);
    state.draft = null;
    save();
    log.textContent = '';
    send({ step: null, keepHistory: true }, null).then(focusField);
  });

  // Play a made-up lesson from start to finish, one answer at a time: the one with two tests,
  // or the one with a debrief.
  function play(which) {
    if (busy) return;
    playing = which;
    tools();
    lock(true);
    var stop = function (words) {
      playing = false;
      tools();
      lock(false);
      if (words) show(tell('script', [words]));
      focusField();
    };
    var asked = which === 'debrief' ? window.fetch('/build/example/debrief') : window.fetch('/build/example');
    asked.then(function (response) { return response.json(); }).then(function (data) {
      var answers = data && Array.isArray(data.answers) ? data.answers : [];
      var at = 0;
      var pause = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 400;
      var next = function () {
        if (!playing || at >= answers.length) return stop(null);
        var words = answers[at];
        at += 1;
        send({ say: words }, linesOf(words)).then(function (worked) {
          if (worked) window.setTimeout(next, pause);
          else stop(null);
        });
      };
      next();
    }, function () {
      stop('The example could not be loaded. Try again in a moment.');
    });
  }
  exampleButton.addEventListener('click', function () {
    if (playing) playing = false;
    else play('tests');
  });
  if (debriefButton) {
    debriefButton.addEventListener('click', function () {
      if (playing) playing = false;
      else play('debrief');
    });
  }

  if (triedButton) triedButton.addEventListener('click', pickTried);

  load();
  bubble.hidden = false;
  var from = wanted();
  if (from || (window.matchMedia && window.matchMedia('(min-width: 60rem)').matches)) openChat();
  if (from) {
    send({ step: null, start: from }, ['Start from a tried lesson']).then(function (worked) {
      if (worked) focusField();
      else send({ step: null, keepHistory: true }, null);
    });
  } else send({ step: null, keepHistory: true }, null);
})();
`;
