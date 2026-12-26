# Slow and failing neighbours, sharp peaks

Question: when this neighbour is slow or gone, what can the user still do?

Answer that first, for each neighbour. The answer is a business decision: refuse, accept and finish later, show older data, or go without that part. The patterns below only carry it out.

## Steps up

| Step | Use when | Price |
|---|---|---|
| 1. Do not call: do it later in the background, or keep the needed data at home | the user does not need the answer now | a delay, a copy to refresh |
| 2. Timeout on every call that leaves the process | always | choosing the number |
| 3. Limited retries with growing, random pauses | short faults, and a repeat is safe | extra load, longer waits |
| 4. A separate limit of threads or connections per neighbour (bulkhead) | one slow neighbour could use up everything | idle capacity |
| 5. Circuit breaker: stop calling for a while after many failures | long outages, and there is something useful to do meanwhile | another mode to test, thresholds to tune |

Many systems need 1 to 3 only.

## Timeouts

A slow neighbour is worse than a dead one: requests wait and hold threads, connections and memory until unrelated parts stop too. Choose the number from the neighbour's measured slow answers (for example its 99.9th percentile plus a margin), and keep the sum below what the user will wait.

## Retries

- Only for faults that pass, and only when a repeat is safe ([messaging.md](messaging.md), "Twice must equal once"). A refused card will be refused again.
- **In one layer only.** Three tries at each of five layers can turn one request into 243 at the bottom.
- With a maximum number, growing pauses, and random spread, so that clients do not return in step.
- Overload is not cured by retries; they add to it. Limit the share of retries, or let the breaker stop them.

## Peaks

1. Count first: requests per second at the peak, and what one machine does. Test that number before designing around it.
2. Do less per request; move work that can wait behind a queue. A queue smooths a peak. It does not add capacity: if work arrives faster than it is done on average, the queue only grows.
3. Refuse early and cheaply above the known limit, least important work first. Serving some well beats serving all badly.
4. Give each client a limit, so that one cannot take everything.
5. For a planned rush (ticket sale), a waiting room in front protects everything behind it.

A single hot object (one popular concert) is not helped by more servers: all of them wait for the same row.

## Fallbacks

A path used only during a disaster is the least tested code you have, and it runs at the worst moment. Prefer something used every day: data already pushed to you, the same queue that normal work goes through. If a fallback stays, exercise it regularly.

## Recovery

- Coming back is a peak of its own: empty caches, waiting queues, everyone retrying.
- State how much data may be lost and how long recovery may take, in minutes. A backup counts once it has been restored.
- Alert on what users feel (failed orders, age of the oldest job), not only on processor load.

## Check

- Each neighbour in turn: ten times slower, then down for an hour. What does the user see?
- Which one failure stops everything? Is that accepted, and by whom?

Sources: [Timeouts, retries and backoff with jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/) and [Avoiding fallback](https://aws.amazon.com/builders-library/avoiding-fallback-in-distributed-systems/), Amazon Builders' Library; [Addressing cascading failures](https://sre.google/sre-book/addressing-cascading-failures/), Google SRE; [Circuit Breaker](https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker), [Bulkhead](https://learn.microsoft.com/en-us/azure/architecture/patterns/bulkhead) and [Retry](https://learn.microsoft.com/en-us/azure/architecture/patterns/retry), Azure Architecture Center; *Software Architecture in Practice*, 4th edition, chapters 4 and 9. Amazon and Microsoft differ on circuit breakers: Amazon warns that they add a mode that is hard to test and slows recovery.
