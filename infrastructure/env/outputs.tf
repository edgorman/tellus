output "events_bucket" {
  description = "Private bucket of this environment's event data"
  value       = google_storage_bucket.events.name
}

output "ingest_service_account" {
  description = "Account the event ingest runs as"
  value       = google_service_account.ingest.email
}
