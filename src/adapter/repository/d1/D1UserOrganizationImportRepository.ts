import type { UserOrganizationImportRepository } from "../../../domain/usecase/adapter-interface/repository/UserOrganizationImportRepository";

export class D1UserOrganizationImportRepository
	implements UserOrganizationImportRepository
{
	constructor(private readonly db: D1Database) {}
	async registerBatch(
		input: Parameters<UserOrganizationImportRepository["registerBatch"]>[0],
	): Promise<void> {
		const statements = [
			this.db
				.prepare(
					"INSERT INTO user_organization_imports (id, tenant_id, kind, file_key, status, imported_at) VALUES (?, ?, ?, ?, ?, ?)",
				)
				.bind(
					input.record.id,
					input.record.tenantId,
					input.kind,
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
			...input.invitations.map((row) =>
				this.db
					.prepare(
						"INSERT INTO invitations (id, tenant_id, email, token_hash, expires_at, cancelled_at, used_at, role_id, organization_ids) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
					)
					.bind(
						row.invitation.id,
						row.invitation.tenantId,
						row.invitation.email,
						row.invitation.tokenHash,
						row.invitation.expiresAt,
						row.invitation.cancelledAt,
						row.invitation.usedAt,
						row.assignment.roleId,
						JSON.stringify(row.assignment.organizationIds),
					),
			),
		];
		await this.db.batch(statements);
	}
}
