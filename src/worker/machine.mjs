// The plug described for machines: a plain-text guide for an AI assistant and an OpenAPI
// description for tools. Both are built from the same constants the code uses.

import { AGE_BANDS, CLOCKS, DEVICES, FEWEST_TASTER, MAX_CODES_PER_PROMPT, MAX_PRIMARY, MAX_PROMPTS, MAX_TASTER, PROTOCOL, SETTINGS } from '../protocol/plan.mjs';
import { MIN_GROUP } from '../protocol/result.mjs';
import { LEARNER_CODE_LENGTH, VERB_COMPLETED, VERB_EXPERIENCED, X_CLOCK, X_FORM, X_OBSERVATIONS } from '../protocol/statements.mjs';
import { CARD_COUNT } from './knowledge.mjs';
import { REPO } from './pages.mjs';

export const llmsTxt = (origin) => `# Kitchen Table Pedagogy

> An open place to teach anything with test, teach, test, and to find out what worked. A short test comes first, the teaching aims at what it showed, and a second test on fresh questions shows what changed. Every trial is registered before it runs and every result is published, including the ones that found nothing.

You are probably an AI assistant helping someone design a lesson, test an app or read a result. This file tells you how. Everything here is plain JSON over HTTPS. Early build: protocol ${PROTOCOL}.

## What you can read without a key

- ${origin}/v1/evidence : ${CARD_COUNT} evidence cards about teaching and learning, by strand. Add ?q=words to search. Each card has a claim, a plain-English version, its strength, its limits, what its critics say, an experiment to try and its sources.
- ${origin}/v1/evidence/{id} : one card in full. Licence CC BY 4.0. Quotations belong to their sources.
- ${origin}/v1/registry : every listed trial, running or closed, whatever its result.
- ${origin}/v1/trials/{id} : a listed trial's frozen plan and fingerprint.
- ${origin}/v1/trials/{id}/result : its result, once closed.
- ${origin}/v1/prices : proposed prices.
- ${origin}/v1/openapi.json : this API as OpenAPI 3.1.

## How to help someone design a trial

1. Ask what they teach and what they expect to change. Turn that into codes: each code is one thing a learner gets right (kind "success", more is better) or one kind of mistake (kind "error", fewer is better). Keep them few and observable.
2. Help them write the claim: one sentence, and 1 to ${MAX_PRIMARY} codes they expect to move. Only claimed codes get a verdict.
3. Help them write two test forms, A and B, with different questions. Each claimed code needs the same number of chances on both forms, and at least 2. For a wrong answer that shows a particular mistake, tag it in "wrong_codes".
   If the skill cannot be tested on a screen, such as knitting or first aid, use a debrief in place of the tests: 1 to ${MAX_PROMPTS} fixed prompts, each tagged with the codes an answer could show, and every claimed code named by at least 2 prompts. A prompt asks the learner to say what they know or would do. It must not be answerable with yes or no, and it must not ask the learner to rate the lesson or themselves. Tell the person that a debrief shows what a learner can say, not what they can do, and that the result will say so.
4. If the lesson was made from an earlier version, record the parent and the one change, written as "I changed X because I expect Y." Change one thing per trial.
   If it was started from someone else's listed trial, put that trial's id in "lesson.made_from". Use the same "lesson.id". Either run it as it was (the same version, no parent, no twist) or make a changed version (a new version, the earlier version as the parent, and the one change). The trial has to be listed and its lesson has to carry the licence "CC-BY-4.0". Never copy its test questions: they are sealed, so write your own on the same codes.
5. Read the evidence cards before suggesting how to teach. Say which card you are leaning on, and say when a card is labelled contested.
6. Check the plan before anyone registers it: POST ${origin}/v1/plans/check with the plan as JSON. It needs no key, and it registers and stores nothing. The answer has "ok", and "problems" that say in plain words what to put right.

A person who would rather answer questions than write JSON can use ${origin}/build. It asks one question at a time and gives a plan to download, with two tests or with a debrief in place of them. It is a script, not an AI.

## The plan

POST ${origin}/v1/trials with a JSON object. Unknown fields are refused.

- protocol: "${PROTOCOL}"
- title: text
- author: text, optional, shown in public (a pen name is fine)
- lesson: { id, version, parent?, twist?, made_from?, licence?, url? }. "made_from" is the id of the listed trial the lesson was started from
- taxonomy: { id, version, codes: [{ id, label, kind: "success" | "error", description? }] }
- claim: { statement, primary_codes: [code ids] }
- table: { age_band: ${AGE_BANDS.join(' | ')}, setting: ${SETTINGS.join(' | ')}, language_of_teaching: "en", planned_size: number, device: ${DEVICES.join(' | ')} }
- design: { forms: "crossed" | "fixed", retest_after_days?, comparison: "none" | "parent" }, optional. Leave "forms" out for a debrief
- marking: { method: "self" | "external" | "debrief", second_marker_share? }
- dose: { description, min_minutes, clock: ${CLOCKS.join(' | ')} }, optional
- teaching: [{ codes: [code ids], move: "worked-example", minutes? }], optional
- tests: { A: { items }, B: { items }, C?: { items } }, only when marking is "self"
- taster: { items }, optional. ${FEWEST_TASTER} to ${MAX_TASTER} public questions in the same shape as test items. Anyone may answer them at ${origin}/find to see whether the lesson is for them. They are no part of the measure, and none may repeat a test question
  - item: { id, prompt, options: [text], key: position of the right answer counting from 0, codes: [code ids], wrong_codes?: [null or an error code id, one per option] }
- debrief: { prompts: [{ id, prompt, codes: [code ids] }] }, only when marking is "debrief", and then with no tests. 1 to ${MAX_PROMPTS} prompts, each naming 1 to ${MAX_CODES_PER_PROMPT} codes

The answer gives trial_id, registration_hash and trial_key. The key is shown once. It belongs on a server, never in a page or an app that learners download. Send it as "Authorization: Bearer <trial key>".

## Running it

- POST ${origin}/v1/trials/{id}/learners  { "count": 12 }  -> code numbers (${LEARNER_CODE_LENGTH} characters) and each one's test addresses. The maker keeps the list of who has which code. It is never sent here.
- Open a learner's test address in a frame or a web view. The page is marked here. When the learner hands in, it posts { "source": "kitchen-table-pedagogy", "event": "test-completed", "trial": "...", "test": 1 } to the parent window.
- POST ${origin}/v1/trials/{id}/statements  -> records in the shape of xAPI statements, one or a list. All are stored or none.
- POST ${origin}/v1/trials/{id}/close  -> works out the result and fixes it. Nobody can see the result before this, the maker included.
- If the plan has a later test (design.retest_after_days), the first close fixes the main result and leaves the later test open. Once the gap has passed and the later tests are in, POST ${origin}/v1/trials/{id}/close  { "part": "later-test" }  to fix that part too.
- A debrief trial has no test addresses. The answer to registration gives links.debrief_prompts, a page of the prompts for learners which sends and saves nothing, and links.debrief_coding, a page where a person other than the learner, holding the trial key, ticks the codes each answer showed. No address here records a debrief, and a test statement for a debrief trial is refused. Close the trial in the same way.
- GET ${origin}/v1/trials/{id}/report  -> the educator's private report: what moved, what did not, and up to three ranked changes to try next, each with its evidence cards. For a lesson started from a listed trial, "started_from" sets the two results side by side for each claimed code and says whether the two trials asked the same questions.

## Statements

Time spent:
{ "actor": { "account": { "homePage": "https://the-app.example", "name": "<learner code>" } }, "verb": { "id": "${VERB_EXPERIENCED}" }, "object": { "id": "urn:ktp:trial:<trial id>:use" }, "result": { "duration": "PT25M", "extensions": { "${X_CLOCK}": "app" } } }

A test marked outside (only when marking is "external"):
{ "actor": { "account": { "homePage": "https://the-app.example", "name": "<learner code>" } }, "verb": { "id": "${VERB_COMPLETED}" }, "object": { "id": "urn:ktp:trial:<trial id>:test:1" }, "result": { "completion": true, "extensions": { "${X_OBSERVATIONS}": [{ "code": "<code id>", "opportunities": 4, "count": 3 }], "${X_FORM}": "A" } } }

## What is refused, and why

A statement that carries a learner's answer, a name, an email address, or any field not shown above is refused whole. Never send learner work here. Turn it into codes first. A learner is a code number and nothing else.

## Reading a result

- For each code: how many learners did better at Test 2 than Test 1, how many did worse, how many stayed the same.
- "chance" is how often a split that uneven turns up when teaching makes no difference. "adjusted" allows for the number of codes claimed.
- A claimed code's verdict is "improved", "worse" or "cannot-tell". Report "cannot-tell" as it is. Do not round it up.
- With fewer than ${MIN_GROUP} finishers there is no breakdown.
- A trial with no comparison shows a change between two tests. It does not show what caused it. Say so.
- "marking": "debrief" means the result rests on what learners said, coded by a person other than the learner. The fields keep the names test_1, test_2 and test_3. Call them debriefs when you report them, never tests, and pass on the first caution: told, not tested.

## More

- Protocol in full: ${REPO}/blob/main/docs/PROTOCOL.md
- The plug in full: ${REPO}/blob/main/docs/PLUG.md
- Source: ${REPO} (code Apache 2.0, knowledge CC BY 4.0)
`;

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const jsonBody = (schema) => ({ required: true, content: { 'application/json': { schema } } });
const answers = (description, schema = { type: 'object' }) => ({ description, content: { 'application/json': { schema } } });
const problem = (description) => answers(description, ref('Problem'));
const trialId = { name: 'id', in: 'path', required: true, description: 'The trial id.', schema: { type: 'string' } };
const withKey = [{ trialKey: [] }];

