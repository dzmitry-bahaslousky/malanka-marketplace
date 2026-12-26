# Messages, outbox, idempotency

Question: who has to learn about this, how late may it be, and what if they learn it twice?

## Steps up

| Step | Use when | Price |
|---|---|---|
| 1. A function call in the same transaction | same application, both must succeed together | a failure in the secondary part cancels the main one |
| 2. A job table in the same database, read by a background worker | the work can wait; one application | polling, a table to clean |
| 3. Outbox and a message broker | separate systems, or several independent receivers | a broker to run, order and duplicates to handle |

Many systems never need step 3. A direct call is also fine when the caller needs the answer now.

## The gap, and the outbox

Saving to a database and sending a message are two writes. A crash between them loses the message, or sends one about something that was rolled back. Swapping their order only swaps the mistake.

**Outbox:** in the same transaction as the business change, insert the message into a table. A separate worker sends it and marks it as sent. Step 2 above is the same idea without a broker; some frameworks have it built in (Spring Modulith keeps a log of unfinished event deliveries inside one application).

What it costs: the worker can crash after sending and before marking, so **messages come at least once**. Sent rows need cleaning. With several workers, order needs care.

## Twice must equal once

Brokers, retries and impatient users all repeat things. In order of preference:

1. **Make it naturally repeatable**: "set the status to paid", not "add 10".
2. **Remember the key**: store the message or request id under a unique constraint, *in the same transaction* as the effect. Checking first and writing later leaves a gap for two workers.
3. **For a call outside** (payment, email): pass your own key if the other side supports it. Otherwise record "started" before and "done" after, and decide what to do with those stuck in "started": ask the other side, or show them to a person.

The key names the intention and is made by the sender once, before the first try. A key made anew on each attempt protects nothing. The same key with different content is an error. Keep keys longer than the longest possible repeat, including messages someone resends by hand.

Do not promise "exactly once" across systems. The reachable goal is: delivered at least once, with one effect.

## Shape of a message

- **Command** ("reserve 3") has one receiver who is expected to act; **event** ("order placed") states a fact and does not care who listens. An event that secretly demands an action is a command.
- **Thin event** (id only): receivers call back, so they get fresh data and depend on you being up. **Full event**: receivers are independent, but keep copies and depend on its format.
- Order is worth its price only per object (all events of one order). Put a version in the message so a receiver can drop an older one.
- Give every message an id, time, type and format version. Add fields; do not change the meaning of old ones.

## When messages do not go through

- Limited retries with growing pauses, then a **dead-letter queue**. It needs an owner, an alert and a way to resend; otherwise it is a slow way to lose data.
- Watch the **age of the oldest message**, not only the count.
- After an outage the backlog competes with new work. Decide whether old messages are still worth processing and which go first.

## Check

- Kill the worker at every line. What is lost, what is repeated?
- Deliver the same message twice at the same moment, and two messages in reverse order.
- The receiver is down for a day: where do messages pile up, and how long to catch up?

Sources: [Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html) and [Polling publisher](https://microservices.io/patterns/data/polling-publisher.html), Chris Richardson; [Idempotent Consumer](https://learn.microsoft.com/en-us/azure/architecture/patterns/idempotent-consumer), Azure Architecture Center; [Making retries safe](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/) and [Queue backlogs](https://aws.amazon.com/builders-library/avoiding-insurmountable-queue-backlogs/), Amazon Builders' Library; [What do you mean by "event-driven"?](https://martinfowler.com/articles/201701-event-driven.html), Martin Fowler; [Spring Modulith events](https://docs.spring.io/spring-modulith/reference/events.html).
