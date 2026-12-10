#!/usr/bin/env node
// PreToolUse hook for Bash and PowerShell.
// Local only: reads the hook input from stdin; no network access, no child processes, no external scripts.
// Exit code 2 blocks the command and sends the message to the agent. A JSON "ask" asks the owner.
// Best effort: it catches plain and chained use at command position, not deliberate obfuscation
// (for example commands assembled from variables, or scripts that call git or kubectl themselves).
// Fail-closed: invalid input, a missing command or any internal error blocks the call.
"use strict";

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

// A command word is recognized at the start, after ; & | ( ` newline { $( , or inside sh -c / bash -c / cmd /c / powershell -Command / find -exec.
const SEP = "(?:^|[;&|(`\\n{]|\\$\\()\\s*";
const SHELL_C = "\\b(?:sh|bash|zsh|dash|cmd|powershell|pwsh)(?:\\.exe)?\\s+(?:-\\S+\\s+){0,6}?(?:-c|/c|-lc|-command)\\s+[\"']?\\s*|-exec(?:dir)?\\s+";
const START = "(?:" + SEP + "|" + SHELL_C + ")";
const ENV = "(?:[A-Za-z_]\\w*=\\S*\\s+){0,6}";
const WRAP = "(?:(?:sudo|time|nohup|nice|command|builtin|env|xargs|exec|call|npx|timeout\\s+\\S+)\\s+(?:-\\S+\\s+){0,6}){0,6}";
const PFX = "(?:[^\\s;&|()`'\"]*[\\\\/])?";
const END = "(?=$|[\\s;&|)\"'`])";
const word = (names) => START + ENV + WRAP + ENV + PFX +"(?:" + names + ")(?:\\.exe|\\.cmd)?";
const GIT = word("git") + "(?:\\s+(?:-C\\s+\\S+|-c\\s+\\S+|--git-dir=\\S+|--work-tree=\\S+|--no-pager|-p|--[a-z-]+)){0,8}\\s+";

const RULES = [
  [new RegExp(GIT + "(?:add|commit|push|reset|rebase|cherry-pick|revert|clean|checkout|switch|restore|stash|merge|pull|am|apply|rm|mv|update-ref|filter-branch|filter-repo|gc|prune|worktree)" + END, "i"),
    "Git state changes are owner-only (CLAUDE.md section 15). Read-only git commands are allowed."],
  [new RegExp(GIT + "branch\\s+(?:\\S+\\s+){0,8}?(?:-D|-d|-m|-M|-f|--delete|--move|--force)(?=\\s|$)", "i"), "Git branch changes are owner-only (CLAUDE.md section 15)."],
  [new RegExp(GIT + "(?:reflog\\s+(?:expire|delete)|tag\\s+(?:\\S+\\s+){0,8}?(?:-d|--delete))", "i"), "Git history changes are owner-only (CLAUDE.md section 15)."],
  [/\bgit\b[^;&|\n]*\s--output(?:=|\s)/i, "git --output writes files; it is not allowed."],
  [new RegExp(word("kubectl|helm|kustomize|terraform|oci") + END, "i"), "Infrastructure tools are owner-only (CLAUDE.md section 11)."],
  [new RegExp(word("docker") + "\\s+(?:\\S+\\s+){0,3}?push" + END, "i"), "Publishing images is owner-only (CLAUDE.md sections 7 and 11)."],
  [new RegExp(word("gh") + "\\s+(?:workflow|release)" + END, "i"), "CI and release actions are owner-only (CLAUDE.md section 11)."],
  [new RegExp(word("npm|pnpm|yarn") + "\\s+(?:\\S+\\s+){0,8}?audit\\s+fix" + END, "i"), "audit fix is not allowed (CLAUDE.md section 2)."],
  // Unusually long chains could be used to push a command out of the bounded patterns above; block them.
  [new RegExp(word("git") + "(?:\\s+(?:-C\\s+\\S+|-c\\s+\\S+|--[a-z-]+(?:=\\S+)?|-p)){9,}", "i"), "Unusually long git option chain (blocked)."],
  [new RegExp(START + "(?:[A-Za-z_]\\w*=\\S*\\s+){7,}\\S", "i"), "Unusually long environment assignment chain before a command (blocked)."],
  [new RegExp(START + "(?:(?:sudo|time|nohup|nice|command|builtin|env|xargs|exec|call|npx)\\s+){7,}\\S", "i"), "Unusually long command wrapper chain (blocked)."],
];

