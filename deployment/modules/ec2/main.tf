# EC2 Module for DoubleZero infrastructure

module "indexer_service_ec2" {
  source            = "./modules/indexer_service"
  count             = var.enable_indexer_service ? 1 : 0

  name_prefix       = var.name_prefix
  environment       = var.environment
  region            = var.region
  private_subnets   = var.private_subnets
  security_groups   = var.security_groups
  target_group_arns = var.target_group_arns
  instance_profile_name = var.instance_profile_name
  indexer_service_image_tag = var.indexer_service_image_tag
  skip_image_validation = var.skip_image_validation
}
