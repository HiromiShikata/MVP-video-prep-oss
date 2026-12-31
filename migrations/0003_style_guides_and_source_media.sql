CREATE TABLE style_guides (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, name TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE style_guide_rules (id TEXT PRIMARY KEY, style_guide_id TEXT NOT NULL, status TEXT NOT NULL, value_json TEXT NOT NULL);
CREATE TABLE style_guide_reference_videos (id TEXT PRIMARY KEY, style_guide_id TEXT NOT NULL, file_key TEXT NOT NULL, duration_seconds REAL NOT NULL, kind TEXT NOT NULL);
CREATE TABLE source_media (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, name TEXT NOT NULL, file_key TEXT NOT NULL, duration_seconds REAL NOT NULL, processing_state_json TEXT NOT NULL, rights_confirmed_at TEXT NOT NULL, registered_by_tenant_user_id TEXT NOT NULL, registered_at TEXT NOT NULL, retention_expires_at TEXT NOT NULL);
CREATE TABLE source_media_upload_sessions (tenant_id TEXT NOT NULL, source_media_id TEXT NOT NULL, storage_upload_id TEXT NOT NULL, uploaded_parts_json TEXT NOT NULL, PRIMARY KEY (tenant_id, source_media_id));
