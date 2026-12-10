import { describe, expect, it } from "vitest";
import request from "supertest";
import { loadConfig, maxUploadBytesFrom, MAX_UPLOAD_BYTES_LIMIT, positiveIntFrom, MAX_TRUST_PROXY_HOPS, trustProxyHopsFrom, trustProxyWarning } from "../config/env.js";
import { createApp } from "../app.js";
import { mockVerifier } from "./helpers.js";

describe("RATE_LIMIT_* parsing (Security L1 / QA Q4)", () => {
  it("accepts integers >= 1, digits only", () => {
    expect(positiveIntFrom("1", 300)).toBe(1);
    expect(positiveIntFrom("120", 300)).toBe(120);
    expect(positiveIntFrom(" 45 ", 300)).toBe(45);
    expect(positiveIntFrom("007", 300)).toBe(7);
  });

  it("falls back to the default for 0, negative, non-integer, partly numeric, empty and unset values", () => {
    for (const bad of ["0", "00", "-1", "-0", "1.5", "1e3", "10abc", "abc", "", "  ", "+5", "0x10", "Infinity", "NaN"]) {
      expect(positiveIntFrom(bad, 300), `value ${JSON.stringify(bad)}`).toBe(300);
    }
    expect(positiveIntFrom(undefined, 300)).toBe(300);
  });

  it("falls back for numbers beyond the safe integer range", () => {
    expect(positiveIntFrom("99999999999999999999999", 300)).toBe(300);
  });

  it("loadConfig applies the default to every RATE_LIMIT_* variable set to 0 or garbage", () => {
    const names = [
      "RATE_LIMIT_GENERAL",
      "RATE_LIMIT_AUTH_FAILURES",
      "RATE_LIMIT_UPLOAD",
      "RATE_LIMIT_WRITE",
      "RATE_LIMIT_SUMMARIES",
      "RATE_LIMIT_READ",
      "RATE_LIMIT_CONSENT_WRITE",
      "RATE_LIMIT_UPLOAD_FILES",
    ];
    const defaults = loadConfig({}).rateLimits;
    for (const bad of ["0", "-5", "2abc", "1.5"]) {
      const cfg = loadConfig(Object.fromEntries(names.map((n) => [n, bad]))).rateLimits;
      expect(cfg).toEqual(defaults);
    }
  });

  it("keeps the approved defaults (general backstop 300, summaries 120, read 600, consent 20, upload 30, write 60)", () => {
    const r = loadConfig({}).rateLimits;
    expect([r.general.limit, r.summaries.limit, r.read.limit, r.consentWrite.limit, r.upload.limit, r.write.limit]).toEqual([
      300, 120, 600, 20, 30, 60,
    ]);
  });

  it("honours a valid override", () => {
    expect(loadConfig({ RATE_LIMIT_GENERAL: "5" }).rateLimits.general.limit).toBe(5);
  });

  it("RATE_LIMIT_GENERAL=0 does not brick the app: requests are served (previously the first request got 429)", async () => {
    const cfg = loadConfig({ STACK_PROJECT_ID: "proj-test", RATE_LIMIT_GENERAL: "0" });
    const app = createApp(cfg, mockVerifier, (a) => {
      a.get("/__ping", (_req, res) => {
        res.json({ ok: true });
      });
    });
    const statuses = [];
    for (let i = 0; i < 3; i++) statuses.push((await request(app).get("/__ping")).status);
    expect(statuses).toEqual([200, 200, 200]);
  });
});

describe("TRUST_PROXY_HOPS strict parsing (Security L2 / QA Q3)", () => {
  it("documents the cap", () => {
    expect(MAX_TRUST_PROXY_HOPS).toBe(5);
  });

  it("accepts digits 0..5", () => {
    for (let n = 0; n <= 5; n++) expect(trustProxyHopsFrom(String(n))).toBe(n);
    expect(trustProxyHopsFrom(" 2 ")).toBe(2);
  });

  it("falls back to 0 for loose, negative, fractional, textual, empty and over-cap values", () => {
    for (const bad of ["2abc", "abc2", "-1", "1.5", "1e1", "true", "false", "", "  ", "+1", "0x1", "6", "100", "99999999999999999999"]) {
      expect(trustProxyHopsFrom(bad), `value ${JSON.stringify(bad)}`).toBe(0);
    }
    expect(trustProxyHopsFrom(undefined)).toBe(0);
  });

  it("loadConfig uses the strict parser and the startup warning still fires for an invalid value", () => {
    expect(loadConfig({ TRUST_PROXY_HOPS: "2abc" }).trustProxy).toBe(0);
    expect(loadConfig({ TRUST_PROXY_HOPS: "9" }).trustProxy).toBe(0);
    expect(trustProxyWarning(loadConfig({ TRUST_PROXY_HOPS: "2abc" }))).toContain("trust proxy = 0");
    expect(trustProxyWarning(loadConfig({ TRUST_PROXY_HOPS: "9" }))).toContain("trust proxy = 0");
    expect(trustProxyWarning(loadConfig({ TRUST_PROXY_HOPS: "5" }))).toBeNull();
  });
});

describe("MAX_UPLOAD_BYTES strict parsing (Security L-5, decision 7)", () => {
  const TEN_MIB = 10 * 1024 * 1024;

  it("the approved ceiling is 10 MiB", () => {
    expect(MAX_UPLOAD_BYTES_LIMIT).toBe(TEN_MIB);
  });

  it("accepts digits from 1 up to exactly 10 MiB (trimmed)", () => {
    expect(maxUploadBytesFrom("1")).toBe(1);
    expect(maxUploadBytesFrom("2048")).toBe(2048);
    expect(maxUploadBytesFrom(" 5242880 ")).toBe(5_242_880);
    expect(maxUploadBytesFrom(String(TEN_MIB))).toBe(TEN_MIB);
    expect(maxUploadBytesFrom("007")).toBe(7);
  });

  it("never exceeds 10 MiB: larger values are capped", () => {
    for (const big of [String(TEN_MIB + 1), "20971520", "999999999", "9007199254740991"]) {
      expect(maxUploadBytesFrom(big), big).toBe(TEN_MIB);
    }
  });

  it("falls back to 10 MiB for 0, empty, negative, decimal, exponent, hex, half-parsed, unsafe and non-numeric values", () => {
    for (const bad of ["0", "00", "", "  ", "-1", "-0", "1.5", "5.0", "1e6", "0x10", "10abc", "abc10", "10 20", "+5", "NaN", "Infinity", "99999999999999999999", "١٢٣"]) {
      expect(maxUploadBytesFrom(bad), JSON.stringify(bad)).toBe(TEN_MIB);
    }
    expect(maxUploadBytesFrom(undefined)).toBe(TEN_MIB);
  });

  it("loadConfig uses the strict parser", () => {
    expect(loadConfig({ MAX_UPLOAD_BYTES: "0" }).maxUploadBytes).toBe(TEN_MIB);
    expect(loadConfig({ MAX_UPLOAD_BYTES: "10abc" }).maxUploadBytes).toBe(TEN_MIB);
    expect(loadConfig({ MAX_UPLOAD_BYTES: "52428800" }).maxUploadBytes).toBe(TEN_MIB);
    expect(loadConfig({ MAX_UPLOAD_BYTES: "4096" }).maxUploadBytes).toBe(4096);
    expect(loadConfig({}).maxUploadBytes).toBe(TEN_MIB);
  });
});
