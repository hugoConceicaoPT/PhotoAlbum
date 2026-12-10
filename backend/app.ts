import express, { Router, type Express } from "express";
import albumRoutes from "./routes/albumRoute.js";
import collectionRoutes from "./routes/collectionRoute.js";
import { createImageRouter } from "./routes/imageRoute.js";
import { createAlbumSummariesRouter } from "./routes/albumSummaryRoute.js";
import { createConsentRouter } from "./routes/consentRoute.js";
import { requireAuth } from "./middleware/auth.js";
import {
  authFailureLimiter,
  consentWriteLimiter,
  corsMiddleware,
  errorHandler,
  generalLimiter,
  readLimiter,
  securityHeaders,
  summariesLimiter,
  writeLimiter,
} from "./middleware/security.js";
import type { AppConfig } from "./config/env.js";
import type { TokenVerifier } from "./lib/stackAuth.js";
import { createCloudinaryUrlSigner, type ImageUrlSigner } from "./lib/imageUrlSigner.js";

export interface AppDeps {
  /** Produces time-limited image read URLs. Defaults to the Cloudinary adapter. */
  urlSigner?: ImageUrlSigner;
}

/** Builds the Express app. Config and the token verifier are injected so tests can mock them. */
export function createApp(
  config: AppConfig,
  verify: TokenVerifier,
  mountExtra?: (app: Express) => void,
  deps: AppDeps = {}
) {
  const app = express();
  app.disable("x-powered-by");
  if (config.trustProxy > 0) app.set("trust proxy", config.trustProxy);
  const urlSigner = deps.urlSigner ?? createCloudinaryUrlSigner();

  app.use(securityHeaders());
  app.use(corsMiddleware(config.allowedOrigins));
  app.use(generalLimiter(config));
  // No body parser runs before authentication: JSON is parsed per router, AFTER `protect`,
  // so unauthenticated callers never make the server read or parse a body. urlencoded is not used.
  const json = express.json({ limit: config.bodyLimit });

  // Public: liveness text only.
  app.get("/", (_req, res) => {
    res.send("Hello from the server!");
  });

  // Everything below requires a verified Stack Auth access token (checked exactly once per request).
  const protect = [authFailureLimiter(config), requireAuth(verify)];

  // ONE instance per class, shared by every route in the class, so the budget is per user across routes
  // (not per route). Each instance keeps its own in-memory counters (per replica).
  const read = readLimiter(config);
  const write = writeLimiter(config);

  // /albums/summaries must be matched before the generic album routes.
  const albums = Router();
  // Per-user limiters (verified user id, fail closed) sit right after `protect`. /albums/summaries has its own,
  // stricter limiter and is NOT counted against the general read limiter.
  albums.use("/summaries", summariesLimiter(config), createAlbumSummariesRouter(config, urlSigner));
  albums.use(read, write, json, albumRoutes);
  app.use("/albums", ...protect, albums);

  app.use("/collections", ...protect, read, write, json, collectionRoutes);
  // Consent: GET counts as a read (600); POST has its own stricter per-user limiter (20).
  app.use(
    "/me/consent",
    ...protect,
    read,
    consentWriteLimiter(config),
    json,
    createConsentRouter({ terms: config.termsVersion, privacy: config.privacyVersion })
  );
  // Images: multipart uploads (multer) and no JSON bodies; the per-user read, upload and write limiters live in the image router.
  app.use("/images", ...protect, createImageRouter(config, urlSigner, { read, write }));

  mountExtra?.(app);

  app.use((_req, res) => res.status(404).json({ error: "Not found" }));
  app.use(errorHandler);
  return app;
}
