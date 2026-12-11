# Demo-only file, kept on the demo/negative branch and never on main.
# It exists to show that the pipeline turns red in two ways:
#   1. the mis-indented attribute fails `terraform fmt -check`;
#   2. the wide-open ingress rule fails the CKV_ALI_SG_OPEN_INGRESS policy.

resource "alicloud_security_group" "demo_open" {
  name        = "memberspace-dev-demo-open"
    description = "Demo security group with a wide-open ingress rule"
  vpc_id      = "vpc-demo-not-real"
}

resource "alicloud_security_group_rule" "open_demo" {
  type              = "ingress"
  ip_protocol       = "tcp"
  port_range        = "22/22"
  cidr_ip           = "0.0.0.0/0"
  security_group_id = alicloud_security_group.demo_open.id
  priority          = 1
}
