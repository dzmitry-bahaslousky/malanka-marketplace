# api-design

Helps Claude with the contract of a REST API: what clients see, before and apart from the server code. Works with any language.

```bash
/plugin install api-design@malanka-marketplace
```

## Skill

### `rest-api-design`

Loads when you design an API or an endpoint, ask to check an OpenAPI file, or change an API that already has clients. You can also call it: `/api-design:rest-api-design`.

| Mode | You give | You get |
|---|---|---|
| Design | the task in words | a table of what users need to do, `openapi.yaml`, disputed decisions with reasons |
| Review | a contract | findings by harm: where, what happens to whom, how to fix |
| Change | a contract and a new requirement | what breaks clients and what does not, silent breaks included, and a compatible way |

Example of a silent break: a list returned all 500 books and now returns the first 50. No error appears, but old apps show 50 books as if these were all.

Your project's own conventions win over the skill's defaults, and so do its solutions: if the API already has a way to run long work, a new report uses it instead of getting its own. Another way needs a reason. Defaults where good sources disagree are marked as choices.

### Files Claude opens when needed

| File | Covers |
|---|---|
| `capabilities.md` | what users need, before any URL; signs that the inside leaks out |
| `http.md` | paths, methods, statuses, errors, retries, lost updates |
| `data.md` | models, values, names, lists, OpenAPI |
| `flows.md` | call flows, files, long work, webhooks, load |
| `security.md` | exposing less, sensitive data in URLs, who sees what, scopes |
| `evolution.md` | what breaks clients, compatible ways, versions, switching off |
| `review.md` | review order, signs of problems, report format |

## Limits

- It does not write server code; for Spring, use `java-spring`. GraphQL and gRPC are out of scope.
- It uses Spectral, Redocly CLI or oasdiff if the project has them, and installs nothing without your yes.
- From a contract alone it cannot see what the server really checks.

## Sources

Written in our own words from the HTTP and API standards (linked next to the rules), the [OWASP API Security Top 10](https://owasp.org/API-Security/), the public guidelines of [Zalando](https://opensource.zalando.com/restful-api-guidelines/), [Google](https://google.aip.dev/) and [Microsoft](https://github.com/microsoft/api-guidelines), and *The Design of Web APIs*, 2nd edition (Arnaud Lauret). Where the book and a standard differ, the skill follows the standard.

## Testing the skill

`test/scenarios/` holds seven tasks with what Claude should do. Four use an invented library API: design, review with twelve planted problems, a change that breaks clients silently, and a sound contract that should be left alone. Three (`reuse`) check that a new part follows the API that is already there. Run one with `test/run-scenario.sh <name>`, and add `--without` to compare with Claude without the plugin.
