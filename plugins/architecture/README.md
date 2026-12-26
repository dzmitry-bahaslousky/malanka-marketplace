# architecture

Pictures that explain how a software system is built, kept up to date by saying what changed.

```bash
/plugin install architecture@malanka-marketplace
```

## Skill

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

## What it needs

[Structurizr](https://docs.structurizr.com/), the tool by the author of C4, on your computer. Any one of these:

- **Docker.** Claude uses the image `structurizr/structurizr:2026.09.19-playwright`, downloaded once after your yes: about 2 GB, 6 GB on disk.
- **Java 21 or newer** and the `-playwright` `.war` file from the [binaries page](https://docs.structurizr.com/binaries).
- A `structurizr` command you already have.

Without them you still get `workspace.dsl`, unchecked and without pictures.

## Limits

- Everything runs on your computer. Nothing goes to the public Structurizr servers unless you agree.
- The layout is automatic. To move boxes by hand, use [Structurizr local](https://docs.structurizr.com/local).
- It draws the date of the export on each picture, so a new export always differs from the last one.
- It does not choose an architecture. To record a decision, use `spec`; for other kinds of diagrams, `mermaid`.

## Sources

Written in our own words from [c4model.com](https://c4model.com/) (levels, queues, microservices, the review checklist) and [docs.structurizr.com](https://docs.structurizr.com/) (the language and the commands).

## Testing the skill

`test/scenarios/` holds four tasks with what Claude should do, on an invented library. Run one with `test/run-scenario.sh <name>`, and add `--without` to compare with Claude without the plugin.
