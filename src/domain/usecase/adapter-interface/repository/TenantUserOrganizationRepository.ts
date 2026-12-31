import type { TenantUserOrganization } from "../../../entity/tenantUserOrganization";

export interface TenantUserOrganizationRepository {
	save(tenantUserOrganization: TenantUserOrganization): Promise<void>;
	findByTenant?(tenantId: string): Promise<readonly TenantUserOrganization[]>;
	findByTenantUser?(
		tenantId: string,
		tenantUserId: string,
	): Promise<readonly TenantUserOrganization[]>;
	findByTenantUserIds?(
		tenantUserIds: readonly string[],
	): Promise<readonly TenantUserOrganization[]>;
	replaceForTenantUser?(
		tenantId: string,
		tenantUserId: string,
		rows: readonly TenantUserOrganization[],
	): Promise<void>;
}
