import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import fs from "node:fs";
import { imageModel } from "./mocks.js";

// Proves files are processed and uploaded one at a time. The real pipeline still runs; the wrapper only
// records how many calls are in flight and in which order.
const { upload, trace } = vi.hoisted(() => ({
  upload: vi.fn(),
  trace: { active: 0, maxActive: 0, events: [] as string[] },
}));

vi.mock("../models/termsConsent.js", () => ({ getConsent: vi.fn(), recordConsent: vi.fn() }));
vi.mock("../models/album.js", async () => (await import("./mocks.js")).albumModel);
vi.mock("../models/collection.js", async () => (await import("./mocks.js")).collectionModel);
vi.mock("../models/image.js", async () => (await import("./mocks.js")).imageModel);
vi.mock("cloudinary", () => ({
  v2: { config: () => undefined, url: () => "https://signed.example/img", uploader: { upload, destroy: vi.fn() }, api: { resources: vi.fn(), delete_folder: vi.fn() } },
}));
vi.mock("../imageProcessing/index.js", async (importOriginal) => {
  const real = await importOriginal<typeof import("../imageProcessing/index.js")>();
  return {
    ...real,
    processImage: async (...args: Parameters<typeof real.processImage>) => {
      trace.active++;
      trace.maxActive = Math.max(trace.maxActive, trace.active);
      trace.events.push("process:start");
      try {
        return await real.processImage(...args);
      } finally {
        trace.events.push("process:end");
        trace.active--;
      }
    },
  };
});

const { createApp } = await import("../app.js");
const { COLL_A, authz, mockVerifier, testConfig } = await import("./helpers.js");
const { makeImage } = await import("./imageFixtures.js");
const app = createApp(testConfig(), async (t) => mockVerifier(t));
const tempFiles = () => (fs.existsSync("uploads") ? fs.readdirSync("uploads").sort() : []);

beforeEach(() => {
  vi.clearAllMocks();
  trace.active = 0;
  trace.maxActive = 0;
  trace.events = [];
  let inFlight = 0;
  upload.mockImplementation(async () => {
    inFlight++;
    trace.events.push(`upload:start(${inFlight})`);
    await new Promise((r) => setTimeout(r, 10));
    trace.events.push("upload:end");
    inFlight--;
    return { secure_url: "https://res.example/x", public_id: "collections/Trip/x" };
  });
  imageModel.addImage.mockImplementation(async (c: string, _u: string, url: string, pid: string) => ({ id: "1", collection_id: c, image_url: url, public_id: pid }));
});

describe("sequential processing", () => {
  it("10 images in one request: never more than one decode and one upload in flight; all validated before the first upload", async () => {
    const before = tempFiles();
    const png = await makeImage("png", { width: 200, height: 200 });
    let r = request(app).post(`/images/upload/${COLL_A}`).set(authz("alice"));
    for (let i = 0; i < 10; i++) r = r.attach("images", png, { filename: `p${i}.png`, contentType: "image/png" });
    const res = await r;
    expect(res.status).toBe(201);
    expect(trace.maxActive).toBe(1);
    expect(trace.events.filter((e) => e === "process:start")).toHaveLength(10);
    expect(trace.events.filter((e) => e.startsWith("upload:start"))).toEqual(Array(10).fill("upload:start(1)"));
    // every process:end happens before the first upload:start (nothing leaves the server before all files are validated)
    const firstUpload = trace.events.findIndex((e) => e.startsWith("upload:start"));
    expect(trace.events.slice(0, firstUpload).filter((e) => e === "process:end")).toHaveLength(10);
    expect(tempFiles()).toEqual(before);
  });
});
