# Lab 14 — API testing and structured logging

The course registration API uses Express, MongoDB, JWT roles and Pino. The project includes a standalone Next.js health route and its serverless test.

## Run locally

Use Node.js 22 or later. Run these commands from the project root.

```sh
npm ci
npm run verify
```

`npm run verify` runs Jest and then Newman. Each suite creates a separate database and drops it at the end. The first local run downloads MongoDB 7 if needed. Set `MONGO_URI` to use an existing MongoDB server for tests.

| Command | Purpose |
| --- | --- |
| `npm test` | Run Jest, Supertest and the Next.js health route test |
| `npm run test:api` | Seed a fresh database, start the API on a free port, run Newman and shut down |
| `npm start` | Start a local demo on port 3000 with temporary data and seeded users |
| `npm run newman:run` | Run the collection against the demo in a second terminal |
| `npm run collection` | Regenerate both Postman JSON files |

For the demo, leave `MONGO_URI` and `JWT_ACCESS_SECRET` unset. To keep data between restarts, set both variables, run `npm run seed` once against a local lab database and start the API. The seed adds demo accounts with the password in the Postman environment.

For interactive testing, import the [collection](postman/crs.collection.json) and [environment](postman/local.env.json) into Postman. Select **Lab 14 local demo** and run all four folders in order. The login scripts store fresh tokens for the teacher, student and admin so each request uses the right role. This allows a repeatable run even after earlier tokens expire.

## Test record

The local run passed 22 Jest tests and 82 Newman assertions across 20 requests. A temporary copy of the collection expected HTTP 418 from health, received 200 and exited with code 1.

| Operation | Expected result |
| --- | --- |
| Read an existing course | 200 with the stored course |
| Read an unknown course | 404 with exactly `{"error":{"status":404,"code":"NOT_FOUND"}}` |
| Teacher edits the title | 200 with the updated title persisted |
| Teacher attempts to change the code | 422 `READ_ONLY_FIELD` |
| Teacher edits an unknown course | 404 `NOT_FOUND` |
| Student attempts to edit | 403 `FORBIDDEN` |

Supertest calls `createApp()` directly, which keeps the tests independent of a separately running server. Checking the error code also catches changes that would break clients even when the HTTP status stays the same.

## Request trace

Start the demo with `npm start > server.log`, run `npm run newman:run` in a second terminal and search with `grep task4-FA23-BCS-116 server.log` or `Select-String task4-FA23-BCS-116 server.log` in PowerShell.

```jsonl
{"level":30,"time":1797590824149,"service":"crs-api","correlationId":"task4-FA23-BCS-116","method":"POST","path":"/api/v1/courses","msg":"request received"}
{"level":30,"time":1797590824161,"service":"crs-api","correlationId":"task4-FA23-BCS-116","event":"db.course.saved","code":"PMN101","msg":"db: course persisted"}
{"level":30,"time":1797590824162,"service":"crs-api","correlationId":"task4-FA23-BCS-116","method":"POST","path":"/api/v1/courses","status":201,"durationMs":12.7185,"msg":"request completed"}
```

`AsyncLocalStorage` preserves the request ID across the database write without passing the HTTP request into the service. Forwarding that ID in a header lets another service join the trace. The API accepts only 1–64 letters, digits, dots, underscores and hyphens to prevent oversized IDs and log injection.

The tests check that passwords and authorization values stay out of logs, failed logins produce warnings with the email, and unexpected errors keep the request ID. Alert on errors and fatal events, and monitor repeated login warnings for suspicious activity.

## GitHub Actions

The [workflow](.github/workflows/api-tests.yml) runs on pushes and pull requests with a MongoDB 7 service. It runs Jest, checks that the committed collection matches its generator and runs Newman.

| Run | Change | Evidence |
| --- | --- | --- |
| [Failed run](https://github.com/idevhabib5/lab14/actions/runs/50278551738) | Deliberately expected 200 for an unknown course. Jest received 404 and stopped the job. | [Screenshot](evidence/red.jpeg) |
| [Passing run](https://github.com/idevhabib5/lab14/actions/runs/50278722226) | Restored the 404 expectation and checked the exact body. Both suites passed. | [Screenshot](evidence/green.jpeg) |
