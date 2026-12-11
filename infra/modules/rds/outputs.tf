output "instance_id" {
  description = "ID of the RDS instance."
  value       = alicloud_db_instance.this.id
}

output "security_ips" {
  description = "CIDR blocks allowed to connect to the instance."
  value       = alicloud_db_instance.this.security_ips
}
