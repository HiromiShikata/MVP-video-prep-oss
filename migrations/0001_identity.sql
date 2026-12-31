CREATE TABLE tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'suspended')),
  source_media_retention_days INTEGER NOT NULL CHECK (source_media_retention_days >= 1),
  created_at TEXT NOT NULL
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  display_language TEXT NOT NULL CHECK (display_language IN ('ja', 'en')),
  password_hash TEXT,
  account_kind TEXT NOT NULL CHECK (account_kind IN ('member', 'superAdmin'))
);

CREATE TABLE tenant_users (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  user_id TEXT NOT NULL REFERENCES users (id),
  status TEXT NOT NULL CHECK (status IN ('active', 'suspended')),
  UNIQUE (tenant_id, user_id)
);

CREATE TABLE organizations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'suspended'))
);

CREATE TABLE tenant_user_organizations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  tenant_user_id TEXT NOT NULL REFERENCES tenant_users (id),
  organization_id TEXT NOT NULL REFERENCES organizations (id),
  UNIQUE (tenant_user_id, organization_id)
);

CREATE TABLE roles (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants (id),
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('superAdmin', 'owner', 'custom'))
);

CREATE TABLE user_roles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id),
  role_id TEXT NOT NULL REFERENCES roles (id),
  UNIQUE (user_id, role_id)
);

CREATE TABLE tenant_user_roles (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  tenant_user_id TEXT NOT NULL REFERENCES tenant_users (id),
  role_id TEXT NOT NULL REFERENCES roles (id),
  UNIQUE (tenant_user_id, role_id)
);

CREATE TABLE role_permissions (
  id TEXT PRIMARY KEY,
  role_id TEXT NOT NULL REFERENCES roles (id),
  permission_code TEXT NOT NULL,
  operations TEXT NOT NULL CHECK (json_valid (operations)),
  visible_scope TEXT NOT NULL CHECK (visible_scope IN ('tenant', 'organization', 'own')),
  UNIQUE (role_id, permission_code)
);

CREATE TABLE role_organizations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  role_id TEXT NOT NULL REFERENCES roles (id),
  organization_id TEXT NOT NULL REFERENCES organizations (id),
  UNIQUE (role_id, organization_id)
);

CREATE TABLE invitations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants (id),
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  cancelled_at TEXT,
  used_at TEXT,
  role_id TEXT NOT NULL REFERENCES roles (id),
  organization_ids TEXT NOT NULL CHECK (json_valid (organization_ids))
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
