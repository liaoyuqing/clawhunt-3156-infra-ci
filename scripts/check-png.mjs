#!/usr/bin/env node
// Verify that every PNG in the evidence directory is a real PNG by inspecting
// its signature and IHDR header. No image decoder and no pixel reading is used.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const directory = process.argv[2] || "evidence";
const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
let failures = 0;
for (const name of readdirSync(directory).filter((entry) => entry.endsWith(".png")).sort()) {
  const file = join(directory, name);
  const bytes = readFileSync(file);
  let valid = bytes.length >= 33;
  for (let i = 0; i < signature.length && valid; i += 1) valid = bytes[i] === signature[i];
  const chunk = valid ? bytes.subarray(12, 16).toString("ascii") : "";
  if (valid) valid = chunk === "IHDR";
  const width = valid ? bytes.readUInt32BE(16) : 0;
  const height = valid ? bytes.readUInt32BE(20) : 0;
  if (!valid || width <= 0 || height <= 0) failures += 1;
  console.log(`${name}: signature=${valid ? "ok" : "bad"} width=${width} height=${height} bytes=${bytes.length}`);
}
if (failures > 0) {
  console.error(`invalid PNG files: ${failures}`);
  process.exit(1);
}
console.log("all PNG headers valid");
