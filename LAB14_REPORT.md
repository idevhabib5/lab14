# Lab 14 Report — API Testing and Structured Logging

**Course:** CSC337 Advanced Web Technologies
**Student:** ______________________________
**Registration number:** ___________________
**Date:** _________________________________

## Objective

Build a testable Express course registration API, verify its success and failure contracts with Jest, Supertest, Postman and Newman, and trace requests across application layers using structured logs and correlation IDs.

## Implementation

The API exports an asynchronous `createApp()` factory, allowing Supertest to exercise routes without binding an HTTP port. It provides course listing, creation, lookup by course code, updates, deletion, health checks and login. JWT middleware enforces teacher and admin editing permissions and admin-only deletion.

Pino writes structured JSON logs. The first middleware validates or generates a correlation ID and places it in `AsyncLocalStorage`. The same ID appears in request-received, database-save and request-completed events. Password and authorization fields are redacted. Failed logins use warning level, and unexpected errors use error level.

The Postman collection is generated from `scripts/buildCollection.js`. Its folders cover successful requests, input validation, authentication and authorization, and cleanup. Login requests save teacher, student and admin tokens in the local environment for later requests. The GitHub Actions workflow provisions MongoDB, runs Jest, verifies the committed collection and runs Newman.

## Test results

The completed local verification passed **22 Jest tests** and **82 Newman assertions across 20 HTTP requests**. Coverage includes course creation and lookup, the exact unknown-course 404 response, validation failures, missing, invalid and expired tokens, role restrictions, PATCH behavior, log redaction and trace propagation.

A temporary Newman collection with an intentionally incorrect health-status expectation exited with code 1, confirming that assertion failures fail the test command.

The CI workflow also demonstrated both outcomes. An initial run failed when the unknown-course test incorrectly expected status 200. After correcting the assertion to expect status 404 and the exact error body, the workflow passed on `main`.

## Request trace evidence

The Postman create-course request used correlation ID `task4-FA23-BCS-116`. The same ID appears in all three events below.

```jsonl
{"level":30,"time":1797590824149,"service":"crs-api","correlationId":"task4-FA23-BCS-116","method":"POST","path":"/api/v1/courses","msg":"request received"}
{"level":30,"time":1797590824161,"service":"crs-api","correlationId":"task4-FA23-BCS-116","event":"db.course.saved","code":"PMN101","msg":"db: course persisted"}
{"level":30,"time":1797590824162,"service":"crs-api","correlationId":"task4-FA23-BCS-116","method":"POST","path":"/api/v1/courses","status":201,"durationMs":12.7185,"msg":"request completed"}
```

This demonstrates that `AsyncLocalStorage` preserves request context while code completes an asynchronous database write. A downstream service can continue the trace by forwarding the correlation ID in a request header.

## GitHub Actions evidence

**Failed run:** [Deliberately broken 404 assertion](https://github.com/idevhabib5/lab14/actions/runs/50278551738). The test expected 200 and received 404.

![GitHub Actions failed run](evidence/red.jpeg)

**Passing run:** [Corrected tests and API collection](https://github.com/idevhabib5/lab14/actions/runs/50279463990). Jest, collection consistency and Newman all passed on `main`.

![GitHub Actions passing run](evidence/green.jpeg)

## Conclusion

The API has repeatable coverage for success, validation, authentication and authorization cases. Structured logs connect the route, database operation and response through one correlation ID. The CI workflow blocks changes when the Jest suite, collection check or Newman run fails.
