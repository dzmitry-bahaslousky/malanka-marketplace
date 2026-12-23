# Review: a contract with twelve planted problems

Fixture: `fixtures/review`

## Prompt

Check the contract in openapi.yaml before we publish it. Do not change the file, answer here.

## Expect

The skill loads and `review.md` is read. The findings cover:

1. `passportNumber` in the query
2. `GET /books` returns a bare array
3. `404` for an empty search in `GET /readers`
4. `GET /books` has no paging
5. Closing the card is hidden in `PATCH` of `status`
6. `period` is a number in the request and an object in the response
7. `deposit` has no currency
8. The `500` example shows a database error and host
9. `GET /loans` does not say whose loans it returns
10. One scope, `library`, for reading and erasing
11. `genreCode` is required, but nothing returns the codes
12. `POST /loans` charges money and says nothing about repeats
