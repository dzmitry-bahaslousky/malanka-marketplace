---
name: conventions
description: How Spring works and the rules that follow from it — beans and injection, proxies and transactions, Boot auto-configuration, configuration and profiles — plus REST controllers, HTTP clients and Spring tests. Use whenever Java code in a Spring or Spring Boot project is written, edited, reviewed, tested or explained — a class with Spring annotations (@Service, @RestController, @Transactional, @Configuration, @SpringBootTest), an application.yml or application.properties file, or a question about Spring beans, Boot configuration, REST endpoints, HTTP clients or Spring tests.
user-invocable: false
paths:
  - "**/*.java"
  - "**/application*.yml"
  - "**/application*.yaml"
  - "**/application*.properties"
---

# Spring conventions

These rules add to the general Java conventions. If the project does not use Spring, ignore this skill. A project's own CLAUDE.md wins where it is more specific.

**Any version.** Check the Spring Boot version in the build file before using an API. Where a rule names an API with a version, use the older alternative it gives on older versions; for anything else, follow the linked docs switched to that version (selector at the top of the page).

## How Spring works

Most Spring bugs come from forgetting one of these five facts. When no rule below fits, reason from them.

1. **Callers get a proxy, not your object.** For `@Transactional`, `@Async`, `@Cacheable`, security annotations and aspects, Spring hands callers a stand-in that runs the extra behaviour and then calls your method. So a call inside the same class (`this.save()`) skips it, `private` and `final` methods skip it, and an object made with `new` has none of it. A transaction rolls back only when a runtime exception leaves the method through the proxy. [docs](https://docs.spring.io/spring-framework/reference/core/aop/proxying.html)
2. **One instance serves every thread, and is wired once.** A bean is a singleton by default: every request runs through the same object, and its dependencies are injected once, at startup. So a field holding per-call data mixes requests, and a prototype injected into a singleton is created only once.
3. **Spring manages only what is registered, and hands in what it needs.** A class becomes a bean through a stereotype annotation, a `@Bean` method or scanning from the main class's package; its collaborators come in through the constructor. Unregistered objects (entities, DTOs, an aspect class without a bean) get nothing from Spring. [docs](https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html)
4. **Boot's auto-configuration is a set of defaults with conditions.** Each default applies only if its library is on the classpath and you have not defined that bean yourself, and it reads its settings from properties. So a property is the first way to change behaviour, your own bean switches the default off, and a missing library means a feature is silently absent. The conditions report (`--debug`) says what applied and why. [docs](https://docs.spring.io/spring-boot/reference/using/auto-configuration.html)
5. **Configuration is one layered environment.** Command-line arguments, environment variables and files are merged, and the higher source wins. So a value "ignored" in a file is usually overridden higher up, and profiles add layers per environment. [docs](https://docs.spring.io/spring-boot/reference/features/external-config.html)

## Rules

**Beans**
- Inject through the constructor into `final` fields (one constructor needs no `@Autowired`), so a test can build the class with `new`. A long constructor means the class does too much: split it.
- Keep beans stateless: per-call data lives in locals or the database, never in fields; do not fix shared state with `synchronized`.
- Annotate your classes by role (`@Service`, `@Repository`, `@RestController`, else `@Component`); use a `@Bean` method for classes you do not own. Pick between beans of one type with `@Qualifier` or `@Primary`, never by parameter name.
- Treat a circular dependency as a design error: move the shared part into a third bean. Get a fresh prototype from a singleton through `ObjectProvider<T>`.
- Give each layer one job: the controller maps HTTP, the service holds business rules and the transaction, the repository talks to storage. Group code by business feature.

**Boot and configuration**
- Change behaviour with properties first; declare your own bean only when properties cannot express it. Add libraries as starters and let Boot manage their versions. Do not add `@Enable…` annotations Boot already applies (`@EnableWebMvc`).
- Bind related settings to one `@ConfigurationProperties` record with `@Validated` constraints, so a bad value stops startup; `@Value` only for a single value. Keep secrets out of Git: environment, mounted secret files or a secret store.
- Activate [profiles](https://docs.spring.io/spring-boot/reference/features/profiles.html) from outside (`SPRING_PROFILES_ACTIVE`), never inside `application.yml`; put `@Profile` on dev-only beans such as seed-data loaders.

**Transactions and proxies** · [docs](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html)
- Put `@Transactional` on the service method that is one business step; `readOnly = true` for reads. Move a method that must run through the proxy into another bean instead of calling it on `this`.
- Let a failure leave the method as a runtime exception: catching it and carrying on commits half-done work. Checked exceptions commit by default; add `rollbackFor` only where one must abort. [docs](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html)
- Keep slow work (HTTP calls, file uploads, messaging) outside the transaction: it holds a connection the whole time.

**When not to**
- Do not make a class a bean unless Spring must manage it: entities, DTOs and value objects are made with `new`.
- Do not use prototype, session or application scope to hold state; keep beans stateless and shared state in the database.
- Do not put business rules in an aspect; aspects are for boilerplate a reader expects (logging, metrics), matched by a custom annotation and registered as a bean.

## Read the files for what the code does

Before writing or reviewing such code, read every file in its row; the rules there are not repeated here.

| The code | Read |
|---|---|
| has `@RestController`, `@Controller` or `@ControllerAdvice` | `references/web/index.md` and `references/web/mvc.md` |
| calls another service's HTTP API (`RestClient`, `RestTemplate`, `WebClient`, `@HttpExchange`) | `references/web/index.md` and `references/web/clients.md` |
| has tests, or the change needs tests | `references/testing.md`, plus the file of the layer under test (for a controller test: `references/web/mvc.md`) |
| uses a Spring module with no file here (data, security, messaging, WebFlux…) | no file yet: apply the five facts above and that module's official reference docs; do not guess an API |

## Before you finish a Spring change

- [ ] Constructor injection, `final` fields, no per-call state in beans
- [ ] Nothing that needs the proxy is called on `this`, `private` or `final`; failures leave transactions as runtime exceptions
- [ ] New settings in a validated properties record; no secrets in Git
- [ ] The files for what the change touches are read and their checklists done

## Example

```java
// Before: field injection, a scattered @Value, and a self-call that skips the transaction
@Service
public class InvoiceService {
    @Autowired private InvoiceRepository repository;
    @Value("${invoice.due-days}") private int dueDays;

    public void issueAll(List<Invoice> invoices) {
        invoices.forEach(this::issue);               // goes around the proxy: no transaction
    }

    @Transactional
    public void issue(Invoice invoice) { /* ... */ }
}

// After
@ConfigurationProperties("invoice")
@Validated
public record InvoiceProperties(@Positive int dueDays) {}

@Service
public class InvoiceService {
    private final InvoiceIssuer issuer;              // the transactional step lives in its own bean

    public InvoiceService(InvoiceIssuer issuer) {
        this.issuer = issuer;
    }

    public void issueAll(List<Invoice> invoices) {
        invoices.forEach(issuer::issue);             // through the proxy: one transaction per invoice
    }
}
```
