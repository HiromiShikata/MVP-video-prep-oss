import type { TenantUserOrganization } from "../../../domain/entity/tenantUserOrganization";
import type { TenantUserOrganizationRepository } from "../../../domain/usecase/adapter-interface/repository/TenantUserOrganizationRepository";

export class D1TenantUserOrganizationRepository
	implements TenantUserOrganizationRepository
{
	constructor(private readonly db: D1Database) {}

	async save(tenantUserOrganization: TenantUserOrganization): Promise<void> {
		await this.db
			.prepare(
				`INSERT INTO tenant_user_organizations (id, tenant_id, tenant_user_id, organization_id)
				 VALUES (?, ?, ?, ?)
				 ON CONFLICT (id) DO NOTHING`,
			)
			.bind(
				tenantUserOrganization.id,
				tenantUserOrganization.tenantId,
				tenantUserOrganization.tenantUserId,
				tenantUserOrganization.organizationId,
			)
			.run();
	}
}
