<!-- infra-ci:terraform-plan-summary -->
## Terraform 计划摘要（dev）

| 变更 | 数量 |
| --- | --- |
| create | 9 |
| update | 0 |
| replace | 0 |
| delete | 0 |
| no-op | 0 |

<details><summary>资源地址（9 个）</summary>

- `create` `alicloud_security_group_rule.metrics_demo`
- `create` `module.assets_bucket.alicloud_oss_bucket.this`
- `create` `module.assets_bucket.alicloud_oss_bucket_acl.this`
- `create` `module.database.alicloud_db_instance.this`
- `create` `module.network.alicloud_vpc.this`
- `create` `module.network.alicloud_vswitch.this`
- `create` `module.security_group.alicloud_security_group.this`
- `create` `module.security_group.alicloud_security_group_rule.ingress["app-https"]`
- `create` `module.security_group.alicloud_security_group_rule.ingress["ops-ssh"]`

</details>

计划基于提交 `77e27a51`。

工作流运行记录：https://github.com/liaoyuqing/clawhunt-3156-infra-ci/actions/runs/48832868735