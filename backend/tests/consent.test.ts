import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { ALICE, BOB } from "./helpers.js";

// In-memory fake mirroring the SQL: append-only, unique per (user, document type, version), scoped by the user id argument only.
interface Row { user_id: string; document_type: "terms" | "privacy"; terms_version: string; accepted_at: Date }
const store: Row[] = [];
let tick = 0;
const find = (u: string, v: string, t: string) => store.find((r) => r.user_id === u && r.terms_version === v && r.document_type === t);
const consentModel = {
  getConsent: vi.fn(async (u: string, v: string, t = "terms") => find(u, v, t)),
  recordConsent: vi.fn(async (u: string, v: string, t: "terms" | "privacy" = "terms") => {
    const existing = find(u, v, t);
    if (existing) return { consent: existing, created: false };
    const row: Row = { user_id: u, document_type: t, terms_version: v, accepted_at: new Date(Date.UTC(2026, 10, 15, 10, 0, tick++)) };
    store.push(row);
    return { consent: row, created: true };
  }),
  listConsents: vi.fn(async (u: string) => store.filter((r) => r.user_id === u).reverse()),
};
vi.mock("../models/termsConsent.js", () => consentModel);
vi.mock("../models/album.js", async () => (await import("./mocks.js")).albumModel);
vi.mock("../models/collection.js", async () => (await import("./mocks.js")).collectionModel);
vi.mock("../models/image.js", async () => (await import("./mocks.js")).imageModel);

const { createApp } = await import("../app.js");
const { authz, mockVerifier, testConfig } = await import("./helpers.js");
const { createConsentRouter } = await import("../routes/consentRoute.js");
const { requireAuth } = await import("../middleware/auth.js");
const express = (await import("express")).default;

const VERSION = "test-v1";
const app = createApp(testConfig({ termsVersion: VERSION }), mockVerifier);

// Both document types configured: mounted directly with the verified-user stub used by the real middleware chain.
function appWithBoth(terms = "terms-v1", privacy = "privacy-v1") {
  const a = express();
  a.use(express.json());
  a.use(requireAuth(mockVerifier)); // the real middleware: identity comes only from the verified token
  a.use("/me/consent", createConsentRouter({ terms, privacy }));
  return a;
}

beforeEach(() => {
  store.length = 0;
  tick = 0;
  vi.clearAllMocks();
});

