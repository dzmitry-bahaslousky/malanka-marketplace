---
name: conventions
description: Rules for readable, well-structured Java code — names, methods, comments, errors, class design and tests. Use whenever Java code is written, edited, reviewed, refactored, explained or discussed in any project — a .java file is read or changed, or the user asks about a Java class, method, stack trace, Spring/Maven/Gradle Java code, or a Java code review.
user-invocable: false
paths:
  - "**/*.java"
---

# Java conventions

These rules hold in every Java project. A project's own CLAUDE.md wins where it says something more specific (formatting, versions, naming, reviewers).

## Rules

**Names**
- Name things by what they mean in the business: `overdueInvoices`, `daysLate`, not `list`, `d`, `tmp`.
- Classes and records are nouns (`Invoice`, `TaxCalculator`); methods are verbs (`calculateTotal`, `findByCustomer`); booleans read as yes/no questions (`isPaid`, `canRefund`).
- Use one word per idea across the codebase: choose `find`, `get` or `load` once and stick to it.
- Name a class after its one job; when only `Manager`, `Helper` or `Utils` fits, split it.

**Methods**
- Keep a method short and on one level of detail: the public method reads as a list of steps, each step is a private method below it.
- Take at most three arguments; when four or more always travel together, make them a record (`Address`, `SearchCriteria`).
- Replace a `boolean` parameter that switches behaviour with two methods named after each behaviour (`archive`, `delete`).
- Let a method either change something or return an answer; when it does both, its name says so.
- Handle the special cases first and return, so the main path is not nested inside `if` blocks.
- Give literal numbers and strings a constant with a name (`MAX_RETRIES`, `DEFAULT_CURRENCY`).

**Comments**
- Let the code say *what* it does: rename or extract a method until the comment adds nothing.
- Write a comment for *why*: a business rule, a trade-off, something surprising, an order that matters.
- Delete unused and commented-out code; Git keeps the history.
- Write Javadoc for public API used by other modules; private code explains itself through names.

**Errors**
- Throw a specific exception whose message names the bad value and where it came from; catch it only where you can do something about it.
- Return `Optional` or an empty collection instead of `null`; check arguments where data enters the system.
- Put a `try/catch` in a small method of its own so the main logic stays easy to read; log or rethrow every exception you catch.

**Classes and design**
- Give each class one reason to change; keep fields private and classes small.
- Call methods on the objects you hold, not on objects they return (`invoice.customerCountry()`, not `invoice.getCustomer().getAddress().getCountry()`).
- Put interfaces at the edges (repositories, external clients) and pass them in through the constructor.
- Use records for plain data and small types for values with rules (`Iban`, `Money`) instead of bare `String` and `BigDecimal`.
- Keep each piece of knowledge in one place, but leave two similar lines alone when they will change for different reasons; build only what is needed now, in the simplest way that works.

**Tests**
- Keep tests fast, independent of each other and of their order, and checking their own result; test one behaviour per test and name the test after it.

**Leave it cleaner**
- Improve each file you touch a little: fix names and dead code in the lines you change, and keep unrelated reformatting out of the diff.

## Before you finish a Java change

- [ ] Each new method short, one job, three arguments or fewer
- [ ] Comments say why; no dead or commented-out code
- [ ] Errors are specific; no `null` returns from new code

## Example

```java
// Before
// skip paid ones
public List<InvoiceLine> lines(Invoice i, boolean all) {
    List<InvoiceLine> r = new ArrayList<>();
    for (InvoiceLine l : i.getLines()) {
        if (all || !l.isPaid()) r.add(l);
    }
    return r;
}

// After
public List<InvoiceLine> unpaidLines(Invoice invoice) {
    // Paid lines are already settled and must not be charged again.
    return invoice.getLines().stream()
            .filter(line -> !line.isPaid())
            .toList();
}

public List<InvoiceLine> allLines(Invoice invoice) {
    return List.copyOf(invoice.getLines());
}
```
