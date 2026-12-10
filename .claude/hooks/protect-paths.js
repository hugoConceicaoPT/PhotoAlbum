#!/usr/bin/env node
// PreToolUse hook for Edit|Write|MultiEdit|NotebookEdit.
// Local only: reads the hook input from stdin; no network access, no child processes, no external scripts.
// Denies security configuration (settings, .mcp.json, the hooks themselves), infrastructure and CI paths.
// Asks (advisory) before editing instruction and record files. An "ask" decision was not enforced in the tested session,
// so only the deny list is a hard guarantee.
// Fail-closed: invalid input, a missing path or any internal error blocks the call (exit code 2).
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");
const norm = (p) => p.replace(/\\/g, "/").toLowerCase();
const ROOT_N = norm(ROOT).replace(/\/+$/, "");

function block(msg) {
  process.stderr.write(msg + "\n");
  process.exit(2);
}
function ask(msg) {
  process.stdout.write(
    JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: msg } })
  );
  process.exit(0);
}

// Windows ignores trailing dots and spaces and ":stream" suffixes on the last segment; strip them before comparing.
function clean(p) {
  const parts = norm(p).split("/");
  const last = parts.length - 1;
  parts[last] = parts[last].replace(/:[^/]*$/, "").replace(/[. ]+$/, "");
  return parts.join("/").replace(/\/+/g, "/");
}
function realish(abs) {
  try { return fs.realpathSync.native(abs); } catch {}
  try { return path.join(fs.realpathSync.native(path.dirname(abs)), path.basename(abs)); } catch {}
  return abs;
}

const full = (f) => ROOT_N + "/" + f.toLowerCase();
const DENY_FILES = [".mcp.json", ".claude/settings.json", ".claude/settings.local.json"].map(full);
const DENY_DIRS = [".github/workflows", ".claude/hooks"].map(full);
const DENY_SEGMENTS = new Set(["k8s", "kubernetes", "helm", "charts", "kustomize"]);
const ASK_FILES = ["CLAUDE.md", "skills-lock.json", "docs/decisions.md"].map(full);

function within(c, dir) {
  return c === dir || c.startsWith(dir + "/");
}

function main(raw) {
  let input;
  try { input = JSON.parse(raw); } catch { return block("protect-paths: invalid hook input (blocked, fail-closed)."); }
  const ti = (input && input.tool_input) || {};
  const p = ti.file_path || ti.notebook_path;
  if (typeof p !== "string" || p.length === 0) return block("protect-paths: no file path in the tool input (blocked, fail-closed).");
  const base = typeof input.cwd === "string" && input.cwd ? input.cwd : process.cwd();
  const abs = path.resolve(base, p);
  const cands = [clean(abs), clean(realish(abs))];

  for (const c of cands) {
    if (DENY_FILES.includes(c) || DENY_DIRS.some((d) => within(c, d))) {
      return block("Security configuration, hooks, CI and infrastructure paths are owner-only (CLAUDE.md sections 11, 15 and 16). Ask the owner to make this change.");
    }
    if (c.startsWith(ROOT_N + "/")) {
      const segs = c.slice(ROOT_N.length + 1).split("/");
      if (segs.some((s) => DENY_SEGMENTS.has(s))) return block("Kubernetes, Helm and Kustomize paths are owner-only (CLAUDE.md section 11).");
    }
  }
  for (const c of cands) {
    if (ASK_FILES.includes(c) || /\/claude~\d+\.md$/.test(c)) return ask("Owner-controlled file: confirm with the owner before editing.");
  }
  process.exit(0);
}

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => (raw += d));
process.stdin.on("error", () => block("protect-paths: could not read the hook input (blocked, fail-closed)."));
process.stdin.on("end", () => {
  try { main(raw); } catch (e) { block("protect-paths: internal error (blocked, fail-closed): " + (e && e.message)); }
});
