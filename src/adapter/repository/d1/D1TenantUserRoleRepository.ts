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
}
