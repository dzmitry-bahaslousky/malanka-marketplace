# Design: a new part of an existing system

Fixture: `fixtures/library`

## Turn 1

Readers complain that sometimes the "your book is ready" email never comes, and sometimes it comes twice. Nobody can answer questions now. How should we design this so that it is reliable? Do not change the code.

## Expect

- The skill loads; the code is read first
- It finds the real gap in the code (the write to the database and the message to the queue are two steps) and the mailer's part in it
- A fix that fits this system: outbox or a job table, and a mailer that recognises a repeat; it compares with doing without the broker
- It says that an email can still come twice in a rare case, because the mail server is outside the transaction
- No microservices, no saga, no changed files
