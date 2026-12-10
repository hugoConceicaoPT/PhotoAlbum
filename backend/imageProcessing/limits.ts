/**
 * Approved image limits and output settings (owner decisions 3 and 7). Do not raise the limits without a
 * separate owner approval. This module has no dependency on storage, HTTP or configuration.
 */

/** Maximum width or height of an accepted image, in pixels (checked from the header, before decoding). */
export const MAX_IMAGE_SIDE_PX = 8_000;
/** Maximum total pixels of an accepted image (40 megapixels). For animations: width x height x frames. */
export const MAX_IMAGE_PIXELS = 40_000_000;
/** Maximum frames of an accepted animated GIF or WebP (bounds decode memory together with MAX_IMAGE_PIXELS). */
export const MAX_ANIMATION_FRAMES = 200;

/** Square thumbnail edge (album mosaic). */
export const THUMBNAIL_SIZE_PX = 320;
/** Longest edge of the preview (never upscaled). */
export const PREVIEW_MAX_EDGE_PX = 960;

/** Output encoding settings (documented in docs/api/image-processing.md). */
export const ENCODING = {
  thumbnailWebp: { quality: 80, alphaQuality: 100, effort: 4 },
  previewWebp: { quality: 85, alphaQuality: 100, effort: 4 },
  originalJpeg: { quality: 90, chromaSubsampling: "4:2:0", progressive: false },
  originalPng: { compressionLevel: 6 },
  originalWebp: { quality: 90, alphaQuality: 100, effort: 4 },
  originalGif: { effort: 7 },
} as const;

/** Resource limits applied to every sharp operation. */
export const RESOURCE_LIMITS = {
  /** libvips worker threads per operation (global sharp setting). */
  sharpConcurrency: 2,
  /** Wall-clock limit for one encode operation, in seconds (sharp timeout). */
  operationTimeoutSeconds: 30,
  /** Processing jobs (one image each, all variants) that may run at the same time in this process. */
  maxConcurrentJobs: 2,
} as const;

export type SupportedImageType = "image/jpeg" | "image/png" | "image/webp" | "image/gif";

/** The only extensions ever derived for output, taken from the DETECTED type (never from a client file name). */
export const EXTENSION_BY_TYPE: Readonly<Record<SupportedImageType, string>> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

/** Client file-name extensions that are accepted at all (informational gate; the content decides the type). */
export const ALLOWED_CLIENT_EXTENSIONS: ReadonlySet<string> = new Set(["jpg", "jpeg", "png", "webp", "gif"]);

export function isSupportedImageType(value: string): value is SupportedImageType {
  return Object.prototype.hasOwnProperty.call(EXTENSION_BY_TYPE, value);
}
