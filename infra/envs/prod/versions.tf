terraform {
  required_version = ">= 1.6.0, < 2.0.0"

  required_providers {
    alicloud = {
      source  = "aliyun/alicloud"
      version = "~> 1.240.0"
    }
  }

  # State storage is injected at deploy time with -backend-config. CI always
  # runs terraform init with -backend=false and never applies this stack.
}
