---
name: rest-api-design
description: Design, review and safely change the contract of a REST or HTTP API, in any language. Use when someone wants a new API or endpoint designed, asks which URL, method, status code, error format, paging or versioning to use, shows an OpenAPI or Swagger file to check, or wants to add, rename, remove or restrict something in an API that already has clients ("will this break anyone?"). Also use before writing the code of a new endpoint whose contract is not decided yet. Not for server code behind a settled contract, and not for GraphQL or gRPC.
---

# REST API design

The contract is what clients see: operations, data, errors and behaviour. It is hard to take back once someone uses it, so settle it before the code.

## Before anything else

1. **Look at what exists.** Search the project for an OpenAPI file, API guidelines, a linter config and neighbouring endpoints. The project's conventions win over the defaults below. A second style next to the first is worse than an imperfect first one.
   - **Reuse solutions, not only style.** Look for how the API already does what you need: lists, errors, repeats, long work, files, notifications, or an operation that nearly fits. That comes first, as it is or extended without breaking clients.
   - **Another way needs a reason:** the existing one harms clients or data, or cannot meet a stated need. "More modern" or "closer to the standard" is not one. Name the misfit. Do not copy a harmful part, such as personal data in a URL, into the new operation; report it where it is.
   - **Two ways already:** follow the one the guidelines name or newer endpoints use. Do not add a third.
   - **An API exists but you cannot see it:** ask how it does this. If nobody can answer, start the answer with what to look for and reuse, and offer your own design only for the case that nothing is there.
2. **Ask only what the project cannot tell you:** who the clients are, which data is sensitive, business rules. If an answer would not change the design, state your assumption and go on.
3. **Pick the mode.**

| The request | Mode | Result |
|---|---|---|
| A new API or a new part of one | **Design** | capability table, `openapi.yaml`, disputed decisions |
| "Check this contract" | **Review** | findings, most harmful first |
| Something changes in an API that has clients | **Change** | list of changes with "breaks / safe", a compatible way, the new version |

A small question ("PUT or PATCH here?") needs no mode: answer it with the reason, from what the API already does, and from the defaults only where it has nothing.

## Design

One question at a time, in this order. Do not start with URLs.

1. **Capabilities, without HTTP.** Read `references/capabilities.md`. Fill the table: who, use case, step, input and its source, outcome and its use, failures, operation. Show it to the user before going on if the needs were vague.
2. **Resources and HTTP.** Read `references/http.md`. Turn each operation into a resource, a method and all its responses.
3. **Data.** Read `references/data.md`. Design the full model of each resource, then derive the others from it.
4. **Write `openapi.yaml`** in the OpenAPI version the project's tools support. In descriptions, say who sees what and when each error happens; the HTTP reason phrase alone says nothing.
5. **Quality passes,** one by one: ease of use, call flows (`references/flows.md`), security (`references/security.md`), efficiency, room to grow (`references/evolution.md`). After the last change, check security again.

Add bulk operations, field selection, hypermedia or caching only for a need someone has.

## Review

Read `references/review.md` and follow its order. Read the other files for the parts the contract has. Report what harms clients or data, not taste.

## Change

Before the first edit, however small, read `references/evolution.md` and answer: what will a client that changes nothing get after this? Exact wording in the request does not skip this step. Compare the old and the new contract part by part, requests and responses separately. Look for silent breaks: the call still succeeds, but means something else.

**A request to make a change is not consent to break clients.** "Approved", "go ahead", or an exact value ("50 by default", "at most 20") says what the user wants, not that they accept what it does to old clients. Consent is explicit: the user says that clients may break, have already moved, or do not exist.

Without that consent, the file you leave must keep working for a client that changes nothing:

1. Write the compatible way into the current version.
2. Put the breaking part in as a plan only: in the description, as a coming change without an invented date, or in a new version.
3. Start the answer with what you did differently from the request and why. Then say what the breaking version would cost and which words from the user would let you write it.

A warning next to a breaking edit is not enough: the file gets published, the warning does not. With consent, write the change as asked and do not argue.

## Defaults for a new API

| Question | Default |
|---|---|
| Errors | `application/problem+json` ([RFC 9457](https://www.rfc-editor.org/rfc/rfc9457)) with an `errors` list; report all problems at once |
| Invalid input | `400` everywhere *(choice: `422` is as good; never a mix)* |
| Nothing found by a search | `200` with an empty list |
| Version | major version in the path, `/v1`, one for the whole API *(choice: Zalando's guidelines avoid versions in URLs)* |
| Field names | one style everywhere, `camelCase` *(choice: `snake_case` is as common)* |
| List | an object with `data` and paging details, never a bare array |
| Paging | cursor, optional size with a default and a maximum; page numbers if users jump to any page |
| Create | `201`, `Location`, the full resource |
| Replace / edit | `PUT` replaces the whole resource; `PATCH` with JSON Merge Patch edits part |
| Two people edit at once | `ETag` + `If-Match`, `412` when stale |
| A retried `POST` that must not run twice | `Idempotency-Key` (still an IETF draft; say so) |
| No permission | `403` if the caller may know the object exists, otherwise `404` |
| Long work | `202` and a status resource |
| Dates, durations, money | ISO 8601 with offset; an amount always carries its currency |

Rows marked *choice* are where good sources disagree. Name them as decisions, not as rules.

## Disputed decisions

Record a decision only when a reasonable colleague could object. One line each: question, choice, reason, what was rejected.

## Before you finish

- [ ] In an existing API: the answer says what was reused, and every new way of doing something has its reason
- [ ] Every operation serves a named use case, and every use case can be completed
- [ ] Clients can obtain every input, and no step can leave data half-changed
- [ ] Every operation lists its real failures, and each tells the client how to fix it
- [ ] No secrets or personal data in URLs; every object access has a stated owner check
- [ ] Every list has paging; every non-repeatable `POST` has an answer for retries
- [ ] The OpenAPI file was parsed or linted with a tool the project already has (Spectral, Redocly CLI, oasdiff). Install a new tool only after a yes. If nothing was run, say so

A linter checks form. Whether the API solves the user's problem is for you to check.

## Boundaries

Server code belongs to the language's own conventions (for Spring, the `java-spring` plugin). If the need is a live stream, two-way chat or client-shaped queries over many sources, say that REST may be the wrong tool and why.
