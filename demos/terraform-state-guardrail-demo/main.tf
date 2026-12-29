# Simulated Production Terraform Configuration (Offline Demo Only)
# No real cloud credentials or remote providers are invoked.

resource "aws_eks_cluster" "prod_primary" {
  name     = "prod-eks-primary"
  role_arn = "arn:aws:iam::000000000000:role/simulated-eks-role"
}

resource "aws_db_instance" "prod_payments" {
  identifier = "prod-payments-postgres"
  engine     = "postgres"
}

resource "aws_s3_bucket" "prod_audit_logs" {
  bucket = "simulated-prod-audit-logs"
}
