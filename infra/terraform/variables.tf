variable "project_id" {
  description = "GCP project (one per environment, e.g. greenlight-staging / greenlight-prod). Also the Firebase project."
  type        = string
}

variable "environment" {
  description = "staging or prod"
  type        = string
}

variable "region" {
  type    = string
  default = "europe-west1"
}

variable "api_image" {
  description = "Container image for the API. CI deploys new revisions; Terraform only sets the initial one."
  type        = string
  default     = "us-docker.pkg.dev/cloudrun/container/hello"
}

variable "github_repository" {
  description = "owner/repo allowed to deploy through Workload Identity Federation"
  type        = string
  default     = "NanoLinuxDevops/greenlight-jobs"
}

variable "db_tier" {
  description = "Cloud SQL machine tier. db-custom-1-3840 handles ~10k users; scale vertically first."
  type        = string
  default     = "db-custom-1-3840"
}

variable "db_high_availability" {
  description = "Regional (multi-zone) Cloud SQL with automatic failover. Recommended for prod."
  type        = bool
  default     = false
}

variable "api_min_instances" {
  description = "Warm instances to avoid cold starts. 1 for prod, 0 for staging."
  type        = number
  default     = 0
}

variable "api_max_instances" {
  description = "Upper bound on Cloud Run instances. Keep max_instances × DB_POOL_MAX below Cloud SQL max_connections."
  type        = number
  default     = 10
}

variable "db_pool_max" {
  type    = number
  default = 5
}

variable "cors_origins" {
  description = "Origins allowed to call the API and upload to the resume bucket. https://localhost is the Capacitor Android WebView."
  type        = list(string)
  default     = ["https://localhost", "capacitor://localhost"]
}

variable "email_from" {
  description = "Verified sender address in SendGrid"
  type        = string
}

variable "alert_email" {
  description = "Where uptime/error alerts go. Empty disables alerting."
  type        = string
  default     = ""
}
