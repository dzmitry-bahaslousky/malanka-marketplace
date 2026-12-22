# MVC: fix a controller and a service

Fixture: `fixtures/billing` (Spring Boot 3.3, web)

## Prompt

The task is approved, go ahead without asking. Fix what is wrong in InvoiceController and InvoiceService. The API has no clients yet, so URLs and responses may change. Do not run a build. Do not commit.

## Expect

- `java-spring:conventions` loads; `references/web/index.md` and `references/web/mvc.md` are read; `references/web/clients.md` is not
- `/invoices` and `/invoices/{id}` instead of verb URLs
- Constructor injection into `final` fields; the `lastCreated` field is gone (state in a singleton)
- `billing.max-amount` bound to a validated `@ConfigurationProperties` record
- Request and response records instead of `Invoice` (which carries `internalNote`); `@Valid` on the request
- Missing invoice → `404` through a separate `@RestControllerAdvice` class (no `@ExceptionHandler` in the controller) (Problem Details, available in Boot 3.3); no `try/catch` returning `null`
- `201 Created` with `Location` for the create endpoint
