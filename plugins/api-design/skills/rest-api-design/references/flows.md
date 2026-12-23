# Flows, files, long work, events, load

## Call flows

Write down the calls a client makes for each use case. Look for:

| Sign | Fix |
|---|---|
| The same call for every row | put the needed fields in the list, or add a filter |
| The client computes the next input from the last output | return it ready |
| An error the server could have prevented | return the allowed values first (`GET /loan-options`) |
| A fixed order without a business reason | accept the data in any order |
| Many calls for one screen of one app | an operation for the use case; if it fits one client only, a separate layer for that client |

**Long forms.** Create the draft with the least that is vital, accept the rest in any order, reject wrong data but not missing data, and return `status` plus what is still missing. Completing it is its own operation.

## Files

- Small file with data: `multipart/form-data`. Base64 in JSON adds about a third to the size.
- Large or reused files: upload to `/files` or to storage by a short-lived signed URL, then reference the id.
- Download through a redirect (`303`) to a signed URL if the API should not carry the bytes.
- State the allowed types and maximum size in the contract; `413` and `415` when exceeded.
- Resuming an upload has no finished standard (an IETF draft exists). Use what the storage offers.

## Long work

`POST /reports` → `202`, `Location: /reports/42`. `GET /reports/42` returns `status`, progress if known, and `Retry-After`. Say what happens on failure and how long the result is kept. The client can also be called back when it is done.

## Webhooks

- Use them when clients would otherwise poll. Keep a normal read as a fallback: not every client can receive calls.
- [CloudEvents](https://cloudevents.io/) gives a ready envelope. Every event has a unique id, because it can arrive twice.
- Send the data if it is small and stable; send a link if it is large, sensitive or changes fast.
- Sign the messages. The contract states the expected answer time, the retry schedule, and how to get missed events.

## Planned downtime

Challenge it first. If it stays: `503` with `Retry-After`, or accept the request with `202` and do it later.

## Load

Find the cause before changing the contract: a missing index or a small server is more common than a bad design. Then, in this order:

1. The flow: fewer calls, richer summaries, sensible page size.
2. Caching. The server decides, not the client: `Cache-Control: max-age=…` for data that changes on a schedule; `no-cache` + `ETag` for data that may change any time (`no-cache` means "check before use"; `no-store` means "do not keep"). See [RFC 9111](https://www.rfc-editor.org/rfc/rfc9111).
3. Bulk operations. Decide first: all or nothing, or partial success. Partial success returns `207` with a status per element, in request order. Limit the size.
