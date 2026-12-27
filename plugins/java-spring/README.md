# java-spring

Spring and Spring Boot conventions for Claude Code. It works next to `code-core`: the general rules for readable code are there, and this plugin adds what is specific to Spring.

```bash
/plugin install java-spring@malanka-marketplace
```

## What it does

| Skill | When it runs | What it does |
|---|---|---|
| `conventions` | Claude reads or edits a `.java` file or an `application*.yml`/`.properties` file in a Spring project, or Spring code is discussed, explained, reviewed or tested. It is not in the `/` list (`user-invocable: false`) | Loads five facts about how Spring works (proxies, shared singletons, what Spring manages, Boot's conditional defaults, layered configuration), the rules that follow from them, a "when not to" list, a checklist and an example. A table then tells Claude which file to open for the code at hand |

### Files Claude opens when needed

Claude opens a file only when the code needs it, so a change to a service never loads the HTTP client rules.

| File | Opens when | Covers |
|---|---|---|
| `references/web/index.md` | the code serves or calls HTTP | how a request flows through Spring, status codes, DTOs instead of entities, validation, one place for errors (Problem Details); points to the stack's own file |
| `references/web/mvc.md` | the code has `@RestController` or `@ControllerAdvice` | thin controllers, resource URLs, where input goes, precise statuses, `@Valid`, the exception advice, paging, pitfalls with their symptoms, `@WebMvcTest` |
| `references/web/clients.md` | the code calls another service's HTTP API | choosing the client by version, one client bean with timeouts, translating remote errors, retries, `@RestClientTest` |
| `references/testing.md` | the code has tests or needs them | unit tests without Spring, the smallest slice, mocking only at boundaries, keeping the context cache warm, failure paths |

For a module without a file yet (data, security, messaging, WebFlux, server-sent events, WebSocket), the skill tells Claude to reason from the five facts and the module's official docs instead of guessing. A new module is one more file and one more table row: for example `references/data/index.md` with `jpa.md` and `jdbc.md`.

## Any Spring version

The rules describe ideas, not one version's API. Before Claude uses an API, it checks the Spring Boot version in the build file. Where a named API is missing or deprecated in that version (for example `RestClient` from Boot 3.2, `@MockitoBean` from Boot 3.4), the rule names the older alternative; otherwise Claude follows the linked docs for that version.

## Sources

Each rule is written in our own words from:

- the official reference docs of Spring Framework and Spring Boot, linked next to each group of rules;
- *Spring Start Here* (Laurențiu Spilcă) and *Spring in Action*, 5th edition (Craig Walls), read for what docs rarely say: how Spring works inside, when not to use a feature, and mistakes with the symptoms they cause. API details always come from the current docs, since the books predate Spring Boot 3.

## Testing the skill

`test/scenarios/` holds short tasks with what Claude should do, on small invented projects in `test/fixtures/`: fixing a controller, writing a controller test, adding an HTTP client on Spring Boot 3.1 (before `RestClient` existed), and a plain Java project where the skill must stay out. Run one with `test/run-scenario.sh <name>`; it needs the `claude` CLI and takes a few minutes.

A project's own `CLAUDE.md` wins over these rules where it is more specific.
