resource "alicloud_oss_bucket" "this" {
  bucket = var.bucket_name

  tags = {
    environment = var.environment
    managed_by  = "terraform"
  }

  versioning {
    status = var.versioning_enabled ? "Enabled" : "Suspended"
  }

  lifecycle_rule {
    id      = "expire-old-objects"
    enabled = true

    expiration {
      days = var.lifecycle_expire_days
    }
  }
}

resource "alicloud_oss_bucket_acl" "this" {
  bucket = alicloud_oss_bucket.this.bucket
  acl    = var.acl
}
