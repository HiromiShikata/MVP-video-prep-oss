import type { Role } from "../../../entity/role";
import type { RolePermission } from "../../../entity/rolePermission";
import type { RoleOrganization } from "../../../entity/roleOrganization";

export interface RoleRepository {
	findById(roleId: string): Promise<Role | null>;
	save(role: Role): Promise<void>;
	delete(roleId: string): Promise<void>;
	findByTenant?(tenantId: string): Promise<readonly Role[]>;
	findActiveMemberCountsByTenant?(
		tenantId: string,
	): Promise<ReadonlyMap<string, number>>;
	findPermissions?(roleId: string): Promise<readonly RolePermission[]>;
	findRoleOrganizations?(roleId: string): Promise<readonly RoleOrganization[]>;
	countAssignments?(roleId: string): Promise<number>;
	saveDefinition?(
		role: Role,
		permissions: readonly RolePermission[],
		roleOrganizations: readonly RoleOrganization[],
	): Promise<void>;
}
