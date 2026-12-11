output "bucket_name" {
  description = "Name of the OSS bucket."
  value       = alicloud_oss_bucket.this.bucket
}

output "bucket_acl" {
  description = "ACL of the OSS bucket."
  value       = var.acl
}
