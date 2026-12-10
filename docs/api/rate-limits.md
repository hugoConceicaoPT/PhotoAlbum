# Rate limits and trusted proxy (backend)

Source of the numbers: owner decision 6 (`docs/decisions.md`) and the approved values record `docs/reports/implementation/2026-11-16-decision-6-approved-rate-limit-values.md`.
Code: `backend/middleware/userRateLimit.ts`, `backend/middleware/security.ts`, wiring in `backend/app.ts`,
values in `backend/config/env.ts`.

## Limits (15-minute window, all overridable by environment variable)

| Class | Key | Default | Variable | Applies to |
|---|---|---|---|---|
| Album summaries | verified user id | 120 | `RATE_LIMIT_SUMMARIES` | `GET /albums/summaries` |
| Other reads | verified user id | 600 | `RATE_LIMIT_READ` | `GET /albums`, `GET /albums/user/:id`, `GET /collections*`, `GET /images/collection/:id`, `GET /me/consent` (one shared counter) |
| Writes | verified user id | 60 | `RATE_LIMIT_WRITE` | `POST/PUT/DELETE` on `/albums`, `/collections`, and `DELETE /images/:id` (one shared counter) |
| Consent write | verified user id | 20 | `RATE_LIMIT_CONSENT_WRITE` | `POST /me/consent` |
| Upload requests | verified user id | 30 | `RATE_LIMIT_UPLOAD` | `POST /images/upload/:collectionId` |
| Upload files | verified user id | 300 | `RATE_LIMIT_UPLOAD_FILES` | files received by the same route (counted after multer) |
| General backstop | client IP | 300 | `RATE_LIMIT_GENERAL` | every route (not raised to 1,500: see below) |
| Authentication failures | client IP | 20 | `RATE_LIMIT_AUTH_FAILURES` | only responses with 401 |

Every `RATE_LIMIT_*` value must be an integer of 1 or more (digits only). `0`, negative, fractional, partly numeric (`10abc`) or empty values are ignored and the default above is used. (With the installed express-rate-limit a limit of `0` would otherwise block every request, including the first; this was verified by a test before the fix.)

`GET /albums/summaries` is counted only against its own limiter, never the general read counter.
`GET /images/:id/content` does not exist yet; its limits (IP 6,000, user 3,000) wait for that route.

Note found during this work: before this change `writeLimiter` was applied only to `/me/consent`, so
album, collection and image-delete writes were not limited by the 60-per-user write class. They are now.

## Behaviour

- Per-user keys come only from `req.auth.userId` (set by `requireAuth`). Headers, query, body and `X-Forwarded-For` never take part.
- Fail closed: a per-user limiter reached without `req.auth` answers 500 and logs the problem; there is no shared "anonymous" bucket.
- Exceeded limit: HTTP 429, body `{ "error": "Too many requests, please try again later" }`, `Retry-After`, and draft-7 `RateLimit` and `RateLimit-Policy` headers. The upload file budget sets the same headers on its 429 and removes the temporary files.
- Limiters sit after authentication, so unauthenticated traffic never touches a per-user counter (it is covered by the IP limiters).

## Per-replica limitation (accepted by the owner for now)

Counters are in process memory. With N backend replicas each replica counts separately, so the effective
limit can be up to N times higher, and a restart resets the counters. These limits reduce abuse; they are not
a global quota and must not be described as global protection. The store is injectable (`store` option of
`createUserLimiter`; `FileBudget` for files) so a shared store can be added later without changing routes.
No Redis or other infrastructure was introduced.

## Trusted proxy (decision 8, Step B only)

- `TRUST_PROXY_HOPS` defaults to `0`; with `0` Express ignores `X-Forwarded-For` and `req.ip` is the socket peer.
- With `0` the server prints a startup warning that per-IP rate limiting may use the wrong client IP behind a load balancer or reverse proxy (`trustProxyWarning` in `config/env.ts`, called from `server.ts`).
- Strict parsing: digits only, `0` to `5` (`MAX_TRUST_PROXY_HOPS` in `config/env.ts`; real chains are short, a larger number is far more likely a typo). Anything else (`2abc`, `-1`, `1.5`, `true`, `6`, empty) falls back to `0`, never a guessed non-zero value, and the startup warning still appears.
- **Not implemented (waits for the owner's answers): Step C**, refusing to start in production when the trusted-proxy setting is missing or invalid. Production proxy configuration is **not** verified.
- Per-user limits do not depend on the client IP; the IP limiters (general, authentication failure) are meaningful only once the real topology is confirmed. That is also why the general limit stays at 300.

### Questions for the infrastructure owner (from `docs/api/oci-object-storage-plan.md`, section 10.5)

1. Which components sit between the internet and the backend pod, in order (CDN/WAF, OCI load balancer type flexible or network, ingress controller product and version)?
2. For each hop: does it append to, overwrite, or pass through `X-Forwarded-For`?
3. Does the OCI load balancer preserve the client source IP, and is `externalTrafficPolicy` set so the pod sees the ingress and not a node address?
4. Is the number of hops identical for every public path to the backend (for example a direct node port or a second ingress for an admin path)?
5. Will the topology change (adding a CDN, replacing the ingress)? If yes, prefer a CIDR list of the load balancer and ingress subnets, and provide the ranges.
6. Is the backend reachable by any path that bypasses the proxies (pod IP, internal service from other namespaces)? Those callers could send arbitrary `X-Forwarded-For`.
7. Which source address does the pod see for health checks and for in-cluster calls?
