import type { Organization } from "../../../entity/organization";

export interface OrganizationRepository {
	findById(
		tenantId: string,
		organizationId: string,
	): Promise<Organization | null>;
	findByTenant(tenantId: string): Promise<readonly Organization[]>;
	save(organization: Organization): Promise<void>;
}
