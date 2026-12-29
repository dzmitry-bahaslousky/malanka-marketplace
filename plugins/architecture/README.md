# architecture

Design a software system, and draw how it is built.

```bash
/plugin install architecture@malanka-marketplace
```

## Skills

### `design`

Ask "how should we build this?", "do we need a queue here?" or "should billing be its own service?", or call `/architecture:design`. It works for one application as well as for many services.

1. Claude writes down what must not go wrong and the numbers, and asks up to three questions if the answers would change the design. In an existing system it looks for how the system already solves this kind of problem.
2. It walks the simplest design, one application with one database, and marks where that breaks.
3. For those places only, it opens a topic, compares options and decides, with the price and what would change the decision. The system's own solution comes first; another one needs a reason.
4. It tries to break the result: a crash between two steps, everything twice, a slow neighbour, ten times the load.

Example: an order must lower the stock. In one database, one transaction does it, and the skill says that no queue is needed. If the warehouse is another system, the message is saved together with the order and sent afterwards (an outbox), and the warehouse ignores repeats. If the system already has events, the warehouse becomes one more receiver of them, and no second event system appears.

The answer comes in the chat; ask if you want a file. Topics, opened only when needed:

| File | Covers |
|---|---|
| `consistency.md` | transactions, two people at once, sagas and undoing |
| `messaging.md` | background jobs, outbox, repeats, dead letters |
| `resilience.md` | timeouts, retries, peaks, fallbacks, recovery |
| `boundaries.md` | modules, services, replacing an old system |
| `data.md` | owners, kinds of store, history, growth |
| `caching.md` | when a cache helps, stale data, a cache that is down |

### `c4`

Say "draw the architecture of this system", "add Redis to our C4 diagrams" or "check our C4 model", or call `/architecture:c4`.

1. Claude reads the code, or asks you when there is none.
2. It shows the parts and links it found, in plain words, and marks its guesses. You correct them or say yes.
3. It writes the model, checks it and draws the diagrams.

You get, in `docs/architecture/` or where your project keeps such files:

| File | What it is for |
|---|---|
| `context.svg` | the system as one box, its users and the systems it talks to |
| `containers.svg` | what runs inside: applications, databases, queues |
| `context-key.svg`, `containers-key.svg` | legends for the pictures |
| `workspace.dsl` | the text all pictures are made from; Claude edits it, you do not have to |

PNG works too. The diagrams follow the [C4 model](https://c4model.com/): the same system at different zoom levels. A component diagram of one container is drawn when you ask.

## What `c4` needs

`design` needs nothing. For pictures you need [Structurizr](https://docs.structurizr.com/), the tool by the author of C4, on your computer. Any one of these:

- **Docker.** Claude uses the image `structurizr/structurizr:2026.09.19-playwright`, downloaded once after your yes: about 2 GB, 6 GB on disk.
- **Java 21 or newer** and the `-playwright` `.war` file from the [binaries page](https://docs.structurizr.com/binaries).
- A `structurizr` command you already have.

Without them you still get `workspace.dsl`, unchecked and without pictures.

## Limits

- `design` thinks a design through; it does not test it. Measure the numbers it calls assumptions.
- `design` has no topic for security, video or machine learning, and does not write code. To keep a decision, use `spec`; for the contract of an API, `api-design`.
- `c4` runs on your computer. Nothing goes to the public Structurizr servers unless you agree.
- The layout of diagrams is automatic. To move boxes by hand, use [Structurizr local](https://docs.structurizr.com/local).
- `c4` draws the date of the export on each picture, so a new export always differs from the last one.
- For other kinds of diagrams, use `mermaid`.

## Sources

`design` is written in our own words from the pages linked at the end of each topic file (Azure Architecture Center, Amazon Builders' Library, Google SRE, microservices.io, martinfowler.com, PostgreSQL) and three books: *Fundamentals of Software Architecture* (Richards, Ford, 2020), *Software Architecture: The Hard Parts* (Ford, Richards, Sadalage, Dehghani, 2021) and *Software Architecture in Practice*, 4th edition (Bass, Clements, Kazman, 2021). The order of its steps is ours.

`c4` is written from [c4model.com](https://c4model.com/) (levels, queues, microservices, the review checklist) and [docs.structurizr.com](https://docs.structurizr.com/) (the language and the commands).

## Testing the skills

`test/scenarios/` holds tasks with what Claude should do: four for `c4` on an invented library, nine for `design` (names start with `design-`), two of them retold from Ted Neward's public [Architectural Katas](https://github.com/tedneward/ArchKatas). Run one with `test/run-scenario.sh <name>`, and add `--without` to compare with Claude without the plugin.
