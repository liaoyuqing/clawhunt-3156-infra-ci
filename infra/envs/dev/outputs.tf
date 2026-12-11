output "vpc_id" {
  description = "ID of the environment VPC."
  value       = module.network.vpc_id
}

output "security_group_id" {
  description = "ID of the application security group."
  value       = module.security_group.security_group_id
}

output "assets_bucket" {
  description = "Name of the assets OSS bucket."
  value       = module.assets_bucket.bucket_name
}

output "database_instance_id" {
  description = "ID of the application database instance."
  value       = module.database.instance_id
}
