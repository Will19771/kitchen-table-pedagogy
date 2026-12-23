# The plug

How an app, on a phone or on the web, runs a registered trial. Plain JSON over HTTPS.
Nothing to install.

Two machine-readable descriptions are served beside the pages, and both are built from the
same constants as the code:

- `/llms.txt`: a plain-text guide written for an AI assistant. Give it to the assistant you
  build with and ask it to wire your app up.
- `/v1/openapi.json`: the same addresses as an OpenAPI 3.1 description.

In the examples below `https://ktp.example` stands for wherever the service is running. It
is not running in public yet.

## What you hold and what you never hold

- You hold **the trial key**, on your server. It adds learners, sends time spent, closes the
  trial and reads your report. It is shown once, when the trial is registered, and only its
  fingerprint is kept here. It must never be put in a page or in an app that learners
  download.
- You hold **the list of who has which code number**. It is never sent here.
- You never hold **the test questions** once they are registered. Learners take the test
  inside your app, on a page served here, and it is marked here. You cannot send in the
  marks for a self-marked trial.

## The addresses

| Method and address | Key | What it does |
|---|---|---|
| `POST /v1/plans/check` | None | Checks a plan and registers nothing. Says in plain words what to put right. |
| `POST /v1/trials` | See "Registration" | Registers a plan. Answers with the trial id, the fingerprint and the trial key. |
| `GET /v1/trials/{id}` | None | A listed trial's frozen plan and fingerprint. |
| `POST /v1/trials/{id}/learners` | Trial key | Gives out code numbers, each with the addresses of its tests. |
| `POST /v1/trials/{id}/statements` | Trial key | Takes records of time spent, or of tests marked outside. |
| `POST /v1/trials/{id}/close` | Trial key | Works out the result and fixes it. |
| `GET /v1/trials/{id}/result` | None | The public result of a listed trial. |
| `GET /v1/trials/{id}/report` | Trial key | The educator's private report. |
| `GET /v1/registry` | None | Every listed trial, running or closed, whatever its result. |
| `GET /v1/evidence`, `GET /v1/evidence/{id}` | None | The evidence cards. Add `?q=words` to search. |
| `GET /v1/prices` | None | Proposed prices. |

Send the trial key as `Authorization: Bearer <trial key>`.

Every refusal is JSON with an `error` in plain words. A refused plan or statement also
carries `problems`, a list saying what is wrong with each part.

### Registration

Registration is closed in this early build. `POST /v1/trials` needs the service's own admin
key unless whoever runs the service has opened registration. Opening it to everyone waits
for the approval check and for accounts.

### Checking a plan first

`POST /v1/plans/check` takes the same JSON as registration and needs no key. It registers
nothing and stores nothing. A plan that would be refused still gets the answer `200`, so
read `ok`:

- `ok`: whether registration would accept the plan.
- `problems`: what to put right, in plain words, one line for each fault.
- `warnings`: things worth knowing that do not stop registration.
- `review`: only when `ok` is true. The lines of the [approval checklist](APPROVAL.md)
  that a rule can check, each with the outcome `pass` or `doubt`. The lines that need
  judgement are not run here.

A plan that names a trial in `lesson.made_from` is checked against that trial here, as it
is at registration: the trial has to be listed, its author has to have said that the lesson
may be copied, and the plan has to be the same lesson, run again as it was or with one
change. [PROTOCOL.md](PROTOCOL.md) has the rules.

A body that is not JSON gets `400`, and one that is too large gets `413`.

[The builder](BUILDER.md) runs the same check when its last question has been answered.

## The steps

1. **Register the plan.** `POST /v1/trials` with the plan as JSON. Its parts are listed in
   [PROTOCOL.md](PROTOCOL.md), and a whole example is in
   [`examples/recipe-fractions/plan.json`](../examples/recipe-fractions/plan.json).
2. **Ask for code numbers.** `POST /v1/trials/{id}/learners` with `{ "count": 12 }`. With no
   body you get one. Each code number has 8 characters and comes back with the addresses of
   its tests. Keep your own list of who has which code.
3. **Show Test 1.** Open the learner's first test address in a frame or a web view. There is
   nothing to sign in to. The address is the learner's ticket, so do not log it or share it.
4. **Listen for the end.** When the learner hands in, the page sends a message to the window
   that holds it:
   `{ "source": "kitchen-table-pedagogy", "event": "test-completed", "trial": "...", "test": 1 }`.
   It says nothing about how they did, and it carries no learner code.
5. **Teach.** That part is yours.
6. **Show Test 2** the same way. It uses the form the learner has not seen.
7. **Send time spent,** if your plan says use matters. See "Statements".
8. **Close the trial.** `POST /v1/trials/{id}/close`. The result is worked out, fixed and
   published. Nobody can see it before this, you included.
9. **If you planned a later test,** show Test 3 once the gap has passed, then close that
   part too: `POST /v1/trials/{id}/close` with `{ "part": "later-test" }`. The first result
   does not change.
10. **Read your report.** `GET /v1/trials/{id}/report`, or the page at
    `/trials/{id}/report`.

### On a phone

A web view is enough. The test page needs no cookies and no sign-in, loads nothing from any
other site, and runs one small script whose only job is to send the "test-completed"
message. The script sends it in each of these ways that the app offers:

| Where the page is shown | How the message arrives |
|---|---|
| A frame in a web page | `window.parent.postMessage(message, "*")`: listen for `message` events. |
| A React Native web view | The `onMessage` handler receives it as JSON text. |
| An iOS web view | A script message handler named `ktp` receives it. |
| An Android web view | A JavaScript interface named `ktp`, with a `postMessage(String)` method, receives it as JSON text. |