describe("GET/POST /me/consent (original terms contract through the real app)", () => {
  it("401 without token on every method", async () => {
    for (const res of [
      await request(app).get("/me/consent"),
      await request(app).get("/me/consent/history"),
      await request(app).post("/me/consent").send({ termsVersion: VERSION }),
    ]) {
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: expect.any(String) });
    }
    expect(consentModel.recordConsent).not.toHaveBeenCalled();
  });

  it("GET before acceptance: original fields intact, privacy reported as not configured", async () => {
    const res = await request(app).get("/me/consent").set(authz("alice"));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ currentTermsVersion: VERSION, accepted: false, acceptedVersion: null, acceptedAt: null });
    expect(res.body.documents.privacy).toEqual({ currentVersion: null, accepted: false, acceptedAt: null });
    expect(res.body.allCurrentAccepted).toBe(false);
    expect(store).toHaveLength(0); // nobody is marked as accepted automatically
  });

  it("POST 400 for missing, non-string, malformed and wrong version", async () => {
    for (const body of [{}, { termsVersion: 1 }, { termsVersion: "" }, { termsVersion: "old-v0" }, { termsVersion: "a b" }, { termsVersion: "x".repeat(65) }, { version: ["a"] }]) {
      const res = await request(app).post("/me/consent").set(authz("alice")).send(body);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: expect.any(String) });
    }
    expect(consentModel.recordConsent).not.toHaveBeenCalled();
  });

  it("POST with the original body records (201), is idempotent (200), and GET reflects acceptance", async () => {
    const first = await request(app).post("/me/consent").set(authz("alice")).send({ termsVersion: VERSION });
    expect(first.status).toBe(201);
    expect(first.body).toEqual({ documentType: "terms", version: VERSION, termsVersion: VERSION, acceptedAt: "2026-11-15T10:00:00.000Z" });

    const second = await request(app).post("/me/consent").set(authz("alice")).send({ termsVersion: VERSION });
    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
    expect(store).toHaveLength(1);

    const get = await request(app).get("/me/consent").set(authz("alice"));
    expect(get.body).toMatchObject({ currentTermsVersion: VERSION, accepted: true, acceptedVersion: VERSION, acceptedAt: "2026-11-15T10:00:00.000Z" });
    expect(get.body.allCurrentAccepted).toBe(true);
  });

  it("privacy is not available when no privacy version is configured", async () => {
    const res = await request(app).post("/me/consent").set(authz("alice")).send({ documentType: "privacy", version: "privacy-v1" });
    expect(res.status).toBe(400);
    expect(store).toHaveLength(0);
  });

  it("the user comes from the token only; a userId in the body is ignored and users are isolated", async () => {
    await request(app).post("/me/consent").set(authz("alice")).send({ termsVersion: VERSION, userId: BOB, user_id: BOB });
    expect(consentModel.recordConsent).toHaveBeenCalledWith(ALICE, VERSION, "terms");
    expect(find(BOB, VERSION, "terms")).toBeUndefined();

    const bob = await request(app).get("/me/consent").set(authz("bob")).query({ userId: ALICE });
    expect(consentModel.getConsent).toHaveBeenLastCalledWith(BOB, VERSION, "terms");
    expect(bob.body.accepted).toBe(false);
    expect(bob.body.acceptedAt).toBeNull();
    const hist = await request(app).get("/me/consent/history").set(authz("bob")).query({ userId: ALICE });
    expect(consentModel.listConsents).toHaveBeenLastCalledWith(BOB);
    expect(hist.body).toEqual({ history: [] });
  });

  it("a server error returns the generic shape without details", async () => {
    consentModel.getConsent.mockRejectedValueOnce(new Error("db down: secret"));
    const res = await request(app).get("/me/consent").set(authz("alice"));
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("secret");
  });

  it("FK violation maps to 409", async () => {
    consentModel.recordConsent.mockRejectedValueOnce(Object.assign(new Error("fk"), { code: "23503" }));
    const res = await request(app).post("/me/consent").set(authz("alice")).send({ termsVersion: VERSION });
    expect(res.status).toBe(409);
  });

  it("POST is rate limited per user (429), GET is not counted", async () => {
    const limited = createApp(
      testConfig({
        termsVersion: VERSION,
        rateLimits: { ...testConfig().rateLimits, consentWrite: { windowMs: 60_000, limit: 2 } },
      }),
      mockVerifier,
    );
    for (let i = 0; i < 5; i++) await request(limited).get("/me/consent").set(authz("alice"));
    expect((await request(limited).post("/me/consent").set(authz("alice")).send({ termsVersion: VERSION })).status).toBe(201);
    expect((await request(limited).post("/me/consent").set(authz("alice")).send({ termsVersion: VERSION })).status).toBe(200);
    expect((await request(limited).post("/me/consent").set(authz("alice")).send({ termsVersion: VERSION })).status).toBe(429);
    expect((await request(limited).post("/me/consent").set(authz("bob")).send({ termsVersion: VERSION })).status).toBe(201);
  });
});

