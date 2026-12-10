import path from "node:path";
import sharp, { type Metadata } from "sharp";
import { detectImageType, readHead } from "../lib/imageSignature.js";
import { ImageRejectedError } from "./errors.js";
import {
  ALLOWED_CLIENT_EXTENSIONS,
  EXTENSION_BY_TYPE,
  MAX_ANIMATION_FRAMES,
  MAX_IMAGE_PIXELS,
  MAX_IMAGE_SIDE_PX,
  isSupportedImageType,
  type SupportedImageType,
} from "./limits.js";

export interface InspectOptions {
  /** MIME type the client declared for the file. Compared with the detected type, never trusted. */
  declaredMime?: string | undefined;
  /** Client file name. Only its extension is checked against the allow-list; it is never used for output. */
  clientFilename?: string | undefined;
}

export interface ImageInfo {
  /** Type detected from the file content (magic bytes). The only type ever used downstream. */
  contentType: SupportedImageType;
  /** Extension derived from the detected type. */
  extension: string;
  /** Pixel size as stored in the file, before EXIF orientation is applied. */
  width: number;
  height: number;
  /** Frames (1 for still images). */
  frames: number;
  animated: boolean;
  hasAlpha: boolean;
}

const SHARP_FORMAT_TO_TYPE: Readonly<Record<string, SupportedImageType>> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

/** Lower-case extension without the dot, or "" when the name has none. Never returns path parts. */
export function clientExtension(filename: string | undefined): string {
  if (!filename) return "";
  // Strip any directory part (both separators) before taking the extension.
  const base = filename.split(/[\\/]/).pop() ?? "";
  return path.extname(base).slice(1).toLowerCase();
}

/**
 * Validates a temporary upload file without decoding its pixels:
 *   1. magic bytes must identify JPEG, PNG, WebP or GIF (SVG and every other format are rejected);
 *   2. the declared MIME type, when given, must equal the detected type;
 *   3. the client file-name extension, when present, must be on the allow-list;
 *   4. the decoder's format must agree with the signature;
 *   5. dimensions come from the header only: at most 8,000 px per side and 40 megapixels in total
 *      (width x height x frames for animations), so decompression bombs are refused before any decoding.
 * Throws ImageRejectedError (generic message) on any problem. Truncated or malformed pixel data is detected
 * later, by the full decode in processImage.
 */
export async function inspectImageFile(filePath: string, options: InspectOptions = {}): Promise<ImageInfo> {
  const head = await readHead(filePath);
  if (head === null || head.length === 0) throw new ImageRejectedError("unreadable");

  const detected = detectImageType(head);
  if (detected === null || !isSupportedImageType(detected)) throw new ImageRejectedError("unsupported_format");

  if (options.declaredMime !== undefined) {
    const declared = options.declaredMime.split(";")[0]?.trim().toLowerCase();
    if (declared !== detected) throw new ImageRejectedError("declared_type_mismatch");
  }

  const ext = clientExtension(options.clientFilename);
  if (ext !== "" && !ALLOWED_CLIENT_EXTENSIONS.has(ext)) throw new ImageRejectedError("extension_not_allowed");

  let meta: Metadata;
  try {
    // metadata() reads the header only and never decodes pixels. The pixel limit is checked below from the header
    // values (so the rejection reason is precise); sharp enforces limitInputPixels again when the pixels are decoded.
    meta = await sharp(filePath, { failOn: "warning", limitInputPixels: false, sequentialRead: true }).metadata();
  } catch {
    throw new ImageRejectedError("decode_failed");
  }

  const format = meta.format !== undefined ? SHARP_FORMAT_TO_TYPE[meta.format] : undefined;
  if (format !== detected) throw new ImageRejectedError("format_mismatch");

  const width = meta.width ?? 0;
  const pageHeight = meta.pageHeight ?? meta.height ?? 0;
  if (!Number.isInteger(width) || !Number.isInteger(pageHeight) || width < 1 || pageHeight < 1) {
    throw new ImageRejectedError("bad_dimensions");
  }
  if (width > MAX_IMAGE_SIDE_PX || pageHeight > MAX_IMAGE_SIDE_PX) throw new ImageRejectedError("bad_dimensions");

  const frames = meta.pages ?? 1;
  if (!Number.isInteger(frames) || frames < 1) throw new ImageRejectedError("bad_dimensions");
  if (frames > MAX_ANIMATION_FRAMES) throw new ImageRejectedError("too_many_frames");
  if (width * pageHeight * frames > MAX_IMAGE_PIXELS) throw new ImageRejectedError("too_many_pixels");

  return {
    contentType: detected,
    extension: EXTENSION_BY_TYPE[detected],
    width,
    height: pageHeight,
    frames,
    animated: frames > 1,
    hasAlpha: meta.hasAlpha === true,
  };
}
