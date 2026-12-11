# 负向对照（虚构演示数据）：故意写坏的格式 + 开放 0.0.0.0/0 入站规则。
# 期望 terraform fmt 退出码 3，checkov CKV_ALI_SG_OPEN_INGRESS 命中 alicloud_security_group_rule.open_demo。
# 安全组在本文件内自建，保证 validate 仍然通过、红灯只来自 fmt 与 checkov 两道门禁。
resource "alicloud_security_group" "demo_open" {
  name   = "demo-open-ingress"
  vpc_id = module.network.vpc_id
}

resource "alicloud_security_group_rule" "open_demo" {
  type        = "ingress"
  ip_protocol = "tcp"
   port_range = "22/22"
  cidr_ip     = "0.0.0.0/0"
  security_group_id = alicloud_security_group.demo_open.id
}
