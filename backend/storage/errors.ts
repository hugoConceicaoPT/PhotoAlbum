/**
 * Typed errors for the photo storage boundary. Callers (routes, services) branch on `code` or `instanceof`
 * and never see provider-specific errors. Messages are fixed, generic strings that are safe to log; they never
 * contain object keys, bucket names, namespaces, credentials or provider response bodies. The original provider
 * error, when there is one, is kept in `cause` for server-side diagnostics only and must not be sent to clients.
 */
export type StorageErrorCode =
  | "NOT_FOUND"
  | "INVALID_KEY"
  | "INVALID_INPUT"
  | "LIMIT_EXCEEDED"
  | "OPERATION_FAILED";

export class StorageError extends Error {
  readonly code: StorageErrorCode;
  readonly cause?: unknown;

  constructor(code: StorageErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    if (cause !== undefined) this.cause = cause;
  }
}

/** The object does not exist (or is not visible to the application identity). */
export class StorageNotFoundError extends StorageError {
  constructor(cause?: unknown) {
    super("NOT_FOUND", "Storage object not found", cause);
  }
}

/** The object key is not one the backend could have generated (see storage/keys.ts). */
export class StorageInvalidKeyError extends StorageError {
  constructor() {
    super("INVALID_KEY", "Invalid storage object key");
  }
}

/** Bad caller input: unsupported content type, declared size not matching the bytes, unreadable body, ... */
export class StorageInvalidInputError extends StorageError {
  constructor(message: string) {
    super("INVALID_INPUT", message);
  }
}

/** A configured size, quota or object-count safeguard was hit (used by the in-memory adapter). */
export class StorageLimitError extends StorageError {
  constructor(message: string) {
    super("LIMIT_EXCEEDED", message);
  }
}

/** The provider failed (network, authorization, 5xx, ...). Retrying may or may not help; never expose `cause`. */
export class StorageOperationError extends StorageError {
  constructor(operation: "put" | "get" | "head" | "delete", cause?: unknown) {
    super("OPERATION_FAILED", `Storage ${operation} failed`, cause);
  }
}

/** Storage configuration is missing or invalid. Thrown at startup/factory time, never per request. */
export class StorageConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageConfigError";
  }
}
