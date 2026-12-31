import type { PermissionActor } from "../entity/permissionDecision";
import {
	permissionCodes,
	type PermissionOperation,
	type PermissionCode,
	type VisibleScope,
	permissionDefinitions,
} from "../entity/permission";
import type { Role } from "../entity/role";
import type { RolePermission } from "../entity/rolePermission";
import type { RoleOrganization } from "../entity/roleOrganization";

const rank: Record<VisibleScope, number> = {
	tenant: 3,
	organization: 2,
	own: 1,
};
export type RequestedPermission = {
	permissionCode: PermissionCode;
	operations: readonly PermissionOperation[];
	visibleScope: VisibleScope;
	organizationIds: readonly string[];
};

export const requestedPermissionWithinActor = (
	actor: PermissionActor,
	requested: RequestedPermission,
): boolean =>
	actor.isSuperAdmin ||
	(() => {
		const matching = actor.grants.filter(
			(grant) => grant.permissionCode === requested.permissionCode,
		);
		const custom = matching.filter((grant) => grant.roleKind !== "owner");
		if (
			custom.some(
				(grant) =>
					rank[grant.visibleScope] < rank[requested.visibleScope] ||
					!requested.operations.every((operation) =>
						grant.operations.includes(operation),
					) ||
					(requested.visibleScope === "organization" &&
						grant.visibleScope !== "tenant" &&
						!requested.organizationIds.every((id) =>
							grant.roleOrganizationIds.includes(id),
						)),
			)
		)
			return false;
		return matching.some(
			(grant) =>
				rank[grant.visibleScope] >= rank[requested.visibleScope] &&
				requested.operations.every(
					(operation) =>
						grant.roleKind === "owner" || grant.operations.includes(operation),
				) &&
				(requested.visibleScope !== "organization" ||
					grant.visibleScope === "tenant" ||
					requested.organizationIds.every((id) =>
						grant.roleOrganizationIds.includes(id),
					)),
		);
	})();

export const effectivePermissionsOfRole = (
	role: Role,
	permissions: readonly RolePermission[],
	roleOrganizations: readonly RoleOrganization[],
): RequestedPermission[] => {
	if (role.kind === "superAdmin") return [];
	if (role.kind === "owner")
		return permissionCodes.map((permissionCode) => ({
			permissionCode,
			operations: permissionDefinitions[permissionCode].operations,
			visibleScope: "tenant",
			organizationIds: [],
		}));
	return permissions.map((permission) => ({
		permissionCode: permission.permissionCode,
		operations: permission.operations,
		visibleScope: permission.visibleScope,
		organizationIds: roleOrganizations
			.filter((row) => row.roleId === role.id)
			.map((row) => row.organizationId),
	}));
};

export const rolesWithinActor = (
	actor: PermissionActor,
	requested: readonly RequestedPermission[],
): boolean =>
	requested.every((permission) =>
		requestedPermissionWithinActor(actor, permission),
	);
