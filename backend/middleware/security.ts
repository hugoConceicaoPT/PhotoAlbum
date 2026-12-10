import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import type { NextFunction, Request, Response } from "express";
import type { AppConfig } from "../config/env.js";
import { createFileBudgetLimiter, createUserLimiter, isRead, isWrite, tooManyRequests } from "./userRateLimit.js";

const tooMany = tooManyRequests;

export const securityHeaders = () => helmet();

/** Exact-match origin allowlist. No wildcard; empty list = no cross-origin access. */
export function corsMiddleware(allowedOrigins: string[]) {
  return cors({
    origin(origin, cb) {
      // No Origin header = non-browser or same-origin request; CORS does not apply.
      if (!origin) return cb(null, false);
      cb(null, allowedOrigins.includes(origin));
    },
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Authorization", "Content-Type"],
    credentials: false, // Bearer tokens, no cookies
    maxAge: 600,
  });
}

export function generalLimiter(cfg: AppConfig) {
  return rateLimit({ ...cfg.rateLimits.general, standardHeaders: "draft-7", legacyHeaders: false, message: tooMany });
}

/** Counts only 401 responses per IP (brute-force / token-spraying protection). Place BEFORE requireAuth. */
export function authFailureLimiter(cfg: AppConfig) {
  return rateLimit({
    ...cfg.rateLimits.authFailure,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: tooMany,
    requestWasSuccessful: (_req, res) => res.statusCode !== 401,
    skipSuccessfulRequests: true,
  });
}

/**
 * Per-user limiters (owner decision 6). They key on the verified req.auth.userId and fail closed when it is
 * missing (see userRateLimit.ts). Place them AFTER requireAuth. In-memory, per replica.
 */

/** Uploads: request count per user. Before multer, so rejected requests never write temp files. */
export function uploadLimiter(cfg: AppConfig) {
  return createUserLimiter(cfg.rateLimits.upload);
}

/** Uploads: file budget per user (counts files, not requests). Place AFTER multer. */
export function uploadFileBudget(cfg: AppConfig) {
  return createFileBudgetLimiter(cfg.rateLimits.uploadFiles);
}

/** Write routes (POST/PUT/DELETE; reads skipped). */
export function writeLimiter(cfg: AppConfig) {
  return createUserLimiter({ ...cfg.rateLimits.write, skip: (req) => !isWrite(req) });
}

/** GET /albums/summaries (heavy query). */
export function summariesLimiter(cfg: AppConfig) {
  return createUserLimiter({ ...cfg.rateLimits.summaries, skip: (req) => !isRead(req) });
}

/** All other authenticated reads (GET/HEAD). */
export function readLimiter(cfg: AppConfig) {
  return createUserLimiter({ ...cfg.rateLimits.read, skip: (req) => !isRead(req) });
}

/** POST /me/consent (and other non-read methods on that router). */
export function consentWriteLimiter(cfg: AppConfig) {
  return createUserLimiter({ ...cfg.rateLimits.consentWrite, skip: (req) => !isWrite(req) });
}

/** Final error handler: consistent { error } shape, no internal details. */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  const e = err as { type?: string; status?: number; name?: string; code?: string };
  if (e?.type === "entity.too.large") return res.status(413).json({ error: "Request body too large" });
  if (e?.type === "entity.parse.failed") return res.status(400).json({ error: "Malformed request body" });
  if (e?.name === "MulterError") {
    if (e.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "File too large" });
    return res.status(400).json({ error: "Invalid upload" });
  }
  // Other body-parser / http-errors client errors (bad gzip body, unsupported content encoding or charset,
  // aborted or size-mismatched request, ...) carry a 4xx status. Only 400 and 415 are mapped, with a fixed
  // message: the error's own message, type and stack are never sent to the client.
  if (e?.status === 415) return res.status(415).json({ error: "Unsupported content encoding or media type" });
  if (e?.status === 400) return res.status(400).json({ error: "Bad request" });
  console.error(err);
  return res.status(500).json({ error: "Internal server error" });
}
