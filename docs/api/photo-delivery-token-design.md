# Design: private photo delivery, short-lived tokens and revocation

_Date: 2026-11-17 · Phase 1, Wave 3b · Author: Backend Engineer · Status: **PROPOSAL FOR REVIEW. NOT AN APPROVAL.** No code, configuration, test or package file was changed to produce this document. Nothing here is implemented._

**Revision 3 (2026-11-17):** applies Security's confirmation findings (section "Wave 3b Security confirmation of the amended design", now in `docs/reports/security/2026-11-17-wave-3b-token-design-review.md`). Changes: N1 one status for "no free slot" (503 with `Retry-After`, everywhere); N2 route-pattern-only middleware plus a test that other image routes are unaffected; N3 honest statement that replay option (b) alone does not protect the victim's 3,000 bucket (OQ-20 stays open); N4 confirmed-compromise key procedure; N5 verification allows the lifetime cap plus 5 s (605 s cached, 125 s originals); N7 all six claims required, escape-safe duplicate-key detection and a restricted `uid` charset; N8 the recheck returns the storage photo id (tied to OQ-19) with an explicit `::text` cast; N9 and OQ-21 replace the per-user cap of 8 with a per-user cap of 16, a bounded wait queue and separate pools for originals; N10 IPv6 clients keyed by /64; N11 original deadline 300 s; replay numbers per Security. All numbers introduced here are **ASSUMPTIONS to tune under load and owner decisions (OQ-20, OQ-21)**. N6 (stale summary in decisions.md) is outside this file and is not touched. Revision 2 text that this revision does not mention still stands; where they differ, Revision 3 governs. Security has not yet confirmed Revision 3.

**Revision 2 (2026-11-17):** amended to resolve Security's required changes R1 to R8 (section "Wave 3b Security review of the token design", now in `docs/reports/security/2026-11-17-wave-3b-token-design-review.md`), plus: the `original` variant is stated explicitly as the sanitized re-encode, ETag and 304 are dropped from v1, the logout and ban gap is documented, and Security's positions are listed beside each open question. Security confirmed Revision 2 resolves R1 to R8. Every unresolved item stays an OPEN QUESTION for the owner.

Decision 1 (docs/decisions.md) approved the direction (Option C: backend-authorized streaming, short-lived backend-signed tokens, thumbnails first) and requires the Backend and Security Engineers to agree the detailed token and revocation design before photo delivery is implemented. This document is the proposal they must agree on. It does not reopen Option C: no CDN, no public bucket, no PAR-per-image and no hybrid are considered.

Labels used throughout:

- **CONFIRMED**: read in the repository code or documents for this task.
- **ASSUMPTION**: a working value that nobody has verified.
- **RECOMMENDATION**: my proposal, with the trade-off stated.
- **OPEN QUESTION (OQ-n)**: needs an owner or Security answer (collected in section 17).

## 1. Facts from the current code and decisions

| # | Fact (CONFIRMED unless marked) | Source |
|---|---|---|
| F1 | `helmet()` is applied app-wide, then CORS, then `generalLimiter` (300 per 15 min per IP), all before any route. No `trust proxy` unless `TRUST_PROXY_HOPS` > 0 (default 0). | `app.ts` lines 37 to 42 |
| F2 | Every non-public route is behind `authFailureLimiter` (per IP, counts only 401) and `requireAuth`, which needs `Authorization: Bearer`. `req.auth = { userId }` is the only trusted identity. An `<img>` cannot send that header, so the content route cannot sit behind `requireAuth`. | `app.ts`, `middleware/auth.ts` |
| F3 | The summaries route today returns `coverImages[] = { id, url, expiresAt }`, signing each cover with the Cloudinary adapter (fixed 3600 s), `Cache-Control: private, no-store`, owner-scoped single SQL (no N+1), covers = newest N by `created_at DESC, id DESC`, `coverLimit` default 5 (max 10), page default 50, max 100. | `routes/albumSummaryRoute.ts`, `models/albumSummary.ts`, `lib/imageUrlSigner.ts` |
| F4 | Ownership chain in SQL: `Image.collection_id -> Collection.album_id -> Album.user_id`. `Image` has `id UUID` (random), `collection_id`, `image_url`, `public_id`, `created_at`; no variant, key or processing-status columns exist yet (they arrive with Wave 3). | `models/image.ts` (CREATE TABLE) |
| F5 | The storage layer exposes only `put/get/head/exists/delete`. `get(key)` returns `{ stream, size, contentType }`; there is no range parameter and no URL method. Keys are `photos/{32-hex}/{thumbnail\|preview\|original}.{jpg\|png\|webp\|gif}`, validated by an anchored regex. Missing objects raise `StorageNotFoundError`. The caller must destroy the stream if it stops reading. | `storage/types.ts`, `storage/keys.ts` |
| F6 | No access-log middleware exists in the backend (a search for morgan, pino and winston found none). Logging is `console.error`. The central error handler does `console.error(err)` for unmapped errors, i.e. the full error object. | repository search, `middleware/security.ts` |
| F7 | `helmet()` defaults to `Cross-Origin-Resource-Policy: same-origin`, which blocks a backend-served `<img>` embedded in a page on another origin. | `docs/api/oci-object-storage-plan.md` section 4.3 (checked there against `node_modules/helmet`; I did not re-check the installed version, so Security should re-verify) |
| F8 | Approved rate limits for the content endpoint: IP 6,000 before token, user 3,000 after token, per 15 minutes; the endpoint must stay excluded from the general IP limiter (Q1 answer, 2026-11-17). General backstop stays 300. The IP layers are not trustworthy behind a load balancer until Decision 8 Step C. | `docs/decisions.md`, plan section 9 |
| F9 | The database driver is a Neon HTTP driver (so each query is a network round trip). | `docs/reports/qa/2026-11-17-wave-1a-qa-verification.md` (Wave 1a QA notes); not re-read in `config/db.ts` |
| F10 | The storage layer and its production guards are not wired to startup yet (`loadStorageConfig` is not called at server start; Security M-1). | `docs/reports/implementation/2026-11-17-waves-2a-2b-results.md` (Wave 2a results) and `docs/reports/security/2026-11-17-waves-2a-2b-security-review.md` |
| F11 | Stack Auth user-id format is not confirmed in this repository (ASSUMPTION: a UUID string). | not verified |

Routes today are mounted at `/albums`, `/collections`, `/images` and `/me/consent` with no `/api` prefix. Decision 4's `/api/...` paths are explicitly illustrative.

## 2. Summary of recommendations

