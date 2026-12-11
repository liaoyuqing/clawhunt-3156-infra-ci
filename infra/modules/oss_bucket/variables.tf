variable "bucket_name" {
  description = "Globally unique name of the OSS bucket."
  type        = string
}

variable "environment" {
  description = "Deployment environment recorded as a bucket tag."
  type        = string
}

variable "acl" {
  description = "Bucket ACL. The expected value is private."
  type        = string
  default     = "private"
}

variable "versioning_enabled" {
  description = "Whether object versioning is enabled."
  type        = bool
  default     = true
}

variable "lifecycle_expire_days" {
  description = "Number of days after which old objects expire."
  type        = number
  default     = 365
}
