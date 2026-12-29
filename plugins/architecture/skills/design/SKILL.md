---
name: design
description: Design the architecture of a system or a new part of one - compare options from the simplest up, decide, check against failures. Use when the person asks, in any language, how to build or split a system, keep data consistent, survive failures, or whether they need a queue, cache or separate service ("do we need Redis?"). Not for explaining terms, fixing bugs, API contracts, or drawing an existing system (use c4).
---

# Architecture design

Start with one application, one database and plain transactions. Add a service, queue, cache or saga only when a stated need breaks that. If nothing does, the simple design is the answer.

In an existing system, start from what it already has. A second way to do the same thing also needs a stated need: everyone after you has to learn, run and repair both.

This skill designs; it does not write application code. For one narrow question ("do we need an outbox?") skip the steps: settle the one fact that decides it, open the one topic file, answer with the reason and what would change it.

## 1. Goals

Read the task, code, docs and earlier decisions first. An existing system's stack and conventions are constraints.

Search it for **how it already solves this kind of problem**: events, background jobs, retries, locks, caching, calls to outside systems. The name may be unexpected, so look at shared code, the database schema, the configuration and a finished feature similar to this one. If you cannot see the system, ask this first; if nobody can answer, make it the first open question and say what changes if such a solution exists.

Write down:

- the two to four **key flows**;
- **never**: what must not happen, and what is only annoying. Is late acceptable? Is twice?
- **numbers**: users, peak rate, data size. Do the arithmetic;
- up to three **qualities that decide the design**, each as a check with a number. "Scalable" is not a check;
- what is **given**: team, deadline, law, systems to work with.

Ask at most three questions, only if the answers would change the design, then wait. If nobody can answer, assume, and mark invented numbers as assumptions.

## 2. Find the hard spots

For a new system, first ask whether a ready product would do. If one might, open the answer with it and what to check.

Walk the main flow through the simple design. A **hard spot** is a step where a "never" can happen, a number does not fit, or a system you do not control takes part. Open a file only for a hard spot you found:

| Hard spot | File |
|---|---|
| Changes that must succeed together, two people at once, steps to undo | [consistency.md](references/consistency.md) |
| Others must learn that something happened, work can wait, messages lost or repeated | [messaging.md](references/messaging.md) |
| A neighbour can be slow or down, load has sharp peaks | [resilience.md](references/resilience.md) |
| Module or service, parts that differ in load, risk or team, replacing an old system | [boundaries.md](references/boundaries.md) |
| Who owns data, kind of store, reports, history, growth | [data.md](references/data.md) |
| The same thing read often, and measurably too slow | [caching.md](references/caching.md) |

Security, live video and machine learning have no file: design them from what you know and tell the person to check with a specialist.

## 3. Decide

For each hard spot compare two or three real options, simplest first, on the qualities from step 1. Choose one, and name its price and what would change the choice.

If the system already has a solution, that is the first option, as it is or extended for everyone who uses it:

- Choose another only when the existing one breaks a "never" or a number from step 1. "Cleaner" or "more modern" is not a reason. Name the misfit, and say whether the old way stays for its own cases or is replaced, and by when.
- Repair a fault in it there. Do not copy the fault, and do not build around it.
- If there are already two ways, follow the one a decision names or newer code uses. Do not add a third.

## 4. Try to break it

At each step of the chosen design ask:

- The process dies right here. What is half-done, and who finishes it?
- It happens twice, at the same moment, late, or out of order.
- The neighbour is slow; then down for an hour and back with everything waiting.
- Ten times the load.
- Someone made a mistake. How is it found and put right?

Then test each check from step 1, and look for promises that contradict each other ("never lost" and "restore may lose five minutes"). Fix the design, do not only list the risk. Last, remove every part that nothing breaks without.

## 5. Answer

For a reader with five minutes, in the chat, in the person's language, under 1000 words for a whole system. Leave out what is empty:

1. The design in three to six sentences. In an existing system: what is reused and where it is, and what is new.
2. Goals, and what you assumed.
3. The main flow, with where each transaction begins and ends.
4. Decisions, as a table: choice, simpler option rejected and why, price, what would change it.
5. Failures: what the user sees, who or what repairs it.
6. Left out on purpose, one line each.
7. Open questions, the one that could overturn the design first, and what to test before building.

Too long? Drop small decisions and obvious failures, not the prices. Explain a pattern's name the first time. Do not call the design proven.

Write a file only when asked (default `docs/architecture/design.md`). You may offer, in one line, a diagram with `c4` or a decision record with `spec:adr`; do not start them yourself.
