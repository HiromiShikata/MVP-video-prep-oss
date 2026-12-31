import type { Tenant } from "../../../entity/tenant";

export interface TenantRepository {
	findById(tenantId: string): Promise<Tenant | null>;
	findAll(): Promise<readonly Tenant[]>;
	save(tenant: Tenant): Promise<void>;
}
