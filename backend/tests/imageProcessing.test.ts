import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import {
  EXTENSION_BY_TYPE,
  ImageRejectedError,
  MAX_ANIMATION_FRAMES,
  MAX_IMAGE_PIXELS,
  MAX_IMAGE_SIDE_PX,
  createConcurrencyLimiter,
  inspectImageFile,
  processImage,
  type ImageRejectionReason,
} from "../imageProcessing/index.js";
import { STORAGE_CONTENT_TYPES, buildObjectKey, newPhotoId } from "../storage/keys.js";
import {
  MARKERS,
  SCRIPT_PAYLOAD,
  SVG,
  ZIP_PAYLOAD,
  bombGif,
  bombJpeg,
  bombPng,
  insertJpegSegment,
  makeAnimatedGif,
  makeImage,
  withIptc,
  type Format,
} from "./imageFixtures.js";

let dir: string;
let n = 0;
beforeAll(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "photoalbum-imgproc-"));
});
afterAll(async () => {
  await fs.rm(dir, { recursive: true, force: true });
});
const file = async (data: Buffer, name = "upload"): Promise<string> => {
  const p = path.join(dir, `${name}-${n++}`);
  await fs.writeFile(p, data);
  return p;
};
const rejectionOf = async (p: Promise<unknown>): Promise<ImageRejectionReason> => {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ImageRejectedError);
    expect((e as Error).message).toBe("Image rejected"); // generic, no file name or decoder text
    return (e as ImageRejectedError).reason;
  }
  throw new Error("expected the image to be rejected");
};
const FORMATS: Format[] = ["jpeg", "png", "webp", "gif"];
const TYPE_OF: Record<Format, "image/jpeg" | "image/png" | "image/webp" | "image/gif"> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

describe("outputs: dimensions, formats, derived extensions", () => {
  it.each(FORMATS)("%s input: thumbnail 320x320 WebP, preview WebP, original in the detected format", async (fmt) => {
    const p = await file(await makeImage(fmt, { width: 1600, height: 1000 }));
    const r = await processImage(p, { declaredMime: TYPE_OF[fmt] });
    expect(r.source).toMatchObject({ contentType: TYPE_OF[fmt], extension: EXTENSION_BY_TYPE[TYPE_OF[fmt]], width: 1600, height: 1000 });
    expect(r.thumbnail).toMatchObject({ width: 320, height: 320, contentType: "image/webp", extension: "webp" });
    expect(r.preview).toMatchObject({ width: 960, height: 600, contentType: "image/webp", extension: "webp" });
    expect(r.original).toMatchObject({ width: 1600, height: 1000, contentType: TYPE_OF[fmt], extension: EXTENSION_BY_TYPE[TYPE_OF[fmt]] });
    for (const v of [r.thumbnail, r.preview, r.original]) {
      const meta = await sharp(v!.data).metadata();
      expect(meta.format).toBe(v!.contentType.replace("image/", ""));
      expect([meta.width, meta.height]).toEqual([v!.width, v!.height]);
    }
  });

  it("thumbnail is square for portrait and landscape sources; the preview keeps the aspect ratio", async () => {
    const portrait = await processImage(await file(await makeImage("png", { width: 500, height: 1500 })));
    expect([portrait.thumbnail!.width, portrait.thumbnail!.height]).toEqual([320, 320]);
    expect([portrait.preview!.width, portrait.preview!.height]).toEqual([320, 960]);
  });

  it("the preview is never upscaled; a small source still gets a 320x320 thumbnail", async () => {
    const r = await processImage(await file(await makeImage("jpeg", { width: 100, height: 60 })));
    expect([r.preview!.width, r.preview!.height]).toEqual([100, 60]);
    expect([r.thumbnail!.width, r.thumbnail!.height]).toEqual([320, 320]);
    expect([r.original!.width, r.original!.height]).toEqual([100, 60]);
  });

  it("the attention crop keeps the salient region of a wide image (a bright square on a flat background)", async () => {
    const base = await sharp({ create: { width: 1200, height: 400, channels: 3, background: { r: 128, g: 128, b: 128 } } })
      .composite([{ input: await sharp({ create: { width: 100, height: 100, channels: 3, background: { r: 255, g: 0, b: 0 } } }).png().toBuffer(), left: 1000, top: 150 }])
      .png()
      .toBuffer();
    const r = await processImage(await file(base), { variants: ["thumbnail"] });
    const { data, info } = await sharp(r.thumbnail!.data).raw().toBuffer({ resolveWithObject: true });
    let red = 0;
    for (let i = 0; i < data.length; i += info.channels) if ((data[i] as number) > 200 && (data[i + 1] as number) < 80) red++;
    expect(red).toBeGreaterThan(200); // a centre crop would have dropped the square at x=1000..1100
  });

  it("derived extensions agree with the storage layer's key table (same detected type, same extension)", async () => {
    for (const [type, ext] of Object.entries(EXTENSION_BY_TYPE)) {
      expect(STORAGE_CONTENT_TYPES[type as keyof typeof STORAGE_CONTENT_TYPES]).toBe(ext);
    }
    const r = await processImage(await file(await makeImage("png")), { declaredMime: "image/png", clientFilename: "holiday.jpeg" });
    const key = buildObjectKey({ photoId: newPhotoId(), variant: "original", contentType: r.original!.contentType });
    expect(key.endsWith(".png")).toBe(true); // detected PNG, not the client's ".jpeg"
    expect(key).not.toContain("holiday");
  });

  it("only the requested variants are produced", async () => {
    const r = await processImage(await file(await makeImage("jpeg")), { variants: ["preview"] });
    expect(r.preview).toBeDefined();
    expect(r.thumbnail).toBeUndefined();
    expect(r.original).toBeUndefined();
  });
});

