import rateLimit, { type Options, type Store } from "express-rate-limit";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import fs from "node:fs/promises";

/**
 * Per-user rate limiting (owner decision 6).
 *
 * - The key is ONLY the verified `req.auth.userId` set by requireAuth. Nothing client-controlled
 *   (headers, query, body, X-Forwarded-For) takes part in the key.
 * - Fail closed: if `req.auth` is missing (a limiter mounted before authentication), the request is
 *   rejected with 500 and the problem is logged. There is NO shared "anonymous" bucket.
 * - Counters live in process memory (express-rate-limit's default MemoryStore). With N backend replicas
 *   each replica counts independently: the effective limit is up to N times higher and a restart resets
 *   it. These limits are abuse mitigation, not global quotas. To share counters later, pass a `store`
 *   (express-rate-limit Store implementation); no other code needs to change.
 */
export const tooManyRequests = { error: "Too many requests, please try again later" };

export interface WindowLimit {
  windowMs: number;
  limit: number;
}

export interface UserLimiterOptions extends WindowLimit {
  /** Requests for which this limiter does not count (for example other HTTP methods). */
  skip?: (req: Request) => boolean;
  /** Optional shared store (future); defaults to a private in-memory store per limiter. */
  store?: Store;
}

function verifiedUserId(req: Request): string {
  const id = req.auth?.userId;
  if (typeof id !== "string" || id.length === 0) {
    throw new Error("per-user rate limiter used without an authenticated user");
  }
  return id;
}

const GET_LIKE = new Set(["GET", "HEAD"]);
export const isRead = (req: Request) => GET_LIKE.has(req.method);
export const isWrite = (req: Request) => !GET_LIKE.has(req.method) && req.method !== "OPTIONS";

export function createUserLimiter(opts: UserLimiterOptions): RequestHandler {
  const settings: Partial<Options> = {
    windowMs: opts.windowMs,
    limit: opts.limit,
    standardHeaders: "draft-7", // RateLimit and RateLimit-Policy headers; Retry-After is added on 429
    legacyHeaders: false,
    message: tooManyRequests,
    keyGenerator: (req: Request) => verifiedUserId(req),
    validate: { keyGeneratorIpFallback: false }, // the key is a user id, never an IP
  };
  if (opts.skip) settings.skip = opts.skip;
  if (opts.store) settings.store = opts.store;
  const limiter = rateLimit(settings);

  return (req: Request, res: Response, next: NextFunction) => {
    if (opts.skip?.(req)) return next();
    if (!req.auth?.userId) {
      console.error("rate limiter mounted before requireAuth: rejecting request (fail closed)");
      return res.status(500).json({ error: "Internal server error" });
    }
    return limiter(req, res, next);
  };
}

interface Entry {
  count: number;
  resetAt: number;
}

/**
 * Fixed-window budget measured in FILES rather than requests (upload budget). In-memory and per replica,
 * with the same limitations as above. Entries are purged lazily.
 */
export class FileBudget {
  private readonly entries = new Map<string, Entry>();
  private lastSweep = 0;

  constructor(
    private readonly opts: WindowLimit,
    private readonly now: () => number = Date.now
  ) {}

  /** Consumes `n` files for `key`. Nothing is consumed when the budget would be exceeded. */
  consume(key: string, n: number): { allowed: boolean; remaining: number; resetSeconds: number } {
    const t = this.now();
    this.sweep(t);
    let e = this.entries.get(key);
    if (!e || e.resetAt <= t) {
      e = { count: 0, resetAt: t + this.opts.windowMs };
      this.entries.set(key, e);
    }
    const resetSeconds = Math.max(1, Math.ceil((e.resetAt - t) / 1000));
    if (e.count + n > this.opts.limit) {
      return { allowed: false, remaining: Math.max(0, this.opts.limit - e.count), resetSeconds };
    }
    e.count += n;
    return { allowed: true, remaining: this.opts.limit - e.count, resetSeconds };
  }

  private sweep(t: number) {
    if (t - this.lastSweep < 60_000) return;
    this.lastSweep = t;
    for (const [k, e] of this.entries) if (e.resetAt <= t) this.entries.delete(k);
  }
}

/**
 * Place AFTER requireAuth and AFTER multer: counts the files actually received for the verified user.
 * An over-budget request is answered with 429 (standard rate-limit headers + Retry-After) and its temporary
 * files are removed before the response, like every other upload exit path.
 */
export function createFileBudgetLimiter(opts: WindowLimit, budget = new FileBudget(opts)): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth?.userId) {
      console.error("upload file budget mounted before requireAuth: rejecting request (fail closed)");
      const stray = (req.files ?? []) as Express.Multer.File[];
      await Promise.all(stray.map((f) => fs.unlink(f.path).catch(() => undefined)));
      return res.status(500).json({ error: "Internal server error" });
    }
    const files = (Array.isArray(req.files) ? req.files : []) as Express.Multer.File[];
    if (files.length === 0) return next();
    const r = budget.consume(req.auth.userId, files.length);
    if (r.allowed) return next();
    await Promise.all(files.map((f) => fs.unlink(f.path).catch(() => undefined)));
    res.set("Retry-After", String(r.resetSeconds));
    res.set("RateLimit-Policy", `${opts.limit};w=${Math.round(opts.windowMs / 1000)}`);
    res.set("RateLimit", `limit=${opts.limit}, remaining=${r.remaining}, reset=${r.resetSeconds}`);
    return res.status(429).json(tooManyRequests);
  };
}
