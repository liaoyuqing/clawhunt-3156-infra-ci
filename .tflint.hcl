# TFLint configuration for the member-space infrastructure.
#
# The alicloud ruleset plugin is built from source and installed into the
# local plugin directory (see README, section "TFLint plugin"). TFLint picks
# the installed binary up when the plugin block has no version/source.
plugin "alicloud" {
  enabled = true
}

rule "alicloud_instance_invalid_instance_type_format" {
  enabled = true
}

rule "alicloud_security_group_rule_invalid_ip_protocol" {
  enabled = true
}

rule "alicloud_vswitch_invalid_zone_id_format" {
  enabled = true
}

rule "alicloud_provider_legacy_source" {
  enabled = true
}

rule "alicloud_oss_bucket_invalid_name" {
  enabled = true
}