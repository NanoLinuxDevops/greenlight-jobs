resource "google_cloud_tasks_queue" "emails" {
  name     = "application-emails"
  location = var.region

  # Smooths bursts so the email provider's rate limits are never hit.
  rate_limits {
    max_dispatches_per_second = 20
    max_concurrent_dispatches = 20
  }
  retry_config {
    max_attempts  = 10
    min_backoff   = "5s"
    max_backoff   = "600s"
    max_doublings = 5
  }

  depends_on = [google_project_service.enabled]
}

resource "google_cloud_tasks_queue" "resume_parsing" {
  name     = "resume-parsing"
  location = var.region

  rate_limits {
    max_dispatches_per_second = 10
    max_concurrent_dispatches = 10
  }
  retry_config {
    max_attempts = 5
    min_backoff  = "10s"
    max_backoff  = "300s"
  }

  depends_on = [google_project_service.enabled]
}

resource "google_cloud_scheduler_job" "sweep" {
  name     = "${local.name}-sweep"
  region   = var.region
  schedule = "*/5 * * * *"

  http_target {
    http_method = "POST"
    uri         = "${local.api_url}/internal/cron/sweep"
    oidc_token {
      service_account_email = google_service_account.tasks_invoker.email
      audience              = local.api_url
    }
  }

  depends_on = [google_project_service.enabled]
}
