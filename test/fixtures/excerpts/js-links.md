- [ ] LFU Cache — now in `16-DSA-Practice/design/`
- [ ] Trie with insert, search, startsWith, autocomplete, delete — now in `16-DSA-Practice/design/`
- [ ] Design Twitter (basic + discuss scaling)
- [ ] URL Shortener (encode/decode)
- [ ] Rate Limiter (token bucket + sliding window)

## Prerequisites
[`01-closures-promises-polyfills.md`](./01-closures-promises-polyfills.md) (Map/Set semantics, closures over private state — used throughout Twitter/URL-Shortener/Rate-Limiter below).

## Related
[`16-DSA-Practice/design/`](../16-DSA-Practice/design/) (LRU/LFU/Trie, moved here during `/prep-restructure`). [`07-System-Design/in-depth/08-classic-design-problems.md`](../07-System-Design/in-depth/08-classic-design-problems.md) (the fully-worked, production-shaped versions of Twitter feed and URL shortener — this file's versions are the "write it in 20 minutes" coding-round shape, that file's are the "design it for scale" system-design shape; not duplicates, complementary depths). [`07-System-Design/in-depth/07-reliability-and-availability.md`](../07-System-Design/in-depth/07-reliability-and-availability.md) (a real token-bucket class, matching this file's rate limiter).

## Interview Questions (hardest first)
1. Design Twitter's `getNewsFeed`: this file's version is O(n log n) per call over ALL tweets — what breaks at 10M tweets, and how does fan-out-on-write fix it? (Named in a comment here, not implemented — be ready to actually sketch it.)
2. Why does the URL Shortener use Base62 encoding of an incrementing counter instead of a random hash? What information does an incrementing ID leak?
3. Token Bucket vs. Sliding Window rate limiting — implement both from memory, then explain which one allows controlled bursts and why that matters for API design.
4. Extend the Rate Limiter to work correctly across multiple server instances — what breaks about the in-memory `Map` version at scale, and what's the minimal fix?
5. Add a `delete(key)` method to the LFU cache design (currently `16-DSA-Practice/design/lfu-cache.js` only has get/put) — what does eviction bookkeeping need to update?

## Exercises
1. Actually implement the fan-out-on-write / merge-k-sorted-lists optimization referenced only in a comment in `getNewsFeed` (line ~342-346 before this restructure).
2. Wire the Rate Limiter's `SlidingWindowRateLimiter` into a real Express app as middleware (partially shown here) and load-test it locally.
3. Compare this file's `URLShortener._encode` against the (now-fixed) `crypto.randomBytes`-based generator in `07-System-Design/03-architecture-scenarios.md` — explain why that file's original version crashed and this one doesn't.
