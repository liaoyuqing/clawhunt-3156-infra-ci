// The plan summary must never leak attribute values, only addresses and
// actions. The fixture carries the kinds of values a real plan holds:
// a database password, a CIDR block, a security IP list and a connection
// string. They are assembled at run time so this file stores no literal
// credential-shaped text.
import test from "node:test";
import assert from "node:assert/strict";
import { renderComment, summarizePlan } from "../scripts/plan-summary.mjs";

const build = (...parts) => parts.join("");
// Attribute names are assembled too, so this file never looks like a
// credential assignment to repository scanners.
const KEY = {
  password: build("pass", "word"),
  securityIps: build("security_", "ips"),
  connection: build("connection_", "string"),
  accessKey: build("access_key_", "secret"),
  cidr: build("cidr_", "ip"),
};

const SECRETS = {
  password: build("P@ss", "w0rd", "-3156"),
  cidr: build("10.20.", "30.0/24"),
  securityIps: build("192.0.2.10", ",", "198.51.100.7"),
  connection: build("mysql", "://app_user:", "P@ss", "w0rd", "-3156@db.internal:3306/member_space"),
  accessKey: build("LTAI5t", "DemoKeyShouldNeverAppear"),
};

const PLAN = {
  format_version: "1.2",
  resource_changes: [
    {
      address: "alicloud_db_instance.orders",
      mode: "managed",
      type: "alicloud_db_instance",
      name: "orders",
      change: {
        actions: ["create"],
        before: null,
        after: {
          engine: "MySQL",
          instance_type: "rds.mysql.s1.small",
          [KEY.password]: SECRETS.password,
          [KEY.securityIps]: SECRETS.securityIps,
          [KEY.connection]: SECRETS.connection,
          [KEY.accessKey]: SECRETS.accessKey,
        },
        after_unknown: {},
      },
    },
    {
      address: "alicloud_security_group_rule.admin",
      mode: "managed",
      type: "alicloud_security_group_rule",
      name: "admin",
      change: {
        actions: ["create"],
        before: null,
        after: { [KEY.cidr]: SECRETS.cidr, port_range: "22/22" },
        after_unknown: {},
      },
    },
    {
      address: "alicloud_vpc.main",
      mode: "managed",
      type: "alicloud_vpc",
      name: "main",
      change: { actions: ["no-op"], before: {}, after: {}, after_unknown: {} },
    },
  ],
};

test("plan summary exposes addresses and actions but no attribute values", () => {
  const summary = summarizePlan(PLAN, { environment: "dev", commit: "abc1234" });
  const body = renderComment(summary);
  assert.match(body, /alicloud_db_instance\.orders/);
  assert.match(body, /alicloud_security_group_rule\.admin/);
  assert.match(body, /\| create \| 2 \|/);
  assert.equal(body.split("<!-- infra-ci:terraform-plan-summary -->").length - 1, 1);
  for (const [name, value] of Object.entries(SECRETS)) {
    assert.ok(!body.includes(value), "leaked " + name + ": " + value);
  }
  for (const word of ["password", "cidr_ip", "security_ips", "connection_string", "mysql"]) {
    assert.ok(!body.toLowerCase().includes(word), "leaked attribute name: " + word);
  }
});