import type { InvitationCountRepository } from "../../../domain/usecase/adapter-interface/repository/InvitationCountRepository";

export class D1InvitationCountRepository implements InvitationCountRepository {
	constructor(private readonly db: D1Database) {}

	async countExpired(tenantId: string, now: string): Promise<number> {
		const row = await this.db
			.prepare(
				"SELECT COUNT(*) AS count FROM invitations WHERE tenant_id=? AND expires_at<? AND cancelled_at IS NULL AND used_at IS NULL",
			)
			.bind(tenantId, now)
			.first<{ count: number }>();
		return row?.count ?? 0;
	}
}
