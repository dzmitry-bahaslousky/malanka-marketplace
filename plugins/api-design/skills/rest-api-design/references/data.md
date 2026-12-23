# Data and OpenAPI

## Order of work

List the properties → group them → name, type, required → remove what no use case needs.

## Models

Design the **full** model of a resource first and derive the rest from it.

| Model | Used in | Differs from the full one |
|---|---|---|
| Summary | lists | only what a list needs, always with `id` |
| Create | `POST` body | no server-managed fields |
| Replace | `PUT` body | as create, plus what may change later |
| Patch | `PATCH` body | everything optional |

- A field has the same name and shape in requests and responses, so a client can edit what it read and send it back.
- A summary rich enough for the screen saves one call per row.
- The client cannot know a value (a genre code)? Add an operation that lists the values.
- The same word can be two things. The "book" in the catalogue and the copy on the shelf are different resources.
- Do not fill in facts for the client. If the moment of an event matters, ask for it; the time the request arrived is another fact.

## Values

| Data | Form |
|---|---|
| Date, time, duration | ISO 8601: `2026-03-01`, `2026-03-01T10:00:00Z`, `P14D` |
| Money, measures | an object with value and unit: `{"value": 150, "currency": "EUR"}`; one shape everywhere. Say if the value is in cents |
| Codes | a word (`overdue`), or a code with its label; never a bare `3` |
| Identifiers | strings, even when they look like numbers; a standard one (ISBN, IBAN) if it is not sensitive |
| On/off | an enum if a third state is thinkable: `status: active`, not `isActive: true` |

Give results, not ingredients: `dueDate` and `daysLate` instead of a rule for computing them.

## Names

- Whole words, three at most, the same word for the same thing everywhere.
- No type or parent in the name: inside a loan it is `status`, not `loanStatus`.
- The resource's own identifier is `id`; a reference to another one is `bookId`.

## Lists

```json
{ "data": [ ... ], "page": { "next": "b2Zmc2V0", "size": 20 } }
```

- Filters are optional and named after the returned fields. Sort has a default order, and the contract states it.
- Set a default and a maximum size from real use: a phone screen, a month of records.
- A cursor stays right while data changes, and is fast on deep pages. Page numbers fit when users jump to any page.
- Do not embed a list that can grow without limit; give it its own path.

## OpenAPI

- Meaning first, reuse later. A little repetition beats a tangle of `allOf`.
- Path parameters at path level; `401`, `404`, `500` as shared responses in `components`.
- Add limits, `enum`, `default`, `required`, `operationId` and one realistic example per body.
- In 3.1 and later a nullable field is `type: [string, "null"]`; `nullable: true` is 3.0 only.
- Keep implementation notes (tables, services) out of the version clients see.
