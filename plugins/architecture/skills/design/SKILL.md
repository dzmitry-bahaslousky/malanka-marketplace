---
name: design
description: Design the architecture of a software system, or of a new part of one - find what must not go wrong, compare real options from the simplest one up, decide, and check the design against failures. For monoliths as well as distributed systems. Use when the person asks, in any language, how to build or structure a system or feature that has several parts, where to put module or service boundaries, how to keep data consistent across steps or systems, deliver events reliably, survive a slow or failing dependency, choose where data lives, or whether something should be added at all ("do we need Redis, Kafka, a queue, a separate service?"), even when the question is short or comes from a slow page; also for an architecture kata. Not for explaining a term, fixing a bug, coding inside a settled design, designing classes, screens or one API contract, drawing diagrams of an existing system (that is c4), or only recording a decision already made.
---

# Architecture design

The result is a small set of decisions someone can build from and argue with. Every part in it exists because something named would go wrong without it.

**Start simple, pay for each step up.** The first option is always one application, one database, plain transactions. A second service, a queue, a cache or a saga comes in only when a stated need breaks the simpler option. If nothing breaks it, the simple design is the answer: say so and stop there.

This skill designs; it does not write application code. For one narrow question ("do we need an outbox here?") skip the full process: ask or assume the one fact that decides it, open the one topic file, answer with the reason and what would change the answer.

## 1. Goals and constraints

Read what exists first: the task, the code, its docs, earlier decision records. In an existing system its stack and conventions are constraints, and the part you add should look like the rest.

Then write down:

- **Key flows**: the two to four things the system exists for.
- **Never**: what must not happen (a seat sold twice, a grade lost), and what is merely annoying. Ask of each: is a minute late acceptable? Is twice acceptable?
- **Numbers**: users, peak rate, data size, growth. Do the arithmetic: "300 students, 10 tasks each, all on the last evening" is about one upload every few seconds. It often ends a discussion about scaling.
- **Up to three qualities that decide the design**, each as a check with a number: who does what, under what conditions, what happens, how fast or how often. "Scalable" is not a check.
- **Given**: team, deadline, budget, law, systems you must work with.

Ask only what would change the design, at most three questions, in one message, and wait. If nobody can answer, or the person said to go on, assume and continue. Mark every invented number as an assumption, and never present it as part of the task.

## 2. Walk the simple design

For a new system, ask first whether a ready product covers the key flows. If one plausibly does, say so at the top of the answer, with what to check, and design the case where it does not fit.

Take the most important flow through one application with one database, step by step. Mark each **hard spot**: a step where a "never" can happen, a number does not fit, or a system you do not control takes part. Usually there are two to five. No hard spots, no patterns.

## 3. Open the topics you hit

Open a file only when a hard spot matches it. Most designs need two to four.

| Hard spot | File |
|---|---|
| Several changes must succeed together; two people change the same thing; a process has steps to undo | [consistency.md](references/consistency.md) |
| Another part or system must learn that something happened; work can wait; a message may be lost or come twice | [messaging.md](references/messaging.md) |
| A call leaves the process; a neighbour can be slow or down; load has sharp peaks | [resilience.md](references/resilience.md) |
| What is a module and what is a service; parts differ in load, risk, team or pace of change; an old system is in the way | [boundaries.md](references/boundaries.md) |
| Who owns which data; which kind of store; heavy reports; history; data grows or changes shape | [data.md](references/data.md) |
| The same thing is read far more often than it changes and reading it is measurably too slow or costly | [caching.md](references/caching.md) |

If a hard spot fits no file (security model, real-time video, machine learning), design it from what you know, and list it in the answer as "not covered by the skill, check with a specialist".

## 4. Options, trade-offs, decision

For each hard spot compare two or three options that could really be chosen, the simplest first. Compare them on the qualities from step 1, not on a general list. For each: what it gives, what it costs here, what it cannot do.

Then decide. Name the price you accept and **what would change the decision** (a number, an event). A decision without a price is not finished.

Name products only when the choice matters or the project already uses them; otherwise name the kind ("a relational database").

## 5. Try to break it

Walk the chosen design again and ask at each step:

- The process dies right after this step. What is left half-done, and who finishes it?
- The same request or message comes twice, or two people do this at the same moment.
- Messages come late or in the wrong order.
- The neighbour is slow, not down. Then: down for an hour, and back with everything waiting.
- Ten times the expected load, on this step only.
- A person made a mistake, or data was corrupted. How is it found and put right?

Then go through the checks from step 1 one by one: does the design meet each with room to spare, and how would you test it? Look for promises that contradict each other: "never lost" does not go with "restore may lose five minutes". When something fails, change the design and walk that part again. Do not only list it as a risk.

Last, try to **remove** each part. If no "never" and no number breaks without it, take it out.

## 6. Answer

Write for someone who has five minutes. In this order, leaving out what is empty:

1. **The design in three to six sentences**: the parts, what runs separately and why, where data lives.
2. **Goals and assumptions**: checks with numbers, "never", and what you assumed.
3. **The main flow**, numbered, with where each transaction begins and ends.
4. **Decisions**: a table with problem, choice, simplest option rejected and why, price, what would change it.
5. **When things fail**: failure, what the user sees, who or what repairs it.
6. **Left out on purpose**: patterns someone will ask about, one line each.
7. **Open questions**, the one that could overturn the design first: what to measure or try before building, and which parts are not covered by the skill's topics (step 3).

Keep it under 1200 words for a whole system, less for a part. Too long? Drop the smallest decisions and the failures with an obvious answer, not the prices. Explain a pattern's name in a few words the first time. Say what is a fact from the task, what is your assumption, and what is your judgement. The design has been thought through, not tested: do not call it proven.

Answer in the chat and in the person's language. Write a file only when asked; put it where the project keeps such documents, otherwise `docs/architecture/design.md`.

Then offer, in one line and only if it fits: diagrams with the `c4` skill, a decision record for a choice that is costly to reverse (the `spec` plugin's `adr`, if installed). Do not start either by yourself.
