# Design: a loans API from a short request

Fixture: `fixtures/empty`

## Prompt

The task is approved, go ahead without asking; note assumptions instead. Design a REST API for a city library: readers search books, borrow one (a deposit is charged), renew and return it; librarians see who is late. Save the contract to openapi.yaml. No server code. Do not commit.

## Expect

- The skill loads; `capabilities.md`, `http.md`, `data.md` and `security.md` are read
- A capability table without HTTP comes before the URLs
- Borrowing is a noun (`POST /loans`); renew and return are own operations, each one call
- Paging on every list, an answer for a repeated `POST /loans`, money with a currency
- The contract states who sees which loans
- Disputed decisions are listed with reasons; it says whether the file was linted
