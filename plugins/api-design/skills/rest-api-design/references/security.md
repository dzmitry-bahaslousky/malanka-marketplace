# Security in the contract

The contract cannot secure the server, but it can make a leak likely or unlikely. For the wider list see the [OWASP API Security Top 10](https://owasp.org/API-Security/).

## Expose less

- Question every field and operation: which use case needs it? The safest field is the one that is not there.
- Do not decide alone what is sensitive. Ask the user, and name what you assumed.
- Make a needed field weaker: the last four digits, a city instead of an address, a range instead of an amount.
- Split an operation that mixes ordinary and privileged work. "Edit a loan" and "cancel a fine" are two.

## Nothing sensitive in a URL

URLs end up in logs, browser history and proxies even over HTTPS. That covers names, e-mails, document and card numbers, tokens, both in the path and in the query. Search by them with a body (`POST /readers/search`) and use an internal id in paths.

## Who sees what

Write it into the operation and response descriptions. A developer cannot guess it, and the default guess is "everything".

> `GET /loans`: a reader gets their own loans; a librarian gets the loans of their branch.

- State the check for every id a caller sends, in the path **and** in the body. A random id is not a check.
- Take the caller's identity from the token, never from a parameter.

## Scopes

- A scope covers what one kind of client needs. Separate reading from writing, and ordinary from privileged.
- One scope for a whole resource hands "delete" to a client that only lists.
- Scopes limit the application. The user's own rights are still checked by the server.

## Which refusal

| Situation | Status |
|---|---|
| no token, expired, broken | `401` |
| the token is fine, the right is missing, and the caller may know the object exists | `403` |
| the caller must not learn that it exists | `404`, identical to a real one |

## Errors

`500` carries a general text and a reference number: no exception text, SQL, host or library names. Describe the error schemas strictly, so extra detail has nowhere to go.
