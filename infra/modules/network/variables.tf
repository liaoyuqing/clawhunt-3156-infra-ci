variable "name_prefix" {
  description = "Prefix used for every resource name created by this module."
  type        = string
}

variable "vpc_cidr" {
  description = "CIDR block of the VPC."
  type        = string
}

variable "vswitch_cidr" {
  description = "CIDR block of the application vSwitch."
  type        = string
}

variable "zone_id" {
  description = "Availability zone used by the vSwitch."
  type        = string
}
