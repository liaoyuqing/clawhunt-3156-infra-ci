resource "alicloud_db_instance" "this" {
  instance_name        = "${var.name_prefix}-rds"
  engine               = "MySQL"
  engine_version       = "8.0"
  instance_type        = var.instance_type
  instance_charge_type = "Postpaid"
  category             = "Basic"
  instance_storage     = var.storage_gb
  security_ips         = var.security_ips
  vswitch_id           = var.vswitch_id
  deletion_protection  = var.deletion_protection
}
