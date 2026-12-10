import { VERSION_PATTERN } from "../lib/consentDocuments.js";
import { StorageConfigError } from "../storage/errors.js";
import { DEFAULT_MEMORY_LIMITS, MEMORY_LIMIT_CEILINGS } from "../storage/memoryStorage.js";

export interface AppConfig {
  /** Stack Auth project id (token audience). Required to verify tokens. */
  stackProjectId: string;
  /** Stack Auth API base URL (issuer / JWKS host). */
  stackApiUrl: string;
  /** Exact origins allowed by CORS. Empty = no cross-origin access. */
  allowedOrigins: string[];
  /** Number of reverse-proxy hops to trust for client IP (0 = none). */
  trustProxy: number;
  /** Current terms version users must accept. Placeholder until a Terms/Privacy document exists. */
  termsVersion: string;
  /** Current Privacy Policy version (PRIVACY_VERSION). Undefined = not configured (no default, nothing invented). */
  privacyVersion?: string | undefined;
  bodyLimit: string;
  /** Max cover images returned per album by GET /albums/summaries (1..MAX_ALBUM_COVER_IMAGES). */
  albumCoverImages: number;
  maxUploadBytes: number;
  rateLimits: {
    general: { windowMs: number; limit: number };
    authFailure: { windowMs: number; limit: number };
    upload: { windowMs: number; limit: number };
    write: { windowMs: number; limit: number };
    /** GET /albums/summaries, per verified user. */
    summaries: { windowMs: number; limit: number };
    /** All other authenticated reads, per verified user. */
    read: { windowMs: number; limit: number };
    /** POST /me/consent, per verified user. */
    consentWrite: { windowMs: number; limit: number };
    /** Uploaded files (not requests) per verified user per window. */
    uploadFiles: { windowMs: number; limit: number };
  };
}

export const DEFAULT_BODY_LIMIT = "100kb";
export const DEFAULT_ALBUM_COVER_IMAGES = 5;
/** Hard ceiling for covers per album, regardless of configuration (bounds payload and signing work). */
export const MAX_ALBUM_COVER_IMAGES = 10;

/** Accepts only "<digits>(b|kb|mb)". An invalid value would silently disable body-parser limits, so fall back to the default. */
export function bodyLimitFrom(value: string | undefined): string {
  const v = value?.trim().toLowerCase();
  return v && /^[1-9]\d{0,5}(b|kb|mb)$/.test(v) ? v : DEFAULT_BODY_LIMIT;
}

export function coverImagesFrom(value: string | undefined): number {
  const n = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(n) || n < 1) return DEFAULT_ALBUM_COVER_IMAGES;
  return Math.min(n, MAX_ALBUM_COVER_IMAGES);
}

/** Approved per-file upload limit (owner decision 7): 10 MiB. MAX_UPLOAD_BYTES can lower it, never raise it. */
export const MAX_UPLOAD_BYTES_LIMIT = 10 * 1024 * 1024;

/**
 * Strict MAX_UPLOAD_BYTES: digits only (after trimming), an integer from 1 up to 10 MiB. Values above 10 MiB are
 * capped at 10 MiB. Empty, 0, negative, decimal, hex, exponent or half-parsed values ("10abc", "5.5", "1e6") and
 * anything unsafe use the 10 MiB default. The approved limit can therefore never be exceeded or disabled.
 */
export function maxUploadBytesFrom(value: string | undefined): number {
  const v = value?.trim();
  if (!v || !/^\d+$/.test(v)) return MAX_UPLOAD_BYTES_LIMIT;
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n < 1) return MAX_UPLOAD_BYTES_LIMIT;
  return Math.min(n, MAX_UPLOAD_BYTES_LIMIT);
}

/**
 * Strict integer >= 1 (digits only), otherwise the default. Used for RATE_LIMIT_* values: with the installed
 * express-rate-limit, a limit of 0 blocks EVERY request (it does not disable the limiter), and values such as
 * "10abc", "5.5" or "-3" must not be half-parsed, so anything that is not a positive integer uses the default.
 */
export function positiveIntFrom(value: string | undefined, fallback: number): number {
  const v = value?.trim();
  if (!v || !/^\d+$/.test(v)) return fallback;
  const n = Number(v);
  return Number.isSafeInteger(n) && n >= 1 ? n : fallback;
}

/** Largest TRUST_PROXY_HOPS accepted. Real proxy chains are short; a larger value is far more likely a mistake. */
export const MAX_TRUST_PROXY_HOPS = 5;

/**
 * Strict hop count: digits only, 0..MAX_TRUST_PROXY_HOPS. Anything else (empty, "2abc", "-1", "1.5", "true",
 * above the cap) yields 0, so the hop count is never guessed; the startup warning then still fires.
 */
