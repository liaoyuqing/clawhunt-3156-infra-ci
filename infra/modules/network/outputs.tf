output "vpc_id" {
  description = "ID of the VPC."
  value       = alicloud_vpc.this.id
}

output "vpc_cidr" {
  description = "CIDR block of the VPC."
  value       = var.vpc_cidr
}

output "vswitch_id" {
  description = "ID of the application vSwitch."
  value       = alicloud_vswitch.this.id
}

output "vswitch_cidr" {
  description = "CIDR block of the application vSwitch."
  value       = var.vswitch_cidr
}
