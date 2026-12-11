variable "name_prefix" {
  description = "Prefix used for the security group name."
  type        = string
}

variable "description" {
  description = "Human-readable description of the security group."
  type        = string
}

variable "vpc_id" {
  description = "VPC that owns the security group."
  type        = string
}

variable "ingress_rules" {
  description = "Ingress rules to create. Every rule must name a private CIDR block."
  type = list(object({
    key         = string
    description = string
    ip_protocol = string
    port_range  = string
    cidr_ip     = string
  }))
  default = []
}
