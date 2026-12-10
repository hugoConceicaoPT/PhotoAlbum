import { afterEach, describe, expect, it, vi } from "vitest";
import { loadConfig, privacyVersionFrom } from "../config/env.js";

afterEach(() => vi.restoreAllMocks());

describe("PRIVACY_VERSION parsing", () => {
  it("is not configured when unset or blank, without a warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(loadConfig({}).privacyVersion).toBeUndefined();
    expect(loadConfig({ PRIVACY_VERSION: "   " }).privacyVersion).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
  });

  it("accepts a valid identifier (trimmed)", () => {
    expect(loadConfig({ PRIVACY_VERSION: " privacy-v1 " }).privacyVersion).toBe("privacy-v1");
    expect(privacyVersionFrom("v1.2_3")).toBe("v1.2_3");
  });

  it("treats an invalid value as not configured and warns without echoing it", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    for (const bad of ["-v1", "has space", "x".repeat(65), "a/b", "secret value!"]) {
      expect(privacyVersionFrom(bad), bad).toBeUndefined();
    }
    expect(warn).toHaveBeenCalledTimes(5);
    const text = warn.mock.calls.map((c) => String(c[0])).join("\n");
    expect(text).toContain("PRIVACY_VERSION");
    expect(text).not.toContain("secret value");
  });

  it("leaves termsVersion behaviour unchanged", () => {
    expect(loadConfig({}).termsVersion).toBe("placeholder-0");
    expect(loadConfig({ TERMS_VERSION: "terms-v1" }).termsVersion).toBe("terms-v1");
  });
});
