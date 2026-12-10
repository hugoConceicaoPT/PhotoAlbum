import { describe, expect, it } from "vitest";
import { validateAdminUrl } from "./integration/pgHarness.js";

// Security L4: no database needed. The harness must refuse anything that is not a plain local URL.
describe("integration harness: LOCAL_TEST_ADMIN_URL validation", () => {
  it.each([
    "postgres://postgres@127.0.0.1:5432/postgres",
    "postgresql://postgres:pw@localhost:54331/postgres",
    "postgres://postgres@[::1]:5432/postgres",
    "postgres://postgres@127.0.0.1:5432/postgres?sslmode=disable",
    "postgres://postgres@127.0.0.1:5432/postgres?application_name=it&connect_timeout=5",
  ])("accepts %s", (url) => {
    expect(validateAdminUrl(url).hostname).toMatch(/^(localhost|127\.0\.0\.1|\[::1\])$/);
  });

  it.each([
    "postgres://postgres@db.example.com:5432/postgres",
    "postgres://postgres@ep-cool-name-123.eu-central-1.aws.neon.tech/neondb",
    "postgres://postgres@10.0.0.5:5432/postgres",
    "postgres://postgres@127.0.0.1.evil.example/postgres",
    "postgres://postgres@localhost.evil.example/postgres",
    "postgres://postgres@127.0.0.1,db.example.com:5432/postgres",
    "postgres://127.0.0.1@db.example.com/postgres", // local-looking userinfo, remote host
    "postgres:///postgres", // empty host: libpq would fall back to a socket or PGHOST
  ])("rejects non-local or empty host: %s", (url) => {
    expect(() => validateAdminUrl(url)).toThrow(/non-local host|not a valid URL/);
  });

  it.each([
    "postgres://postgres@127.0.0.1/postgres?host=db.example.com",
    "postgres://postgres@127.0.0.1/postgres?HOST=db.example.com",
    "postgres://postgres@127.0.0.1/postgres?hostaddr=203.0.113.9",
    "postgres://postgres@127.0.0.1/postgres?socket=/var/run/postgresql",
    "postgres://postgres@127.0.0.1/postgres?service=remote",
    "postgres://postgres@127.0.0.1/postgres?sslmode=disable&host=db.example.com",
    "postgres://postgres@127.0.0.1/postgres?options=-c%20search_path%3Dx",
    "postgres://postgres@localhost/postgres?host=%2Ftmp",
    "postgres://postgres@localhost/postgres?host=a&host=b",
  ])("rejects host-overriding or unknown query parameters: %s", (url) => {
    expect(() => validateAdminUrl(url)).toThrow(/query parameter/);
  });

  it("rejects other schemes and garbage", () => {
    expect(() => validateAdminUrl("http://127.0.0.1:5432/postgres")).toThrow(/scheme/);
    expect(() => validateAdminUrl("not a url")).toThrow(/not a valid URL/);
    expect(() => validateAdminUrl("")).toThrow(/not a valid URL/);
  });

  it("never echoes the password in an error message", () => {
    for (const url of ["postgres://u:s3cretPW@db.example.com/x", "postgres://u:s3cretPW@127.0.0.1/x?host=evil"]) {
      try {
        validateAdminUrl(url);
        expect.unreachable();
      } catch (e) {
        expect(String((e as Error).message)).not.toContain("s3cretPW");
      }
    }
  });
});
