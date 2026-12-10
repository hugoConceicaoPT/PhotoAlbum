import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { E2E_USER_KEY } from "./stackframe-react.stub";

export const API = "http://127.0.0.1:5999";
// 1x1 transparent PNG so album thumbnails need no network.
const PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS",
};

/** Marks the visitor as signed in (stubbed Stack user: fake id, no real token). */
export async function signIn(page: Page) {
  await page.addInitScript(
    ([key]) =>
      window.localStorage.setItem(
        key,
        JSON.stringify({ id: "e2e-user", displayName: "Utilizador Teste", email: "teste@example.test" }),
      ),
    [E2E_USER_KEY],
  );
}

type AlbumsMode = "albums" | "empty" | "error";

/** Mocks the backend at the network level. Unknown API paths answer 404. */
export async function mockApi(page: Page, mode: AlbumsMode = "albums") {
  await page.route(`${API}/**`, async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    const path = new URL(request.url()).pathname;
    const json = (status: number, body: unknown) =>
      route.fulfill({ status, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify(body) });

    if (path === "/me/consent") {
      return json(200, {
        currentTermsVersion: "v1",
        accepted: true,
        acceptedVersion: "v1",
        acceptedAt: "2026-01-01T00:00:00.000Z",
      });
    }
    if (path === "/albums") {
      if (mode === "error") return json(500, { error: "boom" });
      if (mode === "empty") return json(200, []);
      return json(200, [
        { id: "a1", name: "Férias de Verão", user_id: "e2e-user", created_at: "2026-08-01T10:00:00.000Z" },
        { id: "a2", name: "Aniversário", user_id: "e2e-user", created_at: "2026-05-01T10:00:00.000Z" },
      ]);
    }
    if (path.startsWith("/collections/album/")) {
      return json(200, [{ id: `c-${path.split("/").pop()}`, album_id: "x", name: "Coleção" }]);
    }
    if (path.startsWith("/images/collection/")) {
      return json(
        200,
        [1, 2, 3].map((n) => ({ id: `i${n}`, collection_id: "c", image_url: PIXEL, public_id: `p${n}` })),
      );
    }
    return json(404, { error: "unmocked" });
  });
}

/** Collects console errors / uncaught exceptions. Call before navigating. */
export function trackErrors(page: Page, ignore: RegExp[] = []) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !ignore.some((r) => r.test(m.text()))) errors.push(`console: ${m.text()}`);
  });
  return errors;
}

export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "horizontal overflow (px)").toBeLessThanOrEqual(0);
}

/** axe-core scan with WCAG 2.0/2.1 A and AA rules. Fails with a readable violation summary. */
export async function expectNoA11yViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const summary = results.violations.map(
    (v) =>
      `${v.id} [${v.impact}] ${v.help} :: ${v.nodes.length} node(s): ${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(" "))
        .join(" | ")}`,
  );
  expect(summary, "axe violations").toEqual([]);
}
