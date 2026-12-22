# Testing Spring code

Read when you write or change tests for Spring code. Each web file has a short "How to test" section for its own layer.

**How it works.** Every Spring test that starts a context pays for building it, and Spring caches each context by its configuration. Tests with the same configuration share one context; each different set of mocked beans, properties or profiles builds a new one. Fast suites come from small contexts that are shared.

## Rules · [docs](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html)

- Test business logic with plain unit tests: create the class with `new` and pass mocks or fakes to its constructor. No Spring context, so it runs in milliseconds.
- Pick the smallest Spring test that covers the change: a slice (`@WebMvcTest`, `@RestClientTest`) starts one layer. Keep `@SpringBootTest` for a few end-to-end paths, not one per class.
- Mock a bean in a context only at a boundary you do not want to run (a remote API, a clock, a sender), with the annotation the version offers: `@MockitoBean` from Boot 3.4, `@MockBean` before.
- Keep the configurations few: put shared mocks and properties in one base class or one `@TestConfiguration`, and use `@DirtiesContext` only when a test really breaks the context. [docs](https://docs.spring.io/spring-framework/reference/testing/testcontext-framework/ctx-management/caching.html)
- Test every scenario of a use case: the success and each failure (not found, rule broken, remote call fails). Name the test after the behaviour (`returns404WhenInvoiceIsMissing`), and check the calls that must not happen (`verify(..., never())`).

**When not to.** Do not start a context to test a class that has no Spring behaviour. Do not mock the class under test or plain values; do not add mocks only to make a slice start: `@Import` the real small bean instead.

## Before you finish

- [ ] Logic covered by unit tests without Spring
- [ ] Each Spring test is the smallest slice that covers the change
- [ ] Failure paths tested; no new context configuration without a reason
