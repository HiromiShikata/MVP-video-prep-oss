import { type DomainResult, fail, succeed } from "../result";
import type { Role } from "./role";
import type { TenantUser } from "./tenantUser";

export type TenantUserRole = {
	id: string;
	tenantId: string;
	tenantUserId: string;
	roleId: string;
};

export type TenantUserRoleError =
	| { reason: "super_admin_role_not_assignable_in_tenant" }
	| { reason: "tenant_mismatch" };

export const assignTenantUserRole = (
	id: string,
	tenantUser: TenantUser,
	role: Role,
): DomainResult<TenantUserRole, TenantUserRoleError> => {
	if (role.kind === "superAdmin") {
		return fail({ reason: "super_admin_role_not_assignable_in_tenant" });
	}
	if (role.tenantId !== tenantUser.tenantId) {
		return fail({ reason: "tenant_mismatch" });
	}
	return succeed({
		id,
		tenantId: tenantUser.tenantId,
		tenantUserId: tenantUser.id,
		roleId: role.id,
	});
};
