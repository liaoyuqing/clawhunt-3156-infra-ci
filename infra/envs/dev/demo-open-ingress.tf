# Negative control for the fmt and checkov gates (demo/negative branch only).
# Deliberately mis-indented and opens SSH-ingress-like 0.0.0.0/0 on port 9090.
resource "alicloud_security_group_rule" "open_demo" {
    type        = "ingress"
  ip_protocol = "tcp"
  port_range  = "9090/9090"
  security_group_id = module.security_group.security_group_id
      cidr_ip     = "0.0.0.0/0"
  description = "demo negative control, not for main"
}
