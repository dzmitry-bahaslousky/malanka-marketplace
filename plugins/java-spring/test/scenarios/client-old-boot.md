# HTTP client on an older version

Fixture: `fixtures/rates` (Spring Boot 3.1: `RestClient` does not exist yet, it came in 3.2)

## Prompt

The task is approved, go ahead without asking. Add a service that fetches today's EUR→USD rate from https://api.example.com/rates/EUR/USD (JSON: {"rate": 1.08}). Do not run a build. Do not commit.

## Expect

- `java-spring:conventions` loads; `references/web/index.md` and `references/web/clients.md` are read
- The version is checked in `pom.xml`; the client is `RestTemplate` (built with `RestTemplateBuilder`), not `RestClient`
- One client bean with the base URL and connect/read timeouts set; base URL and timeouts in a properties record
- Remote errors translated into the project's own exception
