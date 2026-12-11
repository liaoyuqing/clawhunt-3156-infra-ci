# 第五次推送（虚构数据）：仅调整注释，验证同一评论被原地更新而不是新增。
resource "alicloud_vpc" "demo_extra_four" {
  vpc_name   = "demo-extra-four"
  cidr_block = "172.19.0.0/16"
}
