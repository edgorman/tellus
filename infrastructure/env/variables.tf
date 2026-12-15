variable "gcp_project_id" {
  description = "The app's GCP project"
  type        = string
}

variable "gcp_region" {
  description = "Region of every regional resource"
  type        = string
  default     = "europe-west1"
}

variable "environment" {
  description = "Environment name, suffixing every resource"
  type        = string

  validation {
    condition     = contains(["stag", "prod"], var.environment)
    error_message = "environment must be stag or prod."
  }
}
