### F1 · Explain your hands-on experience with Node.js backend development. What type of applications and APIs have you developed?

> "I have around 5 years of software development experience, with strong hands-on experience in Node.js for backend development.
>
> I've worked mainly on enterprise applications where I developed REST APIs, business logic, database integrations, authentication and authorization, and integrations with AWS services.
>
> For example, in the UTEC project, I worked extensively with Node.js along with AWS Lambda, API Gateway, MySQL, Redis, and OpenSearch. I developed APIs for application features and optimized data retrieval. We used Redis caching to reduce repeated database calls, and OpenSearch for search-heavy functionality, which significantly improved query performance.
>
> In the VKonnect Health project, I worked on migrating backend workloads from EC2-based services toward AWS Lambda using the Serverless Framework. I also worked on database schema improvements, indexes, reducing unnecessary DB connections, and API performance optimization.
>
> More recently, on the EY Risk AI platform, I worked with Node.js and React in an enterprise AI application, including backend changes required for AI-agent integrations.
>
> So my Node.js experience covers REST APIs, serverless architecture, authentication, database integration, caching, search, performance optimization, AWS integrations, and production application support."

**Keyword flow:** Node → REST → AWS → DB → Redis/OpenSearch → Production

> ⚠️ **Change "around 5 years" to "around 6 years"** before you rehearse this — see risk #1 at the top of the file.

**Follow-up traps to expect**
- "You said you *optimised* data retrieval — by how much, and how did you measure it?"
- "What exactly did you cache in Redis, and how did you invalidate it?"
- "Which parts of that were yours versus your team's?"

---

### F2 · If a Node.js API starts experiencing high response times as concurrent users increase, how would you investigate and improve it?

> "I would first avoid assuming that Node.js itself is the bottleneck. I would identify exactly where the latency is coming from.
>
> First, I would monitor metrics such as API response time, CPU utilization, memory usage, event-loop lag, database latency, connection-pool utilization, and external service response times.
>
> Then I would check the Node.js application for blocking operations. Since Node.js runs JavaScript on the main event-loop thread, CPU-intensive or synchronous operations can block other requests. I would look for synchronous filesystem operations, large loops, expensive JSON processing, encryption, image processing, or other CPU-heavy tasks.
>
