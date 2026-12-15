Node.js is a **runtime**, not "JavaScript outside the browser" — that phrase is popular but hides the actual architecture. The rest of this file walks down through libuv, the event loop, the thread pool, and the OS, then builds back up to "how does this serve 10,000 requests."

The same four layers, as a diagram — GitHub renders this natively, no extra tooling needed:

```mermaid
flowchart TD
    JS["Your JavaScript"] --> V8["V8 — executes JS, owns heap, runs GC"]
    V8 --> CoreAPI["Node core APIs — node:fs, node:http, node:crypto, timers, process"]
    CoreAPI --> Native["Native (C/C++) bindings"]
    Native --> Libuv["libuv"]
    Libuv --> EL["Event Loop"]
    Libuv --> TP["Thread Pool — 4 threads (default)"]
    Libuv --> OSIO["OS async I/O — epoll / kqueue / IOCP"]
```

This is the map for the rest of the file: §5 zooms into libuv, §8 into the Event Loop box, §10 into the Thread Pool box, §11 into OS async I/O.

