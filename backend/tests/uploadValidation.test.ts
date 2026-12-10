import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import type { AddressInfo } from "node:net";
import multer from "multer";
import express from "express";
import sharp from "sharp";
import { imageModel } from "./mocks.js";

// REAL multipart HTTP requests against the real Express app and the real Multer. Only Cloudinary (the external
// service) and the database models are test doubles. The double records the bytes the route would upload.
const { upload } = vi.hoisted(() => ({ upload: vi.fn() }));

vi.mock("../models/termsConsent.js", () => ({ getConsent: vi.fn(), recordConsent: vi.fn() }));
vi.mock("../models/album.js", async () => (await import("./mocks.js")).albumModel);
vi.mock("../models/collection.js", async () => (await import("./mocks.js")).collectionModel);
vi.mock("../models/image.js", async () => (await import("./mocks.js")).imageModel);
vi.mock("cloudinary", () => ({
  v2: {
    config: () => undefined,
    url: () => "https://signed.example/img",
    uploader: { upload, destroy: vi.fn(async () => ({})) },
    api: { resources: vi.fn(), delete_folder: vi.fn() },
  },
}));

const { createApp } = await import("../app.js");
const { COLL_A, authz, mockVerifier, testConfig } = await import("./helpers.js");
const {
  AGGREGATE_OVERHEAD_BYTES,
  FIXED_UPLOAD_LIMITS,
  MAX_UPLOAD_FILES,
  UPLOAD_FIELD_NAME,
  maxRequestBytes,
  requestSizeGuard,
  uploadLimits,
} = await import("../middleware/uploadLimits.js");
const fx = await import("./imageFixtures.js");

const TEN_MIB = 10 * 1024 * 1024;
const SMALL = 2048; // per-file limit used by the aggregate-size tests so request bodies stay small
const app = createApp(testConfig(), async (t) => mockVerifier(t)); // default limits: 10 MiB
const smallApp = createApp(testConfig({ maxUploadBytes: SMALL }), async (t) => mockVerifier(t));

const tempFiles = () => (fs.existsSync("uploads") ? fs.readdirSync("uploads").sort() : []);
const post = (target = app) => request(target).post(`/images/upload/${COLL_A}`).set(authz("alice"));
let before: string[];
let captured: Array<{ path: string; options: Record<string, unknown>; bytes: Buffer }>;

beforeEach(() => {
  vi.clearAllMocks();
  before = tempFiles();
  captured = [];
  upload.mockImplementation(async (p: string, options: Record<string, unknown>) => {
    captured.push({ path: p, options, bytes: fs.readFileSync(p) }); // the file exists until the route cleans up
    return { secure_url: "https://res.example/stored", public_id: `collections/Trip/${captured.length}` };
  });
  imageModel.addImage.mockImplementation(async (collection_id: string, _u: string, image_url: string, public_id: string) => ({
    id: "11111111-1111-4111-8111-111111111111",
    collection_id,
    image_url,
    public_id,
  }));
});

const png = (w = 16, h = 16) => fx.makeImage("png", { width: w, height: h });
const expectRejected = (res: { status: number; body: unknown }, status: number, error: string) => {
  expect(res.status).toBe(status);
  expect(res.body).toEqual({ error });
  expect(upload).not.toHaveBeenCalled();
  expect(imageModel.addImage).not.toHaveBeenCalled();
  expect(tempFiles()).toEqual(before);
};

