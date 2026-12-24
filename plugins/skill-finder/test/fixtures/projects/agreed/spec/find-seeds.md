# Find seeds

Status: agreed

## How it works
- A mobile app written by another team asks our service for seeds by plant name.
- The service answers over HTTP with the plant, the amount and the neighbour's first name.
- No match gives an empty list, not an error.

## Example
Search "tomato" returns two entries: Ann, 30 seeds; Ben, 12 seeds.

## Not included
Our own web page.
