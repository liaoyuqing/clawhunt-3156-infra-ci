#!/usr/bin/env python3
"""Static checks for .github/workflows/infra-ci.yml.

GitHub Actions cannot be executed on this machine, so the workflow is
validated structurally: YAML syntax, action SHA pinning, permissions, path
filters, the dev-only plan job, and the absence of any apply step.
"""
import re
import sys
from pathlib import Path

import yaml

WORKFLOW = ".github/workflows/infra-ci.yml"
SHA = re.compile(r"@[0-9a-f]{40}$")
results = []


def check(name, condition):
    results.append((name, bool(condition)))


with open(WORKFLOW, encoding="utf-8") as handle:
    doc = yaml.safe_load(handle)

triggers = doc.get(True) or doc.get("on")
check("workflow is a mapping", isinstance(doc, dict))
check("triggers include push and pull_request", isinstance(triggers, dict) and {"push", "pull_request"} <= set(triggers))
for trigger in ("push", "pull_request"):
    paths = triggers[trigger].get("paths", [])
    check(f"{trigger} paths include infra/**", "infra/**" in paths)

permissions = doc.get("permissions", {})
check("top-level permissions are contents: read", permissions == {"contents": "read"})
check("top-level permissions grant no write scope",
      not any(str(value) == "write" for value in permissions.values()) if isinstance(permissions, dict) else False)

jobs = doc.get("jobs", {})
check("all jobs present", {"terraform-fmt", "terraform-validate", "tflint", "checkov", "plan-dev", "comment-scripts"} <= set(jobs))

uses_entries = []
for job in jobs.values():
    for step in job.get("steps", []) or []:
        if "uses" in step:
            uses_entries.append(step["uses"])
check("third-party actions pinned to a full commit SHA", bool(uses_entries) and all(SHA.search(u) for u in uses_entries))

apply_hits = []
for name, job in jobs.items():
    for step in job.get("steps", []) or []:
        command = str(step.get("run", ""))
        if "terraform apply" in command:
            apply_hits.append(name)
check("workflow never runs terraform apply", not apply_hits)

fmt = jobs["terraform-fmt"]
fmt_runs = " ".join(str(s.get("run", "")) for s in fmt.get("steps", []))
check("fmt job checks recursively", "terraform fmt -check -recursive" in fmt_runs)

matrix = jobs["terraform-validate"].get("strategy", {}).get("matrix", {}).get("environment", [])
check("validate matrix is dev/test/prod", matrix == ["dev", "test", "prod"])

tflint_runs = " ".join(str(s.get("run", "")) for s in jobs["tflint"].get("steps", []))
check("tflint job builds the alicloud ruleset", "tflint-ruleset-alicloud" in tflint_runs)
check("tflint job uses the committed config", 
      "--config" in tflint_runs and ".tflint.hcl" in tflint_runs)

checkov_steps = jobs["checkov"].get("steps", [])
checkov_runs = " ".join(str(s.get("run", "")) for s in checkov_steps)
check("checkov job uses checkov.yaml", "--config-file checkov.yaml" in checkov_runs)
check("checkov job fails on findings", 'exit "${status}"' in checkov_runs)
check("checkov job publishes failing check ids to the job summary",
      "GITHUB_STEP_SUMMARY" in checkov_runs and "FAILED for resource" in checkov_runs)

plan = jobs["plan-dev"]
check("plan job is limited to dev", plan.get("environment") == "dev")
plan_permissions = plan.get("permissions", {})
check("plan job adds pull-requests: write on the job itself",
      plan_permissions.get("contents") == "read" and plan_permissions.get("pull-requests") == "write")
other_writers = [name for name, job in jobs.items() if name != "plan-dev"
                 and str((job.get("permissions") or {}).get("pull-requests", "read")) == "write"]
check("no other job can write pull requests", not other_writers)
check("plan job is pull-request only", "pull_request" in str(plan.get("if", "")))
plan_runs = " ".join(str(s.get("run", "")) for s in plan.get("steps", []))
check("plan job renders a summary and upserts one comment",
      "plan-summary.mjs" in plan_runs and "sticky-comment.mjs" in plan_runs)
check("plan job does not target prod", "envs/prod" not in plan_runs and "prod" not in str(plan.get("environment", "")))
check("plan job degrades to an offline plan when dev secrets are absent",
      "-refresh=false" in plan_runs and "GITHUB_STEP_SUMMARY" in plan_runs and "plan-only-" in plan_runs)
check("plan job keeps the environment secrets as the preferred credential",
      "secrets.ALICLOUD_ACCESS_KEY" in plan_runs or any(
          "secrets.ALICLOUD_ACCESS_KEY" in str(step.get("env", "")) for step in plan.get("steps", [])))

workflow_files = sorted(p.name for p in Path(".github/workflows").glob("*.yml"))
check("exactly one workflow file (no side workflow)", workflow_files == ["infra-ci.yml"])

policy_file = Path("policies/ci-plan-ram-policy.json")
check("read-only RAM policy is committed", policy_file.is_file())
if policy_file.is_file():
    policy_text = policy_file.read_text(encoding="utf-8")
    check("RAM policy grants no write actions",
          not re.search(r"\"(Create|Update|Delete|Put|Attach|Detach)[A-Za-z]*\"", policy_text))
    check("RAM policy only uses read verbs",
          bool(re.search(r"\"[a-z]+:(Describe|List|Get)", policy_text)))

import json

package_json = json.loads(Path("package.json").read_text(encoding="utf-8"))
check("package.json pins the Node runtime to 22.x", package_json.get("engines", {}).get("node") == ">=22 <23")
check("package-lock.json is committed even without dependencies", Path("package-lock.json").is_file())
setup_node_versions = [
    str(step.get("with", {}).get("node-version", ""))
    for job in jobs.values() for step in (job.get("steps", []) or [])
    if "setup-node" in str(step.get("uses", ""))
]
check("every setup-node step is pinned to 22.14.0",
      bool(setup_node_versions) and all(version == "22.14.0" for version in setup_node_versions))
check("offline negative reproduction script is committed", Path("scripts/reproduce-negative.mjs").is_file())
check("sticky comment end-to-end test is committed", Path("tests/sticky-comment.e2e.test.mjs").is_file())

failed = [name for name, ok in results if not ok]
for name, ok in results:
    status = "PASS" if ok else "FAIL"
    print(f"[{status}] {name}")
if failed:
    print(f"\n{len(failed)} check(s) failed")
    sys.exit(1)
print(f"\n{len(results)} checks passed")
