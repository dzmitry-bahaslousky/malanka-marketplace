# Reviewing a contract

## Order

1. **Purpose.** What is it for, and who calls it? Rebuild the main use cases from the operations. A use case that cannot be finished matters more than any naming issue.
2. **The contract's own style.** Note its conventions first and judge against them. A consistent `snake_case` API that answers `422` needs no rewrite.
3. **Security** (`security.md`).
4. **Data loss and double execution:** retries of `POST`, lost updates, halfway states.
5. **Behaviour:** methods, statuses, errors, paging (`http.md`, `data.md`).
6. **Flows and load** (`flows.md`).
7. **Room to change** (`evolution.md`).
8. **Clarity:** names, descriptions, examples.

## Look for

| Sign | Likely problem |
|---|---|
| A name, e-mail or document number in a path or query | leaks into logs |
| A list with no word about whose items it returns | one user sees everyone's data |
| One scope for reading and deleting | too much access |
| Exception text or a "trace" field in an error | inner details exposed |
| A list without a limit | slow or failing with real data |
| Bare array as a body | cannot grow without a break |
| `404` for an empty search | clients treat "nothing" as a failure |
| `POST` that charges or creates, nothing about repeats | done twice after a timeout |
| A state change through an ordinary field | hidden action, no own rules or rights |
| A field shaped differently in request and response | cannot send back what was read |
| A code the client must send, no way to get the list | missing operation |
| A number without a unit or currency | misread sooner or later |
| Every error is "Bad request" | the client cannot fix it |

## Report

For each finding: **where** (path, method, field) → **what happens to whom** → **the fix**, ready to paste when short.

| Level | Meaning |
|---|---|
| Must fix | leaks, loses or doubles data, or blocks a use case |
| Should fix | clients will get it wrong, or fixing later will break them |
| Optional | clearer or more convenient |

- Say if the API already has clients. Then mark which fixes would themselves break them and give the compatible way. If you do not know, say so.
- A default from this skill is not a defect in someone else's contract. Do not report a different but consistent choice.
- Merge repeats of one cause into one finding. No findings is a valid result.
- Close with what you could not see: server checks, real traffic, tools that were not run.
