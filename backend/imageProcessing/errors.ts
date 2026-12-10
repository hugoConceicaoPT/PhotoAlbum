/** Why an image was rejected. Internal only: callers map every reason to one generic client message. */
export type ImageRejectionReason =
  | "unreadable" // file cannot be read or is empty
  | "unsupported_format" // magic bytes are not JPEG, PNG, WebP or GIF (SVG and everything else)
  | "declared_type_mismatch" // client-declared MIME differs from the detected type
  | "extension_not_allowed" // client file-name extension is not jpg, jpeg, png, webp or gif
  | "format_mismatch" // the decoder's format differs from the detected signature
  | "bad_dimensions" // missing, zero or over the per-side limit
  | "too_many_pixels" // over the total pixel limit (decompression bomb)
  | "too_many_frames" // animation over the frame limit
  | "decode_failed"; // truncated, malformed or otherwise undecodable

/**
 * The image is not acceptable. The message is fixed and generic on purpose: it never contains file names,
 * paths or decoder output, so it is safe to log and to map to a client response.
 */
export class ImageRejectedError extends Error {
  readonly reason: ImageRejectionReason;

  constructor(reason: ImageRejectionReason) {
    super("Image rejected");
    this.name = "ImageRejectedError";
    this.reason = reason;
  }
}
