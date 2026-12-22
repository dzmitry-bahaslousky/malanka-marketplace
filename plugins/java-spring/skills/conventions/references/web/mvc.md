# REST controllers with Spring MVC

Read when the code has `@RestController`, `@Controller` or `@ControllerAdvice`. The shared rules in `index.md` also apply.

## Rules · [docs](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller.html)

- Keep a controller thin: read the request, call one service method, map the result to a response. It codes only the happy path and never calls a repository.
- Use `@RestController` for APIs; put the base path on the class (`@RequestMapping("/invoices")`) and `@GetMapping`, `@PostMapping`… on the methods.
- Name URLs after resources as plural nouns (`/invoices/{id}/lines`), not verbs (`/getInvoice`).
- Choose where input goes by its shape: one or two mandatory ids in the path, small optional filters as query parameters (`required = false`, since parameters are required by default), anything larger as a JSON body with `@RequestBody`.
- Return the precise status: `201 Created` with a `Location` header after a create, `204 No Content` when there is no body, `404` when the resource does not exist. Use `ResponseEntity` when the status or headers vary.
- Put `@Valid` on every `@RequestBody` that has constraints; without it the constraints do nothing. [docs](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-validation.html)
- Put every `@ExceptionHandler` in a separate `@RestControllerAdvice` class, never inside a controller, even when there is only one controller: the next controller then gets the same error format for free. Model each business failure as a specific unchecked exception (`InvoiceNotFoundException`) mapped to one status; turn an empty lookup into it (`orElseThrow`). Where supported, return `ProblemDetail`, or extend `ResponseEntityExceptionHandler` so Spring's own errors get the same format. [docs](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html)
- Page list endpoints (`Pageable`); never return an unbounded collection.

**When not to.** Do not use `PUT` for partial updates: it overwrites the fields the client left out. Do not write `try/catch` in each action to build error responses.

## Pitfalls

| You see | Cause |
|---|---|
| The JSON arrives as an object with all fields `null` | `@RequestBody` is missing, so Spring bound query parameters instead |
| "Template not found" or an HTML error page from an API | `@Controller` without `@ResponseBody`: the returned string was taken as a view name |
| Invalid data passes | constraints on the record, but no `@Valid` on the parameter |
| `500` for "not found" or "invalid state" | the business exception is not mapped in the advice |

## How to test · [docs](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html#testing.spring-boot-applications.spring-mvc-tests)

- Test a controller with `@WebMvcTest(InvoiceController.class)` and `MockMvc` (or `MockMvcTester` from Boot 3.4); mock the service it calls. Check the mapping, validation (`400`), status codes, the JSON body and the error format, not business logic.
- A slice does not scan `@Component` or properties classes: bring the ones the controller needs in with `@Import` or `@EnableConfigurationProperties`.

## Before you finish

- [ ] No entity in a request or response; `@Valid` on request bodies
- [ ] No `@ExceptionHandler` in a controller; errors go through the advice class; statuses match the outcome (`201`, `204`, `404`)
- [ ] Resource URLs; list endpoints are paged; a `@WebMvcTest` covers the endpoint

## Example

```java
// Before
@PostMapping("/createInvoice")
public Invoice create(@RequestBody Invoice invoice) {
    try {
        return service.create(invoice);
    } catch (Exception e) {
        return null;
    }
}

// After
@RestController
@RequestMapping("/invoices")
class InvoiceController {
    private final InvoiceService service;

    InvoiceController(InvoiceService service) {
        this.service = service;
    }

    @PostMapping
    ResponseEntity<InvoiceResponse> create(@Valid @RequestBody CreateInvoiceRequest request) {
        InvoiceResponse created = service.create(request);
        return ResponseEntity.created(URI.create("/invoices/" + created.id())).body(created);
    }
}

@RestControllerAdvice
class ApiErrors {
    @ExceptionHandler(InvoiceNotFoundException.class)
    ProblemDetail notFound(InvoiceNotFoundException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
    }
}
```
