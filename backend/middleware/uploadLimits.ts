import multer from "multer";
import type { ErrorRequestHandler, RequestHandler } from "express";
import { ALLOWED_CLIENT_EXTENSIONS, isSupportedImageType } from "../imageProcessing/limits.js";
import { clientExtension } from "../imageProcessing/inspect.js";

/**
 * Multer limits and request-size guards for image uploads. The values are the owner-approved ones from
 * decision 7 (docs/decisions.md); do not raise them without a separate approval.
 */

/** The only multipart field name accepted for files. */
export const UPLOAD_FIELD_NAME = "images";
export const MAX_UPLOAD_FILES = 10;
/** Slack added to files x fileSize for multipart boundaries, part headers and the rest of the framing. */
export const AGGREGATE_OVERHEAD_BYTES = 64 * 1024;

export const FIXED_UPLOAD_LIMITS = {
  files: MAX_UPLOAD_FILES,
  parts: 11, // 10 files + 1 slack
  fields: 0, // the form sends only files: any text field is rejected
  fieldSize: 1024, // 1 KiB (irrelevant with fields: 0, set defensively)
  fieldNameSize: 32, // bytes; the field name is "images"
  // Approved value, passed to Multer. NOTE: busboy 1.6.0 (the parser behind Multer 2.5.0) ignores limits.headerPairs and
  // uses fixed limits of 2000 header pairs and 16 KiB per part header block, so this value has no effect today.
  // The aggregate size guard and the part limits still bound the total. See docs/api/image-processing.md.
  headerPairs: 20,
} as const;

/** Multer limits for a given per-file size (config.maxUploadBytes, at most 10 MiB). */
export function uploadLimits(fileSizeBytes: number) {
  return { ...FIXED_UPLOAD_LIMITS, fileSize: fileSizeBytes };
}

/** Largest request body accepted: files x fileSize + 64 KiB. */
export function maxRequestBytes(fileSizeBytes: number): number {
  return MAX_UPLOAD_FILES * fileSizeBytes + AGGREGATE_OVERHEAD_BYTES;
}

/** Multer instance: disk temp files in the cwd-relative uploads/ directory, removed by the route on every path. */
export function createUploadParser(fileSizeBytes: number) {
  return multer({
    dest: "uploads/",
    limits: uploadLimits(fileSizeBytes),
    fileFilter: (_req, file, cb) => {
      // Early gates on client-provided values so unsupported files never reach the disk. The content (magic
      // bytes, decode) is verified afterwards and is the real decision.
      const ext = clientExtension(file.originalname);
      const extOk = ext === "" || ALLOWED_CLIENT_EXTENSIONS.has(ext);
      if (extOk && isSupportedImageType(file.mimetype)) cb(null, true);
      else cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", file.fieldname));
    },
  });
}

const tooLarge = { error: "Request too large" };
/** How long an over-limit chunked request may keep sending (discarded) after the 413 before it is cut off. */
const OVERSIZE_GRACE_MS = 1000;

/**
 * Rejects oversized requests BEFORE Multer reads the body, and makes a missing Content-Length harmless.
 *   - Content-Length present: more than files x fileSize + 64 KiB gives 413 without reading the body.
 *     (Node's HTTP parser itself refuses malformed or conflicting Content-Length values with 400 and delivers
 *     at most the declared number of bytes, so a lying header cannot make the server read more.)
 *   - Content-Length absent (chunked transfer): the bytes received are counted and the request is cut off with
 *     413 once the same maximum is crossed, so the unknown length cannot bypass the aggregate limit. Multer's
 *     own per-file, file-count, part, field and header limits apply in every case.
 */
export function requestSizeGuard(fileSizeBytes: number): RequestHandler {
  const max = maxRequestBytes(fileSizeBytes);
  return (req, res, next) => {
    const raw = req.headers["content-length"];
    if (raw !== undefined) {
      const n = /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
      if (!Number.isSafeInteger(n)) return res.status(400).json({ error: "Invalid upload" });
      if (n > max) {
        res.set("Connection", "close");
        return res.status(413).json(tooLarge);
      }
      return next();
    }

    let received = 0;
    let tripped = false;
    const onData = (chunk: Buffer) => {
      received += chunk.length;
      if (received <= max || tripped) return;
      tripped = true;
      req.off("data", onData);
      req.unpipe(); // stop feeding Multer; its close handler removes any temp files it already wrote
      res.set("Connection", "close");
      res.status(413).json(tooLarge);
      // The rest of the body is discarded (nobody listens to it any more) for a short grace period so an honest
      // client can still read the 413, then the connection is closed. Multer removes any temp files it already
      // wrote when the request closes.
      res.once("finish", () => {
        const timer = setTimeout(() => req.destroy(), OVERSIZE_GRACE_MS);
        timer.unref();
        req.once("close", () => clearTimeout(timer));
      });
    };
    // Registered synchronously, in the same tick in which Multer attaches its pipe, so no chunk is missed.
    req.on("data", onData);
    return next();
  };
}

const NODE_SYSTEM_CODE = /^E[A-Z0-9]+$/;

/**
 * Place right after the Multer middleware. Maps parse failures that Multer passes on as plain errors
 * (malformed or oversized multipart headers, missing boundary, aborted or truncated bodies) to
 * 400 "Invalid upload" instead of a 500. MulterError goes to the global handler (413 for file size, else 400);
 * file-system errors (disk full, permissions) stay 500. Nothing from the error is sent to the client.
 */
export const mapUploadError: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return; // already answered (for example by requestSizeGuard)
  const e = err as { name?: unknown; code?: unknown; syscall?: unknown } | null;
  if (e?.name === "MulterError") return next(err);
  if (e?.syscall !== undefined || (typeof e?.code === "string" && NODE_SYSTEM_CODE.test(e.code))) return next(err);
  res.status(400).json({ error: "Invalid upload" });
};