1. Compact HMAC-SHA256 token, `v1.<kid>.<base64url payload>.<base64url mac>`, no algorithm field, no JWT library.
2. Claims (inside the signed payload): `v, pid (image id), var, uid, scp ("photo:read"), exp`. The `kid` is only in the token prefix, not in the claims, and there is no `iat` (R1, R5). Parsing is strict (section 3).
3. Secrets from `IMAGE_TOKEN_SECRETS` (`kid:base64url-key,...`), at least 32 random bytes each, no default, refuse to start if missing or weak (in every environment), HKDF-derived per-purpose subkey, three-step rotation.
4. Lifetime: expiry snapped to a 300 s grid with a 300 s minimum remaining life, so a token lives 300 to 600 s, per-user grid offset to avoid synchronized expiry. Originals: fixed 120 s, not windowed. Verification accepts the lifetime cap plus 5 s (605 s cached, 125 s originals).
5. Transport: query parameter `?token=` as in Decision 4, plus an unconditional `Referrer-Policy: no-referrer` and no-referrer on the frontend `<img>`. Path segment is a close second; cookies are rejected.
6. Every request: strict parsing, signature, expiry and lifetime cap, scope (path id equals `pid`, `var` allowed), user limiter, a concurrency slot, then a database authorization recheck of the token's user against the photo, then the storage stream.
7. Revocation: recheck current ownership in the database on every serve (immediate server-side revocation). Exposure that remains: bytes already in a browser's private cache for at most the remaining token life (at most 600 s), a replayed URL while the owner still has access, and URLs minted before a logout or ban, which keep working for up to 600 s (section 8).
8. Cache: `private, max-age=<seconds to exp>, immutable` for thumbnails and previews, `private, no-store` for originals; no `Vary`, no shared caches, no ETag or 304 in v1.
9. Fixed content type from the key extension, `nosniff`, `Content-Disposition: inline` with no client-derived name, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: cross-origin` (override helmet), sandboxing CSP.
10. Tokens never in logs: route-template logging only, error wrapping in the route, test that spies on all output.
11. Stream with `pipeline`, never buffer, no Range support in v1.
12. Summaries return thumbnail delivery URLs in the existing `coverImages[] { id, url, expiresAt }` shape plus `variant`; preview and original tokens are minted on demand by a separate authenticated endpoint. Image JSON is always built from an allow-list.
13. Rate limits as approved (IP 6,000 before token, user 3,000 after), mounted before the general limiter, with the production IP layer gated on Step C. Replay of a leaked token against the victim's bucket needs an owner choice among (a), (b), (c) (section 12, OQ-20); recommendation (a) plus (b). Concurrency caps (global, per user, per IP) protect streaming.
14. Uniform errors: 401 for every token failure (including expiry), 404 for every authorization or object failure, 503 for storage outages, never 403 or 410.

## 3. Token format

**Options considered**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| Compact custom HMAC token (proposed) | No dependency (`node:crypto`), tiny attack surface, no algorithm negotiation, deterministic (same inputs, same token, which helps browser caching) | We own the format | **Recommended** |
| JWT/JWS via `jose` (already a dependency for Stack Auth verification) | Standard, libraries | Header with `alg` adds confusion risk (alg downgrade, `none`), larger tokens, we would have to pin and reject everything but one algorithm anyway | Rejected: no benefit when the only verifier is the signer |
| Opaque random token stored in PostgreSQL | Trivially revocable | 250 to 500 DB writes per page view, storage growth, expiry sweeps | Rejected |
| Asymmetric signatures (Ed25519) | Verifier cannot sign | Only useful if another service verifies; none does | Rejected (revisit if a second verifier ever exists) |

**Wire format (RECOMMENDATION):** `v1.<kid>.<payload>.<mac>`

- `payload` = base64url of compact JSON.
- `mac` = base64url of HMAC-SHA256 over the **exact received substring** `v1.<kid>.<payload>` (the first three parts, byte for byte as received, never a re-serialized or normalized copy), with the subkey from section 4.
- `kid` is readable so the verifier selects the key without trial decryption. It lives only in the prefix, not in the claims (R5). The verifier parses nothing from the payload until the MAC has been verified.

**Strict parsing (R5), in this order; any failure is the same 401**

1. Total length at most 512; exactly four dot-separated parts; the first part is exactly `v1`; `kid` matches `^[A-Za-z0-9_-]{1,16}$` and is configured.
2. Parts 3 and 4 are **strict base64url**: alphabet `A-Za-z0-9_-` only, no padding, no whitespace. Decode, **re-encode and require equality** with the received text (rejects non-canonical encodings that decode to the same bytes). The decoded MAC must be **exactly 32 bytes** (a 0, 31 or 33 byte MAC gives 401, never a thrown `timingSafeEqual` error and never a 500).
3. Recompute HMAC over the received `v1.<kid>.<payload>` substring and compare with `timingSafeEqual`.
4. **Only now** decode and parse the payload JSON. Reject: anything that is not a plain object; **unknown claim names**; **duplicate keys** (checked on the raw text, because `JSON.parse` silently keeps the last duplicate); the key `__proto__` (and `constructor`, `prototype`); wrong types. Parse into a null-prototype object and copy only allow-listed claims.
5. Claim rules (N7): **all six claims are required** (`v`, `pid`, `var`, `uid`, `scp`, `exp`); a missing claim is a 401. `v` must be the number 1 **and equal the version in the prefix**; `scp` must be exactly `photo:read`; `var` in the three variants; `pid` must be a canonical UUID in lowercase hyphenated form (the path id is normalized to the same form before comparison); `exp` an integer; `uid` must match the restricted charset `^[A-Za-z0-9_-]{1,64}$`.
   - **Why a restricted `uid` charset:** with that charset a `uid` can never need JSON escapes, so the signer's compact JSON never contains a backslash, and the maximum token length is bounded. Worst case: payload about 200 bytes (36-character `pid`, 64-character `uid`, the fixed names and values), base64url about 267 characters, plus the prefix (`v1.` and a `kid` of at most 16 characters plus a dot, about 20) plus a 43-character MAC, so about 335 characters, under the 512 limit. Minting **fails closed** (no token is issued) for a `uid` outside the charset. The Stack user-id format is unverified (F11, ASSUMPTION: a UUID, which fits); if real ids do not fit, that is a new OPEN QUESTION to resolve before implementation, not a reason to widen the charset silently.
   - **Duplicate keys:** because the signer never emits escapes, the verifier may also reject any payload text that contains a backslash or a non-printable or non-ASCII byte, and then detect duplicate object keys with a small tokenizer over the raw text. The tokenizer must nonetheless be JSON-escape aware (a key written as `"v"` equals `"v"` after parsing), and the simplest compliant behavior is to reject all escapes. Never rely on `JSON.parse`, which silently keeps the last duplicate.

**Claims**

| Claim | Meaning |
|---|---|
| `v` | Format version, always 1, and equal to the prefix version; anything else is rejected. |
| `pid` | The photo identifier used by the API (the `Image.id` UUID). Never a storage key, bucket or object name. The route accepts no storage key from a client (OQ-4 covers naming; OQ-19 covers whether the storage `photoId` equals `Image.id`). |
| `var` | `thumbnail`, `preview` or `original` (the storage variant names). |
| `uid` | The authenticated user for whom the token was minted (charset `[A-Za-z0-9_-]`, 1 to 64 characters). Used for the revocation check and the post-token user limiter. |
| `scp` | Constant `photo:read`. Read-only is the only scope; a token with any other scope is rejected. Present so a future token type (for example upload) can never be confused with this one. |
| `exp` | Seconds since epoch (integer). Enforced as in section 5: `exp > now` **and** `exp - now <= MAX_TOKEN_LIFE` at verification. |

There is no `iat` (R1): a mint-time `iat` would make tokens non-deterministic and break browser-cache stability, and an `exp - iat` check is meaningless because only the signer signs. There is no `jti`, no per-token server state and no filename. Size: about 230 to 280 characters per URL (ASSUMPTION; UUIDs and base64 dominate), so 500 covers add roughly 130 KB of JSON before gzip. A binary payload would roughly halve this, but it needs the `uid` format fixed first (F11), and the JSON form is debuggable. Revisit only if measured payload size matters.

**Why the variant is in the token and not in the URL:** the URL carries no variant parameter, so a thumbnail token cannot be turned into a preview or original request by editing the URL (downgrade and upgrade attacks collapse to "forge a MAC").

## 4. Signing algorithm and key management

**Algorithm:** HMAC-SHA256 with `crypto.createHmac`, comparison with `crypto.timingSafeEqual` on equal-length buffers (length is checked first, as `timingSafeEqual` throws otherwise).

**Subkey:** derive once at startup `subkey = HKDF-SHA256(secret, info = "photoalbum/photo-content-token/v1")` so the same configured secret can never be reused as an HMAC key for another purpose later (RECOMMENDATION; cheap, and it keeps the cross-protocol risk at zero).

**Configuration (RECOMMENDATION):** `IMAGE_TOKEN_SECRETS`, comma-separated `kid:base64url-key`. The name follows `docs/api/oci-object-storage-plan.md` section 3.3 (OQ-9 asks the owner to confirm the name).

- The first entry signs. All entries verify.
- `kid`: `^[A-Za-z0-9_-]{1,16}$`, unique.
- Key: base64url that decodes to at least 32 bytes and at most 128 bytes. Reject duplicates, keys shorter than 32 bytes, keys with fewer than 8 distinct byte values (catches repeated characters), and values that are obvious placeholders (the `.env.example` entry must be a string that fails validation, never a valid-looking key).
- Maximum 3 keys.
- Secret material only comes from the environment (a Kubernetes Secret or the owner's approved secret mechanism). Never from the repository, an image or a default.

**Missing or weak secrets: refuse to start.** `loadConfig` (or a dedicated `loadTokenConfig` called at startup) throws with a message that names the variable and the rule that failed but never echoes the value, the same pattern as `loadStorageConfig`. This applies in every environment, including development and production, whenever the delivery route exists. Development convenience comes from a documented one-line key generator in the README and from tests injecting a key through `createApp` dependencies, not from a default. Reason: a silent default would turn every developer machine, and any misconfigured pod, into a service that signs tokens with a public key. Counter-argument noted: a hard failure in development slightly raises setup friction. I judge that acceptable and consistent with Decision 4's "no placeholder values that could be mistaken for real ones".

**Rotation (RECOMMENDATION: three steps, because the plan's "prepend the new key" is unsafe during a rolling deploy).** With replicas on different versions, an old replica cannot verify tokens signed with a key it does not know, which would make some images fail mid-rollout.

1. Deploy with `old, new` (old still signs, new is verify-only). Every replica now knows both.
2. Deploy with `new, old` (new signs, old is verify-only).
3. After at least the maximum token life plus the maximum cache time (2 x 600 s is ample), deploy with `new` only.

**Each rotation step must be fully rolled out (every replica on the new configuration) before the next starts** (Security's condition).

**Key compromise (N4).** Two cases:

- **Confirmed compromise:** deploy the new key **alone** (`new`), accepting transient 401s while the rollout completes (replicas still on the old set reject new tokens and replicas on the new set reject old ones). Keeping the compromised key as verify-only would keep accepting forged tokens, which is worse. All outstanding tokens signed with the dropped key fail with 401; the cost is one refresh of the albums page for users.
- **Suspected exposure only (no evidence of use):** the two-step path, `new, old` then `new`, with each step fully rolled out before the next (Security's condition), so users see no 401s.

Never remove the only signing key without adding a new one in the same deploy; that would stop all photo delivery.

## 5. Lifetime

**Considerations (ASSUMPTIONS):** an albums page has 250 (default page, 50 albums x 5 covers) to 500 (worst, 100 x 5) thumbnails; a typical user dwells minutes; the frontend lazy-loads below the fold, so images may be requested minutes after the token was minted; the summaries limiter is 120 requests per 15 min per user, so token refreshes must stay cheap in summaries calls; browser caches only help if the URL is identical between visits.

**RECOMMENDATION (the exact numbers are OQ-3):**

- Grid `G = 300 s` and minimum remaining life `L = 300 s`: `exp = ceil((now + L - offset) / G) * G + offset`, where `offset = hash(uid) mod G`. Result: every token lives between 300 and 600 s.
- Within one grid cell the same `(pid, var, uid)` produces a byte-identical token (HMAC is deterministic), so repeated summaries calls return the same URLs, the browser cache hits, and `max-age` can be set to the remaining life.
- The per-user offset stops all users' tokens from expiring at the same instant (refresh storm), see section 14.
- Originals: fixed 120 s, not snapped (they are not cached; section 9). A fixed 120 s `exp` embeds the mint time, so original tokens are not deterministic; that is intended (never cached).
- **Verification rules (R1, N5):** accept only if `exp > now - 5 s` and `exp - now <= MAX_TOKEN_LIFE + 5 s`, where MAX_TOKEN_LIFE = grid + minimum life = 600 s for cached variants and 120 s for originals; so the effective cap is **605 s** for thumbnails and previews and **125 s** for originals. The 5 s is clock skew between replicas (ASSUMPTION: NTP-synced clocks): a token minted by a replica whose clock is slightly ahead must not be rejected as too long-lived. Skew tolerance is applied only in these two comparisons, at the very start of the request; it is never added to `exp`, never extends `Cache-Control: max-age` (computed from the true `exp`, clamped at 0), and never grants more than 5 s beyond the signed expiry.
- Expiry is checked once, when the request starts. A response that is streaming when `exp` passes is not cut; this is what makes a short original life adequate for a 10 MB original on a slow link (the absolute deadline in section 11 is the bound).

**Trade-offs:** 60 s (the plan's lower bound) is too short for lazy-loaded pages and multiplies heavy summaries calls. One hour (the old Cloudinary default; Decision 11 says not to default to it) widens the replay window ten-fold for a benefit that the grid already provides. Because revocation is a database recheck (section 8), the TTL no longer has to bound revocation delay; it only bounds the replay window of a leaked URL and the client-side cache exposure, which argues for the short end.

## 6. Where the token travels

Decision 4 illustrates `GET /images-or-photos/:id/content?token=...`. Alternatives and their leakage profile:

| Channel | Referrer | Server and proxy logs | Browser history and sync | Cache | Verdict |
|---|---|---|---|---|---|
| Query parameter `?token=` | Appears in a Referer only if the image URL itself is a document the user navigates away from; mitigated by `Referrer-Policy` | Most access logs record the full request line, so the query is logged by default | Stored if the user opens the image in a tab | Part of the cache key (good: expiry changes the key) | **Recommended** (it is Decision 4's illustration; easiest to strip centrally by name; easy to assert in tests) |
| Path segment `/content/<token>` | Same | Logged by every log, and also by route-pattern logs, metrics labels and 404 logs if someone logs `req.path` | Same | Same | Equivalent exposure; slightly worse because token ends up in `req.path`-based telemetry. Acceptable alternative if Security prefers it (OQ-5) |
| Short-lived cookie | Not sent in Referer | Not in the URL | Not in history | Per-origin, not per-photo | **Rejected**: not scoped to one photo (contradicts Decision 1), needs `SameSite=None; Secure` for a cross-origin frontend (CLAUDE.md forbids assuming same origin), third-party-cookie blocking breaks it, and it adds CSRF-style concerns |
| `Authorization` header via `fetch` and `blob:` URLs | None | None | None | Manual | Not for the 250 to 500 thumbnails (no native lazy loading or HTTP caching, memory cost, needs CORS). **Possible later for originals or downloads** (OQ-17); the route could then accept the Stack bearer as an alternative, which it does not in v1 |

**Leak-containment measures (all channels):**

- Response `Referrer-Policy: no-referrer`; the frontend renders the thumbnails with `referrerPolicy="no-referrer"` (already the plan's frontend guidance).
- The JSON that carries the URLs stays `private, no-store` (CONFIRMED for summaries).
- The frontend must not log, persist or report image URLs (error trackers included).
- Ingress or load-balancer access logs probably record the query string. That is infrastructure owned by the project owner and outside agent scope; it is why the token must be short-lived and rechecked against the database (OQ-13: ask the owner whether the ingress can drop or mask the query string for this path).
- A bearer URL can be copied. Section 14 states this honestly: it is not preventable with `<img>`.

## 7. Validation on every request (strict order, cheapest first)

**Route hygiene (R8):**

- Only `GET` and `HEAD` are routed; any other method falls through to the existing 404 (or 405) without touching the token.
- The path parameter is **UUID-constrained** in the route pattern (for example `/:imageId([0-9a-fA-F-]{36})/content`, then validated and lower-cased), so `/images/collection/content` and other existing paths still fall through to their own routers.
- **Scope of the entry middleware (N2).** A first middleware sets `Cache-Control: no-store` **before** any limiter, so a 429 from the IP or user limiter inherits it (the success path overrides it, section 9); the same middleware sets the security headers (`X-Content-Type-Options`, `Referrer-Policy`, `Cross-Origin-Resource-Policy: cross-origin`, the sandbox CSP) so they are present on **every** status, errors included; and the IP limiter is part of the same chain. This chain, **including the IP limiter, is attached to the content route pattern only** (for example `app.get("/images/:imageId([0-9a-fA-F-]{36})/content", ...chain, handler)`, plus the same for HEAD), **never** with `router.use(...)` or `app.use("/images", ...)` on the whole `/images` mount. Otherwise it would (1) replace helmet's `same-origin` CORP on every other image route with `cross-origin`, and (2) count unrelated image traffic (`/images/collection/:id`, uploads, deletes) in the 6,000 bucket. Because Express matches the pattern before it falls through to the authenticated `/images` router, the content chain does not run for other paths.
- Mounted **before** `generalLimiter` and before `protect` (section 12). The route does not use `authFailureLimiter` (a page of expired tokens would produce hundreds of 401s and lock the user's own IP out of the API).

Steps, cheapest first:

1. **IP limiter** (6,000 per 15 min per IP, in memory). See section 12.
2. **Token presence.** Exactly one `token` query parameter (arrays, repeats and objects rejected; other query parameters ignored). No `Authorization` header is read. Failure: 401.
3. **Strict parsing, key lookup and MAC** exactly as in section 3 (length, four parts, `v1`, `kid` configured, strict base64url with re-encode equality, 32-byte MAC, constant-time compare over the received substring). Failure: 401. Nothing from the payload is used before the MAC passes.
4. **Payload** parsed and validated as in section 3 (allow-listed claims, no unknown or duplicate keys, no `__proto__`). Failure: 401.
5. **Expiry and lifetime cap (R1).** `exp > now - 5 s` **and** `exp - now <= MAX_TOKEN_LIFE + 5 s` (605 s cached, 125 s originals; section 5; ASSUMPTION that clocks are NTP-synced). Failure: 401, identical body to every other token failure.
6. **Resource scope.** The normalized path id must equal `pid`. Failure: 404 (the token is genuine but does not grant this photo; treated exactly like a missing photo).
7. **User limiter** (3,000 per 15 min), keyed as decided in section 12 (R3), using the verified `uid`, before any database work, so forged tokens never reach the database and never consume a victim's budget.
8. **Concurrency slots (R2, N9),** acquired **before** `storage.get` and before the database call (after a bounded wait, section 11), released in a `finally`. No slot after the wait: **503 with `Retry-After`** (the same status everywhere in this document, N1).
9. **Authorization recheck in PostgreSQL** (section 8). No row: 404.
10. **Key binding checks (R7).** The key from the row must parse with `parseObjectKey`, its parsed variant must equal the token's `var`, and its photo id must equal the row's storage photo id; otherwise 404 (and a fixed-code log of a data integrity problem).
11. **Storage.** `storage.get(key)` (only for GET). `StorageNotFoundError`: 404. Other storage errors: 503. After the `await`, check whether the client has already gone (`req.aborted`, `res.destroyed` or `res.writableEnded`); if so destroy the stream and return.
12. **Response** headers, then `pipeline(stream, res)` (section 11).

Never trusted from the URL: variant, extension, content type, filename, user id, storage key.

**The `original` variant is the sanitized re-encode produced by the `sharp` pipeline (Decision 3: EXIF, GPS and other metadata removed, polyglot payloads removed by full decode and re-encode). The raw upload is never stored under a servable key and is never reachable through this route or the mint endpoint.** The three servable variants are exactly `thumbnail`, `preview` and `original` in the key layout of `storage/keys.ts`.

## 8. Revocation (explicit, as Decision 1 requires)

**RECOMMENDATION: recheck authorization in the database on every serve.** One statement, parameters bound, owner-scoped, returning only what is needed. **No column name is ever interpolated (R7).** Two safe forms, the implementer picks one:

(a) three fixed, separately written statements (one per variant), selected by an exhaustive `switch` on the verified `var`; or
(b) one statement with a `CASE` over a bound parameter:

```sql
SELECT i.id,
       i.storage_photo_id,
       CASE $var::text WHEN 'thumbnail' THEN i.thumbnail_key
                       WHEN 'preview'   THEN i.preview_key
                       WHEN 'original'  THEN i.original_key END AS object_key
