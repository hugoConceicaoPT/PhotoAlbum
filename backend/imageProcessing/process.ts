import sharp, { type Sharp } from "sharp";
import { ImageRejectedError } from "./errors.js";
import { inspectImageFile, type ImageInfo, type InspectOptions } from "./inspect.js";
import {
  ENCODING,
  EXTENSION_BY_TYPE,
  MAX_IMAGE_PIXELS,
  PREVIEW_MAX_EDGE_PX,
  RESOURCE_LIMITS,
  THUMBNAIL_SIZE_PX,
  type SupportedImageType,
} from "./limits.js";

export type VariantName = "thumbnail" | "preview" | "original";

export interface ProcessedVariant {
  /** Encoded image bytes, in memory. No metadata (EXIF, GPS, IPTC, XMP, ICC) is present. */
  data: Buffer;
  contentType: SupportedImageType;
  /** Extension derived from contentType (never from a client file name). */
  extension: string;
  width: number;
  height: number;
}

export interface ProcessedImage {
  /** What validation found in the input file (detected type, header dimensions, frames). */
  source: ImageInfo;
  thumbnail?: ProcessedVariant;
  preview?: ProcessedVariant;
  original?: ProcessedVariant;
}

export interface ProcessOptions extends InspectOptions {
  /** Which outputs to produce, in the order they are generated. Default: all three. */
  variants?: readonly VariantName[];
}

const ALL_VARIANTS: readonly VariantName[] = ["thumbnail", "preview", "original"];

let configured = false;
/** Applies the process-wide sharp settings once: no operation cache, bounded libvips threads. Idempotent. */
export function configureSharp(): void {
  if (configured) return;
  configured = true;
  sharp.cache(false); // never keep decoded or encoded data between operations
  sharp.concurrency(RESOURCE_LIMITS.sharpConcurrency);
}

/** FIFO counting semaphore: at most `max` tasks run at once, the rest wait their turn. */
export function createConcurrencyLimiter(max: number) {
  let active = 0;
  const waiting: Array<() => void> = [];
  return async function run<T>(task: () => Promise<T>): Promise<T> {
    if (active >= max) await new Promise<void>((resolve) => waiting.push(resolve));
    else active++;
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next) next(); // hand the slot over without releasing it
      else active--;
    }
  };
}

// Process-wide: concurrent requests and future background jobs share the same cap on decodes in flight.
const limitJobs = createConcurrencyLimiter(RESOURCE_LIMITS.maxConcurrentJobs);

/** Opens the file with the strict decode settings shared by every variant. */
function open(filePath: string, animated: boolean): Sharp {
  return sharp(filePath, {
    failOn: "warning", // truncated or damaged data fails instead of producing a partial image
    limitInputPixels: MAX_IMAGE_PIXELS, // decompression-bomb guard enforced by sharp as well
    sequentialRead: true, // stream rows instead of random access (lower memory)
    ...(animated ? { animated: true } : {}),
  });
}

async function encode(pipeline: Sharp, contentType: SupportedImageType): Promise<ProcessedVariant> {
  try {
    const { data, info } = await pipeline
      .timeout({ seconds: RESOURCE_LIMITS.operationTimeoutSeconds })
      .toBuffer({ resolveWithObject: true });
    return {
      data,
      contentType,
      extension: EXTENSION_BY_TYPE[contentType],
      width: info.width,
      height: info.pageHeight ?? info.height,
    };
  } catch {
    // Decoder or encoder failure: truncated, malformed, timed out. The decoder's message is deliberately dropped.
    throw new ImageRejectedError("decode_failed");
  }
}

// Every variant starts with .rotate() (EXIF orientation applied) and never calls keepMetadata/withMetadata,
// so sharp writes no EXIF, GPS, IPTC, XMP or ICC data and the orientation tag is gone after it is applied.

function makeThumbnail(filePath: string): Promise<ProcessedVariant> {
  return encode(
    open(filePath, false)
      .rotate()
      .resize({ width: THUMBNAIL_SIZE_PX, height: THUMBNAIL_SIZE_PX, fit: "cover", position: sharp.strategy.attention })
      .webp(ENCODING.thumbnailWebp),
    "image/webp"
  );
}

function makePreview(filePath: string): Promise<ProcessedVariant> {
  return encode(
    open(filePath, false)
      .rotate()
      .resize({ width: PREVIEW_MAX_EDGE_PX, height: PREVIEW_MAX_EDGE_PX, fit: "inside", withoutEnlargement: true })
      .webp(ENCODING.previewWebp),
    "image/webp"
  );
}

function makeOriginal(filePath: string, info: ImageInfo): Promise<ProcessedVariant> {
  const pipeline = open(filePath, info.animated).rotate().toColourspace("srgb");
  switch (info.contentType) {
    case "image/jpeg":
      return encode(pipeline.jpeg(ENCODING.originalJpeg), "image/jpeg");
    case "image/png":
      return encode(pipeline.png(ENCODING.originalPng), "image/png");
    case "image/webp":
      return encode(pipeline.webp(ENCODING.originalWebp), "image/webp");
    case "image/gif":
      return encode(pipeline.gif(ENCODING.originalGif), "image/gif");
  }
}

/**
 * Validates and re-encodes one image from a temporary file. Pure: reads the file, returns buffers, touches
 * no storage, database or HTTP object and deletes nothing, so it can be reused by a later background job.
 *
 * Outputs (all with orientation applied and all metadata removed):
 *   thumbnail: 320x320 WebP, square "attention" crop (keeps the most salient area), upscaled if the source is smaller;
 *   preview:   WebP with the longest edge at most 960 px, aspect ratio kept, never upscaled;
 *   original:  full-resolution re-encode in the detected format (see docs/api/image-processing.md).
 * Variants are produced one after another, and at most RESOURCE_LIMITS.maxConcurrentJobs images are processed
 * at the same time in the process.
 *
 * Throws ImageRejectedError for anything that is not an acceptable image (see inspectImageFile).
 */
export async function processImage(filePath: string, options: ProcessOptions = {}): Promise<ProcessedImage> {
  configureSharp();
  const wanted = options.variants ?? ALL_VARIANTS;
  return limitJobs(async () => {
    const source = await inspectImageFile(filePath, options);
    const result: ProcessedImage = { source };
    for (const name of ALL_VARIANTS) {
      if (!wanted.includes(name)) continue;
      if (name === "thumbnail") result.thumbnail = await makeThumbnail(filePath);
      else if (name === "preview") result.preview = await makePreview(filePath);
      else result.original = await makeOriginal(filePath, source);
    }
    return result;
  });
}
