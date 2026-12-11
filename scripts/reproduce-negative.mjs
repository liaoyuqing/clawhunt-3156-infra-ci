#!/usr/bin/env node
// Offline, deterministic reproduction of the two failing checks (AC1 and AC2).
//
// The script copies this repository into a temporary directory, injects a
// negative fixture (one badly formatted line plus an ingress rule open to any
// source), and asserts that:
//
//   1. terraform fmt -check -recursive exits non-zero on the negative copy,
//   2. checkov exits non-zero and reports CKV_ALI_SG_OPEN_INGRESS,
//   3. terraform fmt exits 0 on a clean copy,
//   4. checkov exits 0 on a clean copy.
//
// Exit code 0 means all four assertions held. It needs terraform and checkov
// on PATH; set TERRAFORM_BIN / CHECKOV_BIN to point at them explicitly.
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = process.cwd();
const SKIP = new Set([".git", ".terraform", "node_modules", "evidence", "_audit", "_queue", "_tools", "_local"]);
const SKIP_EXT = [".zip"];
const terraform = process.env.TERRAFORM_BIN || "terraform";
const checkov = process.env.CHECKOV_BIN || "checkov";

const NEGATIVE_FIXTURE = [
  "# negative fixture: one badly indented line plus an open ingress rule",
  'resource "alicloud_security_group" "repro_open" {',
  '  name        = "repro-open"',
  '  description = "reproduction fixture"',
  "  vpc_id      = module.network.vpc_id",
  "}",
  "",
  'resource "alicloud_security_group_rule" "repro_open" {',
  '    type              = "ingress"',
  '  ip_protocol       = "tcp"',
  '  port_range        = "22/22"',
  '  cidr_ip           = "0.0.0.0/0"',
  "  security_group_id = alicloud_security_group.repro_open.id",
  "}",
  "",
].join("\n");

function run(command, args, cwd) {
  // Windows ships checkov as a .cmd shim, which only run through the command
  // interpreter; everywhere else the binary is executed directly.
  const windows = process.platform === "win32";
  const result = windows
    ? spawnSync("cmd.exe", ["/d", "/s", "/c", command, ...args], { cwd, encoding: "utf8" })
    : spawnSync(command, args, { cwd, encoding: "utf8" });
  return {
    status: result.status === null ? 1 : result.status,
    output: String(result.stdout || "") + String(result.stderr || "") + (result.error ? String(result.error.message) : ""),
  };
}

function requireTool(command, args, name, hint) {
  const probe = run(command, args, ROOT);
  if (probe.status === 0) return;
  const detail = probe.output.split("\n").map((line) => line.trim()).filter(Boolean)[0] || "(no output)";
  console.error("[MISSING] " + name + " 未找到或无法执行：" + command);
  console.error("          探测命令 " + command + " " + args.join(" ") + " 返回 " + probe.status + "：" + detail);
  console.error("          " + hint);
  console.error("          安装后重试，或用环境变量指向可执行文件。");
  process.exit(2);
}

function copyRepo(destination) {
  cpSync(ROOT, destination, {
    recursive: true,
    filter: (source) => {
      const name = source.split(/[\\/]/).pop();
      if (SKIP.has(name)) return false;
      if (SKIP_EXT.some((extension) => name.endsWith(extension))) return false;
      if (name === "plan.json" || name === "tfplan") return false;
      return true;
    },
  });
}

const assertions = [];
function assertStep(name, actual, expected, detail) {
  const ok = expected === "non-zero" ? actual !== 0 : actual === 0;
  assertions.push(ok);
  console.log("[" + (ok ? "PASS" : "FAIL") + "] " + name + " -> EXIT " + actual + " (expected " + expected + ")");
  if (detail) for (const line of detail.split("\n").filter(Boolean).slice(0, 6)) console.log("       " + line.trim());
}

requireTool(terraform, ["version"], "terraform", "需要 Terraform 1.9.8：安装并加入 PATH，或设置 TERRAFORM_BIN=<可执行文件>。");
requireTool(checkov, ["--version"], "checkov", "需要 Checkov 3.4.x：python -m pip install checkov，或设置 CHECKOV_BIN=<可执行文件>。");

const workdir = mkdtempSync(join(tmpdir(), "infra-ci-repro-"));
console.log("temporary work dir: " + workdir.replace(/\\/g, "/"));
console.log("source repository:  " + resolve(ROOT).replace(/\\/g, "/"));
console.log("terraform: " + terraform + "   checkov: " + checkov + "\n");

try {
  const negative = join(workdir, "negative");
  copyRepo(negative);
  writeFileSync(join(negative, "infra", "envs", "dev", "zz-repro-negative.tf"), NEGATIVE_FIXTURE, "utf8");

  const negativeFmt = run(terraform, ["fmt", "-check", "-recursive", "infra"], negative);
  assertStep(
    "step 1/4 terraform fmt -check -recursive (negative copy)",
    negativeFmt.status,
    "non-zero",
    negativeFmt.output.split("\n").filter((line) => line.includes("zz-repro-negative")).join("\n") || negativeFmt.output,
  );

  const negativeCheckov = run(checkov, ["--config-file", "checkov.yaml", "--output", "cli"], negative);
  const hits = negativeCheckov.output.split("\n").filter((line) => line.includes("CKV_ALI_SG_OPEN_INGRESS") || line.includes("FAILED for resource")).join("\n");
  assertStep("step 2/4 checkov --config-file checkov.yaml (negative copy)", negativeCheckov.status, "non-zero", hits);
  const policyHit = negativeCheckov.output.includes("CKV_ALI_SG_OPEN_INGRESS") && negativeCheckov.output.includes("FAILED for resource");
  assertions.push(policyHit);
  console.log("[" + (policyHit ? "PASS" : "FAIL") + "] step 2b/4 checkov output names CKV_ALI_SG_OPEN_INGRESS and the failing resource");

  const clean = join(workdir, "clean");
  copyRepo(clean);
  const cleanFmt = run(terraform, ["fmt", "-check", "-recursive", "infra"], clean);
  assertStep("step 3/4 terraform fmt -check -recursive (clean copy)", cleanFmt.status, "zero", cleanFmt.output);

  const cleanCheckov = run(checkov, ["--config-file", "checkov.yaml", "--output", "cli"], clean);
  const summaryLine = cleanCheckov.output.split("\n").filter((line) => line.includes("Passed checks") || line.includes("Failed checks")).join(" ");
  assertStep("step 4/4 checkov --config-file checkov.yaml (clean copy)", cleanCheckov.status, "zero", summaryLine);
} finally {
  rmSync(workdir, { recursive: true, force: true });
}

const passed = assertions.filter(Boolean).length;
console.log("\nRESULT: " + (passed === assertions.length ? "PASS" : "FAIL") + " (" + passed + "/" + assertions.length + " assertions)");
process.exitCode = passed === assertions.length ? 0 : 1;
