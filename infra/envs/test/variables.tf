variable "region" {
  description = "Alibaba Cloud region of the deployment."
  type        = string
  default     = "cn-shanghai"
}

variable "zone_id" {
  description = "Availability zone used by the application vSwitch."
  type        = string
  default     = "cn-shanghai-e"
}

variable "vpc_cidr" {
  description = "CIDR block of the VPC."
  type        = string
  default     = "10.20.0.0/16"
}

variable "vswitch_cidr" {
  description = "CIDR block of the application vSwitch."
  type        = string
  default     = "10.20.1.0/24"
}

variable "ops_cidr" {
  description = "CIDR block of the internal operations subnet used for SSH."
  type        = string
  default     = "10.20.2.0/24"
}

variable "bucket_name" {
  description = "Globally unique name of the assets OSS bucket."
  type        = string
  default     = "memberspace-test-assets-demo"
}

variable "rds_instance_type" {
  description = "RDS instance type of the application database."
  type        = string
  default     = "rds.mysql.s2.large"
}

variable "rds_storage_gb" {
  description = "Storage size of the application database in GB."
  type        = number
  default     = 200
}

variable "rds_deletion_protection" {
  description = "Whether deletion protection is enabled on the database."
  type        = bool
  default     = false
}
