locals {
  api_env = {
    NODE_ENV            = "production"
    LOG_JSON            = "true"
    AUTH_MODE           = "firebase"
    FIREBASE_PROJECT_ID = var.project_id
    STORAGE_DRIVER      = "gcs"
    RESUME_BUCKET       = google_storage_bucket.resumes.name
    TASKS_DRIVER        = "cloudtasks"
    GCP_PROJECT         = var.project_id
    GCP_REGION          = var.region
    TASKS_EMAIL_QUEUE   = google_cloud_tasks_queue.emails.name
    TASKS_RESUME_QUEUE  = google_cloud_tasks_queue.resume_parsing.name
    TASKS_TARGET_URL    = local.api_url
    TASKS_INVOKER_SA    = google_service_account.tasks_invoker.email
    EMAIL_DRIVER        = "sendgrid"
    EMAIL_FROM          = var.email_from
    CORS_ORIGINS        = join(",", var.cors_origins)
    DB_POOL_MAX         = tostring(var.db_pool_max)
  }
}

resource "google_cloud_run_v2_service" "api" {
  name                = "greenlight-api"
  location            = var.region
  ingress             = "INGRESS_TRAFFIC_ALL"
  deletion_protection = var.environment == "prod"

  template {
    service_account                  = google_service_account.api.email
    max_instance_request_concurrency = 80
    timeout                          = "60s"

    scaling {
      min_instance_count = var.api_min_instances
      max_instance_count = var.api_max_instances
    }

    volumes {
      name = "cloudsql"
      cloud_sql_instance {
        instances = [google_sql_database_instance.main.connection_name]
      }
    }

    containers {
      image = var.api_image

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
        cpu_idle          = true
        startup_cpu_boost = true
      }

      dynamic "env" {
        for_each = local.api_env
        content {
          name  = env.key
          value = env.value
        }
      }
      env {
        name = "DATABASE_URL"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.database_url.secret_id
            version = "latest"
          }
        }
      }
      env {
        name = "SENDGRID_API_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.sendgrid_api_key.secret_id
            version = "latest"
          }
        }
      }

      volume_mounts {
        name       = "cloudsql"
        mount_path = "/cloudsql"
      }

      startup_probe {
        http_get {
          path = "/readyz"
        }
        period_seconds    = 3
        failure_threshold = 10
      }
      liveness_probe {
        http_get {
          path = "/healthz"
        }
        period_seconds = 30
      }
    }
  }

  # CI rolls out new images; don't revert them on the next terraform apply.
  lifecycle {
    ignore_changes = [template[0].containers[0].image, client, client_version]
  }

  depends_on = [google_secret_manager_secret_iam_member.api, google_project_iam_member.api]
}

# End users call the API directly; every non-public route requires a Firebase ID token.
resource "google_cloud_run_v2_service_iam_member" "public" {
  name     = google_cloud_run_v2_service.api.name
  location = var.region
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# Runs migrations from the same image before each rollout.
resource "google_cloud_run_v2_job" "migrate" {
  name                = "greenlight-migrate"
  location            = var.region
  deletion_protection = false

  template {
    template {
      service_account = google_service_account.api.email
      max_retries     = 0
      timeout         = "600s"

      volumes {
        name = "cloudsql"
        cloud_sql_instance {
          instances = [google_sql_database_instance.main.connection_name]
        }
      }

      containers {
        image = var.api_image
        args  = ["dist/db/migrate.js"]
        env {
          name = "DATABASE_URL"
          value_source {
            secret_key_ref {
              secret  = google_secret_manager_secret.database_url.secret_id
              version = "latest"
            }
          }
        }
        volume_mounts {
          name       = "cloudsql"
          mount_path = "/cloudsql"
        }
      }
    }
  }

  lifecycle {
    ignore_changes = [template[0].template[0].containers[0].image, client, client_version]
  }
}

resource "google_cloud_run_v2_job_iam_member" "deployer_runs_migrations" {
  name     = google_cloud_run_v2_job.migrate.name
  location = var.region
  role     = "roles/run.developer"
  member   = google_service_account.deployer.member
}
