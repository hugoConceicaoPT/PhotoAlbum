import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import zlib from "node:zlib";
import http from "node:http";
import type { AddressInfo } from "node:net";

// QA Q2: body-parser errors that carry a 4xx status must be returned as that 4xx, never as 500, and
// without leaking internals.
vi.mock("../models/termsConsent.js", () => ({ getConsent: vi.fn(async () => undefined), recordConsent: vi.fn() }));
vi.mock("../models/album.js", async () => (await import("./mocks.js")).albumModel);
vi.mock("../models/collection.js", async () => (await import("./mocks.js")).collectionModel);
vi.mock("../models/image.js", async () => (await import("./mocks.js")).imageModel);
vi.mock("cloudinary", () => ({
  v2: { config: () => undefined, url: () => "https://signed.example/img", uploader: {}, api: {} },
}));

const { createApp } = await import("../app.js");
const { errorHandler } = await import("../middleware/security.js");
const { authz, mockVerifier, testConfig } = await import("./helpers.js");

const app = createApp(testConfig(), mockVerifier);
beforeEach(() => vi.clearAllMocks());

const JSON_BODY = Buffer.from(JSON.stringify({ name: "ok" }));

/** Raw HTTP request, so the exact bytes and headers reach the server (superagent can alter Buffer bodies). */
async function rawPost(headers: Record<string, string>, body: Buffer): Promise<{ status: number; body: unknown }> {
  const server = http.createServer(app).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  try {
    const { port } = server.address() as AddressInfo;
    return await new Promise((resolve, reject) => {
      const req = http.request(
        { host: "127.0.0.1", port, path: "/albums", method: "POST", headers: { ...headers, "Content-Length": String(body.length) } },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (c: Buffer) => chunks.push(c));
          res.on("end", () => resolve({ status: res.statusCode ?? 0, body: JSON.parse(Buffer.concat(chunks).toString("utf8")) }));
        }
      );
      req.on("error", reject);
      req.end(body);
    });
  } finally {
    await new Promise((r) => server.close(r));
  }
}
const jsonGzip = { "Content-Type": "application/json", "Content-Encoding": "gzip", ...authz("alice") };

describe("errorHandler: body-parser 4xx errors through the real app", () => {
  it("a corrupt gzip body -> 400, not 500, with a fixed message", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await rawPost(jsonGzip, Buffer.from("this is definitely not gzip data"));
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Bad request" });
    expect(err).not.toHaveBeenCalled(); // client error: not logged as a server error
    err.mockRestore();
  });

  it("a truncated gzip body -> 400", async () => {
    const gz = zlib.gzipSync(JSON_BODY);
    const res = await rawPost(jsonGzip, gz.subarray(0, gz.length - 6));
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Bad request" });
  });

  it("an unsupported Content-Encoding -> 415", async () => {
    const res = await rawPost({ ...jsonGzip, "Content-Encoding": "compress" }, JSON_BODY);
    expect(res.status).toBe(415);
    expect(res.body).toEqual({ error: "Unsupported content encoding or media type" });
  });

  it("a valid gzip JSON body is still accepted (positive control for the raw helper)", async () => {
    const res = await rawPost(jsonGzip, zlib.gzipSync(JSON_BODY));
    expect(res.status).toBe(201);
  });

  it("existing mappings are unchanged: malformed JSON 400, oversize 413", async () => {
    const bad = await request(app).post("/albums").set(authz("alice")).set("Content-Type", "application/json").send("{bad");
    expect([bad.status, bad.body]).toEqual([400, { error: "Malformed request body" }]);
    const big = await request(app).post("/albums").set(authz("alice")).send({ name: "x".repeat(200_000) });
    expect([big.status, big.body]).toEqual([413, { error: "Request body too large" }]);
  });
});

describe("errorHandler: unit behaviour", () => {
  function run(err: unknown) {
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
    errorHandler(err, {} as never, res as never, vi.fn());
    return res;
  }

  it("never leaks the error message, type or stack for mapped 4xx errors", () => {
    const secret = "internal detail /srv/app/secret.js";
    for (const status of [400, 415]) {
      const res = run({ status, message: secret, type: "some.type", stack: secret, expose: true });
      const sent = JSON.stringify(res.json.mock.calls[0]![0]);
      expect(sent).not.toContain("secret");
      expect(sent).not.toContain("some.type");
    }
  });

  it("other statuses and unknown errors still produce a generic 500", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (const e of [new Error("boom"), { status: 500, message: "x" }, { status: 404 }, { status: 431 }, { status: "400" }, null, undefined]) {
      const res = run(e);
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({ error: "Internal server error" });
    }
    err.mockRestore();
  });
});
