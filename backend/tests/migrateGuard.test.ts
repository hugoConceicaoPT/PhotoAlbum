import { describe, expect, it } from "vitest";
import { confirmApply, describeTarget, formatTarget } from "../migrations/guard.js";

// Security L3: target confirmation for `npm run migrate`. Pure functions, no database.
describe("describeTarget", () => {
  it("returns host, port and database only", () => {
    const t = describeTarget("postgresql://appuser:s3cretPW@Db.Example.com:6543/photos?sslmode=require");
    expect(t).toEqual({ host: "db.example.com", port: "6543", database: "photos" });
    expect(formatTarget(t)).toBe("db.example.com:6543/photos");
    expect(JSON.stringify(t) + formatTarget(t)).not.toMatch(/s3cretPW|appuser|sslmode/);
  });

  it("defaults the port to 5432", () => {
    expect(describeTarget("postgres://u:p@localhost/x").port).toBe("5432");
  });

  it("rejects invalid URLs, wrong schemes and hostless URLs without echoing the value", () => {
    for (const bad of ["not a url", "mysql://u:s3cretPW@h/x", "postgres:///x"]) {
      try {
        describeTarget(bad);
        expect.unreachable();
      } catch (e) {
        expect((e as Error).message).not.toContain("s3cretPW");
      }
    }
  });

  it.each(["host", "hostaddr", "socket", "service", "HOST"])("rejects the host-overriding query parameter %s", (key) => {
    expect(() => describeTarget(`postgres://u:p@localhost/x?${key}=other`)).toThrow(/query parameter/);
  });
});

describe("confirmApply", () => {
  const target = describeTarget("postgres://u:p@db.example.com:5432/photos");

  it("refuses with no confirmation at all", () => {
    const r = confirmApply(target, {}, []);
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.reason).toMatch(/MIGRATE_EXPECT_HOST/);
    expect(r.ok === false && r.reason).toMatch(/--yes/);
  });

  it("accepts a matching MIGRATE_EXPECT_HOST (case-insensitive, host or host:port)", () => {
    expect(confirmApply(target, { MIGRATE_EXPECT_HOST: "db.example.com" }, [])).toEqual({ ok: true, via: "expect-host" });
    expect(confirmApply(target, { MIGRATE_EXPECT_HOST: " DB.example.com:5432 " }, [])).toEqual({ ok: true, via: "expect-host" });
  });

  it("refuses a MIGRATE_EXPECT_HOST that does not match, even with --yes", () => {
    for (const expected of ["other.example.com", "db.example.com:6543", "example.com", "db.example.com.evil.net"]) {
      expect(confirmApply(target, { MIGRATE_EXPECT_HOST: expected }, ["--yes"]).ok, expected).toBe(false);
    }
  });

  it("accepts --yes when no expectation is set", () => {
    expect(confirmApply(target, {}, ["--yes"])).toEqual({ ok: true, via: "yes" });
  });

  it("an empty MIGRATE_EXPECT_HOST counts as not set", () => {
    expect(confirmApply(target, { MIGRATE_EXPECT_HOST: "  " }, []).ok).toBe(false);
    expect(confirmApply(target, { MIGRATE_EXPECT_HOST: "" }, ["--yes"]).ok).toBe(true);
  });

  it("never puts credentials in the refusal reason", () => {
    const t = describeTarget("postgres://appuser:s3cretPW@db.example.com/photos");
    const r = confirmApply(t, { MIGRATE_EXPECT_HOST: "x" }, []);
    expect(JSON.stringify(r)).not.toMatch(/s3cretPW|appuser/);
  });
});