describe("multi-document consent (terms and privacy configured)", () => {
  const as = (u: string) => authz(u === ALICE ? "alice" : "bob");

  it("two document types are recorded independently", async () => {
    const a = appWithBoth();
    const t = await request(a).post("/me/consent").set(as(ALICE)).send({ documentType: "terms", version: "terms-v1" });
    expect(t.status).toBe(201);
    expect(t.body).toMatchObject({ documentType: "terms", version: "terms-v1", termsVersion: "terms-v1" });
    let get = await request(a).get("/me/consent").set(as(ALICE));
    expect(get.body.allCurrentAccepted).toBe(false);

    const p = await request(a).post("/me/consent").set(as(ALICE)).send({ documentType: "privacy", version: "privacy-v1" });
    expect(p.status).toBe(201);
    expect(p.body).toEqual({ documentType: "privacy", version: "privacy-v1", acceptedAt: expect.any(String) }); // no legacy field for privacy
    expect((await request(a).post("/me/consent").set(as(ALICE)).send({ documentType: "privacy", version: "privacy-v1" })).status).toBe(200);

    get = await request(a).get("/me/consent").set(as(ALICE));
    expect(get.body.documents.terms).toMatchObject({ currentVersion: "terms-v1", accepted: true });
    expect(get.body.documents.privacy).toMatchObject({ currentVersion: "privacy-v1", accepted: true });
    expect(get.body.allCurrentAccepted).toBe(true);
    expect(store).toHaveLength(2);
  });

  it("history is preserved across a version change; the new current version needs a new acceptance", async () => {
    await request(appWithBoth("terms-v1")).post("/me/consent").set(as(ALICE)).send({ version: "terms-v1" });
    const v2 = appWithBoth("terms-v2");
    expect((await request(v2).get("/me/consent").set(as(ALICE))).body.accepted).toBe(false);
    expect((await request(v2).post("/me/consent").set(as(ALICE)).send({ version: "terms-v1" })).status).toBe(400); // old version no longer acceptable
    expect((await request(v2).post("/me/consent").set(as(ALICE)).send({ version: "terms-v2" })).status).toBe(201);

    const hist = await request(v2).get("/me/consent/history").set(as(ALICE));
    expect(hist.body.history.map((h: { version: string }) => h.version)).toEqual(["terms-v2", "terms-v1"]);
    expect(store).toHaveLength(2);
  });

  it("rejects unknown document types and versions, a mismatch between version fields, and legacy field on privacy", async () => {
    const a = appWithBoth();
    for (const body of [
      { documentType: "cookies", version: "terms-v1" },
      { documentType: 5, version: "terms-v1" },
      { documentType: "privacy", version: "terms-v1" },
      { documentType: "terms", version: "terms-v9" },
      { documentType: "terms", version: "terms-v1", termsVersion: "terms-v2" },
      { documentType: "privacy", termsVersion: "privacy-v1" },
      { documentType: "privacy" },
    ]) {
      const res = await request(a).post("/me/consent").set(as(ALICE)).send(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect(consentModel.recordConsent).not.toHaveBeenCalled();
  });

  it("forged user ids are ignored and users are isolated", async () => {
    const a = appWithBoth();
    await request(a).post("/me/consent").set(as(ALICE)).send({ documentType: "privacy", version: "privacy-v1", userId: BOB, user_id: BOB });
    expect(consentModel.recordConsent).toHaveBeenCalledWith(ALICE, "privacy-v1", "privacy");
    expect(store.every((r) => r.user_id === ALICE)).toBe(true);
    const bob = await request(a).get("/me/consent/history").set(as(BOB));
    expect(bob.body).toEqual({ history: [] });
    expect(JSON.stringify((await request(a).get("/me/consent/history").set(as(ALICE))).body)).not.toContain(BOB);
  });

  it("401 when unauthenticated", async () => {
    expect((await request(appWithBoth()).post("/me/consent").send({ version: "terms-v1" })).status).toBe(401);
  });
});

describe("privacy version wired through the real app configuration", () => {
  const withPrivacy = createApp(testConfig({ termsVersion: "terms-v1", privacyVersion: "privacy-v1" }), mockVerifier);

  it("GET reports the configured privacy version, and null when it is not configured", async () => {
    const on = await request(withPrivacy).get("/me/consent").set(authz("alice"));
    expect(on.body.documents.privacy).toEqual({ currentVersion: "privacy-v1", accepted: false, acceptedAt: null });
    const off = await request(app).get("/me/consent").set(authz("alice"));
    expect(off.body.documents.privacy.currentVersion).toBeNull();
  });

  it("POST privacy works when configured and is 400 when not", async () => {
    const ok = await request(withPrivacy).post("/me/consent").set(authz("alice")).send({ documentType: "privacy", version: "privacy-v1" });
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({ documentType: "privacy", version: "privacy-v1" });
    const no = await request(app).post("/me/consent").set(authz("alice")).send({ documentType: "privacy", version: "privacy-v1" });
    expect(no.status).toBe(400);
  });
});
