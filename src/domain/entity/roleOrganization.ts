import { type DomainResult, fail, succeed } from "../result";
import type { Organization } from "./organization";
import type { Role } from "./role";

export type RoleOrganization = {
	id: string;
	tenantId: string;
	roleId: string;
	organizationId: string;
};

export type RoleOrganizationError =
	| { reason: "fixed_role_has_no_organization_scope" }
	| { reason: "tenant_mismatch" };

export const assignRoleOrganization = (
	id: string,
	role: Role,
	organization: Organization,
): DomainResult<RoleOrganization, RoleOrganizationError> => {
	if (role.tenantId === null || role.kind !== "custom") {
		return fail({ reason: "fixed_role_has_no_organization_scope" });
	}
	if (role.tenantId !== organization.tenantId) {
		return fail({ reason: "tenant_mismatch" });
	}
	return succeed({
		id,
		tenantId: role.tenantId,
		roleId: role.id,
		organizationId: organization.id,
	});
};