// ---------------------------------------------------------------------------------------------------------
describe("approved Multer limits (decision 7)", () => {
  it("the configured values are exactly the approved ones", () => {
    expect(TEN_MIB).toBe(10_485_760);
    expect(app).toBeDefined();
    expect(uploadLimits(TEN_MIB)).toEqual({
      fileSize: 10 * 1024 * 1024,
      files: 10,
      parts: 11,
      fields: 0,
      fieldSize: 1024,
      fieldNameSize: 32,
      headerPairs: 20,
    });
    expect(UPLOAD_FIELD_NAME).toBe("images");
    expect(MAX_UPLOAD_FILES).toBe(10);
    expect(AGGREGATE_OVERHEAD_BYTES).toBe(64 * 1024);
    expect(maxRequestBytes(TEN_MIB)).toBe(10 * TEN_MIB + 64 * 1024);
  });

  it("fileSize: a file of exactly the limit passes Multer, one byte more is 413", async () => {
    const atLimit = Buffer.concat([await png(), Buffer.alloc(SMALL - (await png()).length, 7)]);
    expect(atLimit.length).toBe(SMALL);
    const ok = await post(smallApp).attach("images", atLimit, { filename: "a.png", contentType: "image/png" });
    expect(ok.status).toBe(201); // PNG followed by padding: sanitized by the re-encode
    expect(tempFiles()).toEqual(before);
    const over = await post(smallApp).attach("images", Buffer.concat([atLimit, Buffer.from([7])]), { filename: "a.png", contentType: "image/png" });
    expect(over.status).toBe(413);
    expect(over.body).toEqual({ error: "File too large" });
    expect(tempFiles()).toEqual(before);
  });

  it("fileSize 10 MiB with the production default: 10 MiB + 1 byte is 413 and leaves no temp file", async () => {
    const big = Buffer.concat([await png(), Buffer.alloc(TEN_MIB + 1)]);
    const res = await post().attach("images", big, { filename: "big.png", contentType: "image/png" });
    expectRejected(res, 413, "File too large");
  });

  it("files: 10 files are accepted, 11 are rejected (400) and nothing is stored", async () => {
    const data = await png();
    let r = post();
    for (let i = 0; i < 10; i++) r = r.attach("images", data, { filename: `p${i}.png`, contentType: "image/png" });
    const ok = await r;
    expect(ok.status).toBe(201);
    expect(upload).toHaveBeenCalledTimes(10);
    expect(tempFiles()).toEqual(before);
    vi.clearAllMocks();
    let r2 = post();
    for (let i = 0; i < 11; i++) r2 = r2.attach("images", data, { filename: `p${i}.png`, contentType: "image/png" });
    expectRejected(await r2, 400, "Invalid upload");
  });

  it("fields: a single text field is rejected, even with a valid image", async () => {
    expectRejected(await post().field("note", "hello").attach("images", await png(), { filename: "a.png", contentType: "image/png" }), 400, "Invalid upload");
  });

  it("too many text parts (a form made of 30 text fields) is rejected", async () => {
    let r = post();
    for (let i = 0; i < 30; i++) r = r.field(`f${i}`, "x");
    expectRejected(await r, 400, "Invalid upload");
  });

  it("unexpected fields: a field with a long name, a field with a long value, a bracketed name", async () => {
    expectRejected(await post().field("n".repeat(33), "x"), 400, "Invalid upload");
    expectRejected(await post().field("note", "x".repeat(1025)), 400, "Invalid upload");
    expectRejected(await post().field("images[0]", "x"), 400, "Invalid upload");
  });

  it("wrong file field name: rejected (400), for several names", async () => {
    for (const name of ["image", "file", "files", "Images", "images ", "images[]", "photo", "n".repeat(33)]) {
      expectRejected(await post().attach(name, await png(), { filename: "a.png", contentType: "image/png" }), 400, "Invalid upload");
    }
  });

  it("an image part with the right name followed by one with a wrong name rejects the whole request", async () => {
    const res = await post()
      .attach("images", await png(), { filename: "a.png", contentType: "image/png" })
      .attach("other", await png(), { filename: "b.png", contentType: "image/png" });
    expectRejected(res, 400, "Invalid upload");
  });

  it("oversized multipart part headers: a part header line of 40 KiB is rejected with 400, not 500", async () => {
    const body = Buffer.concat([
      Buffer.from(`--B\r\nContent-Disposition: form-data; name="images"; filename="a.png"\r\nContent-Type: image/png\r\nX-Pad: ${"a".repeat(40_000)}\r\n\r\n`),
      await png(),
      Buffer.from("\r\n--B--\r\n"),
    ]);
    const res = await post().set("Content-Type", "multipart/form-data; boundary=B").send(body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Invalid upload" });
    expect(upload).not.toHaveBeenCalled();
    expect(tempFiles()).toEqual(before);
  });

  it("headerPairs (FINDING): the installed busboy 1.6.0 ignores limits.headerPairs, so a part with 40 headers is still accepted; its hard limits are 2000 pairs and 16 KiB per part", async () => {
    const extra = Array.from({ length: 40 }, (_v, i) => `X-H${i}: v`).join("\r\n");
    const body = Buffer.concat([
      Buffer.from(`--B\r\nContent-Disposition: form-data; name="images"; filename="a.png"\r\nContent-Type: image/png\r\n${extra}\r\n\r\n`),
      await png(),
      Buffer.from("\r\n--B--\r\n"),
    ]);
    const res = await post().set("Content-Type", "multipart/form-data; boundary=B").send(body);
    // Observed on busboy 1.6.0 (multer 2.5.0): the configured headerPairs: 20 has no effect (busboy uses its own
    // MAX_HEADER_PAIRS = 2000 and MAX_HEADER_SIZE = 16 KiB). If a future busboy enforces the limit this becomes 400.
    expect([201, 400]).toContain(res.status);
    expect(res.status).toBe(201);
    expect(captured).toHaveLength(1);
    expect(tempFiles()).toEqual(before);
  });

  it("malformed multipart bodies (no boundary, broken framing, truncated) give 400, never 500, and leave no temp file", async () => {
    const noBoundary = await post().set("Content-Type", "multipart/form-data").send("garbage");
    expectRejected(noBoundary, 400, "Invalid upload");
    const truncated = await post()
      .set("Content-Type", "multipart/form-data; boundary=B")
      .send(Buffer.concat([Buffer.from('--B\r\nContent-Disposition: form-data; name="images"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n'), (await png()).subarray(0, 20)]));
    expect(truncated.status).toBe(400);
    expect(upload).not.toHaveBeenCalled();
    expect(tempFiles()).toEqual(before);
  });
});

// Each configured limit, proved against a real Multer instance built from the SAME values (the route's
// own instance reports every limit as 400/413, so this identifies which limit fired). Where another limit
// would trip first (fields: 0 stops every text part), that one limit is relaxed in the probe only.
describe("each Multer limit fires (probe app built from the approved values)", () => {
  const probe = (limits: Record<string, number>) => {
    const a = express();
    a.post("/", multer({ dest: "uploads/", limits: limits as never }).array(UPLOAD_FIELD_NAME, MAX_UPLOAD_FILES), (_req, res) => res.json({ ok: true }));
    a.use((err: { code?: string }, _req: express.Request, res: express.Response, _next: express.NextFunction) => res.status(400).json({ code: err.code }));
    return a;
  };
  const base = uploadLimits(SMALL);
  const codeOf = async (a: express.Express, build: (r: request.Test) => request.Test) => (await build(request(a).post("/"))).body.code as string;

  it("LIMIT_FILE_SIZE, LIMIT_FILE_COUNT, LIMIT_FIELD_COUNT, LIMIT_UNEXPECTED_FILE", async () => {
    const a = probe(base);
    expect(await codeOf(a, (r) => r.attach("images", Buffer.alloc(SMALL + 1), "a.png"))).toBe("LIMIT_FILE_SIZE");
    expect(await codeOf(a, (r) => Array.from({ length: 11 }).reduce<request.Test>((q, _x, i) => q.attach("images", Buffer.alloc(4), `a${i}.png`), r))).toBe("LIMIT_FILE_COUNT");
    expect(await codeOf(a, (r) => r.field("a", "b"))).toBe("LIMIT_FIELD_COUNT");
    expect(await codeOf(a, (r) => r.attach("other", Buffer.alloc(4), "a.png"))).toBe("LIMIT_UNEXPECTED_FILE");
  });

  it("LIMIT_PART_COUNT (12 text parts, field limit relaxed), LIMIT_FIELD_KEY (33-byte name), LIMIT_FIELD_VALUE (1025 bytes)", async () => {
    const relaxed = probe({ ...base, fields: 100 });
    expect(await codeOf(relaxed, (r) => Array.from({ length: 12 }).reduce<request.Test>((q, _x, i) => q.field(`f${i}`, "x"), r))).toBe("LIMIT_PART_COUNT");
    expect(await codeOf(relaxed, (r) => r.field("n".repeat(33), "x"))).toBe("LIMIT_FIELD_KEY");
    expect(await codeOf(relaxed, (r) => r.field("note", "x".repeat(1025)))).toBe("LIMIT_FIELD_VALUE");
    // At the limit: 11 text parts, a 32-byte name and a 1024-byte value are still accepted by Multer.
    const ok = await request(relaxed).post("/").field("n".repeat(32), "x".repeat(1024));
    expect(ok.status).toBe(200);
    let r = request(relaxed).post("/");
    for (let i = 0; i < 11; i++) r = r.field(`f${i}`, "x");
    expect((await r).status).toBe(200);
  });

  it("parts: 11 parts are the ceiling in the approved set (12 parts are over it), and fields: 0 means every text part is refused", () => {
    expect(FIXED_UPLOAD_LIMITS.parts).toBe(11);
    expect(FIXED_UPLOAD_LIMITS.fields).toBe(0);
    expect(FIXED_UPLOAD_LIMITS.files + 1).toBe(FIXED_UPLOAD_LIMITS.parts);
  });
});

// ---------------------------------------------------------------------------------------------------------
describe("aggregate request size and missing or false Content-Length", () => {
  let server: http.Server;
  let port: number;
  beforeAll(async () => {
    server = http.createServer(smallApp);
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(async () => {
    await new Promise<void>((r) => server.close(() => r()));
  });

  const MAX = maxRequestBytes(SMALL); // 86,016 bytes for a 2048-byte per-file limit
  const baseHeaders = (extra: string) =>
    `POST /images/upload/${COLL_A} HTTP/1.1\r\nHost: x\r\nAuthorization: Bearer token-alice\r\nContent-Type: multipart/form-data; boundary=B\r\nConnection: close\r\n${extra}\r\n`;

  /** Sends raw bytes and returns everything the server answers until it closes the connection. */
  const raw = (chunks: Buffer[], waitMs = 3000) =>
    new Promise<string>((resolve) => {
      const s = net.connect(port, "127.0.0.1");
      let out = "";
      s.on("data", (d) => (out += d.toString("latin1")));
      s.on("error", () => resolve(out));
      s.on("close", () => resolve(out));
      s.setTimeout(waitMs, () => s.destroy());
      s.on("connect", () => {
        for (const c of chunks) s.write(c);
      });
      // The client half-closes after sending so a body shorter than declared ends the request.
    });
  const status = (response: string) => Number(/^HTTP\/1\.1 (\d{3})/.exec(response)?.[1]);

  const chunked = (body: Buffer, chunkSize = 4096) =>
    new Promise<{ status: number; body: string }>((resolve, reject) => {
      const req = http.request(
        { host: "127.0.0.1", port, method: "POST", path: `/images/upload/${COLL_A}`, headers: { Authorization: "Bearer token-alice", "Content-Type": "multipart/form-data; boundary=B", "Transfer-Encoding": "chunked" } },
        (res) => {
          let b = "";
          res.on("data", (d) => (b += d));
          res.on("end", () => resolve({ status: res.statusCode ?? 0, body: b }));
        }
      );
      req.on("error", (e) => reject(e));
      for (let i = 0; i < body.length; i += chunkSize) {
        if (req.destroyed) break;
        req.write(body.subarray(i, i + chunkSize));
      }
      if (!req.destroyed) req.end();
    });

  const multipartBody = (parts: Array<{ name: string; filename: string; type: string; data: Buffer }>) =>
    Buffer.concat([
      ...parts.flatMap((p) => [
        Buffer.from(`--B\r\nContent-Disposition: form-data; name="${p.name}"; filename="${p.filename}"\r\nContent-Type: ${p.type}\r\n\r\n`),
        p.data,
        Buffer.from("\r\n"),
      ]),
      Buffer.from("--B--\r\n"),
    ]);

  it("Content-Length above files x fileSize + 64 KiB is 413 before Multer reads anything", async () => {
    const res = await raw([Buffer.from(baseHeaders(`Content-Length: ${MAX + 1}\r\n`))]);
    expect(status(res)).toBe(413);
    expect(res).toContain('{"error":"Request too large"}');
    expect(upload).not.toHaveBeenCalled();
    expect(tempFiles()).toEqual(before);
  });

  it("an absurd Content-Length (10^12) is 413 as well; the approved 10 x 10 MiB + 64 KiB ceiling for the real default", async () => {
    const res = await raw([Buffer.from(baseHeaders(`Content-Length: 1000000000000\r\n`))]);
    expect(status(res)).toBe(413);
    expect(maxRequestBytes(TEN_MIB)).toBe(104_857_600 + 65_536);
  });

  it("the guard boundary: exactly the maximum passes, one byte more is refused (middleware level)", () => {
    const guard = requestSizeGuard(SMALL);
    const run = (cl: string) => {
      const next = vi.fn();
      const res = { set: vi.fn().mockReturnThis(), status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
      guard({ headers: { "content-length": cl } } as never, res as never, next);
      return { next, res };
    };
    expect(run(String(MAX)).next).toHaveBeenCalledOnce();
    const over = run(String(MAX + 1));
    expect(over.next).not.toHaveBeenCalled();
    expect(over.res.status).toHaveBeenCalledWith(413);
    const bad = run("12abc");
    expect(bad.next).not.toHaveBeenCalled();
    expect(bad.res.status).toHaveBeenCalledWith(400);
  });

  it("an invalid Content-Length value never reaches the route (the HTTP parser answers 400)", async () => {
    const res = await raw([Buffer.from(baseHeaders("Content-Length: abc\r\n"))]);
    expect(status(res)).toBe(400);
    expect(upload).not.toHaveBeenCalled();
    expect(tempFiles()).toEqual(before);
  });

  it("two conflicting Content-Length headers are refused by the parser", async () => {
    const res = await raw([Buffer.from(baseHeaders("Content-Length: 10\r\nContent-Length: 20\r\n"))]);
    expect(status(res)).toBe(400);
    expect(tempFiles()).toEqual(before);
  });

  it("a Content-Length SMALLER than the real body: only the declared bytes are read, the upload fails cleanly (400)", async () => {
    const body = multipartBody([{ name: "images", filename: "a.png", type: "image/png", data: await png() }]);
    const res = await raw([Buffer.from(baseHeaders(`Content-Length: 30\r\n`)), body]);
    expect(status(res)).toBe(400);
    expect(upload).not.toHaveBeenCalled();
    expect(tempFiles()).toEqual(before);
  });

  it("a Content-Length LARGER than the bytes actually sent (client stalls then disconnects): nothing stored, no temp file", async () => {
    const body = multipartBody([{ name: "images", filename: "a.png", type: "image/png", data: await png() }]);
    await new Promise<void>((resolve) => {
      const s = net.connect(port, "127.0.0.1");
      s.on("connect", () => {
        s.write(baseHeaders(`Content-Length: ${body.length + 5000}\r\n`));
        s.write(body.subarray(0, body.length - 20));
        setTimeout(() => {
          s.destroy();
          resolve();
        }, 150);
      });
      s.on("error", () => resolve());
    });
    await new Promise((r) => setTimeout(r, 300));
    expect(upload).not.toHaveBeenCalled();
    expect(tempFiles()).toEqual(before);
  });

  it("NO Content-Length (chunked), a valid small upload: accepted (201)", async () => {
    const res = await chunked(multipartBody([{ name: "images", filename: "a.png", type: "image/png", data: await png() }]));
    expect(res.status).toBe(201);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(tempFiles()).toEqual(before);
  });

  it("NO Content-Length (chunked), endless junk before the first boundary: cut off with 413 at the aggregate maximum", async () => {
    const junk = Buffer.alloc(MAX + 50_000, 0x41);
    const res = await chunked(junk, 8192);
    expect(res.status).toBe(413);
    await new Promise((r) => setTimeout(r, 1500));
    expect(upload).not.toHaveBeenCalled();
    expect(tempFiles()).toEqual(before);
  });

  it("NO Content-Length (chunked): a file over the per-file limit is still 413 'File too large' (Multer limit applies)", async () => {
    const body = multipartBody([{ name: "images", filename: "a.png", type: "image/png", data: Buffer.concat([await png(), Buffer.alloc(SMALL + 10)]) }]);
    const res = await chunked(body);
    expect(res.status).toBe(413);
    expect(res.body).toContain("File too large");
    expect(tempFiles()).toEqual(before);
  });

  it("NO Content-Length (chunked): 11 files and an extra text field are still 400", async () => {
    const part = { name: "images", filename: "a.png", type: "image/png", data: await png() };
    const eleven = await chunked(multipartBody(Array.from({ length: 11 }, () => part)));
    expect(eleven.status).toBe(400);
    const withField = await chunked(Buffer.concat([Buffer.from('--B\r\nContent-Disposition: form-data; name="x"\r\n\r\ny\r\n'), multipartBody([part])]));
    expect(withField.status).toBe(400);
    expect(upload).not.toHaveBeenCalled();
    expect(tempFiles()).toEqual(before);
  });

  it("an unauthenticated request is refused before the size guard or Multer (401), also with a huge Content-Length", async () => {
    const res = await raw([Buffer.from(baseHeaders(`Content-Length: ${MAX + 1}\r\n`).replace("Authorization: Bearer token-alice\r\n", ""))]);
    expect(status(res)).toBe(401);
  });
});

// ---------------------------------------------------------------------------------------------------------
describe("content validation over HTTP", () => {
  it("MIME versus magic bytes: PNG declared as JPEG, JPEG declared as PNG, GIF as WebP are rejected (400)", async () => {
    expectRejected(await post().attach("images", await png(), { filename: "a.jpg", contentType: "image/jpeg" }), 400, "Invalid image file");
    expectRejected(await post().attach("images", await fx.makeImage("jpeg"), { filename: "a.png", contentType: "image/png" }), 400, "Invalid image file");
    expectRejected(await post().attach("images", await fx.makeImage("gif"), { filename: "a.webp", contentType: "image/webp" }), 400, "Invalid image file");
  });

  it("SVG: declared as SVG (400 at the filter), declared as PNG with a .png name (400 by content), with an .svg name (400)", async () => {
    expectRejected(await post().attach("images", fx.SVG, { filename: "a.svg", contentType: "image/svg+xml" }), 400, "Invalid upload");
    expectRejected(await post().attach("images", fx.SVG, { filename: "a.png", contentType: "image/png" }), 400, "Invalid image file");
    expectRejected(await post().attach("images", fx.SVG, { filename: "a.svg", contentType: "image/png" }), 400, "Invalid upload");
    expectRejected(await post().attach("images", fx.SVG, { filename: "a.svg", contentType: "application/octet-stream" }), 400, "Invalid upload");
  });

  it("unsupported extensions are refused even for a genuine PNG (400), and the file never reaches the disk", async () => {
    for (const name of ["a.exe", "a.php", "a.html", "a.bmp", "a.tiff", "a.png.exe", "a.heic"]) {
      expectRejected(await post().attach("images", await png(), { filename: name, contentType: "image/png" }), 400, "Invalid upload");
    }
  });

  it("unsupported formats with an allowed name and type: BMP, TIFF, HTML, empty file (400)", async () => {
    expectRejected(await post().attach("images", Buffer.from("BM" + "\0".repeat(60)), { filename: "a.png", contentType: "image/png" }), 400, "Invalid image file");
    expectRejected(await post().attach("images", Buffer.concat([Buffer.from([0x49, 0x49, 0x2a, 0x00]), Buffer.alloc(60)]), { filename: "a.png", contentType: "image/png" }), 400, "Invalid image file");
    expectRejected(await post().attach("images", Buffer.from("<html></html>"), { filename: "a.png", contentType: "image/png" }), 400, "Invalid image file");
    expectRejected(await post().attach("images", Buffer.alloc(0), { filename: "a.png", contentType: "image/png" }), 400, "Invalid image file");
  });

  it.each(["png", "jpeg", "webp", "gif"] as const)("%s: a truncated file and a garbled file are rejected (400) and nothing is stored", async (fmt) => {
    const full = await fx.makeImage(fmt, { width: 300, height: 200 });
    const type = `image/${fmt}`;
    expectRejected(await post().attach("images", full.subarray(0, Math.floor(full.length / 2)), { filename: `a.${fmt}`, contentType: type }), 400, "Invalid image file");
    const garbled = Buffer.concat([full.subarray(0, 30), Buffer.from(Array.from({ length: 800 }, (_v, i) => (i * 131 + 7) % 256))]);
    expectRejected(await post().attach("images", garbled, { filename: `a.${fmt}`, contentType: type }), 400, "Invalid image file");
  });

  it("decompression bombs (tiny files declaring huge dimensions) are rejected (400) without decoding", async () => {
    const small = await fx.makeImage("jpeg", { width: 64, height: 64 });
    const gifSmall = await fx.makeImage("gif", { width: 16, height: 16 });
    const bombs: Array<[Buffer, string, string]> = [
      [fx.bombPng(60_000, 60_000), "a.png", "image/png"],
      [fx.bombPng(8_001, 10), "a.png", "image/png"],
      [fx.bombPng(7_000, 6_000), "a.png", "image/png"],
      [fx.bombJpeg(small, 20_000, 20_000), "a.jpg", "image/jpeg"],
      [fx.bombGif(gifSmall, 60_000, 60_000), "a.gif", "image/gif"],
    ];
    for (const [data, filename, contentType] of bombs) {
      expect(data.length).toBeLessThan(5000);
      expectRejected(await post().attach("images", data, { filename, contentType }), 400, "Invalid image file");
    }
  });

  it("one bad file among valid ones: nothing is uploaded at all (validation finishes before any upload), no temp file left", async () => {
    const res = await post()
      .attach("images", await png(), { filename: "ok1.png", contentType: "image/png" })
      .attach("images", await png(), { filename: "ok2.png", contentType: "image/png" })
      .attach("images", (await png()).subarray(0, 30), { filename: "bad.png", contentType: "image/png" });
    expectRejected(res, 400, "Invalid image file");
  });

  it.each([
    ["PNG + script", "png", fx.SCRIPT_PAYLOAD, "image/png"],
    ["PNG + ZIP", "png", fx.ZIP_PAYLOAD, "image/png"],
    ["JPEG + script", "jpeg", fx.SCRIPT_PAYLOAD, "image/jpeg"],
    ["JPEG + ZIP", "jpeg", fx.ZIP_PAYLOAD, "image/jpeg"],
    ["GIF + script", "gif", fx.SCRIPT_PAYLOAD, "image/gif"],
  ] as const)("polyglot %s: the bytes that are uploaded carry no payload", async (_n, fmt, payload, type) => {
    const input = Buffer.concat([await fx.makeImage(fmt, { width: 64, height: 64 }), payload]);
    const res = await post().attach("images", input, { filename: `a.${fmt}`, contentType: type });
    if (res.status === 201) {
      expect(captured).toHaveLength(1);
      const out = captured[0]!.bytes;
      expect(out.includes("POLYGLOT")).toBe(false);
      expect(out.includes("<script")).toBe(false);
      expect(out.includes(Buffer.from([0x50, 0x4b, 0x03, 0x04]))).toBe(false);
      expect(out.length).toBeLessThan(input.length + 2048);
    } else {
      expect(res.status).toBe(400); // rejecting is acceptable too
    }
    expect(tempFiles()).toEqual(before);
  });

  it("EXIF, GPS, XMP and ICC never leave the server; the uploaded bytes are the sanitized re-encode", async () => {
    for (const fmt of ["jpeg", "png", "webp"] as const) {
      captured = [];
      const input = await fx.makeImage(fmt, { metadata: true, width: 64, height: 32 });
      expect(input.includes(fx.MARKERS.make)).toBe(true);
      const res = await post().attach("images", input, { filename: `a.${fmt}`, contentType: `image/${fmt}` });
      expect(res.status).toBe(201);
      const out = captured[0]!.bytes;
      for (const m of Object.values(fx.MARKERS)) expect(out.includes(m)).toBe(false);
      const meta = await sharp(out).metadata();
      expect([meta.exif, meta.xmp, meta.iptc, meta.icc]).toEqual([undefined, undefined, undefined, undefined]);
      expect(out.equals(input)).toBe(false);
    }
  });

  it("orientation is corrected before the metadata is dropped (EXIF orientation 6: 40x20 becomes 20x40)", async () => {
    const res = await post().attach("images", await fx.makeImage("jpeg", { orientation: 6, metadata: true }), { filename: "a.jpg", contentType: "image/jpeg" });
    expect(res.status).toBe(201);
    const meta = await sharp(captured[0]!.bytes).metadata();
    expect([meta.width, meta.height, meta.orientation]).toEqual([20, 40, undefined]);
  });

  it("the stored type and extension come from the DETECTED content, not from the client name or MIME", async () => {
    // A PNG named .jpeg: the extension is allowed, the declared MIME matches the content (png), the temp name uses .png.
    const res = await post().attach("images", await png(), { filename: "holiday.jpeg", contentType: "image/png" });
    expect(res.status).toBe(201);
    expect(captured[0]!.path.endsWith(".sanitized.png")).toBe(true);
    await expect(sharp(captured[0]!.bytes).metadata()).resolves.toMatchObject({ format: "png" });
    captured = [];
    const jpg = await post().attach("images", await fx.makeImage("jpeg"), { filename: "x.gif", contentType: "image/jpeg" });
    expect(jpg.status).toBe(201);
    expect(captured[0]!.path.endsWith(".sanitized.jpg")).toBe(true);
    expect((await sharp(captured[0]!.bytes).metadata()).format).toBe("jpeg");
  });

  it("an animated GIF stays an animated GIF in the uploaded original", async () => {
    const res = await post().attach("images", await fx.makeAnimatedGif(30, 20, 3), { filename: "a.gif", contentType: "image/gif" });
    expect(res.status).toBe(201);
    expect((await sharp(captured[0]!.bytes, { animated: true }).metadata()).pages).toBe(3);
  });

  it("the client file name never appears in the upload path, options, response body or response headers", async () => {
    const names = ["../../etc/passwd.png", 'we"ird name\r\nX-Injected: 1.png', "CLIENTNAME-9d2e.png", "ünïcødé-9d2e.png", "C:\\Users\\x\\CLIENTNAME-9d2e.png"];
    for (const filename of names) {
      captured = [];
      const res = await post().attach("images", await png(), { filename, contentType: "image/png" });
      expect([201, 400]).toContain(res.status);
      if (res.status === 201) {
        const probe = ["passwd", "ird name", "CLIENTNAME", "ünï", "Users", "Injected"];
        const seen = JSON.stringify([captured[0]!.path, captured[0]!.options, res.body, res.headers]);
        for (const p of probe) expect(seen).not.toContain(p);
        expect(res.headers["x-injected"]).toBeUndefined();
        expect(res.headers["content-disposition"]).toBeUndefined();
      }
      expect(tempFiles()).toEqual(before);
    }
  });

  it("the temp file name is the Multer-generated name plus an extension from the detected type", async () => {
    await post().attach("images", await png(), { filename: "mine.png", contentType: "image/png" });
    expect(captured[0]!.path).toMatch(/^uploads[\\/][0-9a-f]{32}\.sanitized\.png$/);
  });
});

// ---------------------------------------------------------------------------------------------------------
describe("temp-file cleanup on every path", () => {
  it("after success, validation failure, Multer failure, Cloudinary failure and database failure the uploads/ directory is unchanged", async () => {
    const ok = await png();
    expect((await post().attach("images", ok, { filename: "a.png", contentType: "image/png" })).status).toBe(201);
    expect(tempFiles()).toEqual(before);

    expect((await post().attach("images", ok.subarray(0, 20), { filename: "a.png", contentType: "image/png" })).status).toBe(400);
    expect(tempFiles()).toEqual(before);

    expect((await post().field("x", "y").attach("images", ok, { filename: "a.png", contentType: "image/png" })).status).toBe(400);
    expect(tempFiles()).toEqual(before);

    upload.mockRejectedValueOnce(new Error("provider down"));
    expect((await post().attach("images", ok, { filename: "a.png", contentType: "image/png" })).status).toBe(500);
    expect(tempFiles()).toEqual(before);

    imageModel.addImage.mockRejectedValueOnce(new Error("db down"));
    expect((await post().attach("images", ok, { filename: "a.png", contentType: "image/png" }).attach("images", ok, { filename: "b.png", contentType: "image/png" })).status).toBe(500);
    expect(tempFiles()).toEqual(before);
  });

  it("another user's collection: 404 before any decoding, temp files removed", async () => {
    const res = await request(app).post(`/images/upload/${COLL_A}`).set(authz("bob")).attach("images", await png(), { filename: "a.png", contentType: "image/png" });
    expectRejected(res, 404, "Collection not found");
  });
});
