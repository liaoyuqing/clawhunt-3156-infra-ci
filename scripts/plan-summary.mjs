#!/usr/bin/env node
// Build a safe Terraform plan summary for a pull-request comment.
//
// The summary is derived from `terraform show -json` output. Only resource
// addresses and the change action are read; every attribute value in the plan
// file is ignored, so credentials and connection strings can never reach the
// comment. A final scrub pass removes secret-shaped text as defence in depth.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const COMMENT_MARKER = "<!-- infra-ci:terraform-plan-summary -->";

const SUMMARY_ACTIONS = ["create", "update", "replace", "delete"];
const MAX_ADDRESSES = 120;

export function scrubSecrets(text) {
  return String(text)
    .replace(/-----BEGIN[^\n]*-----([\s\S]*?)-----END[^\n]*-----/g, "[redacted-key-material]")
    .replace(/((?:password|passwd|secret|token|access[_-]?key|secret[_-]?key)\s*[=:]\s*)([^\s`]+)/gi, "$1[redacted]")
    .replace(/((?:mysql|postgres|postgresql|redis|mongodb|amqp)(?:\+\w+)?:\/\/)([^\s`]+)/gi, "$1[redacted]");
}

function classify(actions) {
  const set = new Set(actions || []);
  if (set.has("create") && set.has("delete")) return "replace";
  if (set.has("delete")) return "delete";
  if (set.has("create")) return "create";
  if (set.has("update")) return "update";
  if (set.size === 1 && set.has("no-op")) return "no_change";
  return null;
}

export function summarizePlan(plan, meta = {}) {
  if (!plan || !Array.isArray(plan.resource_changes)) {
    throw new Error("plan JSON does not contain a resource_changes array");
  }
  const counts = { create: 0, update: 0, replace: 0, delete: 0, no_change: 0 };
  const addresses = { create: [], update: [], replace: [], delete: [] };
  for (const change of plan.resource_changes) {
    const kind = classify(change?.change?.actions);
    if (!kind) continue;
    counts[kind] += 1;
    if (kind !== "no_change" && change.address) addresses[kind].push(change.address);
  }
  return {
    environment: meta.environment || "dev",
    commit: meta.commit || "",
    runUrl: meta.runUrl || "",
    counts,
    addresses,
  };
}

function shortCommit(commit) {
  const value = String(commit || "").trim();
  return value ? value.slice(0, 8) : "unknown";
}

export function renderComment(summary) {
  const environment = summary.environment || "dev";
  const counts = summary.counts || {};
  const addresses = summary.addresses || {};
  const total = SUMMARY_ACTIONS.reduce((acc, action) => acc + (counts[action] || 0), 0);
  const lines = [
    COMMENT_MARKER,
    "## Terraform 计划摘要（" + environment + "）",
    "",
    "| 变更 | 数量 |",
    "| --- | --- |",
  ];
  for (const action of SUMMARY_ACTIONS) {
    lines.push("| " + action + " | " + (counts[action] || 0) + " |");
  }
  lines.push("| no-op | " + (counts.no_change || 0) + " |");
  lines.push("");
  if (total === 0) {
    lines.push("本次计划没有资源变更。");
  } else {
    const flat = [];
    for (const action of SUMMARY_ACTIONS) {
      for (const address of addresses[action] || []) {
        flat.push("- `" + action + "` `" + String(address).replace(/`/g, "'") + "`");
      }
    }
    const shown = flat.slice(0, MAX_ADDRESSES);
    lines.push("<details><summary>资源地址（" + flat.length + " 个）</summary>", "");
    lines.push(...shown);
    if (flat.length > shown.length) {
      lines.push("- 另有 " + (flat.length - shown.length) + " 个资源地址未展开。");
    }
    lines.push("", "</details>", "");
  }
  lines.push("计划基于提交 `" + shortCommit(summary.commit) + "`。");
  if (summary.runUrl && /^https?:\/\//.test(summary.runUrl)) {
    lines.push("", "工作流运行记录：" + summary.runUrl);
  }
  return scrubSecrets(lines.join("\n"));
}

function argValue(argv, name) {
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] : undefined;
}

function main() {
  const argv = process.argv.slice(2);
  const planPath = argValue(argv, "--plan");
  if (!planPath) {
    console.error("usage: node scripts/plan-summary.mjs --plan <tfplan.json> [--environment dev] [--commit <sha>] [--run-url <url>] [--out <summary.json>] [--markdown <comment.md>]");
    process.exit(2);
  }
  const plan = JSON.parse(readFileSync(resolve(planPath), "utf8"));
  const summary = summarizePlan(plan, {
    environment: argValue(argv, "--environment") || "dev",
    commit: argValue(argv, "--commit") || "",
    runUrl: argValue(argv, "--run-url") || "",
  });
  const body = renderComment(summary);
  const outPath = argValue(argv, "--out");
  const markdownPath = argValue(argv, "--markdown");
  if (outPath) writeFileSync(resolve(outPath), JSON.stringify(summary, null, 2) + "\n", "utf8");
  if (markdownPath) writeFileSync(resolve(markdownPath), body + "\n", "utf8");
  if (!markdownPath) process.stdout.write(body + "\n");
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) main();
