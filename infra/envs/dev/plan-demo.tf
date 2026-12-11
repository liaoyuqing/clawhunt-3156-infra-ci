# Extra private listener added by the demonstration pull request.
# Port 9090 is reachable from the VPC range only, so the security-group policy stays green.
resource "alicloud_security_group_rule" "metrics_demo" {
  type              = "ingress"
  ip_protocol       = "tcp"
  port_range        = "9090/9090"
  security_group_id = module.security_group.security_group_id
  cidr_ip           = "10.20.0.0/16"
  description       = "demo metrics listener, private range only"
}
