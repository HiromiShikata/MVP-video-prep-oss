CREATE TABLE clip_check_runs (clip_candidate_id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, style_guide_id TEXT NOT NULL, style_guide_name TEXT NOT NULL);
ALTER TABLE clip_candidate_checks ADD COLUMN rule_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE clip_candidate_checks ADD COLUMN observation_json TEXT NOT NULL DEFAULT '{}';