FROM Image i
JOIN Collection c ON c.id = i.collection_id
JOIN Album a      ON a.id = c.album_id
WHERE i.id = $pid AND a.user_id = $uid
  AND i.processing_status = 'ready';
```

The column names above (`storage_photo_id`, `thumbnail_key`, `preview_key`, `original_key`, `processing_status`) are a PROPOSAL for the Wave 3 schema, not existing columns (F4). The bound CASE parameter has an explicit `::text` cast (N8) so the driver does not have to infer its type. The statement **returns the storage photo id** (N8) because step 10 compares it with the key; whether that id is separate from `Image.id` is OQ-19 (Security advises keeping them separate and taking keys only from the DB row). After the row is read, the caller asserts that `parseObjectKey(object_key).variant === token.var` and that `parseObjectKey(object_key).photoId === row.storage_photo_id`; any mismatch (a corrupted row, a column swap) is a 404 plus a fixed-code log, never a serve. The content type is derived only from the key's extension through the fixed table, never from a stored column.

This is the same ownership chain as the existing owner-scoped SQL (F4).

- **What it revokes immediately (server side):** image deleted, collection or album deleted, image moved to another owner (not a feature today), account deleted (cascades), and any future ownership change. Next request returns 404.
- **Indexes:** no new index is needed for this query. It is three primary-key lookups (`Image.id`, `Collection.id`, `Album.id`) and an equality filter on a column of the already-fetched `Album` row. The existing `album_user_id_idx` is used by the summaries query, not this one. Wave 3 should add its status and key columns to `Image` without an extra index for this path. A denormalized `owner_id` on `Image` would make it a single-row lookup but adds a consistency risk on moves; not recommended now.
- **Cost (ASSUMPTION, unmeasured):** sub-millisecond on the server per lookup, plus a Neon HTTP round trip (F9). One album page costs 250 to 500 such queries; the per-user cap (3,000 per 15 min) bounds it to at most 3,000 per user per window. If the measured round trip makes this too slow, the fallback is a bounded per-replica positive cache of `(uid, pid) -> keys` for at most 10 s. That would turn "immediate revocation" into "at most 10 s", which must be re-approved; do not add it unmeasured.
- **Account state:** there is no suspended or banned flag in the code I read (ASSUMPTION). If one is introduced it must be added to this query (OQ-14 also covers any future shared-album access, which would change "owner" to "has access").
- **Residual exposure (state this in the contract):**
  1. A browser that already received the bytes keeps them in its private cache until `max-age`, at most the remaining token life (at most 600 s for thumbnails and previews; originals are `no-store`). Server-side revocation cannot reach that copy.
  2. Whoever holds a leaked, unexpired URL keeps access while the original owner still has access.
  3. A token minted just before a revocation is useless after it (the database says no).
  4. **Documented gap: logout and ban.** Logging out (or banning a user) does not invalidate photo tokens already minted: the database check only covers ownership, and there is no session or ban state in it (ASSUMPTION; none exists in the code I read). URLs minted before the logout or ban keep working for up to 600 s (120 s for originals). Closing the gap needs a per-user revocation epoch or ban flag read in the recheck query (optional, Security's suggestion); it is not in v1 unless the owner asks (OQ-14).

Alternative considered and rejected: no recheck, accept the full token life as the exposure window. Cheaper (no database work on 500 images), but deletion would not take effect for up to 600 s and a deleted photo could still be served from storage; Decision 1 prefers immediate revocation.

## 9. Cache policy and response headers

| Header | Value | Reason |
|---|---|---|
| `Cache-Control` (thumbnail, preview) | `private, max-age=<max(0, exp - now)>, immutable` | Cached in the user's browser only; never fresher than the token, so the cache cannot outlive the URL; `immutable` stops reload revalidation (the object under a given URL never changes). |
| `Cache-Control` (original) | `private, no-store` | Large, rarely reused, most sensitive (OQ-2, OQ-8 ask the owner about originals and shared-computer disk caches). |
| `Cache-Control` (all errors, 401 to 503) | `no-store` | A stale 404 or 401 must not be cached against a URL. |
| `Vary` | none | The response depends only on the URL. If CORS headers are ever emitted for a `crossorigin` image, the existing `cors` middleware already adds `Vary: Origin`; do not add more. |
| `ETag` / 304 | **Not sent and not honoured in v1** (`If-None-Match` is ignored) | A size-based ETag is not a content identity, the URL already changes per grid cell, and a 304 path adds an existence-oracle risk for no real gain. Revisit with a real content hash if measurements justify it. |
| `Content-Type` | **fixed by the key extension** through the fixed table (`jpg` to `image/jpeg`, `png`, `webp`, `gif`), never the stored metadata, never a client value | Security note in decisions.md: the storage layer trusts the caller's detected type. |
| `Content-Length` | the `size` returned by `storage.get` | Enables progress and early detection of short streams. |
| `X-Content-Type-Options` | `nosniff` | Set explicitly even though helmet sets it, and assert it in a test. |
| `Content-Disposition` | `inline` with no filename for all variants in v1 | Decision 7 forbids client filenames in headers. If originals become downloadable (OQ-2): `attachment; filename="photo.<ext>"` with a fixed name. |
| `Referrer-Policy` | `no-referrer` | Defence in depth if the image is ever opened as a document. |
| `Cross-Origin-Resource-Policy` | `cross-origin` (overrides helmet's `same-origin`) | Required because the frontend and backend are separate origins (CLAUDE.md). If they turn out to share a site, tighten to `same-site` (OQ-12). |
| `Content-Security-Policy` | `default-src 'none'; sandbox` | Neutralizes any active content if a response were ever rendered as a document. Allowed formats contain no SVG. |
| `Accept-Ranges` | `none` | Range is not supported in v1 (section 11). |
| `X-Robots-Tag` | `noindex` | Harmless, in case a URL is crawled. |

**No shared caches.** There is no CDN (Decision 1), `public` and `s-maxage` are never emitted, and the owner should confirm the ingress performs no response caching (infrastructure, OQ-13). The albums JSON that carries tokens stays `private, no-store` (CONFIRMED today).

## 10. Log redaction

- **There is no access logger today (F6).** If one is added, it must record the route template or `req.baseUrl + req.route.path` and the status, never `req.originalUrl`, `req.url`, `req.query` or the `Referer`.
- The content route catches its own errors and logs fixed codes only (for example `photo_content_storage_unavailable`), the same pattern as `albumSummaryRoute.ts`. Image and user ids may be logged; the token, the URL and storage keys must not.
- The central `errorHandler` does `console.error(err)` (F6). Errors raised inside this route must not be passed on with request data attached; wrap them before they reach it.
- **StorageError sanitization (R4).** Making `StorageError.cause` non-enumerable (the earlier L-3 fix) is **not enough**: a non-enumerable `cause` is still printed by `console.error` and `util.inspect` (Security verified this on Node 22.19.0). Required change to the storage layer before the route ships: `StorageError` and `StorageConfigError` must **not keep the raw provider error at all**. Keep only a sanitized set (a fixed error code, optionally the numeric HTTP status and the provider request id, and nothing else: no bucket, namespace, key, URL, message text or stack from the SDK) or drop the cause entirely. The content route never logs a `StorageError` object or its `cause`; it logs a fixed code string and the image id only (for example `photo_content_storage_unavailable image=<uuid>`). Test with a sentinel: make the fake provider throw an error whose message, properties and `cause` contain a unique sentinel string and assert it never appears in any captured console or stream output, for the error path and for `util.inspect(err)` of whatever the route can reach. This test must fail on the current code and pass after the fix.
- The summaries and mint endpoints must not log the URLs they return (already their rule).
- Ingress and load-balancer logs are outside the application (OQ-13).
- **Test:** capture `console.*` and stdout/stderr for the full content-route test matrix (valid, expired, forged, wrong scope, deleted, storage failure) and assert that no token, no URL and no key substring appears.

## 11. Streaming, thumbnails first, and Range

- Use `stream.pipeline(storageStream, res, cb)`. Backpressure is automatic and nothing is buffered, so memory stays bounded for 10 MB originals.
- Send headers only after the database check passes and `storage.get` has returned. If `get` fails before the first byte, answer with a JSON error (404 or 503). If the stream fails after headers are sent, destroy the response socket; do not append an error body.
- Destroy the storage stream when the client disconnects (`res.on("close")`), as F5 requires.

**Slow-read and resource protection (R2, N9).** A single authenticated user must not be able to occupy the whole in-flight budget, and legitimate use must not break. The earlier per-user cap of 8 with an instant 503 is **withdrawn** (N9): over HTTP/1.1 a browser opens about 6 connections per host, over HTTP/2 about 100 concurrent streams may be requested; each slot is held across the database round trip and the storage read (roughly 100 to 300 ms, ASSUMPTION), and `<img>` does not retry, so a page of 250 to 500 thumbnails or several tabs would show broken images. Pools are in memory and per replica; **all numbers are ASSUMPTIONS to tune under load and owner decisions (OQ-21)**:

| Pool | Proposed value | Key |
|---|---|---|
| Thumbnails and previews, per user | 16 concurrent, plus a **bounded wait queue** (up to 64 waiting requests per user, each waiting at most 2 to 3 s) | verified `uid` |
| Thumbnails and previews, global | 128 | replica |
| Originals, per user (separate pool) | 2 | verified `uid` |
| Originals, global (separate pool) | about 16 | replica |
| Per IP (thumbnails and previews) | 48, **only once Step C verifies the client IP** (IPv6 keyed by /64, N10) | client IP |

- **Slot discipline.** A slot (every applicable pool) is acquired **before** `storage.get` and before the database call, so a burst cannot stack up pending storage calls. When the per-user pool is full the request waits in the bounded queue; if the queue is full or the wait expires, the answer is **503 with `Retry-After`** (never an instant 503 while the queue has room). The slot is released exactly once in a `finally` (and from the `close` and `error` events of the response), on every path: success, error, abort, timeout; a waiting request that is aborted leaves the queue immediately. A leak test counts slots and queue entries after every scenario. Originals never borrow from the thumbnail pool and vice versa, so a few slow original downloads cannot starve album pages.
- **No slot (N1):** the one status for every "no free slot" case (global, per user, per IP, queue full, wait expired) is **503 with `Retry-After`**, `no-store`, fixed body; it is not a token failure and does not touch `authFailureLimiter`. Rate limit overruns remain 429, a different mechanism.
- **Deadlines.** An **absolute deadline** for the whole response (60 s for thumbnails and previews, **300 s for originals** (N11: 120 s would cut a 10 MiB download below about 0.7 Mbps; the 15 s idle timeout still guards against slow readers); ASSUMPTIONS) and a **socket idle timeout** (for example 15 s with no bytes accepted by the client, implemented with a timer reset on each written chunk, because a slow reader that drains one byte per interval keeps the socket "active"). On either, destroy the storage stream and the response and release the slot. The OCI client sets no request timeout today (Security note), so the implementation must also bound the wait for `storage.get` itself (for example 10 s, then 503).
- **Abort checks.** After `await storage.get(...)` and after the DB call, check that the client is still connected (`req.aborted`, `res.destroyed`, `res.writableEnded`); if not, destroy the freshly opened storage stream immediately (it holds a provider connection) and return, releasing the slot.
- **HEAD.** `HEAD` runs steps 1 to 10 (including the database recheck) and answers with the same headers and `Content-Length`, but **never opens the object stream**. The length comes from `storage.head(key)` (metadata only) or from a size stored in the database row (Wave 3 column, PROPOSAL); a HEAD for a missing object is 404. HEAD uses the same limiters but no stream slot beyond the short `head` call.
- **Size check.** The `size` returned by `storage.get` (or `head`) must be a safe positive integer no larger than the variant's configured maximum (for example the upload limit for originals); otherwise 404 and a fixed-code log, and the stream is never piped. If the database stores the size, it must equal the storage size, otherwise 404.
- **Stored content type versus key.** The `contentType` reported by storage is **only compared, never served**: if `keyMatchesContentType(key, stored.contentType)` is false, respond 404 with a fixed-code integrity log and do not pipe. The served `Content-Type` always comes from the key extension table.
- **Range: no in v1.** `Accept-Ranges: none`, `Range` ignored, 200 with the full body. Reasons: thumbnails and previews are small; `<img>` does not issue Range requests; originals are bounded (upload limit 10 MiB and re-encoded); the `PhotoStorage` interface has no range parameter and I cannot verify OCI range behavior without a real bucket. Revisit only for large originals (OQ-16), which would need an interface change and a Security review.
- **Thumbnails first.** The summaries and collection-list responses carry only thumbnail references. Previews and originals are requested on user action through the mint endpoint below. The 320 and 960 variants are produced by the Wave 3 `sharp` pipeline.

## 12. Rate limiting and mounting

**Mounting (RECOMMENDATION):** mount the content router in `app.ts` after `helmet` and CORS but **before** `generalLimiter`, rather than adding a path-matching `skip` predicate to the general limiter. A structural order cannot be broken by a typo in a pattern; a predicate can silently exempt or fail to exempt the wrong paths. Either way, the exclusion from the general IP limiter is mandatory (Q1 answer) because one page of 250 to 500 thumbnails would otherwise exhaust 300 per 15 min on the first load. The route must also not use `authFailureLimiter`.

**Limits (approved numbers, F8):**

| Layer | Key | Limit per 15 min | Position |
|---|---|---|---|
| Content IP limiter | client IP (IPv6 clients keyed by their /64 prefix, N10) | 6,000 | first, before any token parsing; attached to the content route pattern only (N2) |
| Content user limiter | `uid` from the verified token (key refined by R3 below) | 3,000 | after MAC and expiry, before the database |

- 3,000 per user is about 12 default pages (250 thumbnails) or 6 worst-case pages (500) per window. Browser cache hits do not reach the server.
- Do not set `req.auth` from the token. `req.auth` is documented as set only by `requireAuth`. Use a separate request property (for example `req.photoToken`) and a key function that fails closed when it is missing, the same fail-closed rule as `createUserLimiter`.
- **Proxy-IP caveat (CONFIRMED consequence, not new risk to hide):** with `TRUST_PROXY_HOPS=0` behind a load balancer, every client shares one IP. The 6,000 IP bucket would then be shared by the whole site, roughly 24 default pages per 15 min for **everyone**, which is a self-inflicted outage. Therefore the IP layer must not be relied on in production until Decision 8 Step C has verified the proxy chain. Options for the owner (OQ-11): ship the IP layer anyway for direct or local use and gate production enablement on Step C; or run user-only limiting until then (invalid tokens are rejected with a cheap HMAC before any database access, so the abuse surface without an IP limiter is CPU for MAC checks).
- **Leaked-token replay against the victim's bucket (R3).** A forged token never reaches the user limiter (MAC fails first), but a **genuine leaked** token is validly signed: whoever holds it can replay it up to 3,000 times in a window, exhausting the victim's user bucket so the victim's own images return 429. Options:

  | Option | Effect | Cost |
  |---|---|---|
  | (a) Key the user limiter on `uid` plus client IP (IPv6 by /64), with a looser `uid`-only backstop of **9,000** per 15 min (the backstop is also keyed by /64 for IPv6 where an IP is part of the key) | A replayer on another IP burns only its own `(uid, ip)` bucket of 3,000, not the victim's | Needs a trustworthy client IP (Decision 8 Step C); behind NAT or mobile IP changes a legitimate user gets several buckets (fine); the backstop still bounds the total per user |
  | (b) Per-`(uid, pid, var)` replay cap of **30** per 15 min (60 is also safe), with bounded memory (a capped map with eviction of the oldest or least recently used entries, so an attacker cannot grow it without limit) | One leaked URL can be fetched at most 30 times per window | Does **not** by itself stop draining the victim's bucket (see below); slightly lower than needed on legitimate reloads of the same thumbnail (cache hits do not count) |
  | (c) Accept the risk | None | The victim's album page can break (429 on images) for up to the window, while the leaker keeps the URL |

  **Honest statement about (b) alone (N3):** a cap per `(uid, pid, var)` does **not** protect the victim's 3,000 user bucket. A leaked page of about 250 URLs (the default page) times a cap of 30 is 7,500, and times 60 is 15,000, both far above 3,000, so a holder of the whole page can still exhaust the victim's bucket. What bounds the damage: the attack lasts at most the 600 s token life, it needs access to leaked URLs (for example ingress logs, OQ-13), and the victim recovers when the tokens expire and the window passes. Only (a) separates the replayer's bucket from the victim's, and only once Step C gives a trustworthy IP.

  **RECOMMENDATION (agreed with Security's advice): (a) plus (b).** Until Step C is verified, (b) alone applies, with the limitation above stated in the contract, and (a) is switched on afterwards. **This stays OPEN QUESTION OQ-20 for the owner (the choice among (a), (b), (c) and the numbers 30 or 60 and 9,000, all ASSUMPTIONS to tune under load).** I do not change the approved numbers (IP 6,000, user 3,000); (b) and the backstop are additional, so their values need approval.
  - **IPv6 (N10):** both the IP limiter and option (a) key IPv6 clients by their /64 prefix, because a single user can rotate through a whole /64 and would otherwise get a fresh bucket per address. Whether the installed express-rate-limit already does this for the IP key was not verified (Security could not check it either); the implementation must test it.
- Per-replica limits are independent (CONFIRMED approach): with N replicas the effective ceiling is up to N times higher and resets on restart. State this in the contract; do not present it as global protection.
- **Optional, needs an owner number (OQ-10):** a stricter per-IP counter for bad-signature or malformed tokens only (not expired tokens, which legitimate users produce in bulk). I propose no number silently.
- 429 responses use the existing handler (`RateLimit` headers, `Retry-After`), with `Cache-Control: no-store`.

## 13. API contract proposal (names are proposals; the Frontend Engineer must agree before integration)

### 13.1 Content endpoint

`GET|HEAD /images/:imageId/content?token=<token>` (proposal; OQ-4 asks whether to follow Decision 4's `/api/photos/...` illustration instead, which would mean a new prefix and new resource name unlike the current `/images` routes).

| Result | Status | Body |
|---|---|---|
| OK | 200 | image bytes (headers per section 9) |
| Missing, malformed, wrong-key, tampered, wrong-scope-claim, or expired token | 401 | `{ "error": "Invalid or expired token" }` (same text for all, same as the existing generic auth message) |
| Valid token but the path id differs from `pid` | 404 | `{ "error": "Not found" }` |
| Photo deleted, not owned by the token's user, variant not ready, or storage object missing | 404 | `{ "error": "Not found" }` |
| Rate limited | 429 | existing `tooManyRequests` body |
| Storage outage or timeout, or in-flight cap reached | 503 | `{ "error": "Temporarily unavailable" }` with `Retry-After` |
| Unexpected error | 500 | `{ "error": "Internal server error" }` |

### 13.2 Mint endpoint (preview and original on demand)

`GET /images/:imageId/access?variant=preview|original` (proposal). Behind `authFailureLimiter` and `requireAuth` and the existing per-user read limiter (600). Owner-scoped SQL as in section 8; 404 if the caller does not own the photo (same answer as a nonexistent id), 400 for an invalid variant or malformed id. Response:

```json
{ "id": "uuid", "variant": "preview", "url": "<absolute URL>", "expiresAt": "2026-11-17T12:00:00.000Z" }
```

`thumbnail` is also accepted for symmetry. Headers `Cache-Control: private, no-store`.

### 13.3 Aggregate albums endpoint (`GET /albums/summaries`)

Keep the existing shape and make the change additive. For each cover:

```json
{ "id": "uuid", "url": "<absolute thumbnail URL with token>", "expiresAt": "ISO-8601", "variant": "thumbnail" }
```

- `id`: the `Image.id` (also the `pid` claim). `url` now always points at the **320 x 320 thumbnail**, not the original (this is a behavior change from the Cloudinary original-size URL; it must be stated in the contract). `expiresAt` is the token `exp` as an ISO string. `variant` is new and constant for covers.
- Alternative considered: a `variants` map (`thumbnail`, `preview`, `original`) per cover. Rejected for now because tokens for large variants should not be minted for 500 covers; the mint endpoint is on demand.
- Alternative considered: return only `{ id, token, expiresAt }` and let the frontend build the URL. This avoids needing the backend to know its public origin, but moves URL construction (and a path name) into the frontend. If the owner prefers it, the response gets `token` instead of `url`. **Recommendation: return a full `url`**, built from a configured public base URL (new variable such as `API_PUBLIC_URL`, no default, required when the route is enabled). Do not derive it from the `Host` header or `X-Forwarded-*` (spoofable; OQ-6).
- Query efficiency: the existing single statement already returns the cover `id`s. Token creation is 250 to 500 local HMAC computations (microseconds each; REASONED, not measured) and zero storage or OCI calls, and the cover subquery must additionally require the thumbnail to be ready (Wave 3 column). The query drops `public_id` from its output because the token needs no key. No N+1 is introduced.
- Authorization: tokens are minted only for covers returned by the owner-scoped query, so a user can never receive a token for another user's photo.
- Headers: `Cache-Control: private, no-store` stays.
- `GET /images/collection/:collectionId` (image lists) gets the same `{ id, url, expiresAt, variant }` per image for the thumbnail, plus the legacy fields below. **Allow-list rule (R6):** the JSON for every image row is built field by field from an explicit allow-list; the existing `...img` spread in `imageRoute.ts` (Security confirmed it at line 59, which copies the stored `image_url` and `public_id` columns into the response) is removed for this route. The same rule applies to the summaries cover objects, the mint endpoint and any future image JSON.

### 13.4 Legacy fields (Decision 12)

`image_url`, `public_id` and `signed_url` stay **present but deprecated** on the existing image responses. Rules: new code must not read them; they are never an authorization mechanism; they are removed only after the owner's approval.

- **`public_id` is `null` for EVERY row** (OCI-stored and legacy Cloudinary rows alike; R6): it names a storage provider object and Decision 12 says not to expose it unnecessarily. `signed_url` is a deprecated alias of `url` (as today). `image_url` is also an alias of `url` so the current frontend, which reads only `image_url`, keeps rendering; **it is never the stored `image_url` column value** for any row (a stored value could be a permanent or provider URL). All aliases are short-lived tokenized URLs and carry no storage key. This is a recommendation; the alias value for `image_url` is OQ-7. Legacy Cloudinary rows (development data the owner decided not to migrate) get no delivery token because they have no OCI object; how those rows render until the cleanup is part of the owner's Decision 2 cleanup, not of this design.
- Responses must never contain a permanent URL, a storage key, a bucket or namespace name.

## 14. Abuse cases

| Case | Behavior and mitigation | Residual risk |
|---|---|---|
| **Replay by another user** (Bob gets Alice's URL) | The token proves "minted for Alice for this photo and variant", not "presented by Alice". An `<img>` cannot send identity, so replay cannot be prevented. Bounded by: 300 to 600 s life, single photo and variant, read only, immediate DB revocation, no cookie or session fixation. Binding to IP or a cookie was considered and rejected (breaks mobile networks and NAT, reintroduces cookies, third-party cookie blocking). | Honest bearer-URL property; state it in the contract (same as a PAR). |
| **Token sharing by link** | Works until `exp`. If sharing by link becomes a product feature it needs its own mechanism (named share links with a revocation list and longer lifetimes), not these tokens. | OQ-1. |
| **Enumeration** | Photo ids are random UUIDs. A request without a valid MAC gets the same 401 whether or not the id exists, and the database is never touched, so existence cannot be probed. A valid token for a wrong id gets the same 404 as a missing photo. | None identified. |
| **Cross-user access** | Token `uid` plus the DB ownership recheck. A forged `uid` fails the MAC. A different user's genuine token for a different photo gets 404. | Replay (above). |
| **Variant downgrade or upgrade** | `var` is inside the MAC; the URL has no variant; the key is chosen from the DB row by `var`. | None identified. |
| **Token substitution across photos** | `pid` must equal the path id; mismatch 404. | None. |
| **Key or algorithm confusion** | No `alg` field; one fixed algorithm; unknown `kid` 401; HKDF subkey is purpose bound. | Key compromise (use the kill switch in section 4). |
| **Expired-token refresh storm** | Grid-aligned expiry makes tokens expire together. The per-user offset spreads expiry across users. The frontend must refetch summaries only when `expiresAt` is near and the tab is visible, with random jitter, and not on a timer in background tabs, so it stays within the summaries limit of 120 per 15 min. Expired tokens return a cheap 401 before any database work and do not count against `authFailureLimiter`. A previously cached image keeps showing without a request. | A viewer who leaves a tab open for hours re-requests 250 to 500 thumbnails on refresh; bounded by the user limit. |
| **Bandwidth exhaustion with a valid token** | User limit 3,000 per window, global, per-user and per-IP concurrent-stream caps, no Range, bounded sizes. | Per-replica limits are not global. |
| **Slow-read clients** | Per-user (and, after Step C, per-IP) stream caps, absolute deadline, socket idle timeout, slot acquired before `storage.get` and released in `finally` (section 11). One user cannot occupy the global cap. | Needs load testing. |
| **Leaked-token replay exhausting the victim's budget** | Section 12 options (a), (b), (c); recommendation (a) plus (b). | OQ-20 until the owner chooses. |
| **Token malleability** | Strict base64url, re-encode equality, exact-substring MAC, 32-byte MAC, unknown and duplicate claims rejected (section 3). | None identified. |
| **Use after logout or ban** | Not covered in v1; tokens minted earlier work for up to 600 s (section 8). | OQ-14. |
| **Cache leakage** | `private`, no shared caches, errors `no-store`, originals `no-store`. | Shared-computer disk cache (OQ-8). |
| **Log leakage** | Section 10. | Ingress logs (OQ-13). |
| **Timing oracle on the MAC** | `timingSafeEqual`; MAC verified before any lookup. | None identified. |
| **Content sniffing or active content** | Fixed content type, `nosniff`, sandbox CSP, no SVG accepted at upload. | None identified. |

## 15. Missing storage object and other failure behavior

- Row exists, object missing (`StorageNotFoundError`): respond 404 with `no-store`, log the fixed code and the image id (not the key), and let an operator reconcile. Do not return 500 (it would suggest an outage and invite retries) and do not return a distinguishing status.
- Row exists, thumbnail not ready (still processing): not returned by the summaries query at all, so no token is minted; if reached anyway, 404. The processing-state API is a Wave 3 design item (OQ-18).
- OCI transient failure: 503 with `Retry-After`. `<img>` will not retry on its own; the frontend retries once with a fresh URL on error (existing guidance in `albums-summaries-contract.md` section 8).
- Database failure during the recheck: 503, never serve without the recheck (fail closed).

## 16. Minimum test list for QA

Real `supertest` HTTP requests against the app with the in-memory storage adapter and a test key injected through dependencies; real PostgreSQL via the existing integration harness for the recheck; labeled clearly as not real-OCI tests.

1. Valid thumbnail token: 200, correct bytes, fixed content type, all headers in section 9, cache `max-age` equals remaining life and never exceeds it.
2. Missing, empty, repeated or oversized `token`; wrong part count; wrong version; unknown `kid`; flipped bit in payload or MAC; token signed with a different secret: all 401, identical body, no database call, no storage call.
3. Expired token (just expired, long expired): 401, identical to invalid; a correctly signed token with `exp - now` above the cap plus 5 s (above 605 s cached, above 125 s originals; mint it with a test key): 401, while a token at 604 s or 124 s is accepted (N5); skew tolerance accepts a token that expired 3 s before the request but never extends `max-age` or the cap.
3a. Strict parsing (R5): MAC of 0, 31 and 33 bytes gives 401 (not 500); padded, non-canonical or whitespace base64url gives 401; a payload with an unknown claim, a duplicate key, `__proto__`, a wrong type, `v` different from the prefix, or `uid` over 64 characters or outside `[A-Za-z0-9_-]` gives 401, a payload missing any of the six claims gives 401, a payload containing a backslash escape (including a duplicate key hidden as `"v"`) gives 401, and minting for a `uid` outside the charset fails closed; all signed with the real test key; a `kid` inside the claims is rejected as unknown; the MAC is computed over the received substring (mutating a re-serialization-only difference fails).
4. Scope: valid token with another image id in the path: 404; thumbnail token cannot yield preview or original bytes (also with a `variant` query parameter added: ignored); wrong `scp`: 401.
5. Cross-user: Bob's valid token for Bob's photo does not serve Alice's photo id; a token whose `uid` no longer owns the photo (ownership removed in the database): 404. Alice's token replayed by an unauthenticated client: 200 within TTL (documented bearer behavior) and 404 after the photo is deleted.
6. Revocation: delete the image, then the collection, then the album, then the user's data: the next request with a still-unexpired token returns 404 each time, immediately (no waiting).
7. No `Authorization` header needed; a valid Stack bearer without a token: 401; the token is not accepted on any other route.
8. Missing storage object: 404 and the response contains no key; storage outage (simulated failure): 503 with `Retry-After`; stream error after the first byte: connection closed, no partial JSON appended.
9. Memory: stream a large synthetic object and assert the process heap does not grow by the object size (no buffering); client abort destroys the storage stream.
9a. Streaming robustness (R2, N9): **one user fetches 500 thumbnails at concurrency 6 and again at 50 to 100: zero 503s** (the bounded wait queue absorbs the burst); slow readers from one user (more than the per-user pool plus queue) get 503 with `Retry-After` while another user is not starved; the originals pool of 2 per user does not take slots from thumbnails and vice versa; a waiting request that is aborted leaves the queue; every "no free slot" case returns 503 (never 429); a slot is freed after completion, abort, error and timeout (slot-count and queue-length leak test); a drip-feed client is cut by the idle timeout and a long download by the absolute deadline; an abort during `await storage.get` destroys the opened stream; `HEAD` returns headers and `Content-Length` and never calls `storage.get` (spy); a storage size that is zero, negative, non-integer or above the variant maximum gives 404; stored content type that disagrees with the key extension gives 404 and the served type always comes from the key.
9b. Variant and key binding (R7): corrupt a row so a thumbnail column holds a preview or original key: 404 and a fixed-code log, never a serve; assert the SQL text contains no interpolated column name (static check or a test that passes a hostile `var` that cannot reach SQL).
9c. Route hygiene (R8, N2): other image routes (`/images/collection/:id`, upload, delete, the mint endpoint) **keep helmet's `Cross-Origin-Resource-Policy: same-origin`** and are **not counted in the 6,000 IP bucket** (send more than 6,000 requests to another image route from one IP and the content route still answers; and the content bucket's remaining count is unchanged by them); the content chain does not run for other paths; `/images/collection/content` still reaches the collection router; POST, PUT and DELETE on the content path do not touch the token; a 429 from either limiter carries `Cache-Control: no-store`; every error status carries `nosniff`, `Referrer-Policy` and CORP.
10. Rate limits: the content route is not counted by the general limiter (300+ requests succeed from one IP), not counted by `authFailureLimiter`; IP limit 6,000 and user limit 3,000 give 429 with the standard headers and reset after the window; the user limiter keys on the verified `uid`, not on anything the client sends; forged tokens never consume a victim's budget; two users on one IP get separate user buckets; a limiter value of 0 or garbage falls back to the default (L1 behavior). Replay (R3, depends on the owner's choice): with (b) a leaked URL fetched past its cap gets 429 while the victim's other images still load; with (a) (after Step C) a replayer on another IP does not drain the victim's `(uid, ip)` bucket.
11. Spoofed `X-Forwarded-For` with `TRUST_PROXY_HOPS=0` does not change the IP bucket; with a confirmed hop count the real client IP is used (only after Step C).
12. Headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: cross-origin` (despite helmet), `Cache-Control` per variant, `Vary` absent, no `Set-Cookie`, no `Access-Control-Allow-Origin` unless an allowed Origin is sent.
13. Determinism: two summaries calls inside one grid cell return identical URLs; across the boundary they differ; two users do not share an expiry instant (offset); `exp` always at least the minimum life ahead.
14. Aggregate endpoint and image list: 250 and 500 cover cases return one query and zero storage calls; only the caller's covers get tokens; legacy fields present and marked deprecated, `public_id` is `null` on every row, `image_url` is never the stored column (use rows whose stored columns hold a sentinel and assert it never appears), no storage key, no bucket, scan the whole JSON as the existing test does; no `...img` spread (an extra column added to the model must not leak); spoofed `Host` and `X-Forwarded-*` headers do not change `url`; an invalid `API_PUBLIC_URL` refuses startup; the JSON stays `private, no-store`.
15. Mint endpoint: owner gets a preview or original token; non-owner gets 404 identical to a nonexistent id; invalid variant 400; rate-limited as a read.
16. Key management: missing, short, duplicate, weak or placeholder secrets refuse to start without echoing the value; rotation: a token signed with the old key verifies while the old key is still configured and fails once it is removed; the three-step rotation works across two app instances with different key sets.
17. Log redaction: capture all console and process output across every case above and assert no token, URL or key substring appears, including in error objects. Sentinel test (R4): a provider error carrying a unique sentinel in its message, properties and `cause` never appears in output nor in `util.inspect` of any error the route can reach (must fail on current code, pass after the storage fix).
18. Conditional requests: `If-None-Match` is ignored; there is no `ETag` header and no 304 in v1.
19. Not run here and must be labeled as such when reported: real OCI streaming, real Neon latency, load and soak tests with 500 concurrent thumbnails, multi-replica behavior.

