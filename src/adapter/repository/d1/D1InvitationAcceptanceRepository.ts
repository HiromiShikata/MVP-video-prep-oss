import type { InvitationAcceptanceRepository } from "../../../domain/usecase/adapter-interface/repository/InvitationAcceptanceRepository";

export class D1InvitationAcceptanceRepository
	implements InvitationAcceptanceRepository
{
	constructor(private readonly db: D1Database) {}

	async acceptBatch(
		input: Parameters<InvitationAcceptanceRepository["acceptBatch"]>[0],
	): Promise<"accepted" | "not_accepted"> {
		const guard =
			"EXISTS (SELECT 1 FROM invitations WHERE id = ? AND used_at = ?)";
		const statements = [
			this.db
				.prepare(
					"UPDATE invitations SET used_at = ? WHERE id = ? AND used_at IS NULL AND cancelled_at IS NULL",
				)
				.bind(input.usedAt, input.invitationId),
		];
		const guarded = (sql: string, values: unknown[]) =>
			this.db.prepare(sql).bind(...values, input.invitationId, input.usedAt);
		if (input.newUser !== null) {
			const user = input.newUser;
			statements.push(
				guarded(
					`INSERT INTO users (id, email, name, display_language, password_hash, account_kind)
				 SELECT ?, ?, ?, ?, ?, ? WHERE ${guard}`,
					[
						user.id,
						user.email,
						user.name,
						user.displayLanguage,
						user.passwordHash,
						user.accountKind,
					],
				),
			);
		}
		if (input.passwordUpdate !== null) {
			statements.push(
				guarded(
					`UPDATE users SET password_hash = ? WHERE id = ? AND ${guard}`,
					[input.passwordUpdate.passwordHash, input.passwordUpdate.userId],
				),
			);
		}
		const member = input.tenantUser;
		statements.push(
			guarded(
				`INSERT INTO tenant_users (id, tenant_id, user_id, status)
			SELECT ?, ?, ?, ? WHERE ${guard}`,
				[member.id, member.tenantId, member.userId, member.status],
			),
		);
		for (const role of input.tenantUserRoles) {
			statements.push(
				guarded(
					`INSERT INTO tenant_user_roles (id, tenant_id, tenant_user_id, role_id)
				SELECT ?, ?, ?, ? WHERE ${guard}`,
					[role.id, role.tenantId, role.tenantUserId, role.roleId],
				),
			);
		}
		for (const organization of input.tenantUserOrganizations) {
			statements.push(
				guarded(
					`INSERT INTO tenant_user_organizations (id, tenant_id, tenant_user_id, organization_id)
				SELECT ?, ?, ?, ? WHERE ${guard}`,
					[
						organization.id,
						organization.tenantId,
						organization.tenantUserId,
						organization.organizationId,
					],
				),
			);
		}
		statements.push(
			guarded(
				`INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
			SELECT ?, ?, ?, ?, ? WHERE ${guard}`,
				[
					input.session.id,
					input.session.userId,
					input.session.tokenHash,
					input.session.expiresAt,
					input.session.createdAt,
				],
			),
		);
		try {
			const results = await this.db.batch(statements);
			return results[0]?.meta.changes === 1 ? "accepted" : "not_accepted";
		} catch (error) {
			if (
				error instanceof Error &&
				/constraint|unique|foreign key/i.test(error.message)
			)
				return "not_accepted";
			throw error;
		}
	}
}
