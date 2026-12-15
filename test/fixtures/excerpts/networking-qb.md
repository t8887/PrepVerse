### Common Interview Follow-ups

**Q: Why return 201 with Location header instead of just 200?**
A: The client gets the resource's URL immediately. In distributed systems, the new resource might not be visible in all replicas yet (replication lag). The Location header lets the client fetch from the exact place where it was created.

**Q: What's the difference between 401 and 403?**
A: 401 means "prove who you are" (missing/invalid credentials). 403 means "I know who you are, but you don't have permission" (insufficient authorization/role). Frontend should redirect 401 to login page, but redirect 403 to "Access Denied" page.

**Q: Is HTTP/2 always faster than HTTP/1.1?**
A: HTTP/2 multiplexing is faster for many concurrent requests. But if you're making sequential requests with large response bodies, HTTP/1.1 Keep-Alive might be simpler and comparable. HTTP/3 (QUIC) is even better — built on UDP, faster handshake.

---

## 1.2 DNS (Domain Name System)

