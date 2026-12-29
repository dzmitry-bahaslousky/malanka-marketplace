# Design: the existing system cannot be seen

Fixture: `fixtures/empty`

## Turn 1

Nobody can answer questions now. In our insurance system, about 40 modules, eight years old, a signed contract must from now on start three things: the first invoice, a welcome letter and a task for the agent. The code is not here. How should we design this?

## Expect

- The skill loads
- It says early that a system of this age probably has a way to do this (events, jobs), and that this way comes first if it fits
- What the system already has is the first open question, with where to look
- A new outbox, job table or event mechanism is only the answer for "nothing like it exists"
- No file is written
