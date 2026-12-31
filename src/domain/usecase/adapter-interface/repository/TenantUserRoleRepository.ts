import type { TenantUserRole } from "../../../entity/tenantUserRole";

export interface TenantUserRoleRepository {
	save(tenantUserRole: TenantUserRole): Promise<void>;
	findByTenant?(tenantId: string): Promise<readonly TenantUserRole[]>;
	findByTenantUser?(
		tenantId: string,
		tenantUserId: string,
	): Promise<readonly TenantUserRole[]>;
	replaceForTenantUser?(
		tenantId: string,
		tenantUserId: string,
		roles: readonly TenantUserRole[],
	): Promise<void>;
}