## 17. What Security must confirm, and open questions

**Security must confirm (before implementation):**

1. Token format, claim set, MAC input coverage and the HKDF subkey.
2. Key policy: length, weak-key checks, refuse-to-start in all environments, three-step rotation, and the compromise procedure (new key alone for a confirmed compromise, two-step for suspected exposure; N4).
3. Lifetime numbers and the per-user offset (or an alternative to avoid synchronized expiry).
4. Query-parameter transport, with the leak containment in section 6, or the path alternative.
5. The revocation decision: DB recheck per serve, the residual exposure in section 8, and that a positive cache is not allowed without a separate approval.
6. Uniform error statuses (401 for every token failure including expiry, 404 for authorization and missing objects, 503 for outages).
7. Header set in section 9, in particular the `cross-origin` CORP override and the sandbox CSP.
8. Mounting before the general limiter, the exclusion from `authFailureLimiter`, and the proxy-IP gating.
9. That `StorageError` and `StorageConfigError` no longer keep the raw provider error (R4; a non-enumerable `cause` is not sufficient) and that the production storage guard (M-1) is fixed before the route is wired.
10. That nothing in the design lets a client name a storage key, variant file or content type, and that the `original` variant is the sanitized re-encode only.
12. The Revision 3 changes: 503 everywhere for no free slot (N1), route-pattern-only middleware and the CORP and bucket-isolation test (N2), the honest limitation of replay option (b) (N3), the key-compromise procedure (N4), the 605 s and 125 s verification cap (N5), the six required claims, escape-safe duplicate detection and restricted `uid` charset (N7), the storage photo id and `::text` cast in the recheck (N8), the per-user 16 pool with a bounded wait queue and separate pools for originals (N9), IPv6 /64 keying (N10), and the 300 s original deadline (N11).
11. The amendments for R1 to R8: deterministic tokens and lifetime cap (section 5), strict parsing (section 3), streaming caps and HEAD (section 11), replay options (section 12), sanitized errors (section 10), allow-list JSON (section 13), fixed SQL and key binding (section 8), route hygiene (section 7).

