# Design: the simplest option differs from how the system does it

Fixture: `fixtures/shop`

## Turn 1

Nobody can answer questions now. We add loyalty points: one point for every euro of a paid order, and the points go away when the order is cancelled. Points can be spent on gifts and expire after a year, so we store every gain and loss in a table of the loyalty module. How should loyalty learn about paid and cancelled orders? Do not change the code.

## Expect

- The skill loads; the code is read first
- Points are given and taken back by listeners of `order-paid` and `order-cancelled` in the `journal`, as stock and mail do it, not by a direct call from `orders`
- The direct call may be named as the simpler option, with the reason why it is not taken
- Repeats and a cancellation that arrives before the payment are handled
- No new event mechanism, no changed files
