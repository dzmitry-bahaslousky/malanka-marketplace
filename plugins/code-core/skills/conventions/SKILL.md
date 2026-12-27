---
name: conventions
description: Rules for readable, well-structured code in any programming language — names, functions, comments, errors, design and tests. Use whenever source code is written, edited, reviewed or refactored in any project, or the user asks whether code is clean or well structured. Not for prose, configuration or data files.
user-invocable: false
paths:
  - "**/*.{java,kt,kts,scala,groovy,cs,fs,vb}"
  - "**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts,vue,svelte}"
  - "**/*.{py,rb,php,go,rs,swift,dart,lua,ex,exs,clj}"
  - "**/*.{c,h,cc,cpp,cxx,hpp,m,mm}"
  - "**/*.{sh,bash,ps1}"
---

# Code conventions

These rules hold in every language. The user's request and the project's own rules (`CLAUDE.md`, `AGENTS.md`, linter and formatter settings) win where they say something else.

## Fit the project first

- Find out the language version, frameworks, test tools and commands from the project's files (build files, lock files, CI, `README`), not from memory. Use only what that version has.
- Write each rule below the way this language does it: its naming style, its way to report errors, its small data types. Never carry a pattern over from another language.
- Follow the style of the code around the change, even where you would choose another one. Add no library or tool for something the project already does.

## Rules

**Names**
- Name things by what they mean in the business: overdue invoices, days late; not `list`, `d`, `tmp`.
- Types are nouns, functions are verbs, booleans read as yes/no questions (is paid, can refund).
- Use one word per idea across the codebase: see whether it says find, get or load, and stick to it.
- Name a class or module after its one job; when only "manager", "helper" or "utils" fits, split it.

**Functions**
- Keep a function short and on one level of detail: the public one reads as a list of steps, each step is a smaller function.
- Take few arguments, about three; when several always travel together, make them one small type.
- Replace a flag that switches behaviour with two functions named after each behaviour.
- Let a function either change something or return an answer; when it does both, its name says so.
- Handle the special cases first and return, so the main path is not nested.
- Give literal numbers and strings with a meaning a named constant.

**Comments**
- Let the code say *what* it does: rename or extract until the comment adds nothing.
- Write a comment for *why*: a business rule, a trade-off, something surprising, an order that matters.
- Delete unused and commented-out code; Git keeps the history.
- Write doc comments for a public API that others use; private code explains itself through names.

**Errors**
- Report a specific error whose message names the bad value and where it came from; never put a secret or personal data in it.
- Catch an error only where you can do something about it. Never swallow one: handle it, or pass it on with its cause.
- Check input where data enters the system. Make "nothing found" visible in the result, in the language's usual way, and return an empty collection rather than a null one.

**Design**
- Give each class or module one reason to change, and keep its inner state private.
- Talk to the objects you hold, not to what is inside them: ask an invoice for its customer's country instead of walking through customer and address.
- Pass in what reaches outside the program (storage, network, clock), so a test can replace it.
- Give a value with rules, such as money or an account number, its own small type.
- Keep each piece of knowledge in one place, but leave two similar lines alone when they will change for different reasons.
- Build only what is needed now, in the simplest way that works.

**Tests**
- Add or update tests when behaviour changes. A bug fix gets a test that fails on the old code and passes on the new one; see it do both.
- Take the expected result from the requirement, not from what the code returns now. When they disagree, report it; do not write the bug into a test.
- Write expected values out in the test. Do not compute them with the code under test or import its constants.
- Test what a caller can see, through the public entry point. A refactoring that keeps behaviour should not break a test.
- Use the real dependency when it is fast and predictable. Replace what is outside the program: other systems, network, clock, randomness. Check calls only where the call itself is the result, such as a sent email.
- Test one behaviour per test and name it after that behaviour. Cover the limits and the failure cases, not only the normal one.
- Keep tests fast and independent of each other and of their order. Wait for a condition, never for a fixed time.
- When a test turns red, find out whether the code or the requirement changed. Never delete, skip or loosen a test only to make it pass. Run the affected tests first, then the whole suite if it is quick.

**Size of the change**
- Change what the request needs, and tidy only the lines you change for it. Add a case to a working function without rewriting the function; mention a bigger clean-up instead of doing it.
- Leave public names and signatures as they are unless the request needs them changed; parameter names count where callers can pass arguments by name. Then find the callers first, and if some may be outside this code, keep the old form working or ask.

## Before you finish a change

- [ ] It looks like the code around it, and uses only what the project's version has
- [ ] Each new function has one job; comments say why; no dead code
- [ ] Errors are specific and none is swallowed
- [ ] The project's own tests and checks ran, or you say that they did not