describe("orientation and metadata removal", () => {
  it.each([
    [6, 20, 40], // stored 40x20, displayed 20x40 (rotated 90 degrees)
    [8, 20, 40],
    [3, 40, 20],
    [1, 40, 20],
  ])("EXIF orientation %i is applied to every variant (%ix%i)", async (orientation, w, h) => {
    const r = await processImage(await file(await makeImage("jpeg", { orientation })));
    expect([r.original!.width, r.original!.height]).toEqual([w, h]);
    expect([r.preview!.width, r.preview!.height]).toEqual([w, h]);
    expect([r.thumbnail!.width, r.thumbnail!.height]).toEqual([320, 320]);
    for (const v of [r.original, r.preview, r.thumbnail]) {
      const meta = await sharp(v!.data).metadata();
      expect(meta.orientation).toBeUndefined(); // the tag is gone: it was applied, not just dropped
    }
  });

  it("orientation 6 moves the left (red) half to the top of the output", async () => {
    const r = await processImage(await file(await makeImage("jpeg", { orientation: 6 })), { variants: ["original"] });
    const { data, info } = await sharp(r.original!.data).raw().toBuffer({ resolveWithObject: true });
    const px = (x: number, y: number) => [data[(y * info.width + x) * info.channels], data[(y * info.width + x) * info.channels + 2]] as number[];
    const top = px(10, 4);
    const bottom = px(10, 35);
    expect(top[0]).toBeGreaterThan(200); // red on top
    expect(bottom[1]).toBeGreaterThan(200); // blue at the bottom
  });

  it.each(["jpeg", "png", "webp"] as Format[])("%s: EXIF, GPS, XMP and ICC are removed from all three outputs", async (fmt) => {
    const input = await makeImage(fmt, { metadata: true, orientation: 6 });
    // The fixture really carries the data (otherwise the check below would prove nothing).
    const inMeta = await sharp(input).metadata();
    expect(inMeta.exif).toBeDefined();
    expect(input.includes(MARKERS.make)).toBe(true);
    expect(input.includes(MARKERS.gpsDatum)).toBe(true);
    expect(inMeta.xmp).toBeDefined(); // PNG stores XMP compressed, so it is checked through the decoder
    if (fmt !== "png") expect(input.includes(MARKERS.xmp)).toBe(true);
    expect(inMeta.icc).toBeDefined();

    const r = await processImage(await file(input));
    for (const v of [r.thumbnail!, r.preview!, r.original!]) {
      for (const m of Object.values(MARKERS)) expect(v.data.includes(m)).toBe(false);
      expect(v.data.includes("GPS")).toBe(false);
      const meta = await sharp(v.data).metadata();
      expect(meta.exif).toBeUndefined();
      expect(meta.xmp).toBeUndefined();
      expect(meta.iptc).toBeUndefined();
      expect(meta.icc).toBeUndefined();
      expect(meta.orientation).toBeUndefined();
      expect(meta.tifftagPhotoshop).toBeUndefined();
    }
  });

  it("JPEG: IPTC (APP13) and appended APPn metadata are removed", async () => {
    const withMeta = withIptc(await makeImage("jpeg"));
    expect(withMeta.includes(MARKERS.iptc)).toBe(true);
    expect((await sharp(withMeta).metadata()).iptc).toBeDefined();
    const r = await processImage(await file(withMeta));
    for (const v of [r.thumbnail!, r.preview!, r.original!]) {
      expect(v.data.includes(MARKERS.iptc)).toBe(false);
      expect((await sharp(v.data).metadata()).iptc).toBeUndefined();
    }
  });

  it("a CMYK JPEG is converted to sRGB (no raw CMYK output)", async () => {
    const cmyk = await sharp({ create: { width: 30, height: 30, channels: 3, background: { r: 200, g: 30, b: 30 } } })
      .toColourspace("cmyk")
      .jpeg()
      .toBuffer();
    expect((await sharp(cmyk).metadata()).space).toBe("cmyk");
    const r = await processImage(await file(cmyk));
    expect((await sharp(r.original!.data).metadata()).space).toBe("srgb");
  });

  it("PNG alpha is kept in the original and in the WebP variants", async () => {
    const r = await processImage(await file(await makeImage("png", { alpha: true, width: 64, height: 64 })));
    for (const v of [r.original!, r.preview!, r.thumbnail!]) expect((await sharp(v.data).metadata()).hasAlpha).toBe(true);
  });

  it("animated GIF: the original keeps all frames as a GIF, preview and thumbnail are the still first frame", async () => {
    const gif = await makeAnimatedGif(30, 20, 3);
    expect((await sharp(gif, { animated: true }).metadata()).pages).toBe(3);
    const r = await processImage(await file(gif), { declaredMime: "image/gif" });
    expect(r.source.animated).toBe(true);
    expect(r.source.frames).toBe(3);
    expect(r.original!.contentType).toBe("image/gif");
    expect((await sharp(r.original!.data, { animated: true }).metadata()).pages).toBe(3);
    expect((await sharp(r.thumbnail!.data, { animated: true }).metadata()).pages ?? 1).toBe(1);
    expect((await sharp(r.preview!.data, { animated: true }).metadata()).pages ?? 1).toBe(1);
  });
});

