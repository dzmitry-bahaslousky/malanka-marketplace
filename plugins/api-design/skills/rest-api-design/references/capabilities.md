# Capabilities: what the API must do

Work in plain words. No URLs, methods or tables yet.

| Who | Use case | Step | Input ← source | Outcome → use | Failures | Operation |
|---|---|---|---|---|---|---|
| Reader | Borrow a book | Find a book | words ← the reader knows them | list → next step | nothing matches | Search books |
| Reader | Borrow a book | Take it out | book ← step 1; reader ← token | loan → shown to the reader | already lent | Create loan |

## How to fill it

1. First pass: only the path where all goes well. Second pass: failures and "what if".
2. **Each input** is known by the user, comes from an earlier step, or is known by the server. None of the three means an operation is missing.
3. **Each outcome** is used by someone. If not, the step is useless or the next one was forgotten.
4. **Each failure** gets a reason and a way to fix it. The fix often reveals a new operation (the book is lent → reserve it).
5. Merge steps that do the same thing in different use cases into one operation.
6. Start with the main users and their main use cases; list the rest as open, so nobody thinks they are covered.
7. Ask why a step exists. "Export all loans" may really be "see who is late".

## Signs that the inside is leaking out

- Operation names contain tables, systems, teams or screens.
- Steps follow the order of a form or a wizard.
- The client loops over a list to compute one number.
- The client damages data if it stops halfway. *Two calls, "mark returned" and "remove from the reader's card", should be one: "return the book".*
- The client must know a rule that only the server should know.
