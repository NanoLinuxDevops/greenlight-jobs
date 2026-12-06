resource "google_storage_bucket" "resumes" {
  name                        = "${var.project_id}-resumes"
  location                    = var.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  # Browsers and the Android WebView upload directly with signed URLs.
  cors {
    origin          = var.cors_origins
    method          = ["PUT"]
    response_header = ["Content-Type", "x-goog-content-length-range"]
    max_age_seconds = 3600
  }

  soft_delete_policy {
    retention_duration_seconds = 604800
  }

  depends_on = [google_project_service.enabled]
}

resource "google_storage_bucket_iam_member" "api" {
  bucket = google_storage_bucket.resumes.name
  role   = "roles/storage.objectAdmin"
  member = google_service_account.api.member
}