describe("rejections (generic error, reason kept internally)", () => {
  it("SVG and other active or unsupported formats are rejected", async () => {
    expect(await rejectionOf(processImage(await file(SVG), { declaredMime: "image/svg+xml" }))).toBe("unsupported_format");
    expect(await rejectionOf(processImage(await file(SVG), { declaredMime: "image/png", clientFilename: "x.png" }))).toBe("unsupported_format");
    expect(await rejectionOf(processImage(await file(Buffer.from("<html><script>1</script></html>"))))).toBe("unsupported_format");
    expect(await rejectionOf(processImage(await file(Buffer.from("BM" + "\0".repeat(60)))))).toBe("unsupported_format"); // BMP
    expect(await rejectionOf(processImage(await file(Buffer.alloc(0))))).toBe("unreadable");
  });

  it("a declared MIME that differs from the detected type is rejected, in every direction", async () => {
    const jpeg = await file(await makeImage("jpeg"));
    const png = await file(await makeImage("png"));
    expect(await rejectionOf(processImage(jpeg, { declaredMime: "image/png" }))).toBe("declared_type_mismatch");
    expect(await rejectionOf(processImage(png, { declaredMime: "image/jpeg" }))).toBe("declared_type_mismatch");
    expect(await rejectionOf(processImage(png, { declaredMime: "image/svg+xml" }))).toBe("declared_type_mismatch");
    expect(await rejectionOf(processImage(png, { declaredMime: "application/octet-stream" }))).toBe("declared_type_mismatch");
    expect((await processImage(png, { declaredMime: "IMAGE/PNG; charset=binary" })).source.contentType).toBe("image/png");
  });

  it.each(["x.svg", "x.html", "x.exe", "x.png.exe", "x.php", "x.bmp", "x.tiff", "x.heic", "x.avif", "x.jpg.svg"])(
    "client extension %s is not allowed",
    async (name) => {
      const p = await file(await makeImage("png"));
      expect(await rejectionOf(processImage(p, { declaredMime: "image/png", clientFilename: name }))).toBe("extension_not_allowed");
    }
  );

  it.each(["a.jpg", "a.JPEG", "a.png", "a.webp", "a.gif", "no-extension", "dir\\sub/a.PNG", "a.b.png"])(
    "client extension of %s is accepted",
    async (name) => {
      const p = await file(await makeImage("png"));
      await expect(inspectImageFile(p, { declaredMime: "image/png", clientFilename: name })).resolves.toMatchObject({ contentType: "image/png" });
    }
  );

  it.each(FORMATS)("%s: truncated files are rejected", async (fmt) => {
    const full = await makeImage(fmt, { width: 400, height: 300 });
    for (const keep of [0.9, 0.6, 0.3]) {
      const reason = await rejectionOf(processImage(await file(full.subarray(0, Math.floor(full.length * keep)))));
      expect(["decode_failed", "unsupported_format", "format_mismatch"]).toContain(reason);
    }
  });

  it.each(FORMATS)("%s: valid signature followed by garbage is rejected", async (fmt) => {
    const full = await makeImage(fmt, { width: 400, height: 300 });
    const head = full.subarray(0, 24);
    const garbage = Buffer.alloc(2000);
    for (let i = 0; i < garbage.length; i++) garbage[i] = (i * 37 + 11) % 256;
    const reason = await rejectionOf(processImage(await file(Buffer.concat([head, garbage]))));
    expect(["decode_failed", "format_mismatch"]).toContain(reason);
  });

  it("PNG with a corrupted data chunk is rejected", async () => {
    const png = Buffer.from(await makeImage("png", { width: 200, height: 200 }));
    const at = png.indexOf("IDAT") + 20;
    for (let i = 0; i < 30; i++) png[at + i] = (png[at + i] as number) ^ 0xff;
    expect(await rejectionOf(processImage(await file(png)))).toBe("decode_failed");
  });

  it("a 'valid' signature that is only the first bytes of a real file is rejected", async () => {
    expect(await rejectionOf(processImage(await file(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]))))).toBe("decode_failed");
    expect(await rejectionOf(processImage(await file(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))))).toBe("decode_failed");
    expect(await rejectionOf(processImage(await file(Buffer.from("GIF89a"))))).toBe("decode_failed");
  });
});

