---
name: c4
description: Draw, update or check C4 architecture diagrams of a software system with Structurizr - one text model (workspace.dsl) and SVG or PNG pictures made from it. Use when the person asks, in any language, to draw or document the architecture of a system or repository, for a C4, system context, container or component diagram, to change or review an existing workspace.dsl, or to render one. Not for flowcharts, sequence, class or database diagrams, and not for choosing or recording an architecture decision.
---

# C4 diagrams with Structurizr

The person wants a picture that explains a system. You keep the system as a model in one text file, `workspace.dsl`, and Structurizr draws every diagram from it. The person never has to edit that file or paste it anywhere.

Two sources decide when in doubt: [c4model.com](https://c4model.com/) for what to draw, [docs.structurizr.com](https://docs.structurizr.com/) for how to write it.

## 1. Pick the diagrams

| Level | Shows | Draw it |
|---|---|---|
| System context | the system as one box, its users, the systems it talks to | by default |
| Container | the applications and data stores inside the system | by default |
| Component | the main parts inside one container | when asked, or when one container is the point |
| Code | classes | only when asked; suggest generating it from the code |

The first two are enough for most teams. If the person named one diagram, draw that one.

## 2. Collect the parts

If `workspace.dsl` exists, start from it and keep its names, keys and style.

With a repository, read first: compose and deployment files, build files, configuration, entry points, clients of other systems. Code and configuration win over a README that disagrees; mention the disagreement. Without a repository, ask what the system does, who uses it, what it is made of and what it talks to.

Get the levels right:

- **Container** means something that runs or stores data: a web app, an API, a worker, a database, a bucket. It is not a Docker container, and a library or a package is not one.
- **A queue or topic** is a container of its own, a data store. The message broker around it is not: drawn as one box it hides who depends on whom.
- **A microservice** of the same team is a container, or a group of them (its API and its database). One owned by another team is a separate software system.
- **A system** you do not build is a box with no inside.

Never put a secret, password or internal address from the configuration into the model.

## 3. Show the list and wait

Before writing files, show in plain words what you found:

- the parts: name, kind, technology, what it does;
- the links: who, does what, to whom, over what;
- what you guessed, marked as a guess, and what you could not find out, as questions.

Then stop until the person agrees. A wrong line is cheap to fix here. Skip this step only when the person has already given or confirmed the list, or asks for a small, clear change to an existing model.

## 4. Write `workspace.dsl`

Put it where the project keeps such files, otherwise in `docs/architecture/`. Start from [references/example.dsl](references/example.dsl), which passes both checks below. One file describes one system.

- Every element has a name and a one-sentence description; every container and component also has a technology.
- Every link has one direction and a label that reads as a sentence: "API *sends reservations to* Database". "Uses" alone says nothing. Between containers, add the protocol.
- Give every view a short key (`context`, `containers`): it becomes the file name.
- Keep `autoLayout`. If the person arranged a diagram by hand, the layout lives in `workspace.json`: leave that file and the view as they are.
- An unconfirmed fact stays out, or says "(to confirm)" in its description.

## 5. Check and draw

Work from the project's root. Look for these one at a time, use the first that works, and call it `$S` below:

1. the `structurizr` command, or the way the project already runs it;
2. Docker, if `docker info` succeeds:
   `docker run --rm -v "$PWD:/usr/local/structurizr" structurizr/structurizr:2026.09.19-playwright`
3. Java 21 or newer with `structurizr-<version>-playwright.war` from [the binaries page](https://docs.structurizr.com/binaries): `java -jar <file>.war`

Only the `-playwright` builds draw pictures. The first run downloads a lot: the image is about 2 GB (6 GB on disk), the `.war` about 400 MB plus browsers. Say so and ask before downloading.

```bash
$S validate -workspace docs/architecture/workspace.dsl                          # syntax and C4 levels
$S inspect  -workspace docs/architecture/workspace.dsl -severity error,warning  # missing descriptions, technologies, labels
$S export   -workspace docs/architecture/workspace.dsl -format svg              # or png; written next to the model
```

`export` makes one file per view, plus `<view>-key` as its legend.

- `validate` passes a container with no description; `inspect` finds it. Run both, fix what they report, run them again.
- Do not silence a finding to get a clean result. The example switches off two that ask for documentation and decisions inside the workspace.
- Then **look at the pictures**. If you cannot view SVG, export PNG with `-output docs/architecture/preview`, look, and delete that folder. Check that everything from the list is there and nothing else, no text overlaps, and a newcomer would understand it alone: title, names, labels, abbreviations. If a diagram is crowded, split it into several views. For an overlap, try another direction or spacing (`autoLayout tb`, `autoLayout lr 300 200`) at most twice; then keep the better one and name the flaw.

**Nothing to draw with?** Deliver `workspace.dsl`, say plainly that it is neither checked nor drawn, and name what to install. Do not replace the pictures with another tool's.

**Keep it local.** The public playground and `mcp.structurizr.com` are other people's servers. Send a model there only if the person agrees to that.

## 6. Review an existing model

When asked to check one, change nothing. Run `validate` and `inspect`, compare the model with the code if you have it, and go through the [C4 checklist](https://c4model.com/diagrams/checklist). Report what misleads a reader first: missing or false parts and links, wrong levels, then vague labels. Leave out taste.

## 7. Report

Name the pictures first, then the model file. Say what each diagram shows in one sentence, what is still a guess, and which checks ran. For the next change the person just says what changed in the system. Do not commit.

Answer in the person's language. Write names and descriptions in the diagrams in the language of the project's documentation, unless asked otherwise.
