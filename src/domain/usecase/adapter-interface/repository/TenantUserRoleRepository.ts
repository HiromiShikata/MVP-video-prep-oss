import type { TenantUserRole } from "../../../entity/tenantUserRole";

export interface TenantUserRoleRepository {
	save(tenantUserRole: TenantUserRole): Promise<void>;
}