export const openapi = (origin) => ({
  openapi: '3.1.0',
  info: {
    title: 'Kitchen Table Pedagogy: the plug',
    version: '0.1.0',
    summary: 'Register a test, teach, test trial, run it, and publish what happened.',
    license: { name: 'Apache-2.0', identifier: 'Apache-2.0' },
  },
  servers: [{ url: origin }],
  paths: {
    '/v1/plans/check': {
      post: {
        operationId: 'checkPlan',
        summary: 'Check a plan without registering it. Nothing is registered or stored.',
        requestBody: jsonBody(ref('Plan')),
        responses: { 200: answers('Whether registration would accept the plan. "problems" says what to put right.', ref('PlanCheck')), 400: problem('The body is not JSON.'), 413: problem('The body is too large.') },
      },
    },
    '/v1/trials': {
      post: {
        operationId: 'registerTrial',
        summary: 'Register a plan before the trial runs. Returns the trial key, once.',
        requestBody: jsonBody(ref('Plan')),
        responses: { 201: answers('Registered and frozen.'), 403: problem('Registration is not open to everyone yet.'), 422: problem('The plan was not accepted. "problems" lists why.') },
      },
    },
    '/v1/trials/{id}': {
      get: { operationId: 'getTrial', summary: 'A listed trial\'s frozen plan and fingerprint.', parameters: [trialId], responses: { 200: answers('The trial.'), 404: problem('No such trial.') } },
    },
    '/v1/trials/{id}/learners': {
      post: {
        operationId: 'addLearners',
        summary: 'Ask for learner code numbers and their test addresses.',
        security: withKey,
        parameters: [trialId],
        requestBody: jsonBody({ type: 'object', properties: { count: { type: 'integer', minimum: 1, maximum: 200 } }, additionalProperties: false }),
        responses: { 201: answers('The new codes.'), 401: problem('The trial key is missing or wrong.'), 409: problem('The trial is closed or full.') },
      },
    },
    '/v1/trials/{id}/statements': {
      post: {
        operationId: 'sendStatements',
        summary: 'Send records in the shape of xAPI statements. All are stored or none.',
        security: withKey,
        parameters: [trialId],
        requestBody: jsonBody({ oneOf: [ref('Statement'), { type: 'array', items: ref('Statement'), minItems: 1, maxItems: 500 }] }),
        responses: { 200: answers('Stored.'), 401: problem('The trial key is missing or wrong.'), 409: problem('The trial is closed.'), 422: problem('At least one statement was refused. "problems" lists which and why.') },
      },
    },
    '/v1/trials/{id}/close': {
      post: {
        operationId: 'closeTrial',
        summary: 'Work out the result and fix it for good.',
        description: 'The first call fixes the main result. If the plan has a later test, that part stays open: call again with { "part": "later-test" } once the later tests are in. A later debrief is closed in the same way.',
        security: withKey,
        parameters: [trialId],
        requestBody: {
          required: false,
          content: { 'application/json': { schema: { type: 'object', additionalProperties: false, properties: { part: { const: 'later-test', description: 'Send this to close the later test of a trial whose main result is already fixed.' } } } } },
        },
        responses: {
          200: answers('Closed. The result is in the answer.'),
          401: problem('The trial key is missing or wrong.'),
          409: problem('Already closed, or the main result is fixed and the call did not say { "part": "later-test" }.'),
        },
      },
    },
    '/v1/trials/{id}/result': {
      get: { operationId: 'getResult', summary: 'The public result of a listed trial.', parameters: [trialId], responses: { 200: answers('The result, or a note that the trial is still running.'), 404: problem('Not listed, or no such trial.') } },
    },
    '/v1/trials/{id}/report': {
      get: { operationId: 'getReport', summary: 'The educator\'s private report on a closed trial.', security: withKey, parameters: [trialId], responses: { 200: answers('The report.'), 401: problem('The trial key is missing or wrong.'), 409: problem('The trial is still running.') } },
    },
    '/v1/registry': { get: { operationId: 'listTrials', summary: 'Every listed trial, running or closed, whatever its result.', responses: { 200: answers('The list.') } } },
    '/v1/evidence': {
      get: {
        operationId: 'listEvidence',
        summary: 'The evidence cards in brief, by strand.',
        parameters: [{ name: 'q', in: 'query', required: false, description: 'Keep the cards that mention every word.', schema: { type: 'string' } }],
        responses: { 200: answers('The cards.') },
      },
    },
    '/v1/evidence/{id}': {
      get: { operationId: 'getEvidence', summary: 'One evidence card in full.', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: answers('The card.'), 404: problem('No such card.') } },
    },
    '/v1/prices': { get: { operationId: 'getPrices', summary: 'Proposed prices.', responses: { 200: answers('The prices.') } } },
  },
  components: {
    securitySchemes: { trialKey: { type: 'http', scheme: 'bearer', description: 'The trial key, shown once when the trial is registered.' } },
    schemas: {
      Problem: { type: 'object', required: ['error'], properties: { error: { type: 'string' }, problems: { type: 'array' } } },
      PlanCheck: {
        type: 'object',
        required: ['ok', 'problems', 'warnings', 'note'],
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          problems: { type: 'array', items: { type: 'string' } },
          warnings: { type: 'array', items: { type: 'string' } },
          review: {
            type: 'object',
            description: 'Only when ok is true: the lines of the approval checklist that a rule can check.',
            required: ['checklist', 'checks'],
            properties: {
              checklist: { type: 'string' },
              checks: {
                type: 'array',
                items: { type: 'object', required: ['id', 'title', 'by', 'outcome', 'reasons'], properties: { id: { type: 'string' }, title: { type: 'string' }, by: { const: 'rule' }, outcome: { enum: ['pass', 'doubt'] }, reasons: { type: 'array', items: { type: 'string' } } } },
              },
            },
          },
          not_checked: { type: 'array', items: { type: 'string' } },
          note: { type: 'string' },
        },
      },
      Code: {
        type: 'object',
        required: ['id', 'label', 'kind'],
        additionalProperties: false,
        properties: { id: { type: 'string' }, label: { type: 'string' }, kind: { enum: ['success', 'error'] }, description: { type: 'string' } },
      },
      Item: {
        type: 'object',
        required: ['id', 'prompt', 'options', 'key', 'codes'],
        additionalProperties: false,
        properties: {
          id: { type: 'string' },
          prompt: { type: 'string' },
          options: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 6 },
          key: { type: 'integer', minimum: 0 },
          codes: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 4 },
          wrong_codes: { type: 'array', items: { type: ['string', 'null'] } },
        },
      },
      Form: { type: 'object', required: ['items'], additionalProperties: false, properties: { items: { type: 'array', items: ref('Item'), minItems: 1, maxItems: 80 } } },
      Prompt: {
        type: 'object',
        required: ['id', 'prompt', 'codes'],
        additionalProperties: false,
        description: 'One prompt of a debrief, and the codes an answer to it could show.',
        properties: { id: { type: 'string' }, prompt: { type: 'string' }, codes: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: MAX_CODES_PER_PROMPT } },
      },
      Plan: {
        type: 'object',
        required: ['protocol', 'title', 'lesson', 'taxonomy', 'claim', 'table', 'marking'],
        additionalProperties: false,
        properties: {
          protocol: { const: PROTOCOL },
          title: { type: 'string' },
          author: { type: 'string' },
          supersedes: { type: 'string' },
          lesson: {
            type: 'object',
            required: ['id', 'version'],
            additionalProperties: false,
            properties: {
              id: { type: 'string' },
              version: { type: 'string' },
              parent: { type: 'string' },
              twist: { type: 'string' },
              made_from: { type: 'string', description: 'The id of the listed trial this lesson was started from. The plan is then checked against that trial.' },
              licence: { type: 'string' },
              url: { type: 'string' },
            },
          },
          taxonomy: {
            type: 'object',
            required: ['id', 'version', 'codes'],
            additionalProperties: false,
            properties: { id: { type: 'string' }, version: { type: 'string' }, codes: { type: 'array', items: ref('Code'), minItems: 1, maxItems: 60 } },
          },
          claim: {
            type: 'object',
            required: ['statement', 'primary_codes'],
            additionalProperties: false,
            properties: { statement: { type: 'string' }, primary_codes: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: MAX_PRIMARY } },
          },
          table: {
            type: 'object',
            required: ['age_band', 'setting', 'language_of_teaching', 'planned_size', 'device'],
            additionalProperties: false,
            properties: { age_band: { enum: AGE_BANDS }, setting: { enum: SETTINGS }, language_of_teaching: { type: 'string' }, planned_size: { type: 'integer', minimum: 1, maximum: 2000 }, device: { enum: DEVICES } },
          },
          design: {
            type: 'object',
            additionalProperties: false,
            properties: { forms: { enum: ['crossed', 'fixed', 'same'], description: '"same" is for a debrief only, where it is also what leaving it out means.' }, retest_after_days: { type: 'integer', minimum: 1, maximum: 365 }, comparison: { enum: ['none', 'parent'] } },
          },
          marking: {
            type: 'object',
            required: ['method'],
            additionalProperties: false,
            properties: { method: { enum: ['self', 'external', 'debrief'] }, second_marker_share: { type: 'number', minimum: 0, maximum: 1 } },
          },
          dose: {
            type: 'object',
            required: ['description', 'min_minutes', 'clock'],
            additionalProperties: false,
            properties: { description: { type: 'string' }, min_minutes: { type: 'integer', minimum: 1 }, clock: { enum: CLOCKS } },
          },
          teaching: {
            type: 'array',
            maxItems: 30,
            items: {
              type: 'object',
              required: ['codes', 'move'],
              additionalProperties: false,
              properties: { codes: { type: 'array', items: { type: 'string' } }, move: { type: 'string' }, minutes: { type: 'integer', minimum: 1 } },
            },
          },
          tests: { type: 'object', additionalProperties: false, properties: { A: ref('Form'), B: ref('Form'), C: ref('Form') } },
          taster: { ...ref('Form'), description: 'Optional. A few public questions on the plan\'s codes, which anyone may answer at /find to see whether the lesson is for them. Not part of the measure. None may repeat a sealed test question.' },
          debrief: {
            type: 'object',
            required: ['prompts'],
            additionalProperties: false,
            description: 'Only when marking.method is "debrief", and then with no tests: fixed prompts that take the place of the tests.',
            properties: { prompts: { type: 'array', items: ref('Prompt'), minItems: 1, maxItems: MAX_PROMPTS } },
          },
        },
      },
      Observation: {
        type: 'object',
        required: ['code', 'opportunities', 'count'],
        additionalProperties: false,
        properties: { code: { type: 'string' }, opportunities: { type: 'integer', minimum: 1 }, count: { type: 'integer', minimum: 0 } },
      },
      Statement: {
        type: 'object',
        required: ['actor', 'verb', 'object', 'result'],
        additionalProperties: false,
        description: 'An xAPI statement, narrowed. Anything not listed here is refused.',
        properties: {
          id: { type: 'string', format: 'uuid' },
          timestamp: { type: 'string', format: 'date-time' },
          actor: {
            type: 'object',
            required: ['account'],
            additionalProperties: false,
            properties: {
              objectType: { const: 'Agent' },
              account: { type: 'object', required: ['homePage', 'name'], additionalProperties: false, properties: { homePage: { type: 'string' }, name: { type: 'string', description: 'The learner code.' } } },
            },
          },
          verb: { type: 'object', required: ['id'], additionalProperties: false, properties: { id: { enum: [VERB_COMPLETED, VERB_EXPERIENCED] }, display: { type: 'object' } } },
          object: { type: 'object', required: ['id'], additionalProperties: false, properties: { id: { type: 'string' }, objectType: { const: 'Activity' } } },
          result: {
            type: 'object',
            additionalProperties: false,
            properties: {
              completion: { const: true },
              duration: { type: 'string', description: 'ISO 8601, such as PT12M30S.' },
              extensions: {
                type: 'object',
                additionalProperties: false,
                properties: { [X_OBSERVATIONS]: { type: 'array', items: ref('Observation') }, [X_FORM]: { enum: ['A', 'B', 'C'] }, [X_CLOCK]: { enum: CLOCKS } },
              },
            },
          },
        },
      },
    },
  },
});
