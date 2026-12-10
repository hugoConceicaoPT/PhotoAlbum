import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import fs from "node:fs";
import type { AppConfig } from "../config/env.js";
import { imageModel } from "./mocks.js";

// Decision 6: per-user rate limiting. Real Express app, real multipart parsing, mocked models/Cloudinary.
const { upload, getAlbumSummaries } = vi.hoisted(() => ({
  upload: vi.fn(),
  getAlbumSummaries: vi.fn(),
}));

vi.mock("../models/termsConsent.js", () => ({
  getConsent: vi.fn(async () => undefined),
  recordConsent: vi.fn(async (u: string, v: string) => ({
    consent: { user_id: u, terms_version: v, accepted_at: new Date() },
    created: true,
  })),
}));
vi.mock("../models/albumSummary.js", () => ({ getAlbumSummaries }));
vi.mock("../models/album.js", async () => (await import("./mocks.js")).albumModel);
vi.mock("../models/collection.js", async () => (await import("./mocks.js")).collectionModel);
vi.mock("../models/image.js", async () => (await import("./mocks.js")).imageModel);
vi.mock("cloudinary", () => ({
  v2: {
    config: () => undefined,
    url: () => "https://signed.example/img",
    uploader: { upload, destroy: vi.fn(async () => ({})) },
    api: { resources: vi.fn(async () => ({ resources: [{}] })), delete_folder: vi.fn() },
  },
}));

const { createApp } = await import("../app.js");
const { loadConfig } = await import("../config/env.js");
const { createUserLimiter, createFileBudgetLimiter, FileBudget } = await import("../middleware/userRateLimit.js");
const { ALBUM_A, ALBUM_B, COLL_A, IMG_A, authz, mockVerifier, testConfig } = await import("./helpers.js");

const WINDOW = 60_000;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64"
);
const tempFiles = () => (fs.existsSync("uploads") ? fs.readdirSync("uploads").sort() : []);

/** App with selected per-user limits; every other limit stays far above anything the tests send. */
function appWith(limits: Partial<Record<keyof AppConfig["rateLimits"], number>>, extra: Partial<AppConfig> = {}) {
  const base = testConfig(extra);
  const rateLimits = { ...base.rateLimits };
  for (const [k, limit] of Object.entries(limits) as Array<[keyof AppConfig["rateLimits"], number]>) {
    rateLimits[k] = { windowMs: WINDOW, limit };
  }
  return createApp({ ...base, rateLimits }, mockVerifier);
}

