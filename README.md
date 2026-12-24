# Kitchen Table Pedagogy

A learning design and research tool for collaboration between educators.

Kitchen Table Pedagogy is being built as an open platform for teaching anything with
test, teach, test: test first, teach to what the test showed, then test again on fresh
material and compare. Every course doubles as a small experiment, so that what works can
be found, shared and built on.

## Where it has got to

This is an early build. It runs on a developer's computer and passes its tests. **It is not
running in public, and nothing here has been deployed.**

What is here:

- **The trial protocol:** one way to find out whether teaching worked, for any subject. A
  plan is registered before anyone is tested, two tests on different questions are compared
  code by code, and the result is published whatever it found.
  [docs/PROTOCOL.md](docs/PROTOCOL.md)
- **The plug:** how any app, on a phone or on the web, runs a trial, with the test shown
  inside the app on a page served here. [docs/PLUG.md](docs/PLUG.md)
- **A debrief in place of a test,** for a skill that cannot be tested on a screen, such as
  knitting. Fixed prompts are answered aloud or in writing, a person other than the learner
  ticks the codes, and the result is labelled "told, not tested".
  [docs/PROTOCOL.md](docs/PROTOCOL.md)
- **The first pages:** a registry of trials, a page for each result, the test page, a
  private report for the educator with up to three suggestions for what to try next, and
  the evidence cards.
- **Find a lesson:** a learner answers a few public questions and is shown the lessons
  whose trials improved what the answers showed. Nothing they do there is kept.
- **The builder:** a page where an educator answers one question at a time and watches a
  trial plan take shape, with the two tests kept even and the plan checked at the end. For
  a skill that cannot be tested on a screen it asks for the prompts of a debrief in place
  of the tests. A draft can also be started from a listed lesson whose author allows
  copying: run it as it was at another table, or change one thing and say why. The plan
  names the trial it came from. It is a script, with no AI behind it.
  [docs/BUILDER.md](docs/BUILDER.md)
- **27 evidence cards** about teaching and learning, each with its sources. They are the
  cards the software leans on. Another 113 are drafted and wait for a person to read them:
  [issue 7](https://github.com/Will19771/kitchen-table-pedagogy/issues/7).
  [knowledge/evidence](knowledge/evidence/README.md)
- **The approval checklist** a trial must pass before it is listed in public.
  [docs/APPROVAL.md](docs/APPROVAL.md)
- **What is kept about a learner,** which is a code number and counts.
  [docs/PRIVACY.md](docs/PRIVACY.md)
- **Proposed prices.** [docs/PRICING.md](docs/PRICING.md)
- **A page for families who teach at home,** which says what is coming and lets an adult
  leave an email address to be told when it opens. [docs/PRIVACY.md](docs/PRIVACY.md) says
  what is kept.

What is not here yet: accounts, an AI behind the builder, the AI check that reads the
approval checklist, payments, pages where people add to a topic together, and pooled
results across trials. Each document says what is built and what is only planned.

### Read the evidence cards as a first draft

The cards were drafted by an AI research assistant and then checked by a second pass that
opened each source again. **A person has not yet read every card.** Treat a card as a
pointer to its sources. [knowledge/evidence/README.md](knowledge/evidence/README.md) says
how they were made and how to correct one.

## Try it

You need [Node.js](https://nodejs.org) 24 or later. There is nothing to install: the
project has no dependencies.

```
npm test        # every test
npm run demo    # a whole made-up trial, from registration to the educator's report
```

The demonstration runs the real service and the real database tables in memory, with
invented learners. Nothing leaves your computer.

To open the pages in a browser, run the service on your own computer. The last section of
[docs/PLUG.md](docs/PLUG.md) gives the three steps.

## What is where

| Folder | What it holds |
|---|---|
| [`src/protocol`](src/protocol) | The protocol itself: checking a plan, reading records, working out a result, the educator's report, the approval checklist and prices. No network and no database. |
| [`src/worker`](src/worker) | The service: the pages, the plug and the database. Written for Cloudflare Workers with a D1 database. |
| [`migrations`](migrations) | The database tables. |
| [`knowledge`](knowledge) | What the project knows about teaching and learning. For now, the evidence cards. |
| [`examples`](examples) | Two made-up plans and the demonstration. |
| [`docs`](docs) | The protocol, the plug, approval, what is kept, and prices. |
| [`test`](test), [`tools`](tools) | The tests, and the small tools they and the demonstration use. |

## Licences

| Part | Licence |
|---|---|
| Everything outside `knowledge/`: code, schemas and documentation | [Apache License 2.0](LICENSE) |
| Everything inside [`knowledge/`](knowledge/), except marked quotations: lessons, recipes, taxonomies, evidence cards and results | [Creative Commons Attribution 4.0 International](knowledge/LICENSE) |
| The project's name and logos | Not licensed. See [TRADEMARKS.md](TRADEMARKS.md) |
| Anything a person produces or reveals as a learner while being taught or tested: their work, recordings, video, name or scores | Never offered under an open licence, and never stored in this repository |

[LICENSING.md](LICENSING.md) explains each line. [CONTRIBUTING.md](CONTRIBUTING.md) says
what may be added here and what may not.
