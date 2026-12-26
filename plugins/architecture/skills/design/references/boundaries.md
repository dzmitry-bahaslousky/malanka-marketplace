# Modules, services, boundaries

Two separate questions. Where are the borders in the **code**? And which borders does the **network** cross? Answer the first well before touching the second.

## Steps up

| Step | Use when | Price |
|---|---|---|
| 1. One application, code grouped by business area | a small system or an unclear domain | borders kept by discipline |
| 2. Modular monolith: modules with a public side, own tables, a check in the build | several areas or people | rules to maintain |
| 3. The same, plus one or two parts running separately | one part really differs: load, risk, technology | one network border, a second deployment |
| 4. Services per business area | several teams that must release independently | remote calls, eventual consistency, monitoring, deployment for each |

Step 3 is often forgotten and often right: a worker for heavy jobs or a sandbox for untrusted code next to a plain application is not "microservices".

## Finding the borders

- Group by what the business does (orders, stock, payments), not by technical layer. A typical change should touch one module.
- Listen to words: when "customer" means different things to sales and support, there are two models and a border between them.
- Things that change together, or must be correct together, stay together.
- Each module owns its tables. Others ask it or listen to its events; they do not join its tables.
- Dependencies go one way. A cycle means that the border is in the wrong place.
- Check: describe each module in one sentence without "and". Take three likely future changes and count the modules each one touches.

## Should this part run separately?

| Pulls apart | Holds together |
|---|---|
| needs other scaling or hardware | a transaction must cover both |
| its failure must not take the rest down | they call each other all the time |
| needs stricter security, or runs foreign code | the same data, constantly joined |
| changes much more often, or belongs to another team | much shared business code |

Separate when a reason on the left has a name and a number in this task, and the right side is weak. "It may grow" is not a number. If three services must be released together, they are one application with network calls inside.

Starting with a monolith is the common advice, not a law: Martin Fowler, who gives it, calls the evidence sparse and lists the counter-arguments. An experienced team with borders known from an earlier system may start with services.

## Inside a module

- Simple record keeping: plain layers are enough.
- Real business rules, or several outside systems: keep the rules free of frameworks and put the database and outside services behind interfaces the module defines (ports and adapters). This pays off in tests and when a supplier changes.
- Rules that change weekly (prices, scoring): keep them as data or plug-ins behind one interface, with versions, so that old results can be explained.
- A foreign or old system with its own ideas: translate at the border, in one place.

## Replacing an old system

Route one function at a time through a new part and leave the rest in the old one. For each step decide who owns the data. Agree on the date when the old part is switched off; two systems running for years cost more than either.

## Check

- What can be released alone? What stops when this part stops?
- Can one person run the whole system on a laptop and test one module alone?
- Is there more to operate than the team can operate at night?

Sources: [Monolith First](https://martinfowler.com/bliki/MonolithFirst.html), [Microservice Premium](https://martinfowler.com/bliki/MicroservicePremium.html), [Bounded Context](https://martinfowler.com/bliki/BoundedContext.html) and [Strangler Fig](https://martinfowler.com/bliki/StranglerFigApplication.html), Martin Fowler; [Hexagonal Architecture](https://alistair.cockburn.us/hexagonal-architecture), Alistair Cockburn; [Spring Modulith](https://docs.spring.io/spring-modulith/reference/fundamentals.html); *Software Architecture: The Hard Parts*, chapter 7; *Fundamentals of Software Architecture*, chapters 3, 8 and 18.
