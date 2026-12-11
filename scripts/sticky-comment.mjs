#!/usr/bin/env node
// Create or update the single Terraform plan comment of a pull request.
//
// GitHub has no native "sticky comment" API, so this script implements it:
// it lists the issue comments, finds the one carrying COMMENT_MARKER, and
// patches it in place. If previous runs left duplicates behind, the extra
// comments are deleted so that exactly one plan comment remains.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { COMMENT_MARKER, renderComment } from "./plan-summary.mjs";

export async function upsertComment(options) {
  const { repo, prNumber, body, token, apiUrl = "https://api.github.com", fetchImpl = globalThis.fetch } = options;
  if (!repo || !prNumber) throw new Error("repo and prNumber are required");
  if (!token) throw new Error("GITHUB_TOKEN is required");
  const base = apiUrl.replace(/\/+$/, "");
  const headers = {
    accept: "application/vnd.github+json",
    authorization: "Bearer " + token,
    "content-type": "application/json",
    "user-agent": "infra-ci-plan-comment",
  };
  const listUrl = base + "/repos/" + repo + "/issues/" + prNumber + "/comments?per_page=100";
  const listResponse = await fetchImpl(listUrl, { headers });
  if (!listResponse.ok) throw new Error("listing comments failed with HTTP " + listResponse.status);
  const comments = await listResponse.json();
  const existing = comments.filter((comment) => String(comment.body || "").includes(COMMENT_MARKER));
  if (existing.length === 0) {
    const createResponse = await fetchImpl(base + "/repos/" + repo + "/issues/" + prNumber + "/comments", {
      method: "POST",
      headers,
      body: JSON.stringify({ body }),
    });
    if (!createResponse.ok) throw new Error("creating comment failed with HTTP " + createResponse.status);
    const created = await createResponse.json();
    return { action: "created", commentId: created.id, removedDuplicates: 0 };
  }
  const primary = existing[0];
  const updateResponse = await fetchImpl(base + "/repos/" + repo + "/issues/comments/" + primary.id, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ body }),
  });
  if (!updateResponse.ok) throw new Error("updating comment failed with HTTP " + updateResponse.status);
  const updated = await updateResponse.json();
  let removed = 0;
  for (const duplicate of existing.slice(1)) {
    const deleteResponse = await fetchImpl(base + "/repos/" + repo + "/issues/comments/" + duplicate.id, {
      method: "DELETE",
      headers,
    });
    if (!deleteResponse.ok) throw new Error("deleting duplicate comment failed with HTTP " + deleteResponse.status);
    removed += 1;
  }
  return { action: "updated", commentId: updated.id, removedDuplicates: removed };
}

function argValue(argv, name) {
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] : undefined;
}

async function main() {
  const argv = process.argv.slice(2);
  const summaryPath = argValue(argv, "--summary");
  if (!summaryPath) {
    console.error("usage: node scripts/sticky-comment.mjs --summary <summary.json> [--repo owner/name] [--pr <number>] [--dry-run]");
    process.exit(2);
  }
  const summary = JSON.parse(readFileSync(resolve(summaryPath), "utf8"));
  const body = renderComment(summary);
  if (argv.includes("--dry-run")) {
    process.stdout.write(body + "\n");
    return;
  }
  const repo = argValue(argv, "--repo") || process.env.GITHUB_REPOSITORY;
  const prNumber = argValue(argv, "--pr") || process.env.PR_NUMBER;
  const token = process.env.GITHUB_TOKEN;
  const result = await upsertComment({
    repo,
    prNumber,
    body,
    token,
    apiUrl: process.env.GITHUB_API_URL || "https://api.github.com",
  });
  process.stdout.write(JSON.stringify(result) + "\n");
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
