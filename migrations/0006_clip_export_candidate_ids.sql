ALTER TABLE clip_export_jobs RENAME COLUMN clip_candidate_id TO clip_candidate_ids_json;
UPDATE clip_export_jobs SET clip_candidate_ids_json = json_array(clip_candidate_ids_json) WHERE clip_candidate_ids_json IS NOT NULL;
UPDATE clip_export_jobs SET clip_candidate_ids_json = '[]' WHERE clip_candidate_ids_json IS NULL;
