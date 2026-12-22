# Web

Read together with the file for the stack in use. These rules hold for every web stack.

| The code | Read |
|---|---|
| serves requests with `@RestController`/`@Controller` (Spring MVC, `spring-boot-starter-web`) | `mvc.md` |
| calls another service's HTTP API (`RestClient`, `RestTemplate`, `WebClient`, `@HttpExchange`) | `clients.md` |
| uses WebFlux, server-sent events or WebSocket | no file yet: apply these rules and the official reference docs for that stack |

## How it works

- **One pipeline per request.** The dispatcher finds a handler by path, HTTP method and media type, binds and validates the arguments before your code runs, writes the return value as the body, and turns exceptions into statuses. So an unknown path is `404`, a known path with the wrong method `405`, a bad body or a missing required parameter `400` before your method is called, and any exception nobody maps becomes `500`.
- **The status class says who must act.** `2xx`: done. `4xx`: the client must change the request. `5xx`: the server failed and the client cannot fix it. A business error that ends as `500` looks like a crash to clients and to monitoring.

## Rules

- Keep the API shape separate from the domain: requests and responses are their own records (DTOs), never JPA entities or domain objects. Field names in JSON are a contract: renaming a Java field must not rename them silently.
- Validate the shape of input at the edge (Bean Validation on the request record, `@Valid` on the parameter); check business rules in the service.
- Map exceptions to statuses in one place, as Problem Details (RFC 9457, `application/problem+json`) where the version supports them (Framework 6, Boot 3), otherwise one consistent error body. Never return `200` with `null` for something missing.
- Keep stack traces, SQL and class names out of responses; log them on the server.
- Use HTTP by its meaning: `GET` never changes data, `POST` creates, `PUT` replaces the whole resource, `PATCH` changes only the fields sent, `DELETE` removes.
- Never hard-code hosts or ports, in clients or in links returned to callers: take them from configuration or build them from the current request.

## When not to

- Do not send large payloads (more than a few MB) or long-running work through one synchronous call: accept the work (`202 Accepted`) and let the client fetch the result.
