# Hexclave / Stack Auth development configuration (2026-11-18)

> **Provenance.** Extracted verbatim from `docs/decisions.md` on 2026-12-10. The text between the `BEGIN VERBATIM` and `END VERBATIM` markers is unchanged, including any file paths that were valid when it was written (see the old-to-new path map in [`../README.md`](../README.md)). Nothing here was rewritten, summarized or corrected.
> Source file: `docs/decisions.md` (section "Implementation tracking").
> Part checksums are SHA-256 of the exact bytes (CRLF line endings) between the markers.

<!-- BEGIN VERBATIM part 1 of 1: docs/decisions.md lines 1243-1257 sha256 848e80a731aef0e23ab4a72fe8a518d9e3c82c1955a2680dcb33615d6064ca97 -->
## Hexclave / Stack Auth development configuration (non-secret values supplied by the owner, 2026-11-18)

Recorded as supplied; NOT written into any `.env` file or code by the agents (agents may not read `.env` files; the owner sets them).
- Project ID: `6d19fd56-4dcf-4587-b815-974931992f19`
- Frontend URL: `http://localhost:5173`
- Backend API URL: `http://localhost:5000` (also the current default of `VITE_API_URL` in `frontend/src/config.ts` and of the backend `PORT`)
Where the repo reads them today: frontend `VITE_STACK_PROJECT_ID` and `VITE_STACK_PUBLISHABLE_CLIENT_KEY` (`frontend/src/stack.ts`), `VITE_API_URL`; backend `STACK_PROJECT_ID`, optional `STACK_API_URL` (default `https://api.stack-auth.com`), `CORS_ALLOWED_ORIGINS`. The code and packages still use the "Stack Auth" names (`@stackframe/react`, `STACK_*`); no file in the repo mentions "Hexclave" (searched 2026-11-18). Security noted earlier that the Stack Auth documentation site redirected to a `hexclave.com` host, which was not followed.
Remaining non-secret values the owner needs to provide or confirm:
1. The authentication API base URL for this project (the backend `STACK_API_URL`; the default `https://api.stack-auth.com` is the old value and may not apply to Hexclave) and the token issuer and JWKS URL pattern, so the backend verifies tokens against the right host. Wrong values make token verification fail.
2. Confirmation that the project ID above belongs to the same service that `@stackframe/react` talks to (or whether a different SDK or package name is needed). Not verified by any agent.
3. The publishable client key for the frontend (`VITE_STACK_PUBLISHABLE_CLIENT_KEY`; designed to be public in the browser, but the owner should enter it, agents have not seen it). Never share secret server keys, client secrets or tokens.
4. Trusted domains and redirect or callback URLs registered in the dashboard (decision 23 owner action): `http://localhost:5173` and its `/handler/*` and `/login`, `/registar` routes; Google OAuth callback URLs; the email-verification callback URL (decision 19).
5. Backend `CORS_ALLOWED_ORIGINS=http://localhost:5173` for development (the value implied by the frontend URL; to be confirmed and set by the owner).
6. Still outstanding from earlier decisions: `TERMS_VERSION` and `PRIVACY_VERSION` identifiers, the OCI namespace, bucket, region, identity and IAM permissions (decision 4), the proxy-topology answers (decision 8), `API_PUBLIC_URL` and `IMAGE_TOKEN_SECRETS` names (token design, not yet implemented).

<!-- END VERBATIM part 1 -->
