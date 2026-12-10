import type { OciAuthConfig } from "../config/env.js";
import { StorageConfigError } from "./errors.js";
import type { OciObjectStorageClientLike } from "./ociStorage.js";

export interface OciClientSettings {
  region: string;
  auth: OciAuthConfig;
}

/**
 * The ONLY module that touches the OCI SDK (oci-common and oci-objectstorage 2.145.0). It is loaded lazily, so the
 * SDK is never imported when the in-memory driver is selected. Business logic depends on PhotoStorage only.
 *
 * Authentication comes from the configured mode; no credential, key or token is read from or written to source:
 * - workload-identity: OKE workload identity (SDK default in-pod service-account certificate/token paths)
 * - instance-principal: OCI instance principal
 * - config-file: an OCI config file path and profile supplied through environment variables (local use)
 *
 * NOT verified against real OCI. Creating a client does not create any OCI resource.
 */
export async function createOciObjectStorageClient(settings: OciClientSettings): Promise<OciObjectStorageClientLike> {
  try {
    const [objectStorage, common] = await Promise.all([import("oci-objectstorage"), import("oci-common")]);
    let provider;
    switch (settings.auth.mode) {
      case "workload-identity":
        provider = new common.OkeWorkloadIdentityAuthenticationDetailsProvider.OkeWorkloadIdentityAuthenticationDetailsProviderBuilder().build();
        break;
      case "instance-principal":
        provider = await new common.InstancePrincipalsAuthenticationDetailsProviderBuilder().build();
        break;
      case "config-file":
        provider = new common.ConfigFileAuthenticationDetailsProvider(settings.auth.configFilePath, settings.auth.profile);
        break;
    }
    const client = new objectStorage.ObjectStorageClient({ authenticationDetailsProvider: provider });
    client.regionId = settings.region;
    // The SDK client is structurally compatible; its generated request/response types reference DOM globals that
    // this project's tsconfig does not include, so the narrow boundary interface is applied with a cast here only.
    return client as unknown as OciObjectStorageClientLike;
  } catch (err) {
    // Do not echo SDK messages: they can contain file paths. The cause is kept for server-side diagnostics.
    const error = new StorageConfigError(`Could not initialise OCI authentication (mode: ${settings.auth.mode}).`);
    (error as Error & { cause?: unknown }).cause = err;
    throw error;
  }
}