describe("decompression bombs: tiny files that declare huge dimensions are refused from the header", () => {
  it("PNG declaring 60000x60000 (3.6 gigapixels) is refused; the file is a few dozen bytes", async () => {
    const bomb = bombPng(60_000, 60_000);
    expect(bomb.length).toBeLessThan(200);
    const t0 = Date.now();
    expect(await rejectionOf(processImage(await file(bomb), { declaredMime: "image/png" }))).toBe("bad_dimensions");
    expect(Date.now() - t0).toBeLessThan(2000);
  });

  it("per-side limit: 8000 is accepted by the header check, 8001 is not (checked with tiny headers)", async () => {
    expect(MAX_IMAGE_SIDE_PX).toBe(8000);
    expect(await inspectImageFile(await file(bombPng(8000, 5000)))).toMatchObject({ width: 8000, height: 5000 }); // exactly 40 MP
    expect(await rejectionOf(inspectImageFile(await file(bombPng(8001, 10))))).toBe("bad_dimensions");
    expect(await rejectionOf(inspectImageFile(await file(bombPng(10, 8001))))).toBe("bad_dimensions");
  });

  it("total pixel limit: 40,000,000 is accepted by the header check, 40,000,001 is not", async () => {
    expect(MAX_IMAGE_PIXELS).toBe(40_000_000);
    expect(await inspectImageFile(await file(bombPng(8000, 5000)))).toBeDefined(); // 40,000,000
    expect(await rejectionOf(inspectImageFile(await file(bombPng(7000, 6000))))).toBe("too_many_pixels"); // 42 MP, both sides OK
    expect(await rejectionOf(inspectImageFile(await file(bombPng(6000, 6667))))).toBe("too_many_pixels"); // 40,002,000
  });

  it("a PNG within the limits that claims more data than it has is rejected by the decode, not hung", async () => {
    expect(await rejectionOf(processImage(await file(bombPng(4000, 4000)), { variants: ["original"] }))).toBe("decode_failed");
  });

  it("a JPEG whose frame header is patched to 20000x20000 is refused before decoding", async () => {
    const small = await makeImage("jpeg", { width: 64, height: 64 });
    expect(await rejectionOf(processImage(await file(bombJpeg(small, 20_000, 20_000)), { declaredMime: "image/jpeg" }))).toBe("bad_dimensions");
  });

  it("a GIF whose canvas is patched to 60000x60000 is refused before decoding", async () => {
    const small = await makeImage("gif", { width: 16, height: 16 });
    expect(await rejectionOf(processImage(await file(bombGif(small, 60_000, 60_000)), { declaredMime: "image/gif" }))).toBe("bad_dimensions");
  });

  it("an animation over the frame limit is refused", async () => {
    expect(MAX_ANIMATION_FRAMES).toBe(200);
    const gif = await makeAnimatedGif(8, 8, MAX_ANIMATION_FRAMES + 1);
    expect(await rejectionOf(inspectImageFile(await file(gif)))).toBe("too_many_frames");
  });

  it("an animation whose frames add up to more than 40 MP is refused", async () => {
    // Header-only check: 3000 x 3000 x 5 frames = 45 MP. Built as a still GIF whose metadata is patched is not possible, so
    // use the arithmetic through the real limit: a 200-frame animation of 450x450 is 40.5 MP.
    const gif = await makeAnimatedGif(450, 450, 200);
    expect(await rejectionOf(inspectImageFile(await file(gif)))).toBe("too_many_pixels");
  }, 30_000);
});

