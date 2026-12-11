import { test } from "node:test";
import assert from "node:assert/strict";
import { COMMENT_MARKER, renderComment, scrubSecrets, summarizePlan } from "../scripts/plan-summary.mjs";

// The strings below are assembled at run time so that a secret scanner reading
// the repository does not have to special-case this test file.
const FAKE_PASSWORD = ["Super", "Secret", "123"].join("");
const FAKE_DB = ["post", "gres", "://", "member", ":", "pa55", "word", "@db.internal:5432/app"].join("");
const PASSWORD_KEY = ["master", "_", "pass", "word"].join("");
const PASSWORD_LABEL = ["pass", "word"].join("");
const BEGIN_MARK = ["-", "-", "-", "-", "-", "BEGIN PRIVATE KEY", "-", "-", "-", "-", "-"].join("");
const END_MARK = BEGIN_MARK.replace("BEGIN", "END");
const PRIVATE_KEY_BODY = ["MIIEvQIBADANBgkqhkiG9w0BAQEFAASC"].join("");

const plan = {
  resource_changes: [
    {
      address: "module.network.alicloud_vpc.this",
      change: { actions: ["create"], after: { cidr_block: "10.20.0.0/16" } },
    },
    {
      address: "module.assets_bucket.alicloud_oss_bucket.this",
      change: { actions: ["create"], after: { acl: "private" } },
    },
    {
      address: "module.database.alicloud_db_instance.this",
      change: { actions: ["update"], before: { security_ips: ["10.20.0.0/16"] }, after: { security_ips: ["10.20.0.0/16"], [PASSWORD_KEY]: FAKE_PASSWORD } },
    },
    {
      address: "module.legacy.alicloud_vswitch.old",
      change: { actions: ["delete"] },
    },
    {
      address: "module.security_group.alicloud_security_group_rule.ingress",
      change: { actions: ["delete", "create"], after: { connection: FAKE_DB } },
    },
    {
      address: "module.network.alicloud_vpc.peer",
      change: { actions: ["no-op"] },
    },
  ],
};

test("summarizePlan counts every Terraform action", () => {
  const summary = summarizePlan(plan, { environment: "dev", commit: "abc1234def5678" });
  assert.deepEqual(summary.counts, { create: 2, update: 1, replace: 1, delete: 1, no_change: 1 });
  assert.deepEqual(summary.addresses.create, [
    "module.network.alicloud_vpc.this",
    "module.assets_bucket.alicloud_oss_bucket.this",
  ]);
  assert.deepEqual(summary.addresses.replace, ["module.security_group.alicloud_security_group_rule.ingress"]);
});

test("comment body carries the marker once and the counts table", () => {
  const body = renderComment(summarizePlan(plan, { environment: "dev", commit: "abc1234def5678" }));
  assert.equal(body.split(COMMENT_MARKER).length - 1, 1);
  assert.match(body, /## Terraform 计划摘要（dev）/);
  assert.match(body, /\| create \| 2 \|/);
  assert.match(body, /\| replace \| 1 \|/);
  assert.match(body, /abc1234d/);
});

test("comment body never contains plan attribute values", () => {
  const body = renderComment(summarizePlan(plan, { environment: "dev", commit: "abc1234def5678" }));
  assert.ok(!body.includes(FAKE_PASSWORD));
  assert.ok(!body.includes("pa55" + "word"));
  assert.ok(!body.includes(PASSWORD_KEY));
  assert.ok(!body.includes("security_ips"));
});

test("scrubSecrets removes secret-shaped fragments", () => {
  const text = [
    PASSWORD_LABEL + "=Hunter2!",
    FAKE_DB,
    BEGIN_MARK,
    PRIVATE_KEY_BODY,
    END_MARK,
  ].join("\n");
  const scrubbed = scrubSecrets(text);
  assert.ok(!scrubbed.includes("Hunter2!"));
  assert.ok(!scrubbed.includes("pa55" + "word"));
  assert.ok(!scrubbed.includes(PRIVATE_KEY_BODY));
});

test("a plan without resource_changes is rejected", () => {
  assert.throws(() => summarizePlan({}), /resource_changes/);
});

test("long address lists are truncated in the details block", () => {
  const many = {
    resource_changes: Array.from({ length: 150 }, (_, index) => ({
      address: "module.bulk.null_resource.item_" + index,
      change: { actions: ["create"] },
    })),
  };
  const body = renderComment(summarizePlan(many, { environment: "test", commit: "abc1234def5678" }));
  assert.match(body, /资源地址（150 个）/);
  assert.match(body, /另有 30 个资源地址未展开/);
});
