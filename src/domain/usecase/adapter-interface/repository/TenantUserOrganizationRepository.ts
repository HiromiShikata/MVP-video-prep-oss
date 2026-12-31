import type { TenantUserOrganization } from "../../../entity/tenantUserOrganization";

export interface TenantUserOrganizationRepository {
	save(tenantUserOrganization: TenantUserOrganization): Promise<void>;
}
