import { loadStorageConfig, type StorageConfig } from "../config/env.js";
import { createMemoryStorage } from "./memoryStorage.js";
import { createOciObjectStorageClient } from "./ociClient.js";
import { createOciPhotoStorage } from "./ociStorage.js";
import type { PhotoStorage } from "./types.js";

export * from "./errors.js";
export * from "./keys.js";
export type * from "./types.js";
export { createMemoryStorage } from "./memoryStorage.js";
export { createOciPhotoStorage, type OciObjectStorageClientLike } from "./ociStorage.js";

/**
 * Builds the configured photo storage. Throws StorageConfigError for missing/invalid configuration, or when the
 * in-memory driver is requested in production. Not yet called by the upload route (later wave).
 */
export async function createPhotoStorage(config: StorageConfig = loadStorageConfig()): Promise<PhotoStorage> {
  if (config.driver === "memory") {
    return createMemoryStorage({ limits: config.memory });
  }
  const { namespace, bucketName, region, auth } = config.oci;
  const client = await createOciObjectStorageClient({ region, auth });
  return createOciPhotoStorage({ client, namespace, bucketName });
}
