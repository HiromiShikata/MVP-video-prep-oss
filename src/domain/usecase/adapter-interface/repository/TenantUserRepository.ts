import type { TenantUser } from "../../../entity/tenantUser";

export interface TenantUserRepository {
	findById(tenantId: string, tenantUserId: string): Promise<TenantUser | null>;
	findByUser(tenantId: string, userId: string): Promise<TenantUser | null>;
	findAllByUser(userId: string): Promise<readonly TenantUser[]>;
	save(tenantUser: TenantUser): Promise<void>;
	findAllByTenant?(tenantId: string): Promise<readonly TenantUser[]>;
}
