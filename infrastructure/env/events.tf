resource "google_storage_bucket" "events" {
  project                     = var.gcp_project_id
  name                        = "${var.gcp_project_id}-events-${var.environment}"
  location                    = var.gcp_region
  force_destroy               = false
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
}

resource "google_service_account" "ingest" {
  project      = var.gcp_project_id
  account_id   = "ingest-${var.environment}"
  display_name = "Event ingest (${var.environment})"
}

resource "google_storage_bucket_iam_member" "ingest_events_writer" {
  bucket = google_storage_bucket.events.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.ingest.email}"
}
