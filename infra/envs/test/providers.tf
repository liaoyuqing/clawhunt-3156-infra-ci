# Credentials are read from ALICLOUD_ACCESS_KEY / ALICLOUD_SECRET_KEY.
# CI injects them from the dev GitHub Environment; nothing is stored in this repository.
provider "alicloud" {
  region = var.region
}