beforeEach(() => {
  vi.clearAllMocks();
  getAlbumSummaries.mockResolvedValue({ total: 0, rows: [] });
  upload.mockImplementation(async () => ({ secure_url: "https://res.example/x", public_id: "collections/Trip/abc" }));
  imageModel.addImage.mockImplementation(async (collection_id: string, _u: string, image_url: string, public_id: string) => ({
    id: "11111111-1111-4111-8111-111111111111",
    collection_id,
    image_url,
    public_id,
  }));
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("approved default values (config)", () => {
  it("uses the decision 6 numbers with 15-minute windows; general IP limit stays 300", () => {
    const r = loadConfig({}).rateLimits;
    const w = 15 * 60_000;
    expect(r.summaries).toEqual({ windowMs: w, limit: 120 });
    expect(r.read).toEqual({ windowMs: w, limit: 600 });
    expect(r.consentWrite).toEqual({ windowMs: w, limit: 20 });
    expect(r.upload).toEqual({ windowMs: w, limit: 30 });
    expect(r.uploadFiles).toEqual({ windowMs: w, limit: 300 });
    expect(r.write).toEqual({ windowMs: w, limit: 60 });
    expect(r.general).toEqual({ windowMs: w, limit: 300 });
    expect(r.authFailure).toEqual({ windowMs: w, limit: 20 });
  });

  it("every per-user limit is overridable through the environment", () => {
    const r = loadConfig({
      RATE_LIMIT_SUMMARIES: "7",
      RATE_LIMIT_READ: "8",
      RATE_LIMIT_CONSENT_WRITE: "9",
      RATE_LIMIT_UPLOAD_FILES: "10",
    }).rateLimits;
    expect([r.summaries.limit, r.read.limit, r.consentWrite.limit, r.uploadFiles.limit]).toEqual([7, 8, 9, 10]);
  });
});

describe("GET /albums/summaries limiter", () => {
  it("allows the limit, then 429 with standard headers and Retry-After; error shape is consistent", async () => {
    const a = appWith({ summaries: 3 });
    for (let i = 0; i < 3; i++) {
      const ok = await request(a).get("/albums/summaries").set(authz("alice"));
      expect(ok.status).toBe(200);
      expect(ok.headers["ratelimit-policy"]).toMatch(/^3;w=60/);
      expect(ok.headers["ratelimit"]).toMatch(/remaining=\d/);
    }
    const res = await request(a).get("/albums/summaries").set(authz("alice"));
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ error: "Too many requests, please try again later" });
    expect(res.headers["retry-after"]).toMatch(/^\d+$/);
    expect(res.headers["ratelimit"]).toMatch(/remaining=0/);
    expect(getAlbumSummaries).toHaveBeenCalledTimes(3); // the handler (database) is not reached when limited
  });

  it("different users have separate buckets, even from the same IP", async () => {
    const a = appWith({ summaries: 2 });
    for (let i = 0; i < 2; i++) await request(a).get("/albums/summaries").set(authz("alice"));
    expect((await request(a).get("/albums/summaries").set(authz("alice"))).status).toBe(429);
    // Same socket address (supertest = 127.0.0.1): Bob is unaffected.
    expect((await request(a).get("/albums/summaries").set(authz("bob"))).status).toBe(200);
  });

  it("the window resets", async () => {
    const base = testConfig();
    const a = createApp({ ...base, rateLimits: { ...base.rateLimits, summaries: { windowMs: 400, limit: 1 } } }, mockVerifier);
    expect((await request(a).get("/albums/summaries").set(authz("alice"))).status).toBe(200);
    expect((await request(a).get("/albums/summaries").set(authz("alice"))).status).toBe(429);
    await new Promise((r) => setTimeout(r, 550));
    expect((await request(a).get("/albums/summaries").set(authz("alice"))).status).toBe(200);
  });

  it("is not counted against the general read budget, and reads are not counted against it", async () => {
    const a = appWith({ summaries: 2, read: 2 });
    for (let i = 0; i < 2; i++) expect((await request(a).get("/albums/summaries").set(authz("alice"))).status).toBe(200);
    for (let i = 0; i < 2; i++) expect((await request(a).get("/albums").set(authz("alice"))).status).toBe(200);
    expect((await request(a).get("/albums/summaries").set(authz("alice"))).status).toBe(429);
    expect((await request(a).get("/albums").set(authz("alice"))).status).toBe(429);
  });
});

describe("other reads: one per-user budget across routes", () => {
  it("GET /albums, /collections, /images/collection/:id and GET /me/consent share one bucket per user", async () => {
    const a = appWith({ read: 4 });
    const alice = authz("alice");
    expect((await request(a).get("/albums").set(alice)).status).toBe(200);
    expect((await request(a).get("/collections").set(alice)).status).toBe(200);
    expect((await request(a).get(`/images/collection/${COLL_A}`).set(alice)).status).toBe(200);
    expect((await request(a).get("/me/consent").set(alice)).status).toBe(200);
    for (const path of ["/albums", "/collections", `/images/collection/${COLL_A}`, "/me/consent"]) {
      expect((await request(a).get(path).set(alice)).status).toBe(429);
    }
    expect((await request(a).get("/albums").set(authz("bob"))).status).toBe(200);
  });

  it("writes are not counted as reads", async () => {
    const a = appWith({ read: 1 });
    for (let i = 0; i < 3; i++) expect((await request(a).post("/albums").set(authz("alice")).send({ name: "x" })).status).toBe(201);
    expect((await request(a).get("/albums").set(authz("alice"))).status).toBe(200);
  });
});

describe("writes: one per-user budget across albums, collections and image deletes", () => {
  it("POST /albums, POST /collections and DELETE /images/:id share one bucket; reads are unaffected", async () => {
    const a = appWith({ write: 3 });
    const alice = authz("alice");
    expect((await request(a).post("/albums").set(alice).send({ name: "x" })).status).toBe(201);
    expect((await request(a).post("/collections").set(alice).send({ album_id: ALBUM_A, name: "c" })).status).toBe(201);
    expect((await request(a).delete(`/images/${IMG_A}`).set(alice)).status).toBe(200);
    expect((await request(a).post("/albums").set(alice).send({ name: "y" })).status).toBe(429);
    expect((await request(a).put(`/collections/${COLL_A}`).set(alice).send({ name: "z" })).status).toBe(429);
    expect((await request(a).delete(`/images/${IMG_A}`).set(alice)).status).toBe(429);
    expect((await request(a).get("/albums").set(alice)).status).toBe(200);
    expect((await request(a).post("/albums").set(authz("bob")).send({ name: "b" })).status).toBe(201);
    void ALBUM_B;
  });
});

