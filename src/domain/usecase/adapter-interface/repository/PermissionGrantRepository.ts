import type { PermissionGrant } from "../../../entity/permissionDecision";

export interface PermissionGrantRepository {
	findByTenantUser(
		tenantId: string,
		tenantUserId: string,
	): Promise<readonly PermissionGrant[]>;
}
