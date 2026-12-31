import type { Organization } from "../../../entity/organization";
import type { TenantUser } from "../../../entity/tenantUser";
import type { TenantUserOrganization } from "../../../entity/tenantUserOrganization";
import type { User } from "../../../entity/user";
import type { UserOrganizationImport } from "../../../entity/userOrganizationImport";

export interface UserOrganizationImportRepository {
	registerBatch(input: {
		record: UserOrganizationImport;
		organizations: readonly Organization[];
		users: readonly User[];
		tenantUsers: readonly TenantUser[];
		tenantUserOrganizations: readonly TenantUserOrganization[];
	}): Promise<void>;
}
