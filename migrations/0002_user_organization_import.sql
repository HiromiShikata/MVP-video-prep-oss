CREATE TABLE user_organization_imports (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  kind TEXT NOT NULL CHECK (kind IN ('users', 'organizations')),
  file_key TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('registered', 'rejected')),
  imported_at TEXT NOT NULL
);
