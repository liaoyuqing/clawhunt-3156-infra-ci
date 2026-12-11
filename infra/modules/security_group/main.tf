resource "alicloud_security_group" "this" {
  security_group_name = "${var.name_prefix}-sg"
  description         = var.description
  vpc_id              = var.vpc_id
}

resource "alicloud_security_group_rule" "ingress" {
  for_each = { for rule in var.ingress_rules : rule.key => rule }

  type              = "ingress"
  ip_protocol       = each.value.ip_protocol
  port_range        = each.value.port_range
  security_group_id = alicloud_security_group.this.id
  cidr_ip           = each.value.cidr_ip
  description       = each.value.description
}