describe("polyglots: appended payloads do not survive the re-encode", () => {
  const cases: Array<[string, Format, Buffer]> = [
    ["PNG + script", "png", SCRIPT_PAYLOAD],
    ["PNG + ZIP", "png", ZIP_PAYLOAD],
    ["JPEG + script", "jpeg", SCRIPT_PAYLOAD],
    ["JPEG + ZIP", "jpeg", ZIP_PAYLOAD],
    ["GIF + script", "gif", SCRIPT_PAYLOAD],
    ["GIF + ZIP", "gif", ZIP_PAYLOAD],
    ["WebP + script", "webp", SCRIPT_PAYLOAD],
  ];
  it.each(cases)("%s: either rejected or sanitized (payload bytes absent from every output)", async (_name, fmt, payload) => {
    const input = Buffer.concat([await makeImage(fmt, { width: 64, height: 64 }), payload]);
    expect(input.includes("POLYGLOT")).toBe(true);
    let r;
    try {
      r = await processImage(await file(input));
    } catch (e) {
      expect(e).toBeInstanceOf(ImageRejectedError); // rejecting is also acceptable
      return;
    }
    for (const v of [r.thumbnail!, r.preview!, r.original!]) {
      expect(v.data.includes("POLYGLOT")).toBe(false);
      expect(v.data.includes(Buffer.from([0x50, 0x4b, 0x03, 0x04]))).toBe(false);
      expect(v.data.includes("<script")).toBe(false);
    }
  });

  it("a payload hidden in a JPEG comment segment (COM) is removed", async () => {
    const input = insertJpegSegment(await makeImage("jpeg"), 0xfe, Buffer.from("POLYGLOT-COMMENT-7f3a <script>"));
    const r = await processImage(await file(input));
    expect(r.original!.data.includes("POLYGLOT")).toBe(false);
  });
});

describe("resource limits", () => {
  it("the concurrency limiter runs at most N tasks at once and keeps FIFO order", async () => {
    const run = createConcurrencyLimiter(2);
    let active = 0;
    let max = 0;
    const order: number[] = [];
    await Promise.all(
      Array.from({ length: 8 }, (_v, i) =>
        run(async () => {
          active++;
          max = Math.max(max, active);
          order.push(i);
          await new Promise((r) => setTimeout(r, 15));
          active--;
        })
      )
    );
    expect(max).toBe(2);
    expect(order).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it("a failing task still releases its slot", async () => {
    const run = createConcurrencyLimiter(1);
    await expect(run(async () => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    await expect(run(async () => "ok")).resolves.toBe("ok");
  });

  it("sharp's operation cache is off after the pipeline is first used and concurrency is bounded", async () => {
    await processImage(await file(await makeImage("png")), { variants: ["thumbnail"] });
    expect(sharp.cache()).toMatchObject({ memory: { max: 0 }, files: { max: 0 }, items: { max: 0 } });
    expect(sharp.concurrency()).toBe(2);
  });
});
