import { describe, expect, it } from "vitest";
import request from "supertest";
import { loadConfig, trustProxyWarning } from "../config/env.js";
import { createApp } from "../app.js";
import { mockVerifier, testConfig } from "./helpers.js";

describe("decision 8 step B: trust proxy configuration", () => {
  it("defaults to 0 hops when TRUST_PROXY_HOPS is unset", () => {
    expect(loadConfig({}).trustProxy).toBe(0);
  });

  it("keeps 0 for explicit 0 and for invalid or negative values (never guesses a hop count)", () => {
    expect(loadConfig({ TRUST_PROXY_HOPS: "0" }).trustProxy).toBe(0);
    expect(loadConfig({ TRUST_PROXY_HOPS: "abc" }).trustProxy).toBe(0);
    expect(loadConfig({ TRUST_PROXY_HOPS: "-1" }).trustProxy).toBe(0);
    expect(loadConfig({ TRUST_PROXY_HOPS: "true" }).trustProxy).toBe(0);
  });

  it("accepts only an explicit positive hop count", () => {
    expect(loadConfig({ TRUST_PROXY_HOPS: "1" }).trustProxy).toBe(1);
  });
});

describe("decision 8 step B: startup warning", () => {
  it("warns when trust proxy = 0 and explains the wrong-client-IP risk behind a proxy or load balancer", () => {
    const w = trustProxyWarning({ trustProxy: 0 });
    expect(w).toContain("trust proxy = 0");
    expect(w).toMatch(/load balancer or reverse proxy/);
    expect(w).toMatch(/rate limiting .*may use the wrong client IP/);
    expect(w).toContain("TRUST_PROXY_HOPS");
  });

  it("warns for the default (unset) configuration", () => {
    expect(trustProxyWarning(loadConfig({}))).not.toBeNull();
  });

  it("does not warn when hops are explicitly configured", () => {
    expect(trustProxyWarning({ trustProxy: 1 })).toBeNull();
  });
});

describe("trust proxy behaviour in the app (req.ip)", () => {
  const withIpRoute = (trustProxy: number) =>
    createApp(testConfig({ trustProxy }), mockVerifier, (a) => {
      a.get("/__ip", (req, res) => {
        res.json({ ip: req.ip });
      });
    });

  it("0 hops: a spoofed X-Forwarded-For is ignored and req.ip is the socket peer", async () => {
    const res = await request(withIpRoute(0)).get("/__ip").set("X-Forwarded-For", "6.6.6.6");
    expect(res.status).toBe(200);
    expect(res.body.ip).not.toBe("6.6.6.6");
  });

  it("1 hop: only the nearest entry is trusted, so a client-prepended spoof does not become req.ip", async () => {
    // Chain as built by one real proxy: "<client-supplied>, <address the proxy saw>".
    const res = await request(withIpRoute(1)).get("/__ip").set("X-Forwarded-For", "6.6.6.6, 203.0.113.9");
    expect(res.body.ip).toBe("203.0.113.9");
  });
});
