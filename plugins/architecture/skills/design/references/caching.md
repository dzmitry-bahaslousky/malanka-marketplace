# Caching

Question: how old may this answer be, and can the system live without the cache?

## Before a cache

A cache is a second copy with its own failures. First check the cheaper cures: an index, one query instead of many, a smaller answer, a stored summary ([data.md](data.md)). Add one when all three hold:

1. The slowness or cost is measured.
2. Many requests want **the same** answer. Unique answers give no hits.
3. Someone has said how old the answer may be, in seconds.

Never decide from a cached value about money, stock or permissions. Show "about 40 seats left" from the cache; sell the seat in the database.

## Steps up

| Step | Use when | Price |
|---|---|---|
| 1. HTTP headers, a CDN | pages, images, public answers | you cannot easily take a copy back |
| 2. Memory of the application | small, rarely changing data | each server has its own version; empty after a restart |
| 3. A shared cache server | many servers, a larger set, one version for all | another system to run and secure |

## Keeping it right

- **Default:** read from the cache; on a miss read the database and store the result with a lifetime. On a change write the database, then delete the entry. A short stale moment remains; the lifetime limits it.
- Always set a lifetime, also when you delete on change: one deletion will get lost.
- Deleting is safer than updating: two updates can arrive in the wrong order.
- The user who has just saved should see their own change: read that from the database.
- The key contains everything the answer depends on: language, tenant, user rights, format version. A missing part shows one person's data to another.

## Failures

- **Everyone misses at once** (a popular entry expires, or a restart): let one request load it while the others wait or get the old value; spread the lifetimes randomly.
- **The cache is down:** all the load falls on the database, which has long been too small for it. Limit those calls, and test with the cache switched off.
- **The source is down:** two lifetimes help. After the short one try to refresh; until the long one keep serving the old value.
- "Not found" and errors need a short lifetime too, or each repeat goes to the source.

## Check

- Share of hits and age of data are measured. Without hits, remove it.
- Turn it off at peak load: slower, or down? If down, it is a critical part and needs the same care as the database.

Sources: [Caching challenges and strategies](https://aws.amazon.com/builders-library/caching-challenges-and-strategies/), Amazon Builders' Library; [Cache-Aside](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside), Azure Architecture Center; [RFC 9111, HTTP caching](https://www.rfc-editor.org/rfc/rfc9111.html).
