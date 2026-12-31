import type { TenantUser } from "../../../entity/tenantUser";

export interface TenantUserRepository {
	findById(tenantId: string, tenantUserId: string): Promise<TenantUser | null>;
	findByUser(tenantId: string, userId: string): Promise<TenantUser | null>;
	save(tenantUser: TenantUser): Promise<void>;
}
