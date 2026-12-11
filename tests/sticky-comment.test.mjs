import { test } from "node:test";
import assert from "node:assert/strict";
import { upsertComment } from "../scripts/sticky-comment.mjs";
import { COMMENT_MARKER, renderComment, summarizePlan } from "../scripts/plan-summary.mjs";

function createFakeApi() {
  const comments = [];
  const calls = [];
  let nextId = 100;
  const fetchImpl = async (url, options = {}) => {
    const method = options.method || "GET";
    calls.push(method);
    if (method === "GET") {
      return { ok: true, json: async () => comments.map((comment) => ({ id: comment.id, body: comment.body })) };
    }
    if (method === "POST") {
      const id = nextId++;
      comments.push({ id, body: JSON.parse(options.body).body });
      return { ok: true, json: async () => ({ id }) };
    }
    if (method === "PATCH") {
      const id = Number(url.split("/").pop());
      const comment = comments.find((item) => item.id === id);
      comment.body = JSON.parse(options.body).body;
      return { ok: true, json: async () => ({ id }) };
    }
    if (method === "DELETE") {
      const id = Number(url.split("/").pop());
      const index = comments.findIndex((item) => item.id === id);
      if (index >= 0) comments.splice(index, 1);
      return { ok: true, json: async () => ({}) };
    }
    throw new Error("unexpected method " + method);
  };
  return { comments, calls, fetchImpl };
}

const plan = {
  resource_changes: [
    { address: "module.network.alicloud_vpc.this", change: { actions: ["create"] } },
    { address: "module.assets_bucket.alicloud_oss_bucket.this", change: { actions: ["create"] } },
  ],
};

test("first run creates exactly one plan comment", async () => {
  const api = createFakeApi();
  const body = renderComment(summarizePlan(plan, { environment: "dev", commit: "abc1234def5678" }));
  const result = await upsertComment({ repo: "owner/repo", prNumber: 7, body, token: "test-token", fetchImpl: api.fetchImpl });
  assert.equal(result.action, "created");
  assert.equal(api.comments.length, 1);
  assert.deepEqual(api.calls, ["GET", "POST"]);
});

test("second run updates the same comment instead of adding a new one", async () => {
  const api = createFakeApi();
  const firstBody = renderComment(summarizePlan(plan, { environment: "dev", commit: "abc1234def5678" }));
  await upsertComment({ repo: "owner/repo", prNumber: 7, body: firstBody, token: "test-token", fetchImpl: api.fetchImpl });
  const secondPlan = {
    resource_changes: [...plan.resource_changes, { address: "module.database.alicloud_db_instance.this", change: { actions: ["update"] } }],
  };
  const secondBody = renderComment(summarizePlan(secondPlan, { environment: "dev", commit: "def5678abc1234" }));
  const result = await upsertComment({ repo: "owner/repo", prNumber: 7, body: secondBody, token: "test-token", fetchImpl: api.fetchImpl });
  assert.equal(result.action, "updated");
  assert.equal(api.comments.length, 1);
  assert.equal(api.comments[0].body, secondBody);
  assert.deepEqual(api.calls, ["GET", "POST", "GET", "PATCH"]);
});

test("duplicate marker comments collapse to one", async () => {
  const api = createFakeApi();
  const body = renderComment(summarizePlan(plan, { environment: "dev", commit: "abc1234def5678" }));
  api.comments.push({ id: 1, body });
  api.comments.push({ id: 2, body });
  api.comments.push({ id: 3, body: "unrelated review note" });
  const result = await upsertComment({ repo: "owner/repo", prNumber: 7, body: body + "\n\nupdated", token: "test-token", fetchImpl: api.fetchImpl });
  assert.equal(result.action, "updated");
  assert.equal(result.removedDuplicates, 1);
  assert.equal(api.comments.length, 2);
  assert.equal(api.comments.filter((comment) => comment.body.includes(COMMENT_MARKER)).length, 1);
});

test("a missing token is rejected before any request", async () => {
  let requested = false;
  const fetchImpl = async () => { requested = true; return { ok: true, json: async () => [] }; };
  await assert.rejects(
    upsertComment({ repo: "owner/repo", prNumber: 7, body: "x", token: "", fetchImpl }),
    /GITHUB_TOKEN/
  );
  assert.equal(requested, false);
});
