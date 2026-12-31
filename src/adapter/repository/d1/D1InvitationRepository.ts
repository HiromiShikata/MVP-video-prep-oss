import type { Invitation } from "../../../domain/entity/invitation";
import type {
	InvitationRecord,
	InvitationRepository,
} from "../../../domain/usecase/adapter-interface/repository/InvitationRepository";

type InvitationRow = {
	id: string;
	tenant_id: string;
	email: string;
	token_hash: string;
	expires_at: string;
	cancelled_at: string | null;
	used_at: string | null;
	role_id: string;
	organization_ids: string;
};

const toInvitationRecord = (row: InvitationRow): InvitationRecord => {
	const invitation: Invitation = {
		id: row.id,
		tenantId: row.tenant_id,
		email: row.email,
		tokenHash: row.token_hash,
		expiresAt: row.expires_at,
		cancelledAt: row.cancelled_at,
		usedAt: row.used_at,
	};
	return {
		invitation,
		assignment: {
			roleId: row.role_id,
			organizationIds: JSON.parse(row.organization_ids) as string[],
		},
	};
};

export class D1InvitationRepository implements InvitationRepository {
	constructor(private readonly db: D1Database) {}

	async findByTokenHash(tokenHash: string): Promise<InvitationRecord | null> {
		const row = await this.db
			.prepare("SELECT * FROM invitations WHERE token_hash = ?")
			.bind(tokenHash)
			.first<InvitationRow>();
		return row === null ? null : toInvitationRecord(row);
	}

	async findByTenant(tenantId: string): Promise<readonly InvitationRecord[]> {
		const result = await this.db
			.prepare("SELECT * FROM invitations WHERE tenant_id = ? ORDER BY rowid")
			.bind(tenantId)
			.all<InvitationRow>();
		return result.results.map(toInvitationRecord);
	}

	async findById(
		tenantId: string,
		invitationId: string,
	): Promise<InvitationRecord | null> {
		const row = await this.db
			.prepare("SELECT * FROM invitations WHERE tenant_id = ? AND id = ?")
			.bind(tenantId, invitationId)
			.first<InvitationRow>();
		return row === null ? null : toInvitationRecord(row);
	}

	async save(record: InvitationRecord): Promise<void> {
		const { invitation, assignment } = record;
		await this.db
			.prepare(
				`INSERT INTO invitations
				   (id, tenant_id, email, token_hash, expires_at, cancelled_at, used_at, role_id, organization_ids)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
				 ON CONFLICT (id) DO UPDATE SET
				   cancelled_at = excluded.cancelled_at,
				   used_at = excluded.used_at`,
			)
			.bind(
				invitation.id,
				invitation.tenantId,
				invitation.email,
				invitation.tokenHash,
				invitation.expiresAt,
				invitation.cancelledAt,
				invitation.usedAt,
				assignment.roleId,
				JSON.stringify(assignment.organizationIds),
			)
			.run();
	}
}