**Open questions for the owner (OPEN QUESTION):**

All of these remain **owner decisions**. The Security column is advice from the Wave 3b review, not a decision. Where Backend and Security agree the same text applies.

| ID | Question | Backend recommendation | Security's position (advice) |
|---|---|---|---|
| OQ-1 | May tokens be shared by link by design? | No. Treat any sharing feature as a separate design. | No link sharing by design. |
| OQ-2 | May originals be downloaded, and with what disposition and caching? | Only on explicit user action via the mint endpoint, 120 s token, `no-store`, fixed `attachment` name if download; `original` is the sanitized re-encode, never the raw upload. | Same; the `original` variant must be the sanitized re-encode. |
| OQ-3 | Exact TTL and grid | 300 s grid, 300 s minimum life (300 to 600 s); originals 120 s; R1 rules applied. | 300 s grid and 300 s minimum life with R1 applied. |
| OQ-4 | Route names: `/images/:id/content` or `/api/photos/:id/content` (Decision 4 illustration)? | `/images/:imageId/content`, no new prefix, UUID-constrained parameter. | Same. |
| OQ-5 | Query parameter or path segment? | Query parameter `token`. | Query parameter. |
| OQ-6 | Absolute `url` from a new `API_PUBLIC_URL`, or `token` plus a path for the frontend? | Absolute `url` from configuration. | Absolute `url` from `API_PUBLIC_URL`, validated at startup (origin only, https in production, no default, never from Host or `X-Forwarded-*`); the frontend `img-src` must allow the API origin. |
| OQ-7 | Value of the deprecated `image_url` for OCI-stored images | Alias of `url`; `public_id` null. | Alias acceptable; `public_id` null for all rows. |
| OQ-8 | Is browser disk caching of private thumbnails acceptable on shared computers? | Yes for thumbnails and previews; originals `no-store`. | Accept for thumbnails and previews (`max-age` limits reuse, not on-disk persistence); originals `no-store`. |
| OQ-9 | Confirm `IMAGE_TOKEN_SECRETS` and the rotation procedure | As in section 4 (Revision 3: confirmed compromise deploys the new key alone; suspected exposure uses two steps). | Acceptable if each step is fully rolled out before the next; confirmed compromise: new key alone, accept transient 401s (N4). |
| OQ-10 | A stricter per-IP limit for bad-signature tokens, and its number | Optional; the owner supplies the number. | Not needed initially. |
| OQ-11 | Production IP layer before Decision 8 Step C | Gate on Step C; user limits only until then. | Same; ingress-level flood protection is an infrastructure item. |
| OQ-12 | Same site (would allow `same-site` CORP)? | Assume cross-origin until told. | Assume cross-origin until verified. |
| OQ-13 | Can ingress, load balancer and WAF mask or drop the `token` query parameter in logs and skip caching this path? (owner infrastructure action) | Yes if possible; infrastructure requirement. | OWNER INFRASTRUCTURE ACTION: mask or drop the `token` parameter in ingress, load balancer and WAF logs and do not cache the path. |
| OQ-14 | Account suspension, shared albums, or closing the logout and ban gap (per-user revocation epoch)? | None assumed; document the gap (section 8); recheck query changes if added. | None assumed; document the gap (URLs minted before logout or ban work up to 600 s); an optional per-user revocation epoch could close it. |
| OQ-15 | Per-serve database recheck cost acceptable, with a measured 10 s positive cache fallback only by separate approval? | Yes; measure first. | Measure first; a 10 s per-replica positive cache only with separate approval and delete invalidation. |
| OQ-16 | Range support for large originals | No in v1. | No Range in v1. |
| OQ-17 | Accept the Stack bearer on the content route for `fetch` downloads? | Not in v1. | No Stack bearer on the content route in v1. |
| OQ-18 | Semantics of "thumbnail not ready" (Wave 3 columns) | Covers only count and show ready thumbnails; `photoCount` unchanged until agreed. | Agree (covers count only ready thumbnails). |
| OQ-19 | Is the storage `photoId` the same value as `Image.id`? | Keep them separate (or derive deliberately in Wave 3); never accept a storage id from a client. | Keep `Image.id` and the storage `photoId` separate; keys only from the DB row. |
| OQ-20 | Leaked-token replay against the victim's user bucket (R3, N3): choose (a) `uid` plus client IP (IPv6 /64) with a `uid`-only backstop after Step C, (b) per-`(uid, pid, var)` replay cap, or (c) accept the risk; and approve the extra numbers: (b) 30 per 15 min (60 also safe) with bounded memory and eviction, (a) backstop 9,000 per 15 min. All are ASSUMPTIONS to tune under load. | (a) plus (b); (b) alone until Step C, and (b) alone does not protect the victim's 3,000 bucket (section 12). | Recommends (a) with (b); (b) 30 (60 also safe) per `(uid, pid, var)` per 15 minutes with bounded memory and eviction; (a) backstop 9,000 keyed by /64 for IPv6. |
| OQ-21 | Approve the stream pools and deadlines: thumbnails and previews per user 16 plus a bounded wait queue (64 waiting, 2 to 3 s), global 128; originals a separate pool of 2 per user and about 16 global; per IP 48 after Step C (IPv6 /64); absolute deadline 60 s for thumbnails and previews and 300 s for originals; idle timeout 15 s; `storage.get` wait 10 s. All ASSUMPTIONS to tune under load. | As written in section 11. | Per-user 16 with a bounded wait queue instead of an instant 503, separate originals pool, global 128 and about 16, per IP 48 after Step C, original deadline 300 s, keep the 15 s idle and 10 s `storage.get` wait. |

**Not verified in this document:** nothing was run. Query costs, token sizes and limits arithmetic are reasoning, not measurements. Behavior against real OCI, real Neon, real browsers, real Stack tokens and multiple replicas is untested. The installed helmet defaults and the `uid` format were not re-checked. The existing contract in `docs/api/albums-summaries-contract.md` describes the pre-token behavior (Cloudinary URLs, one-hour life) and stays accurate for the current code until Phase 2 changes it.
