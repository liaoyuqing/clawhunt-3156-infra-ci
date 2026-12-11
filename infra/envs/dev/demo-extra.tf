# 演示用增量资源（虚构数据）：让第二次推送后的计划摘要数量发生变化。
resource "alicloud_vpc" "demo_extra" {
  vpc_name   = "demo-extra"
  cidr_block = "172.16.0.0/16"
}
