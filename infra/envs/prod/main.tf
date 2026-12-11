locals {
  name_prefix = "memberspace-prod"
}

module "network" {
  source = "../../modules/network"

  name_prefix  = local.name_prefix
  vpc_cidr     = var.vpc_cidr
  vswitch_cidr = var.vswitch_cidr
  zone_id      = var.zone_id
}

module "security_group" {
  source = "../../modules/security_group"

  name_prefix = local.name_prefix
  description = "Member-space application security group (prod)"
  vpc_id      = module.network.vpc_id
  ingress_rules = [
    {
      key         = "app-https"
      description = "HTTPS from the member application subnet"
      ip_protocol = "tcp"
      port_range  = "443/443"
      cidr_ip     = module.network.vswitch_cidr
    },
    {
      key         = "ops-ssh"
      description = "SSH from the internal operations subnet"
      ip_protocol = "tcp"
      port_range  = "22/22"
      cidr_ip     = var.ops_cidr
    },
  ]
}

module "assets_bucket" {
  source = "../../modules/oss_bucket"

  bucket_name           = var.bucket_name
  environment           = "prod"
  acl                   = "private"
  versioning_enabled    = true
  lifecycle_expire_days = 730
}

module "database" {
  source = "../../modules/rds"

  name_prefix         = local.name_prefix
  instance_type       = var.rds_instance_type
  storage_gb          = var.rds_storage_gb
  security_ips        = [module.network.vpc_cidr]
  vswitch_id          = module.network.vswitch_id
  deletion_protection = var.rds_deletion_protection
}
