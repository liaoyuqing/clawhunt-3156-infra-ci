# 第二次推送的演示资源（虚构数据）：验证同一评论被原地更新。
resource "alicloud_vpc" "demo_extra_two" {
  vpc_name   = "demo-extra-two"
  cidr_block = "172.17.0.0/16"
}
