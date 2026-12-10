import { describe, expect, it } from "vitest";
import { loadStorageConfig } from "../../config/env.js";
import { StorageConfigError, createPhotoStorage } from "../../storage/index.js";
import { DEFAULT_MEMORY_LIMITS, MEMORY_LIMIT_CEILINGS } from "../../storage/memoryStorage.js";

const oci = (extra: Record<string, string> = {}) => ({
  STORAGE_DRIVER: "oci",
  OCI_NAMESPACE: "ns-x",
  OCI_BUCKET_NAME: "bucket-x",
  OCI_REGION: "region-x",
  OCI_AUTH_MODE: "workload-identity",
  ...extra,
});

describe("loadStorageConfig: driver selection", () => {
  it("defaults to memory outside production when STORAGE_DRIVER is unset", () => {
    for (const NODE_ENV of [undefined, "development", "test"]) {
      const cfg = loadStorageConfig(NODE_ENV ? { NODE_ENV } : {});
      expect(cfg.driver).toBe("memory");
    }
  });

  it("refuses an unset STORAGE_DRIVER in production", () => {
    expect(() => loadStorageConfig({ NODE_ENV: "production" })).toThrow(StorageConfigError);
  });

  it("refuses the memory driver in production, with a clear message", () => {
    for (const NODE_ENV of ["production", "Production", " production "]) {
      expect(() => loadStorageConfig({ NODE_ENV, STORAGE_DRIVER: "memory" })).toThrow(/refused in production.*temporary.*lose/is);
    }
  });

  it("rejects unknown drivers", () => {
    expect(() => loadStorageConfig({ STORAGE_DRIVER: "s3" })).toThrow(StorageConfigError);
    expect(() => loadStorageConfig({ STORAGE_DRIVER: "cloudinary" })).toThrow(StorageConfigError);
  });

  it("accepts memory explicitly outside production and oci in production", () => {
    expect(loadStorageConfig({ NODE_ENV: "development", STORAGE_DRIVER: "memory" }).driver).toBe("memory");
    expect(loadStorageConfig({ NODE_ENV: "production", ...oci() }).driver).toBe("oci");
  });
});

describe("loadStorageConfig: memory limits", () => {
  it("uses defaults, then strict positive-integer overrides capped by the ceilings", () => {
    const d = loadStorageConfig({});
    expect(d).toMatchObject({ driver: "memory", memory: DEFAULT_MEMORY_LIMITS });
    const o = loadStorageConfig({ STORAGE_MEMORY_MAX_OBJECT_BYTES: "1024", STORAGE_MEMORY_MAX_TOTAL_BYTES: "4096", STORAGE_MEMORY_MAX_OBJECTS: "7" });
    expect(o).toMatchObject({ memory: { maxObjectBytes: 1024, maxTotalBytes: 4096, maxObjects: 7 } });
    const big = loadStorageConfig({ STORAGE_MEMORY_MAX_TOTAL_BYTES: "999999999999" });
    expect(big.driver === "memory" && big.memory.maxTotalBytes).toBe(MEMORY_LIMIT_CEILINGS.maxTotalBytes);
  });

  it("falls back to defaults for 0, negative or garbage values", () => {
    for (const bad of ["0", "-1", "10abc", "1.5", ""]) {
      expect(loadStorageConfig({ STORAGE_MEMORY_MAX_OBJECTS: bad })).toMatchObject({ memory: { maxObjects: DEFAULT_MEMORY_LIMITS.maxObjects } });
    }
  });
});

describe("loadStorageConfig: OCI has no defaults", () => {
  it("accepts a complete workload identity or instance principal configuration", () => {
    expect(loadStorageConfig(oci())).toEqual({
      driver: "oci",
      oci: { namespace: "ns-x", bucketName: "bucket-x", region: "region-x", auth: { mode: "workload-identity" } },
    });
    expect(loadStorageConfig(oci({ OCI_AUTH_MODE: "instance-principal" }))).toMatchObject({ oci: { auth: { mode: "instance-principal" } } });
  });

  it("config-file mode requires a path and profile", () => {
    expect(loadStorageConfig(oci({ OCI_AUTH_MODE: "config-file", OCI_CONFIG_FILE: "/p/cfg", OCI_CONFIG_PROFILE: "PROF" }))).toMatchObject({
      oci: { auth: { mode: "config-file", configFilePath: "/p/cfg", profile: "PROF" } },
    });
    expect(() => loadStorageConfig(oci({ OCI_AUTH_MODE: "config-file" }))).toThrow(/OCI_CONFIG_FILE.*OCI_CONFIG_PROFILE/s);
  });

  it("names every missing variable, and never invents a value", () => {
    let message = "";
    try {
      loadStorageConfig({ STORAGE_DRIVER: "oci" });
    } catch (e) {
      message = (e as Error).message;
    }
    for (const name of ["OCI_NAMESPACE", "OCI_BUCKET_NAME", "OCI_REGION", "OCI_AUTH_MODE"]) expect(message).toContain(name);
  });

  it("treats blank values as missing, and each single missing variable is an error", () => {
    for (const name of ["OCI_NAMESPACE", "OCI_BUCKET_NAME", "OCI_REGION", "OCI_AUTH_MODE"]) {
      expect(() => loadStorageConfig(oci({ [name]: "   " }))).toThrow(new RegExp(`missing: ${name}`));
      const env: Record<string, string> = oci();
      delete env[name];
      expect(() => loadStorageConfig(env)).toThrow(new RegExp(`missing: ${name}`));
    }
  });

  it("rejects an unknown auth mode and malformed identifiers without echoing their values", () => {
    expect(() => loadStorageConfig(oci({ OCI_AUTH_MODE: "api_key_in_env" }))).toThrow(/invalid: OCI_AUTH_MODE/);
    for (const [name, value] of [["OCI_NAMESPACE", "a/b"], ["OCI_BUCKET_NAME", "x y"], ["OCI_REGION", "r?x=1"]] as const) {
      let message = "";
      try {
        loadStorageConfig(oci({ [name]: value }));
      } catch (e) {
        message = (e as Error).message;
      }
      expect(message).toContain(`invalid: ${name}`);
      expect(message).not.toContain(value);
    }
  });
});

describe("createPhotoStorage", () => {
  it("builds the in-memory driver outside production", async () => {
    const storage = await createPhotoStorage(loadStorageConfig({ NODE_ENV: "test" }));
    expect(storage.driver).toBe("memory");
  });

  it("fails with a StorageConfigError for a hand-built production memory config", async () => {
    const original = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      await expect(
        createPhotoStorage({ driver: "memory", memory: { maxObjectBytes: 1, maxTotalBytes: 1, maxObjects: 1 } }),
      ).rejects.toBeInstanceOf(StorageConfigError);
    } finally {
      if (original === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = original;
    }
  });
});
