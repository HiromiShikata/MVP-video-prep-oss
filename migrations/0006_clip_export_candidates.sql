CREATE TABLE IF NOT EXISTS clip_export_job_candidates (tenant_id TEXT NOT NULL, export_job_id TEXT NOT NULL, clip_candidate_id TEXT NOT NULL, PRIMARY KEY (tenant_id, export_job_id, clip_candidate_id));
ALTER TABLE clip_export_jobs ADD COLUMN created_at TEXT;
