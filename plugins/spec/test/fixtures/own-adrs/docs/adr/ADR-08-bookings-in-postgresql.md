# ADR 08. Bookings in PostgreSQL

| **Author** | Pavel |
| --- | --- |
| **Status** | IN REVIEW |
| **Approve** | PENDING |

# Context

Two people must never get the same seat.

# Options

1. PostgreSQL. Pros: transactions, the team knows it. Cons: one more service to back up.
2. Files. Pros: nothing to run. Cons: locks have to be written by hand.

# Decision

Option 1. Transactions solve the seat problem without code of our own.

# Triggers for reassessment

Backups take longer than the pause between the last and the first bus.
