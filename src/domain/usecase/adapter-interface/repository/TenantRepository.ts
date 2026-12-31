import type { Tenant } from "../../../entity/tenant";

export interface TenantRepository {
	findById(tenantId: string): Promise<Tenant | null>;
	save(tenant: Tenant): Promise<void>;
}
