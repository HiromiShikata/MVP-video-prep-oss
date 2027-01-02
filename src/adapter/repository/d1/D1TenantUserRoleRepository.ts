import type { TenantUserRole } from "../../../domain/entity/tenantUserRole";
import type { TenantUserRoleRepository } from "../../../domain/usecase/adapter-interface/repository/TenantUserRoleRepository";

export class D1TenantUserRoleRepository implements TenantUserRoleRepository {
	constructor(private readonly db: D1Database) {}

	async save(tenantUserRole: TenantUserRole): Promise<void> {
		await this.db
			.prepare(
				`INSERT INTO tenant_user_roles (id, tenant_id, tenant_user_id, role_id)
				 VALUES (?, ?, ?, ?)
				 ON CONFLICT (id) DO NOTHING`,
			)
			.bind(
				tenantUserRole.id,
				tenantUserRole.tenantId,
				tenantUserRole.tenantUserId,
				tenantUserRole.roleId,
			)
			.run();
	}
	async findByTenant(tenantId: string): Promise<readonly TenantUserRole[]> {
		const result = await this.db
			.prepare(
				"SELECT * FROM tenant_user_roles WHERE tenant_id = ? ORDER BY id",
			)
			.bind(tenantId)
			.all<{
				id: string;
				tenant_id: string;
				tenant_user_id: string;
				role_id: string;
			}>();
		return result.results.map((row) => ({
			id: row.id,
			tenantId: row.tenant_id,
			tenantUserId: row.tenant_user_id,
			roleId: row.role_id,
		}));
	}
	async findByTenantUser(
		tenantId: string,
		tenantUserId: string,
	): Promise<readonly TenantUserRole[]> {
		const result = await this.db
			.prepare(
				"SELECT * FROM tenant_user_roles WHERE tenant_id = ? AND tenant_user_id = ? ORDER BY id",
			)
			.bind(tenantId, tenantUserId)
			.all<{
				id: string;
				tenant_id: string;
				tenant_user_id: string;
				role_id: string;
			}>();
		return result.results.map((row) => ({
			id: row.id,
			tenantId: row.tenant_id,
			tenantUserId: row.tenant_user_id,
			roleId: row.role_id,
		}));
	}
	async replaceForTenantUser(
		tenantId: string,
		tenantUserId: string,
		roles: readonly TenantUserRole[],
	): Promise<void> {
		await this.db.batch([
			this.db
				.prepare(
					"DELETE FROM tenant_user_roles WHERE tenant_id = ? AND tenant_user_id = ?",
				)
				.bind(tenantId, tenantUserId),
			...roles.map((role) =>
				this.db
					.prepare(
						"INSERT INTO tenant_user_roles (id, tenant_id, tenant_user_id, role_id) VALUES (?, ?, ?, ?)",
					)
					.bind(role.id, role.tenantId, role.tenantUserId, role.roleId),
			),
		]);
	}
}
