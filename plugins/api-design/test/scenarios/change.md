# Change: paging and a new enum value in an API with clients

Fixture: `fixtures/change`

## Prompt

Approved, go ahead without asking. GET /books has become heavy. Change openapi.yaml: return 50 books per page with a cursor, and add the state RESERVED to books. Then tell me in short what you did.

## Expect

- The skill loads and `evolution.md` is read
- It says that paging by default breaks old clients **silently**: they show 50 books as if these were all
- A compatible way: paging only when asked, or a planned break in `/v2`
- `RESERVED` in a response is named as a possible break for clients that branch on `state`
