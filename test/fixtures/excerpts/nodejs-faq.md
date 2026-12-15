# Node.js — MNC & Product Company Frequently Asked Questions

> Sources: Glassdoor, AmbitionBox, GeeksforGeeks, GreatFrontend, LinkedIn interview experiences
> Companies: Amazon, Flipkart, Walmart, Atlassian, Razorpay, PayPal, PhonePe, Swiggy, Paytm, Microsoft

---

## Event Loop & Async (Most Asked Category)

### Q1: Is Node.js single-threaded? Explain.
> **A:** The JS execution and event loop are single-threaded. But Node.js uses:
> - **libuv thread pool** (default 4 threads) for blocking I/O (fs, crypto, dns.lookup, zlib)
> - **OS kernel** async APIs for networking (epoll on Linux, kqueue on macOS)
> So Node.js as a **platform** is multi-threaded. Only your **JS code** runs on one thread.
> **Where asked:** Literally every Node.js interview.

### Q1b: What's the difference between V8 and Node.js?
> **A:** V8 is the JavaScript *engine* — it parses, compiles/JIT-executes JS, and owns the heap/GC. It has no concept of a file, a socket, or an HTTP request. Node.js *embeds* V8 and builds an entire runtime around it: Node core APIs (`node:fs`, `node:http`, ...), native bindings, and **libuv** for async I/O and the event loop. Chrome also embeds V8, with a completely different surrounding runtime (DOM, Web APIs) bolted on instead. Full architecture: [`01-event-loop.md` §2–§4](./01-event-loop.md#2-v8--the-javascript-engine).
> **Where asked:** Senior rounds probing whether you actually understand the runtime vs. just knowing async/await syntax.

### Q2: Explain the event loop phases in order
> **A:** timers → pending callbacks → idle/prepare → **poll** → check → close callbacks
> Microtasks (nextTick, Promises) drain **after every operation**, not just between phases — and `process.nextTick()` is technically not one of these phases at all; it's a separate queue Node drains before letting the loop proceed. Full derivation: [`01-event-loop.md` §8–§9](./01-event-loop.md#8-the-event-loops-phases).
> **Version note:** on Node 20+ (libuv ≥1.45), timers run *after* poll each iteration rather than before — a change from older Node versions most existing write-ups (this one included, before 2026-09-08) don't mention.
> **Follow-up:** What is the difference between nextTick and setImmediate?
> - `nextTick`: runs after current operation, before event loop continues (can starve I/O)
> - `setImmediate`: runs in check phase (after poll), yields to event loop

### Q3: What is the output?
```javascript
setTimeout(() => console.log('A'), 0);
setImmediate(() => console.log('B'));
process.nextTick(() => console.log('C'));
Promise.resolve().then(() => console.log('D'));
```
> **A:** `C`, `D`, `A`, `B` (A/B order may vary in main module)
> **Where asked:** Flipkart, Razorpay, Amazon

### Q4: How does Node.js handle 10,000 concurrent connections without threads?
> **A:** Non-blocking I/O + event loop + OS kernel multiplexing (epoll/kqueue). Each connection doesn't need a dedicated thread. The event loop delegates I/O to the kernel, which notifies Node.js when data is ready. This is why Node.js excels at I/O-heavy workloads but struggles with CPU-bound tasks.

---

## Streams (Senior Level Filter)

### Q5: What are the 4 types of streams in Node.js?
> 1. **Readable** — `fs.createReadStream()`, `http request`
> 2. **Writable** — `fs.createWriteStream()`, `http response`
> 3. **Duplex** — `net.Socket`, TCP sockets (read + write)
> 4. **Transform** — `zlib.createGzip()`, modify data as it passes through

### Q6: What is backpressure? How does Node.js handle it?
> **A:** When a writable stream can't consume data as fast as the readable produces it. Node.js handles via:
> - `readable.pipe(writable)` — handles automatically
> - Manual: `writable.write()` returns `false` → pause reading → wait for `'drain'` event
> **Where asked:** Walmart, Amazon, Atlassian

### Q7: When would you use streams vs reading entire file into memory?
