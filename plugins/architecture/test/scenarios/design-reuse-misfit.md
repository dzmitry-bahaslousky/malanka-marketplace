# Design: the existing solution does not fit

Fixture: `fixtures/shop`

## Turn 1

Nobody can answer questions now. While a customer looks at a product page, the number left in stock must change on the screen within 200 milliseconds after someone else buys. About 3000 people look at the same time. Our rule is to send everything that happens through our journal. How should we design this? Do not change the code.

## Expect

- The skill loads; the code is read first
- It does not follow the rule blindly: the journal is read once a second, one delivery at a time, so 200 ms does not fit, and it says so with these facts
- The difference is named with its reason; the rest of the system (one application, PostgreSQL) is kept
- The journal stays for what it does well; nothing suggests replacing it
- No changed files
