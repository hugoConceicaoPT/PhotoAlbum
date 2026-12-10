import sharp from "sharp";
import zlib from "node:zlib";

/**
 * Synthetic test images, all generated here with sharp or built byte by byte. No photograph and no file from the
 * repository history is used. Metadata markers are unique ASCII strings so their presence (input) and absence
 * (output) can be checked by searching the raw bytes.
 */

export const MARKERS = {
  make: "MAKEMARKER-7f3a",
  software: "SOFTMARKER-7f3a",
  description: "DESCMARKER-7f3a",
  gpsDatum: "GPSMARKER-7f3a",
  xmp: "XMPMARKER-7f3a",
  iptc: "IPTCMARKER-7f3a",
} as const;

export type Format = "jpeg" | "png" | "webp" | "gif";

/** Left half red, right half blue, so orientation changes are visible in the pixels. */
export async function twoColourRaw(width: number, height: number): Promise<{ data: Buffer; channels: 3 }> {
  const left = await sharp({ create: { width: Math.floor(width / 2), height, channels: 3, background: { r: 255, g: 0, b: 0 } } })
    .raw()
    .toBuffer();
  const right = await sharp({ create: { width: width - Math.floor(width / 2), height, channels: 3, background: { r: 0, g: 0, b: 255 } } })
    .raw()
    .toBuffer();
  const lw = Math.floor(width / 2) * 3;
  const rw = (width - Math.floor(width / 2)) * 3;
  const out = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    left.copy(out, y * width * 3, y * lw, (y + 1) * lw);
    right.copy(out, y * width * 3 + lw, y * rw, (y + 1) * rw);
  }
  return { data: out, channels: 3 };
}

export interface FixtureOptions {
  width?: number;
  height?: number;
  /** EXIF orientation tag (1-8). */
  orientation?: number;
  /** Adds EXIF (make, software, description), GPS tags, XMP, and an ICC profile. */
  metadata?: boolean;
  alpha?: boolean;
}

/** A two-colour image (red left, blue right) with optional EXIF, GPS and XMP metadata. */
export async function makeImage(format: Format, opts: FixtureOptions = {}): Promise<Buffer> {
  const width = opts.width ?? 40;
  const height = opts.height ?? 20;
  const { data } = await twoColourRaw(width, height);
  let img = sharp(data, { raw: { width, height, channels: 3 } });
  if (opts.alpha) img = sharp(data, { raw: { width, height, channels: 3 } }).ensureAlpha(0.5);
  if (opts.metadata) {
    img = img.withExif({
      IFD0: { Make: MARKERS.make, Software: MARKERS.software, ImageDescription: MARKERS.description },
      IFD3: {
        GPSLatitudeRef: "N",
        GPSLatitude: "41/1 9/1 0/1",
        GPSLongitudeRef: "W",
        GPSLongitude: "8/1 37/1 0/1",
        GPSMapDatum: MARKERS.gpsDatum,
      },
    });
  }
  // withExif ignores an Orientation tag; withMetadata sets it and keeps the EXIF written above.
  if (opts.orientation !== undefined) img = img.withMetadata({ orientation: opts.orientation });
  if (opts.metadata) {
    img = img.withXmp(`<x:xmpmeta xmlns:x="adobe:ns:meta/"><!--${MARKERS.xmp}--></x:xmpmeta>`).withIccProfile("p3");
  }
  switch (format) {
    case "jpeg":
      return img.jpeg({ quality: 90 }).toBuffer();
    case "png":
      return img.png().toBuffer();
    case "webp":
      return img.webp({ quality: 90 }).toBuffer();
    case "gif":
      return img.gif().toBuffer();
  }
}

/** Inserts an APP segment (marker byte 0xE0-0xEF) right after the JPEG SOI. */
export function insertJpegSegment(jpeg: Buffer, marker: number, payload: Buffer): Buffer {
  const len = Buffer.alloc(2);
  len.writeUInt16BE(payload.length + 2);
  return Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, marker]), len, payload, jpeg.subarray(2)]);
}

/** A JPEG that also carries IPTC (APP13 Photoshop 8BIM) and the unique IPTC marker. */
export function withIptc(jpeg: Buffer): Buffer {
  const dataset = Buffer.concat([Buffer.from([0x1c, 0x02, 0x78, 0x00, MARKERS.iptc.length]), Buffer.from(MARKERS.iptc)]);
  const pad = dataset.length % 2 ? Buffer.from([0]) : Buffer.alloc(0);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(dataset.length);
  const resource = Buffer.concat([Buffer.from("8BIM"), Buffer.from([0x04, 0x04, 0x00, 0x00]), size, dataset, pad]);
  return insertJpegSegment(jpeg, 0xed, Buffer.concat([Buffer.from("Photoshop 3.0\0"), resource]));
}

/** Two-frame animated GIF. */
export async function makeAnimatedGif(width = 30, height = 20, frames = 3): Promise<Buffer> {
  const raws: Buffer[] = [];
  for (let i = 0; i < frames; i++) {
    raws.push(
      await sharp({ create: { width, height, channels: 3, background: { r: (i * 80) % 256, g: 100, b: 200 } } }).raw().toBuffer()
    );
  }
  return sharp(Buffer.concat(raws), { raw: { width, height: height * frames, channels: 3, pageHeight: height } })
    .gif({ delay: Array(frames).fill(100), loop: 0 })
    .toBuffer();
}

// -- hand-built hostile samples (tiny files, never a real huge buffer) ----------------------------------------

function crc32(buf: Buffer): number {
  return zlib.crc32(buf) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/**
 * A PNG whose header declares width x height (8-bit grey) but which carries almost no pixel data: a few dozen
 * bytes on disk. Used for decompression-bomb checks; decoding it for real would need width x height bytes.
 */
export function bombPng(width: number, height: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // grey
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(Buffer.alloc(16))),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Patches the GIF logical screen size and first image descriptor so the file declares a huge canvas. */
export function bombGif(small: Buffer, width: number, height: number): Buffer {
  const out = Buffer.from(small);
  const w = small.readUInt16LE(6);
  const h = small.readUInt16LE(8);
  out.writeUInt16LE(width, 6);
  out.writeUInt16LE(height, 8);
  // The decoder reads the size from the first image descriptor (0x2C, left, top, width, height) as well.
  for (let i = 13; i < out.length - 9; i++) {
    if (out[i] === 0x2c && out.readUInt16LE(i + 5) === w && out.readUInt16LE(i + 7) === h) {
      out.writeUInt16LE(width, i + 5);
      out.writeUInt16LE(height, i + 7);
      return out;
    }
  }
  throw new Error("no image descriptor found in the fixture GIF");
}

/** Patches the SOF0 frame size of a baseline JPEG so it declares huge dimensions. */
export function bombJpeg(small: Buffer, width: number, height: number): Buffer {
  const out = Buffer.from(small);
  for (let i = 2; i < out.length - 9; i++) {
    if (out[i] === 0xff && (out[i + 1] === 0xc0 || out[i + 1] === 0xc2)) {
      out.writeUInt16BE(height, i + 5);
      out.writeUInt16BE(width, i + 7);
      return out;
    }
  }
  throw new Error("no SOF marker found in the fixture JPEG");
}

export const SCRIPT_PAYLOAD = Buffer.from("<script>alert('POLYGLOT-7f3a')</script>");
export const ZIP_PAYLOAD = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from("POLYGLOTZIP-7f3a.txt"), Buffer.alloc(40, 1)]);
export const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>');