export function trustProxyHopsFrom(value: string | undefined): number {
  const v = value?.trim();
  if (!v || !/^\d+$/.test(v)) return 0;
  const n = Number(v);
  return Number.isSafeInteger(n) && n <= MAX_TRUST_PROXY_HOPS ? n : 0;
}

/**
 * Startup warning for the trusted-proxy setting (owner decision 8, Step B), or null when proxy hops are trusted.
 * With 0 hops Express ignores X-Forwarded-For and req.ip is the socket peer. Behind a load balancer or reverse
 * proxy that peer is the proxy itself, so every user shares one per-IP rate-limit bucket. The hop count is never
 * guessed: it must be set explicitly (TRUST_PROXY_HOPS) once the real proxy chain is confirmed.
 */
export function trustProxyWarning(config: Pick<AppConfig, "trustProxy">): string | null {
  if (config.trustProxy > 0) return null;
  return (
    "trust proxy = 0: X-Forwarded-For is ignored and the client IP is the direct network peer. " +
    "If this application runs behind a load balancer or reverse proxy, every client will appear to have the " +
    "proxy's IP, so per-IP rate limiting (general and authentication-failure limiters) may use the wrong client IP " +
    "and share one bucket across all users. Set TRUST_PROXY_HOPS only after the real proxy chain has been confirmed."
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Photo storage configuration (decision 4). Kept separate from AppConfig: the storage layer is not wired to the
// upload route yet, and nothing here is read at module load.
// ---------------------------------------------------------------------------------------------------------------

export type OciAuthConfig =
  | { mode: "workload-identity" }
  | { mode: "instance-principal" }
  | { mode: "config-file"; configFilePath: string; profile: string };

export type StorageConfig =
  | { driver: "memory"; memory: { maxObjectBytes: number; maxTotalBytes: number; maxObjects: number } }
  | { driver: "oci"; oci: { namespace: string; bucketName: string; region: string; auth: OciAuthConfig } };

const OCI_AUTH_MODES = ["workload-identity", "instance-principal", "config-file"] as const;
const OCI_IDENT_RE = /^[A-Za-z0-9._-]+$/;

function clampedPositiveInt(value: string | undefined, fallback: number, ceiling: number): number {
  return Math.min(positiveIntFrom(value, fallback), ceiling);
}

/**
 * Reads the photo-storage settings from environment variables.
 *
 * - STORAGE_DRIVER=memory|oci. Unset means "memory" outside production; in production it must be set explicitly,
 *   and "memory" is refused there (in-memory storage is temporary, loses data on restart, and is not for production).
 * - For "oci" every value is required and has NO default: OCI_NAMESPACE, OCI_BUCKET_NAME, OCI_REGION, OCI_AUTH_MODE
 *   (workload-identity | instance-principal | config-file) and, for config-file only, OCI_CONFIG_FILE and
 *   OCI_CONFIG_PROFILE. Missing or malformed values throw StorageConfigError naming the variables (never their values).
 */
export function loadStorageConfig(env: NodeJS.ProcessEnv = process.env): StorageConfig {
  const isProduction = env.NODE_ENV?.trim().toLowerCase() === "production";
  const rawDriver = env.STORAGE_DRIVER?.trim().toLowerCase();

  if (!rawDriver) {
    if (isProduction) {
      throw new StorageConfigError("STORAGE_DRIVER must be set explicitly in production (the in-memory driver is not allowed there).");
    }
    return memoryConfig(env);
  }
  if (rawDriver === "memory") {
    if (isProduction) {
      throw new StorageConfigError(
        "STORAGE_DRIVER=memory is refused in production: in-memory storage is temporary, loses all data on restart and must not be used in production.",
      );
    }
    return memoryConfig(env);
  }
  if (rawDriver !== "oci") {
    throw new StorageConfigError('STORAGE_DRIVER must be "memory" or "oci".');
  }

  const get = (name: string): string | undefined => env[name]?.trim() || undefined;
  const authMode = get("OCI_AUTH_MODE");
  const missing: string[] = [];
  const invalid: string[] = [];

  const namespace = get("OCI_NAMESPACE");
  const bucketName = get("OCI_BUCKET_NAME");
  const region = get("OCI_REGION");
  for (const [name, value] of [["OCI_NAMESPACE", namespace], ["OCI_BUCKET_NAME", bucketName], ["OCI_REGION", region]] as const) {
    if (value === undefined) missing.push(name);
    else if (!OCI_IDENT_RE.test(value)) invalid.push(name);
  }

  let auth: OciAuthConfig | undefined;
  if (authMode === undefined) {
    missing.push("OCI_AUTH_MODE");
  } else if (!(OCI_AUTH_MODES as readonly string[]).includes(authMode)) {
    invalid.push("OCI_AUTH_MODE");
  } else if (authMode === "config-file") {
    const configFilePath = get("OCI_CONFIG_FILE");
    const profile = get("OCI_CONFIG_PROFILE");
    if (configFilePath === undefined) missing.push("OCI_CONFIG_FILE");
    if (profile === undefined) missing.push("OCI_CONFIG_PROFILE");
    else if (!OCI_IDENT_RE.test(profile)) invalid.push("OCI_CONFIG_PROFILE");
    if (configFilePath !== undefined && profile !== undefined) auth = { mode: "config-file", configFilePath, profile };
  } else {
    auth = { mode: authMode as "workload-identity" | "instance-principal" };
  }

  if (missing.length > 0 || invalid.length > 0 || !namespace || !bucketName || !region || !auth) {
    const parts: string[] = [];
    if (missing.length > 0) parts.push(`missing: ${missing.join(", ")}`);
    if (invalid.length > 0) parts.push(`invalid: ${invalid.join(", ")}`);
    throw new StorageConfigError(`OCI storage configuration is incomplete (${parts.join("; ")}). No defaults are applied.`);
  }
  return { driver: "oci", oci: { namespace, bucketName, region, auth } };
}

function memoryConfig(env: NodeJS.ProcessEnv): StorageConfig {
  return {
    driver: "memory",
    memory: {
      maxObjectBytes: clampedPositiveInt(env.STORAGE_MEMORY_MAX_OBJECT_BYTES, DEFAULT_MEMORY_LIMITS.maxObjectBytes, MEMORY_LIMIT_CEILINGS.maxObjectBytes),
      maxTotalBytes: clampedPositiveInt(env.STORAGE_MEMORY_MAX_TOTAL_BYTES, DEFAULT_MEMORY_LIMITS.maxTotalBytes, MEMORY_LIMIT_CEILINGS.maxTotalBytes),
      maxObjects: clampedPositiveInt(env.STORAGE_MEMORY_MAX_OBJECTS, DEFAULT_MEMORY_LIMITS.maxObjects, MEMORY_LIMIT_CEILINGS.maxObjects),
    },
  };
}

/**
 * PRIVACY_VERSION: unset or empty means "not configured" (undefined, silently). A value that does not match the
 * version identifier pattern is treated as not configured, with a startup warning that names the variable but
 * never echoes the value.
 */
export function privacyVersionFrom(value: string | undefined): string | undefined {
  const v = value?.trim();
  if (!v) return undefined;
  if (!VERSION_PATTERN.test(v)) {
    console.warn("PRIVACY_VERSION is invalid (expected letters, digits, '.', '_' or '-', 1-64 characters, starting with a letter or digit); the privacy document is treated as not configured.");
    return undefined;
  }
  return v;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const allowedOrigins = (env.CORS_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter((o) => o.length > 0 && o !== "*");

  return {
    stackProjectId: env.STACK_PROJECT_ID ?? "",
    stackApiUrl: (env.STACK_API_URL ?? "https://api.stack-auth.com").replace(/\/+$/, ""),
    allowedOrigins,
    trustProxy: trustProxyHopsFrom(env.TRUST_PROXY_HOPS),
    termsVersion: env.TERMS_VERSION?.trim() || "placeholder-0",
    privacyVersion: privacyVersionFrom(env.PRIVACY_VERSION),
    bodyLimit: bodyLimitFrom(env.BODY_LIMIT),
    albumCoverImages: coverImagesFrom(env.ALBUM_COVER_IMAGES),
    maxUploadBytes: maxUploadBytesFrom(env.MAX_UPLOAD_BYTES),
    rateLimits: {
      general: { windowMs: 15 * 60_000, limit: positiveIntFrom(env.RATE_LIMIT_GENERAL, 300) },
      authFailure: { windowMs: 15 * 60_000, limit: positiveIntFrom(env.RATE_LIMIT_AUTH_FAILURES, 20) },
      upload: { windowMs: 15 * 60_000, limit: positiveIntFrom(env.RATE_LIMIT_UPLOAD, 30) },
      write: { windowMs: 15 * 60_000, limit: positiveIntFrom(env.RATE_LIMIT_WRITE, 60) },
      // Decision 6 values (docs/decisions.md): 15-minute windows, in-memory, per replica.
      summaries: { windowMs: 15 * 60_000, limit: positiveIntFrom(env.RATE_LIMIT_SUMMARIES, 120) },
      read: { windowMs: 15 * 60_000, limit: positiveIntFrom(env.RATE_LIMIT_READ, 600) },
      consentWrite: { windowMs: 15 * 60_000, limit: positiveIntFrom(env.RATE_LIMIT_CONSENT_WRITE, 20) },
      uploadFiles: { windowMs: 15 * 60_000, limit: positiveIntFrom(env.RATE_LIMIT_UPLOAD_FILES, 300) },
    },
  };
}
