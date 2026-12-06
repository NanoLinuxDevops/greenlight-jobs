output "api_url" {
  value = local.api_url
}

output "artifact_registry" {
  value = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.containers.repository_id}"
}

output "workload_identity_provider" {
  description = "GitHub secret GCP_WORKLOAD_IDENTITY_PROVIDER"
  value       = google_iam_workload_identity_pool_provider.github.name
}

output "deployer_service_account" {
  description = "GitHub secret GCP_DEPLOYER_SA"
  value       = google_service_account.deployer.email
}

output "resume_bucket" {
  value = google_storage_bucket.resumes.name
}

output "db_connection_name" {
  value = google_sql_database_instance.main.connection_name
}