// .env files (any variant except .env.example). Checked per command segment; "git check-ignore" is allowed because it does not read content.
const ENV_FILE = /(?:^|[\s"'\/\\=<>(])\.env(?!\.example(?:$|[\s"';&|)<>]))(?:\.[A-Za-z0-9_-]+)*(?=$|[\s"';&|)<>])/i;
// Best-effort protection against shell writes to owner-controlled files.
// DENY: security configuration (hard block; an "ask" decision was not enforced in the tested session). ASK: instruction and record files.
const PROT_DENY = "(?:\\.mcp\\.json|\\.claude[\\\\/]settings|settings\\.local\\.json|\\.claude[\\\\/]hooks|\\.github[\\\\/]workflows)";
const PROT_ASK = "(?:claude\\.md|skills-lock\\.json|decisions\\.md)";
const redir = (prot) => new RegExp("(?:>>?|\\btee(?:\\s+-\\w+)*)\\s*[\"']?[^\\s;&|]*" + prot, "i");
const verb = (prot) =>
  new RegExp(
    "\\b(?:sed\\s+-[a-z]*i|perl\\s+-[a-z]*i|mv|cp|rm|del|erase|move-item|copy-item|remove-item|set-content|add-content|out-file|new-item|rename-item|git\\s+(?:checkout|restore))\\b[^;&|\\n]*" + prot,
    "i"
  );
const REDIR_DENY = redir(PROT_DENY), VERB_DENY = verb(PROT_DENY), REDIR_ASK = redir(PROT_ASK), VERB_ASK = verb(PROT_ASK);

function main(raw) {
  let input;
  try { input = JSON.parse(raw); } catch { return block("bash-guard: invalid hook input (blocked, fail-closed)."); }
  const c = input && input.tool_input && input.tool_input.command;
  if (typeof c !== "string") return block("bash-guard: no command in the tool input (blocked, fail-closed).");

  const views = [c, c.replace(/["'^]/g, ""), c.replace(/["'^\\]/g, "")];
  for (const v of views) {
    for (const [re, msg] of RULES) if (re.test(v)) return block(msg);
    for (const seg of v.split(/[;&|\n]+/)) {
      if (/^\s*git\s+check-ignore\b/i.test(seg)) continue;
      if (ENV_FILE.test(seg)) return block("Reading .env files is not allowed (CLAUDE.md section 9). Use .env.example.");
    }
  }
  const noise = c.replace(/\d*>&\d+/g, "").replace(/\d*>\s*\/dev\/null/gi, "").replace(/\d*>\s*nul\b/gi, "");
  if (REDIR_DENY.test(noise) || VERB_DENY.test(noise)) return block("Security configuration (settings, .mcp.json, hooks, CI) is owner-only (CLAUDE.md sections 15 and 16). Ask the owner to make this change.");
  if (REDIR_ASK.test(noise) || VERB_ASK.test(noise)) return ask("This command may change an owner-controlled file: confirm with the owner.");
  process.exit(0);
}

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => (raw += d));
process.stdin.on("error", () => block("bash-guard: could not read the hook input (blocked, fail-closed)."));
process.stdin.on("end", () => {
  try { main(raw); } catch (e) { block("bash-guard: internal error (blocked, fail-closed): " + (e && e.message)); }
});
