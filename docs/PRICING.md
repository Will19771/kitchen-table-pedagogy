# Prices

**These prices are a proposal.** Nothing is charged yet, no payment system is built, and
they may change before anything is sold.

## The principle

Free to teach, free to learn, and free to publish in the open. You pay when we spend money
on your behalf, or when you want to keep your work private.

## Decided

| What | Price |
|---|---|
| Registering a trial, running it and publishing its result | Free |
| Taking a test | Free |
| Reading every result, every lesson published in the open and every evidence card | Free |
| Connecting your own AI assistant through [the plug](PLUG.md) | Free. You pay its maker as you already do. |
| AI help bought through us | What the model's maker charges, plus 90 per cent |
| Keeping work private | One of the two paid plans below |

Three things are never charged for:

- Learners are never charged.
- Nobody is charged to read a result.
- Nothing is taken from what a teacher earns by teaching.

## AI help bought through us

The rule is one line: the maker's published price, plus 90 per cent. The extra pays for
hosting and for keeping this place running. Both prices are shown wherever a price is shown,
so that anyone can see what they are paying for and what it costs us.

| Model | Made by | Maker's price, in | Maker's price, out | Our price, in | Our price, out |
|---|---|---|---|---|---|
| Terra | OpenAI | $1.00 | $5.00 | $1.90 | $9.50 |
| Sonnet | Anthropic | $2.00 | $10.00 | $3.80 | $19.00 |
| Opus | Anthropic | $4.00 | $20.00 | $7.60 | $38.00 |
| Astra | OpenAI | $8.00 | $40.00 | $15.20 | $76.00 |

US dollars per million tokens. A token is a piece of a word: a short word is one token and a
long word is several. "In" is what the model reads and "out" is what it writes.

The makers' prices were read from their own pages on 23 December 2026:
[OpenAI](https://developers.openai.com/api/docs/pricing) and
[Anthropic](https://platform.claude.com/docs/en/about-claude/pricing). They are the standard
rates for ordinary requests. The makers charge more for very long requests and for faster
service, and they change their prices. The figures in
[`src/protocol/price.mjs`](../src/protocol/price.mjs) are what the software uses, and a test
checks this table against them.

### One piece of work, worked through

Suppose the model reads 20,000 tokens and writes 2,000, using Sonnet.

- The maker charges 20,000 x $2.00 / 1,000,000 + 2,000 x $10.00 / 1,000,000 = $0.04 + $0.02
  = $0.06.
- We charge $0.06 x 1.9 = $0.114.

How many pieces of work it takes to build a course has not been measured, so this document
gives no price for a whole course. It will once that has been measured.

### Credit, never a bill

Credit is bought in advance. Before a piece of work starts, the most it could cost is
checked against the balance, and work the balance cannot cover does not start. The real cost
is taken afterwards. The balance never goes below zero, so there is never a bill to chase.
Money is counted in whole millionths of a dollar and rounded up, never down.

### Your own AI

Anyone can connect an AI assistant they already pay for, through the plug, and build with
that. We charge nothing for it and we never hold anyone's API keys.

## Paid plans, for work kept private

Two plans go on sale when the service opens. Neither is on sale yet.

| Plan | Price | What it is for |
|---|---|---|
| Personal | $9 a month | For one person who wants to keep courses and rehearsal trials private. |
| Organisation or app maker | $20 a month for each seat | For a team that wants a private space to share, or to hold a trial back until a date. |

### Three kinds of trial

| Kind | Who can run one | What the public sees |
|---|---|---|
| Open | Anyone. Free. | The plan as soon as the trial is listed, and the result when it closes. |
| Held back until a date | The organisation plan | From the first day: that the trial exists, its fingerprint and the day its result is due. On that day: the plan and the result, whatever the result shows. |
| Rehearsal | Either paid plan | Nothing. A rehearsal never earns a public result page. |

A result counts here only if it was registered in the open first. A trial that is held back
is registered in the open: its fingerprint is public from the first day, so anyone can check
later that the plan published is the plan that was registered. The day is set at
registration.

A rehearsal is for practice. It cannot be turned into a result afterwards.

Holding a trial back until a date is for a school, a department or an app maker that needs
to see its own result before the public does. It is not the same as a trial held for
checking, which [APPROVAL.md](APPROVAL.md) describes and which happens to every trial.

Only open trials are built. The other two need accounts first.

The figures in [`src/protocol/price.mjs`](../src/protocol/price.mjs) are what the software
uses, and a test checks this table against them.

## Not decided

- **What else each paid plan includes,** beyond what is described above.
- **How long a trial may be held back at most,** and whether the day can ever be moved.
- **What the registry shows about who is holding a trial back.**
- **Whether there is a small free allowance of AI help** for someone trying the builder for
  the first time.
- **How credit and plans are paid for,** and in which currencies.

## Before anything is sold

- Accounts and a way to pay have to be built. Neither exists yet.
- The model makers' terms decide what may be sold and how it must be described. A lawyer
  checks them first. What is planned is help with building a course, priced by what it costs
  us to provide, and not access to anyone's model.
- An accountant confirms how sales are taxed before the first charge.
