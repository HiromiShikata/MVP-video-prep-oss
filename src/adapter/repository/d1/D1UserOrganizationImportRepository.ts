import type { UserOrganizationImportRepository } from "../../../domain/usecase/adapter-interface/repository/UserOrganizationImportRepository";

export class D1UserOrganizationImportRepository
	implements UserOrganizationImportRepository
{
	constructor(private readonly db: D1Database) {}
	async registerBatch(
		input: Parameters<UserOrganizationImportRepository["registerBatch"]>[0],
	): Promise<void> {
		const kind =
			input.organizations.length > 0 ||
			(input.users.length === 0 && input.tenantUsers.length === 0)
				? "organizations"
				: "users";
		const statements = [
			this.db
				.prepare(
					"INSERT INTO user_organization_imports (id, tenant_id, kind, file_key, status, imported_at) VALUES (?, ?, ?, ?, ?, ?)",
				)
				.bind(
					input.record.id,
					input.record.tenantId,
					kind,
					input.record.fileKey,
					input.record.status,
					input.record.importedAt,
				),
			...input.organizations.map((row) =>
				this.db
					.prepare(
						"INSERT INTO organizations (id, tenant_id, name, status) VALUES (?, ?, ?, ?)",
					)
					.bind(row.id, row.tenantId, row.name, row.status),
			),
			...input.users.map((row) =>
				this.db
					.prepare(
						"INSERT INTO users (id, email, name, display_language, password_hash, account_kind) VALUES (?, ?, ?, ?, ?, ?)",
					)
					.bind(
						row.id,
						row.email,
						row.name,
						row.displayLanguage,
						row.passwordHash,
						row.accountKind,
					),
			),
			...input.tenantUsers.map((row) =>
				this.db
					.prepare(
						"INSERT INTO tenant_users (id, tenant_id, user_id, status) VALUES (?, ?, ?, ?)",
					)
					.bind(row.id, row.tenantId, row.userId, row.status),
			),
			...input.tenantUserOrganizations.map((row) =>
				this.db
					.prepare(
						"INSERT INTO tenant_user_organizations (id, tenant_id, tenant_user_id, organization_id) VALUES (?, ?, ?, ?)",
					)
					.bind(row.id, row.tenantId, row.tenantUserId, row.organizationId),
			),
		];
		await this.db.batch(statements);
	}
}
