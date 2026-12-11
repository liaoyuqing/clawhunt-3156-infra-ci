variable "name_prefix" {
  description = "Prefix used for the database instance name."
  type        = string
}

variable "instance_type" {
  description = "RDS instance type, for example rds.mysql.s2.large."
  type        = string
}

variable "storage_gb" {
  description = "Storage size of the database instance in GB."
  type        = number
}

variable "security_ips" {
  description = "CIDR blocks allowed to connect to the database instance."
  type        = list(string)
}

variable "vswitch_id" {
  description = "vSwitch that hosts the database instance."
  type        = string
}

variable "deletion_protection" {
  description = "Whether deletion protection is enabled."
  type        = bool
  default     = false
}