Each route is covered by a test that uses a stand-in for the app. None has been tried on a
real phone yet.

## A debrief in place of a test

For a skill that cannot be tested on a screen, register the plan with
`"marking": { "method": "debrief" }`, a `debrief` part that lists the prompts, and no
`tests`. [PROTOCOL.md](PROTOCOL.md) gives the rules, and a whole made-up example is in
[`examples/knitting-cast-on/plan.json`](../examples/knitting-cast-on/plan.json).

The answer to registration then carries two more addresses in `links`:

| Name and address | Key | What it is |
|---|---|---|
| `debrief_prompts`: `/d/{id}` | None | The prompts, for a learner to read and answer. It is the same page for every learner and carries no code number. It sends nothing and saves nothing: the learner copies their answers and passes them on. |
| `debrief_coding`: `/trials/{id}/debrief` | Trial key, typed into the page | The coding sheet. Choose the learner's code number and which debrief it was, tick the codes each answer showed, and confirm that you are not the learner. |

The steps change in three places.

- **In place of Test 1 and Test 2,** each learner answers the prompts, aloud or by typing,
  and a person other than the learner codes the answers on the coding sheet. Each code
  number comes back with a `debrief` address in place of its test addresses. There is no
  message to listen for, because nothing is handed in.
- **Nothing is sent as a statement.** A test record for a debrief trial is refused. Time
  spent can still be sent.
- **A later debrief** is recorded on the same coding sheet once the gap has passed, and that
  part is closed with `{ "part": "later-test" }`, as a later test is.

Whoever codes needs the trial key, so for now that is you or someone you trust with it. A
separate key for a coder is planned and not built. The key is sent in the body of the
form and is never part of an address.

## Statements

Records follow the shape of [xAPI](https://github.com/adlnet/xAPI-Spec) statements, so that
tools which speak xAPI can speak to the plug. What is accepted is narrower than xAPI on
purpose.

Time spent:

```json
{
  "actor": { "account": { "homePage": "https://your-app.example", "name": "4K7Q2XMD" } },
  "verb": { "id": "http://adlnet.gov/expapi/verbs/experienced" },
  "object": { "id": "urn:ktp:trial:TRIALID000:use" },
  "result": {
    "duration": "PT25M",
    "extensions": { "urn:ktp:clock": "app" }
  }
}
```

The clock is `phone` (the phone's own record of time in the app), `app` (the app's count) or
`estimate` (what the learner says).

A test marked outside, accepted only when the plan says `"marking": { "method": "external" }`:

```json
{
  "actor": { "account": { "homePage": "https://your-app.example", "name": "4K7Q2XMD" } },
  "verb": { "id": "http://adlnet.gov/expapi/verbs/completed" },
  "object": { "id": "urn:ktp:trial:TRIALID000:test:1" },
  "result": {
    "completion": true,
    "extensions": {
      "urn:ktp:observations": [
        { "code": "doubles-a-fraction", "opportunities": 4, "count": 3 }
      ],
      "urn:ktp:form": "A"
    }
  }
}
```

`urn:ktp:form` is optional and says which form the learner took: `A`, `B` or `C`.

Rules:

- Send one statement or a list. A list is stored whole or not at all.
- At most 500 statements and 5,000 code counts in one request.
- A statement may carry an `id` (a UUID). A time-spent statement sent twice with the same
  `id` counts once, so sending again after a failure is safe.
- A test record is never replaced. A second record for the same learner and the same test
  is refused.
- Test 1 has to be recorded for a learner before Test 2 or the later test.
- A statement may carry a `timestamp`. Only its day is kept, and a day in the future is
  refused.
- `opportunities` is a whole number from 1 to 10,000, and `count` runs from 0 to
  `opportunities`.

## What is refused, and why

A statement that carries a learner's answer, a name, an email address or any field not shown
above is refused whole. It is not trimmed and stored, because a service that quietly accepts
personal details ends up holding them.

Never send learner work here. Turn it into codes first.

## Reading a result

- For each code: how many learners did better at Test 2 than at Test 1, how many did worse
  and how many stayed the same.
- `chance` is how often a split that uneven turns up when teaching makes no difference.
  `adjusted` allows for the number of codes claimed.
- A claimed code's verdict is `improved`, `worse` or `cannot-tell`. Report `cannot-tell` as
  it is. Do not round it up.
- `worst_case` is the verdict if every learner who left had got worse.
- With fewer than 5 finishers there is no breakdown.
- `cautions` says what this result cannot show. Pass them on with the result.
- `marking` says how the codes were arrived at: `self`, `external` or `debrief`. A result
  from debriefs keeps the field names `test_1`, `test_2` and `test_3`. Call them debriefs
  when you show them, never tests, and pass on its first caution: told, not tested.

## Running it yourself

```
npm test          # every test, on this computer
npm run demo      # a whole made-up trial from start to finish, in memory
```

To run the service itself on your own computer, in the runtime it is written for:

1. Make the tables, in a database kept on your computer:
   `npx wrangler d1 migrations apply kitchen-table-pedagogy --local`
2. Put a made-up admin key of at least 24 characters in a file called `.dev.vars`, which git
   ignores: `KTP_ADMIN_KEY=<your made-up key>`
3. Run `npm run dev` and open the address it prints.

Registering a trial then needs the header `x-ktp-admin-key` with that key. This was last
tried with Wrangler 4.156.2.

[`wrangler.toml`](../wrangler.toml) describes the service for Cloudflare Workers with a D1
database. The database id in it is a placeholder: no database has been created for this
project, and nothing has been deployed.
