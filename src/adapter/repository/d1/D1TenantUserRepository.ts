import type { TenantUser } from "../../../domain/entity/tenantUser";
import type { TenantUserRepository } from "../../../domain/usecase/adapter-interface/repository/TenantUserRepository";

type TenantUserRow = {
	id: string;
	tenant_id: string;
	user_id: string;
	status: TenantUser["status"];
};

const toTenantUser = (row: TenantUserRow): TenantUser => ({
	id: row.id,
	tenantId: row.tenant_id,
	userId: row.user_id,
	status: row.status,
});

export class D1TenantUserRepository implements TenantUserRepository {
	constructor(private readonly db: D1Database) {}

	async findById(
		tenantId: string,
		tenantUserId: string,
	): Promise<TenantUser | null> {
		const row = await this.db
			.prepare("SELECT * FROM tenant_users WHERE tenant_id = ? AND id = ?")
			.bind(tenantId, tenantUserId)
			.first<TenantUserRow>();
		return row === null ? null : toTenantUser(row);
	}

	async findByUser(
		tenantId: string,
		userId: string,
	): Promise<TenantUser | null> {
		const row = await this.db
			.prepare("SELECT * FROM tenant_users WHERE tenant_id = ? AND user_id = ?")
			.bind(tenantId, userId)
			.first<TenantUserRow>();
		return row === null ? null : toTenantUser(row);
	}

	async findAllByUser(userId: string): Promise<readonly TenantUser[]> {
		const result = await this.db
			.prepare("SELECT * FROM tenant_users WHERE user_id = ? ORDER BY id")
			.bind(userId)
			.all<TenantUserRow>();
		return result.results.map(toTenantUser);
	}

	async save(tenantUser: TenantUser): Promise<void> {
		await this.db
			.prepare(
				`INSERT INTO tenant_users (id, tenant_id, user_id, status)
				 VALUES (?, ?, ?, ?)
				 ON CONFLICT (id) DO UPDATE SET status = excluded.status`,
			)
			.bind(
				tenantUser.id,
				tenantUser.tenantId,
				tenantUser.userId,
				tenantUser.status,
			)
			.run();
	}

	async findAllByTenant(tenantId: string): Promise<readonly TenantUser[]> {
		const result = await this.db
			.prepare("SELECT * FROM tenant_users WHERE tenant_id = ? ORDER BY id")
			.bind(tenantId)
			.all<TenantUserRow>();
		return result.results.map(toTenantUser);
	}
}