describe("consent POST limiter", () => {
  it("POST /me/consent has its own per-user limit; GET /me/consent is not counted against it", async () => {
    const a = appWith({ consentWrite: 2 }, { termsVersion: "v1" });
    for (let i = 0; i < 4; i++) await request(a).get("/me/consent").set(authz("alice"));
    expect((await request(a).post("/me/consent").set(authz("alice")).send({ termsVersion: "v1" })).status).toBe(201);
    expect((await request(a).post("/me/consent").set(authz("alice")).send({ termsVersion: "v1" })).status).toBe(201);
    const limited = await request(a).post("/me/consent").set(authz("alice")).send({ termsVersion: "v1" });
    expect(limited.status).toBe(429);
    expect(limited.headers["retry-after"]).toBeDefined();
    expect((await request(a).post("/me/consent").set(authz("bob")).send({ termsVersion: "v1" })).status).toBe(201);
  });
});

describe("uploads: request limit and file budget", () => {
  const up = (a: ReturnType<typeof appWith>, who: "alice" | "bob", files: number) => {
    let r = request(a).post(`/images/upload/${COLL_A}`).set(authz(who));
    for (let i = 0; i < files; i++) r = r.attach("images", PNG, { filename: `f${i}.png`, contentType: "image/png" });
    return r;
  };

  it("request limit is per user", async () => {
    const a = appWith({ upload: 2 });
    expect((await up(a, "alice", 1)).status).toBe(201);
    expect((await up(a, "alice", 1)).status).toBe(201);
    expect((await up(a, "alice", 1)).status).toBe(429);
    expect((await up(a, "bob", 1)).status).toBe(404); // Bob has his own bucket (and does not own COLL_A)
  });

  it("file budget counts FILES: over-budget request -> 429 + headers, nothing stored, temp files removed, budget not consumed", async () => {
    const a = appWith({ uploadFiles: 3 });
    const before = tempFiles();
    expect((await up(a, "alice", 2)).status).toBe(201); // 2 of 3
    expect(upload).toHaveBeenCalledTimes(2);

    const over = await up(a, "alice", 2); // would be 4 of 3
    expect(over.status).toBe(429);
    expect(over.body).toEqual({ error: "Too many requests, please try again later" });
    expect(over.headers["retry-after"]).toMatch(/^\d+$/);
    expect(over.headers["ratelimit-policy"]).toMatch(/^3;w=60/);
    expect(over.headers["ratelimit"]).toMatch(/limit=3, remaining=1/);
    expect(upload).toHaveBeenCalledTimes(2); // nothing from the rejected request was stored
    expect(tempFiles()).toEqual(before);

    expect((await up(a, "alice", 1)).status).toBe(201); // rejected request did not consume: 3 of 3
    expect((await up(a, "alice", 1)).status).toBe(429);
    expect(tempFiles()).toEqual(before);
  });

  it("file budget is per user", async () => {
    const a = appWith({ uploadFiles: 1 });
    expect((await up(a, "alice", 1)).status).toBe(201);
    expect((await up(a, "alice", 1)).status).toBe(429);
    expect((await up(a, "bob", 1)).status).toBe(404);
  });

  it("FileBudget unit: fixed window resets and cleans up", () => {
    let now = 1_000;
    const b = new FileBudget({ windowMs: 1000, limit: 3 }, () => now);
    expect(b.consume("u", 2)).toMatchObject({ allowed: true, remaining: 1 });
    expect(b.consume("u", 2)).toMatchObject({ allowed: false, remaining: 1 });
    expect(b.consume("other", 3)).toMatchObject({ allowed: true, remaining: 0 });
    now += 1001;
    expect(b.consume("u", 3)).toMatchObject({ allowed: true, remaining: 0 });
  });
});

