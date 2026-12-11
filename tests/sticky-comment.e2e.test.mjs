#!/usr/bin/env node
// End-to-end test of the sticky plan comment against a local mock of the
// GitHub REST API (node:http, no network access). It drives the real CLI twice:
// the first run must create one comment, the second must update that same
// comment in place, and the rendered body must pass scripts/scan-comment.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const STICKY = join(ROOT, "scripts", "sticky-comment.mjs");
const SCAN = join(ROOT, "scripts", "scan-comment.mjs");
const MARKER = "<!-- infra-ci:terraform-plan-summary -->";

function startMockApi() {
  const comments = [];
  let nextId = 1000;
  let clock = Date.parse("2026-01-01T00:00:00Z");
  const tick = () => new Date((clock += 1000)).toISOString();
  const server = http.createServer((request, response) => {
    let raw = "";
    request.on("data", (chunk) => { raw += chunk; });
    request.on("end", () => {
      const url = new URL(request.url, "http://mock");
      const send = (status, payload) => {
        response.writeHead(status, { "content-type": "application/json" });
        response.end(payload === undefined ? "" : JSON.stringify(payload));
      };
      if (request.headers.authorization !== "Bearer test-token") return send(401, { message: "bad token" });
      const listMatch = url.pathname.match(/^\/repos\/[^/]+\/[^/]+\/issues\/(\d+)\/comments$/);
      const itemMatch = url.pathname.match(/^\/repos\/[^/]+\/[^/]+\/issues\/comments\/(\d+)$/);
      if (listMatch && request.method === "GET") return send(200, comments);
      if (listMatch && request.method === "POST") {
        const body = JSON.parse(raw || "{}").body;
        const comment = { id: (nextId += 1), body, created_at: tick(), updated_at: tick() };
        comments.push(comment);
        return send(201, comment);
      }
      if (itemMatch && request.method === "PATCH") {
        const id = Number(itemMatch[1]);
        const comment = comments.find((item) => item.id === id);
        if (!comment) return send(404, { message: "missing" });
        comment.body = JSON.parse(raw || "{}").body;
        comment.updated_at = tick();
        return send(200, comment);
      }
      if (itemMatch && request.method === "DELETE") {
        const id = Number(itemMatch[1]);
        const index = comments.findIndex((item) => item.id === id);
        if (index === -1) return send(404, { message: "missing" });
        comments.splice(index, 1);
        return send(204);
      }
      send(404, { message: "unexpected route " + request.method + " " + url.pathname });
    });
  });
  return new Promise((resolvePromise) => {
    server.listen(0, "127.0.0.1", () => {
      resolvePromise({ server, comments, port: server.address().port });
    });
  });
}

function runCli(script, args, env) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, [script, ...args], {
      cwd: ROOT,
      env: { ...process.env, ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", rejectPromise);
    child.on("close", (code) => resolvePromise({ code, stdout, stderr }));
  });
}

function summary(createCount) {
  return {
    environment: "dev",
    commit: "abc1234",
    runUrl: "https://example.invalid/actions/runs/1",
    counts: { create: createCount, update: 0, replace: 0, delete: 0, no_change: 0 },
    addresses: {
      create: Array.from({ length: createCount }, (_, index) => "alicloud_vpc.demo_" + index),
      update: [], replace: [], delete: [],
    },
  };
}

test("sticky comment: create once, update the same comment, body stays clean", async () => {
  const api = await startMockApi();
  const dir = mkdtempSync(join(tmpdir(), "sticky-e2e-"));
  const env = {
    GITHUB_API_URL: "http://127.0.0.1:" + api.port,
    GITHUB_REPOSITORY: "acme/demo",
    PR_NUMBER: "7",
    GITHUB_TOKEN: "test-token",
  };
  try {
    const first = join(dir, "summary-1.json");
    writeFileSync(first, JSON.stringify(summary(2)), "utf8");
    const runOne = await runCli(STICKY, ["--summary", first], env);
    assert.equal(runOne.code, 0, runOne.stderr);
    assert.equal(api.comments.length, 1);
    const created = api.comments[0];
    const snapshot = { id: created.id, createdAt: created.created_at, updatedAt: created.updated_at, body: created.body };
    assert.equal(created.body.split(MARKER).length - 1, 1);
    assert.deepEqual(JSON.parse(runOne.stdout), { action: "created", commentId: created.id, removedDuplicates: 0 });

    const second = join(dir, "summary-2.json");
    writeFileSync(second, JSON.stringify(summary(5)), "utf8");
    const runTwo = await runCli(STICKY, ["--summary", second], env);
    assert.equal(runTwo.code, 0, runTwo.stderr);
    assert.equal(api.comments.length, 1, "a second run must not create another comment");
    const current = api.comments[0];
    assert.equal(current.id, snapshot.id);
    assert.equal(current.created_at, snapshot.createdAt);
    assert.ok(current.updated_at > snapshot.updatedAt, "updated_at must move forward");
    assert.notEqual(current.body, snapshot.body);
    assert.equal(current.body.split(MARKER).length - 1, 1);
    assert.match(current.body, /create \| 5/);
    assert.deepEqual(JSON.parse(runTwo.stdout), { action: "updated", commentId: created.id, removedDuplicates: 0 });

    const bodyFile = join(dir, "comment.md");
    writeFileSync(bodyFile, current.body + "\n", "utf8");
    const scan = await runCli(SCAN, [bodyFile], {});
    assert.equal(scan.code, 0, scan.stderr);
    assert.match(scan.stdout, /comment content scan passed/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    await new Promise((done) => api.server.close(done));
  }
});
