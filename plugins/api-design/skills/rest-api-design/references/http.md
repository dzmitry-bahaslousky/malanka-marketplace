# Resources, methods, responses

## Resource and path

- The resource is what the main verb acts on. Create and search act on the collection, the rest on an item.
- Paths are nouns, plural or singular but one way throughout: `/loans/{loanId}`. No trailing slash.
- **Path or query?** Leave the value out. If the operation makes no sense, it belongs in the path. If it just returns more, it is a query filter.
- A required filter usually means an identifier is missing from the path.
- Nest only when the child has no meaning or unique id without its parent: `/readers/{readerId}/addresses/home`, but `/loans/{loanId}`.
- Do not add operations because a path makes them possible.

## Actions that are not create, read, update, delete

1. Look for the business noun first: "borrow a book" → `POST /loans`.
2. If there is none, use an action under the item: `POST /loans/{loanId}/renew`.

Give an important action its own operation. Closing an account through `PATCH {"status":"closed"}` hides the action, its rules and its permissions.

## Methods

| Method | Safe | Repeatable | Use |
|---|---|---|---|
| `GET` | yes | yes | read, search |
| `PUT` | no | yes | replace the whole resource |
| `PATCH` | no | not guaranteed | change part; JSON Merge Patch ([RFC 7396](https://www.rfc-editor.org/rfc/rfc7396)): `null` removes a field, arrays are replaced whole |
| `DELETE` | no | yes | remove |
| `POST` | no | no | create, actions |

`PUT` accepts what `GET` returned: ignore server-managed fields instead of rejecting them. [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110) defines the methods and statuses.

## Statuses

Go through each operation:

| It has | Add |
|---|---|
| any input | `400` |
| a path parameter | `404` |
| authentication | `401` for a missing or bad token |
| permissions | `403`, or `404` (see `security.md`) |
| a state that can forbid it | `409` (the book is already lent) |
| `If-Match` | `412`; `428` if the header is required and missing |
| a rate limit | `429` with `Retry-After` |
| anything | `500` with a general text and a reference number |

- An unknown id **in the body** is invalid input (`400`), not `404`.
- Never invent a status. Never return `200` with an error inside.
- `204` has no body. Prefer returning the updated resource.

## Errors

```http
HTTP/1.1 400 Bad Request
Content-Type: application/problem+json

{
  "type": "https://api.example.com/problems/invalid-request",
  "title": "The request is not valid",
  "status": 400,
  "detail": "2 fields need fixing",
  "errors": [
    { "code": "required", "in": "body", "pointer": "/bookId", "detail": "bookId is missing" },
    { "code": "not-allowed", "in": "body", "pointer": "/items/0/period", "detail": "Unknown period", "allowed": ["P14D", "P28D"] }
  ]
}
```

- Each error says what is wrong, where, and what would be right. `code` is for programs, `detail` for people.
- Return all of them in one answer: format and business rules together where possible.
- `pointer` is a JSON Pointer ([RFC 6901](https://www.rfc-editor.org/rfc/rfc6901)): `/items/0/period`, not `items[0].period`.
- `errors` is our extension; RFC 9457 allows extra members.

## Retries

A client that got no answer does not know whether the `POST` ran. For anything that must not happen twice, accept `Idempotency-Key`. The [IETF draft](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/) says:

| Repeat with the same key | Answer |
|---|---|
| the first request has finished | an answer consistent with the request being done, without running it again |
| the first is still running | `409` |
| the body is different | `422` |
| the key is required and missing | `400` |

It is a draft: check its status, and document how long keys are kept.

## Lost updates

Two people open the same record, and the second save erases the first. Return an `ETag` on read, take it back in `If-Match` on `PUT`, `PATCH` and `DELETE`, answer `412` when it is stale. Requiring `If-Match` later breaks existing clients, so decide at the start.

## Search with a body

When filters are sensitive or too long for a URL (around 2,000 characters is where proxies and browsers start to fail), use `POST /readers/search`. `QUERY` ([RFC 10008](https://www.rfc-editor.org/rfc/rfc10008), June 2026) is the standard method for this: safe, repeatable, cacheable. Use it only when the clients, gateway and OpenAPI tools in the chain support it.
