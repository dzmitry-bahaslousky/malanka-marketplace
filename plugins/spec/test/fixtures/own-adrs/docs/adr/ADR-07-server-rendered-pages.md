# ADR 07. Server-rendered pages

| **Author** | Hanna |
| --- | --- |
| **Status** | APPROVED |
| **Approve** | Hanna, Pavel |

# Context

Passengers use old phones on a slow network.

# Options

1. Pages rendered on the server. Pros: light. Cons: a full reload for every step.
2. A single-page app. Pros: smooth. Cons: 2 MB to load first.

# Decision

Option 1. A light first page matters more than smooth steps.

# Triggers for reassessment

More than one booking in ten is given up halfway.