describe("fail closed: no shared 'anonymous' bucket", () => {
  it("createUserLimiter without req.auth rejects every request with 500 and never counts or serves it", async () => {
    const app = express();
    const handler = vi.fn((_req: express.Request, res: express.Response) => void res.json({ ok: true }));
    app.get("/x", createUserLimiter({ windowMs: WINDOW, limit: 1 }), handler);
    for (let i = 0; i < 4; i++) {
      const res = await request(app).get("/x").set("X-Forwarded-For", `10.0.0.${i}`);
      expect(res.status).toBe(500);
      expect(res.body).toEqual({ error: "Internal server error" });
    }
    expect(handler).not.toHaveBeenCalled();
  });

  it("with req.auth set, users are keyed by id: limit applies per id, and an empty id is rejected", async () => {
    const app = express();
    app.use((req, _res, next) => {
      const who = req.header("x-test-user");
      if (who !== undefined) req.auth = { userId: who };
      next();
    });
    app.get("/x", createUserLimiter({ windowMs: WINDOW, limit: 1 }), (_req, res) => void res.json({ ok: true }));
    expect((await request(app).get("/x").set("x-test-user", "u1")).status).toBe(200);
    expect((await request(app).get("/x").set("x-test-user", "u1")).status).toBe(429);
    expect((await request(app).get("/x").set("x-test-user", "u2")).status).toBe(200);
    expect((await request(app).get("/x").set("x-test-user", "")).status).toBe(500);
  });

  it("file budget without req.auth: 500 and temp files removed", async () => {
    const app = express();
    const multer = (await import("multer")).default;
    const m = multer({ dest: "uploads/" });
    app.post("/x", m.array("images", 2), createFileBudgetLimiter({ windowMs: WINDOW, limit: 5 }), (_req, res) => void res.json({ ok: true }));
    const before = tempFiles();
    const res = await request(app).post("/x").attach("images", PNG, { filename: "a.png", contentType: "image/png" });
    expect(res.status).toBe(500);
    expect(tempFiles()).toEqual(before);
  });

  it("unauthenticated requests are 401 and never reach (or consume) a per-user bucket", async () => {
    const a = appWith({ summaries: 1, read: 1 });
    for (let i = 0; i < 4; i++) expect((await request(a).get("/albums/summaries")).status).toBe(401);
    // Alice still has her full budget: unauthenticated traffic did not use an 'anonymous' bucket.
    expect((await request(a).get("/albums/summaries").set(authz("alice"))).status).toBe(200);
  });
});

describe("spoofed X-Forwarded-For and shared IPs", () => {
  it("per-user limits ignore the client IP entirely: rotating X-Forwarded-For does not evade a user's limit", async () => {
    for (const trustProxy of [0, 1]) {
      const a = appWith({ summaries: 2 }, { trustProxy });
      const codes: number[] = [];
      for (let i = 0; i < 4; i++) {
        codes.push((await request(a).get("/albums/summaries").set(authz("alice")).set("X-Forwarded-For", `198.51.100.${i}`)).status);
      }
      expect(codes).toEqual([200, 200, 429, 429]);
    }
  });

  it("a shared IP does not merge users: two users behind one address each get their own budget", async () => {
    const a = appWith({ summaries: 1 }, { trustProxy: 1 });
    const viaProxy = (who: "alice" | "bob") =>
      request(a).get("/albums/summaries").set(authz(who)).set("X-Forwarded-For", "203.0.113.7");
    expect((await viaProxy("alice")).status).toBe(200);
    expect((await viaProxy("bob")).status).toBe(200);
    expect((await viaProxy("alice")).status).toBe(429);
    expect((await viaProxy("bob")).status).toBe(429);
  });

  it("a user id supplied by the client (headers, query, body) is never the rate-limit identity", async () => {
    const a = appWith({ summaries: 1 });
    expect((await request(a).get("/albums/summaries?userId=bob").set(authz("alice")).set("X-User-Id", "bob")).status).toBe(200);
    // Bob's own budget is untouched by Alice's request that named him.
    expect((await request(a).get("/albums/summaries").set(authz("bob"))).status).toBe(200);
  });

  it("general IP limiter (300 default) at trust proxy 0: a spoofed X-Forwarded-For does not create new buckets", async () => {
    const base = testConfig();
    const a = createApp({ ...base, rateLimits: { ...base.rateLimits, general: { windowMs: WINDOW, limit: 3 } } }, mockVerifier);
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await request(a).get("/").set("X-Forwarded-For", `192.0.2.${i}`)).status);
    expect(codes).toEqual([200, 200, 200, 429, 429]);
  });
});
