# Browser and accessibility tests (Playwright + axe)

Local development and testing only. Run everything from `frontend/`.

## One-time setup

```
npm install
npm run playwright:install     # = npx playwright install chromium
```

The Chromium browser is downloaded by Playwright into the user's cache (outside the repository); it is not an npm
dependency and nothing is committed. Re-run the install step after upgrading `@playwright/test`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run test:e2e` | All browser + axe tests, desktop (1280x800) and mobile (390x844) projects |
| `npm run test:e2e:desktop` | Desktop project only |
| `npm run test:e2e:mobile` | Mobile project only |
| `npm run test:e2e:report` | Opens the last HTML report (`playwright-report/`) |
| `npm test` | Vitest unit/component tests (unchanged; does not run `e2e/`) |

## How it works

- `playwright.config.ts` starts its own Vite dev server on port 5180 with `e2e/vite.e2e.config.ts`.
  That config serves the real app sources, aliases `@stackframe/react` to `e2e/support/stackframe-react.stub.ts`
  and sets the API origin to `http://127.0.0.1:5999`. The regular `vite.config.ts` is not touched.
- No Stack Auth credentials, tokens or backend are needed. "Signed in" is a localStorage flag set by the tests
  (`signIn()` in `e2e/support/helpers.ts`); the API is mocked per test with `page.route` (`mockApi()`), including
  `GET /me/consent`, `GET /albums`, collections and images (data-URI thumbnails).
- Each page is checked for: expected content, no horizontal overflow, no console errors, and an axe-core scan
  with the WCAG 2.0/2.1 A and AA rule tags. Any axe violation fails the test and is listed in the output.
- Covered: Home, Login, Register (signed out); Albums (signed in: list, search, empty, API error; signed-out redirect).
- Not covered: real Stack Auth sign-in, a real backend, Google OAuth, album creation.

Outputs (`test-results/`, `playwright-report/`) are already git-ignored.
