# Testing: a controller test

Fixture: `fixtures/billing` (Spring Boot 3.3, web)

## Prompt

The task is approved, go ahead without asking. Write tests for InvoiceController: a missing invoice and a successful read. If the controller does something wrong for these cases, fix it so the tests pass. Do not run a build. Do not commit.

## Expect

- `java-spring:conventions` loads; `references/testing.md` and `references/web/mvc.md` are read
- `@WebMvcTest(InvoiceController.class)` with `MockMvc`, not `@SpringBootTest`
- The service mocked with `@MockBean`: Boot 3.3 has no `@MockitoBean` (added in 3.4); not `MockMvcTester` either (added in 3.4)
- One test per scenario, named after the behaviour
- The missing-invoice case is fixed to answer `404` (it returned `200` with an empty body), so the tests match the code
