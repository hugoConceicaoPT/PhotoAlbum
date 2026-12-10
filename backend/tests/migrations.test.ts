import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";

// Unit tests with a fake SQL client (no database). Real-PostgreSQL behaviour is covered by the opt-in
// tests in tests/integration (npm run test:integration).
const statements: string[] = [];
const recorded = new Set<string>();
vi.mock("../config/db.js", () => ({
  default: (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join("?");
    statements.push(text);
    if (/SELECT id FROM schema_migrations/.test(text)) return Promise.resolve([...recorded].map((id) => ({ id })));
    if (/INSERT INTO schema_migrations/.test(text)) {
      recorded.add(values[0] as string);
      return Promise.resolve([]);
    }
    return Promise.resolve([]);
  },
}));

const { MIGRATIONS, assertMigrationOrder, runMigrations, MigrationError } = await import("../migrations/migrate.js");
const quiet = { info: () => undefined, warn: () => undefined };

beforeEach(() => {
  statements.length = 0;
  recorded.clear();
});

describe("migrations are explicit (decision 10)", () => {
  it("importing the migration module runs nothing", () => {
    expect(statements).toEqual([]);
  });

  it("the server never imports or runs migrations on startup", () => {
    for (const file of ["../server.ts", "../app.ts"]) {
      const src = fs.readFileSync(new URL(file, import.meta.url), "utf8");
      expect(src).not.toMatch(/migrations\/(migrate|run)/);
    }
  });

  it("lists the six approved migrations in ascending order (existing entries unchanged)", () => {
    expect(MIGRATIONS.map((m) => m.id)).toEqual([
      "001_album",
      "002_collection",
      "003_image",
      "004_terms_consents",
      "005_summary_indexes",
      "006_consent_documents",
    ]);
    expect(() => assertMigrationOrder()).not.toThrow();
  });
});

describe("runMigrations (fake client)", () => {
  it("applies pending steps in order, records each after it succeeds, skips recorded ones", async () => {
    const order: string[] = [];
    const list = [
      { id: "001_a", description: "a", up: async () => void order.push("a") },
      { id: "002_b", description: "b", up: async () => void order.push("b") },
    ];
    recorded.add("001_a");
    const r = await runMigrations(list, quiet);
    expect(order).toEqual(["b"]);
    expect(r).toEqual({ applied: ["002_b"], skipped: ["001_a"] });
    expect(recorded.has("002_b")).toBe(true);
  });

  it("does not record a failed step and does not attempt later ones", async () => {
    const later = vi.fn(async () => undefined);
    const list = [
      { id: "001_a", description: "a", up: async () => undefined },
      { id: "002_b", description: "b", up: async () => { throw Object.assign(new Error("nope"), { code: "42P01" }); } },
      { id: "003_c", description: "c", up: later },
    ];
    await expect(runMigrations(list, quiet)).rejects.toBeInstanceOf(MigrationError);
    expect([...recorded]).toEqual(["001_a"]);
    expect(later).not.toHaveBeenCalled();
  });

  it("failure messages carry the step id and SQLSTATE but nothing else", async () => {
    const list = [{ id: "001_a", description: "a", up: async () => { throw Object.assign(new Error("relation x does not exist"), { code: "42P01" }); } }];
    await expect(runMigrations(list, quiet)).rejects.toThrow("Migration 001_a failed: relation x does not exist (code 42P01)");
  });

  it("rejects duplicate or unsorted ids before any statement runs", async () => {
    const noop = async () => undefined;
    await expect(runMigrations([{ id: "002", description: "", up: noop }, { id: "001", description: "", up: noop }], quiet)).rejects.toThrow(/ascending/);
    await expect(runMigrations([{ id: "001", description: "", up: noop }, { id: "001", description: "", up: noop }], quiet)).rejects.toThrow(/ascending/);
    expect(statements).toEqual([]);
  });
});
