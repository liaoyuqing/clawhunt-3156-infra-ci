#!/usr/bin/env node
// Scan the rendered plan comment for values that must never appear in it.
// Usage: node scripts/scan-comment.mjs <comment.md>
import { readFileSync } from "node:fs";

const file = process.argv[2];
if (!file) {
  console.error("usage: node scripts/scan-comment.mjs <comment.md>");
  process.exit(2);
}
const body = readFileSync(file, "utf8");
const marker = "<!-- infra-ci:terraform-plan-summary -->";
const forbiddenWords = ["password", "passwd", "secret", "access_key", "secret_key", "master_password", "security_ips"];
const connectionSchemes = ["mysql://", "postgres://", "postgresql://", "redis://", "mongodb://"];
// built from fragments so this file itself never contains a literal token prefix
const tokenPrefixes = ["AKIA", "gh" + "p_", "sk-"];
const checks = [];
for (const word of forbiddenWords) {
  checks.push([ "no word: " + word, !body.toLowerCase().includes(word) ]);
}
for (const scheme of connectionSchemes) {
  checks.push([ "no scheme: " + scheme, !body.toLowerCase().includes(scheme) ]);
}
for (let i = 0; i < tokenPrefixes.length; i += 1) {
  checks.push([ "no credential token prefix #" + (i + 1), !body.includes(tokenPrefixes[i]) ]);
}
checks.push([ "marker appears exactly once", (body.split(marker).length - 1) === 1 ]);
checks.push([ "no 40-char commit hash", !/[0-9a-f]{40}/i.test(body) ]);
checks.push([ "has counts table", body.includes("| 变更 | 数量 |") ]);
checks.push([ "has resource addresses", body.includes("资源地址") ]);
let failed = 0;
for (const [name, ok] of checks) {
  if (!ok) failed += 1;
  console.log((ok ? "[PASS] " : "[FAIL] ") + name);
}
console.log("");
console.log("lines=" + body.split("\n").length + " bytes=" + body.length);
if (failed > 0) {
  console.error("forbidden content found: " + failed);
  process.exit(1);
}
console.log("comment content scan passed");
