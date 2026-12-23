# Changing an API that has clients

The two directions are mirrored: **accept more freely, return nothing unexpected.**

| Change | In a request | In a response |
|---|---|---|
| New optional field | safe | safe |
| New required field | breaks | safe |
| Required → optional | safe | breaks |
| Optional → required | breaks | safe |
| New enum value | safe | breaks clients that branch on it |
| Enum value removed | breaks | safe |
| Limits widened (length, range, items) | safe | may break (storage, layout) |
| Limits narrowed | breaks | safe |
| Field removed | safe only if it is ignored and had no effect | breaks; if it was optional, warn anyway |
| Renamed, moved, new type, format or unit | breaks | breaks |

"Safe" in a response assumes clients ignore unknown fields. Say so in the contract.

Also breaking: a changed path, method or status, a new mandatory step, a removed operation, a new required header, a narrower scope. A widened scope may break nobody and still open data to the wrong client.

## Silent breaks

No error appears, but the result is wrong. Look for these on purpose; a diff tool misses most of them.

- **Paging or a smaller default size on a list that returned everything.** Old clients show the first page as if it were all.
- The same name with a new unit or meaning (cents → euros).
- A new step without which the action is not finished.
- A changed default value or sort order.
- Anything clients can observe, even if undocumented: item order, id format, response time.

## A compatible way

- Add next to the old: a new field, a new operation, a new optional parameter. Keep the old one working and mark it `deprecated: true`.
- Give the new parameter a default that means the old behaviour. *Paging: without `size` or `cursor` return everything, as before; page only when asked. Change the default after every client has moved.*
- Narrow a limit the same way: keep accepting and honouring the old maximum, announce the new one, and enforce it after clients have moved. Quietly returning less than was asked for is a silent break too.
- If returning everything is itself the problem (memory, timeouts), say so. Then it is a planned break with a date, not a quiet one.

## When a break is worth it

1. Who are the clients, and can you reach them?
2. Do they use this part? Check scopes and gateway logs. Logs rarely show which response fields are read.
3. Can both versions run together, and for how long?
4. Does the benefit pay for everyone's migration?

Then: a new major version for the whole API, not for single resources. Announce, run both, switch off.

- `Deprecation` ([RFC 9745](https://www.rfc-editor.org/rfc/rfc9745)): since when it is discouraged, as `@` plus Unix seconds: `Deprecation: @1767225600`.
- `Sunset` ([RFC 8594](https://www.rfc-editor.org/rfc/rfc8594)): when it is expected to stop answering, as an HTTP date. Not earlier than the deprecation.

Compatible change → minor version. Breaking → major. A server fix that changes nothing visible → no API version change.

## Leave room from the start

- An object as every body; arrays of objects where an element may gain a field.
- An enum word instead of a boolean when a third state is thinkable.
- Standard formats (`P14D`) instead of own words (`TWO_WEEKS`).
- A list of values that often grows: an operation that returns it, not an enum.
- Paging in every list from the first version.

## Report

One row per change: what changed, request or response, breaks / safe / silent, who is hit, the compatible way. End with the version number and what you could not check (real client usage, for example).
