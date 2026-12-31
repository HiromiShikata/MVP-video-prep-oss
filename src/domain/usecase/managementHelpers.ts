import type { PermissionActor } from "../entity/permissionDecision";
import type { Role } from "../entity/role";
import type { TenantUser } from "../entity/tenantUser";
import type { User } from "../entity/user";
import { type DomainResult, fail, succeed } from "../result";
import { decidePermission } from "../entity/permissionDecision";
import { requirePermission } from "./permissionRequire";
import {
	effectivePermissionsOfRole,
	rolesWithinActor,
	type RequestedPermission,
} from "./permissionWithinActor";
import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import type { TenantUserOrganizationRepository } from "./adapter-interface/repository/TenantUserOrganizationRepository";
import type { TenantUserRoleRepository } from "./adapter-interface/repository/TenantUserRoleRepository";
import type { UserRepository } from "./adapter-interface/repository/UserRepository";

export type UserView = {
	id: string;
	userId: string;
	email: string;
	name: string;
	displayLanguage: User["displayLanguage"];
	status: TenantUser["status"];
	organizationIds: string[];
	roleIds: string[];
};
export const nameError = (
	name: string,
): "name_empty" | "name_too_long" | null =>
	name.trim() === ""
		? "name_empty"
		: name.length > 100
			? "name_too_long"
			: null;
export const userViewOf = async (
	tenantUser: TenantUser,
	users: UserRepository,
	roles: TenantUserRoleRepository,
	organizations: TenantUserOrganizationRepository,
): Promise<UserView> => {
	const user = await users.findById(tenantUser.userId);
	const roleRows =
		(await roles.findByTenantUser?.(tenantUser.tenantId, tenantUser.id)) ?? [];
	const organizationRows =
		(await organizations.findByTenantUser?.(
			tenantUser.tenantId,
			tenantUser.id,
		)) ?? [];
	return {
		id: tenantUser.id,
		userId: tenantUser.userId,
		email: user?.email ?? "",
		name: user?.name ?? "",
		displayLanguage: user?.displayLanguage ?? "en",
		status: tenantUser.status,
		organizationIds: organizationRows.map((row) => row.organizationId),
		roleIds: roleRows.map((row) => row.roleId),
	};
};
export const roleDefinition = async (
	role: Role,
	repository: RoleRepository,
): Promise<RequestedPermission[]> =>
	effectivePermissionsOfRole(
		role,
		(await repository.findPermissions?.(role.id)) ?? [],
		(await repository.findRoleOrganizations?.(role.id)) ?? [],
	);
export const permissionDenied = (
	actor: PermissionActor,
	code: Parameters<typeof requirePermission>[1]["permissionCode"],
	operation: Parameters<typeof requirePermission>[1]["operation"],
	organizationIds: readonly string[],
) => {
	const result = requirePermission(actor, {
		permissionCode: code,
		operation,
		organizationIds,
	});
	return result.ok ? null : result.error;
};
export const roleWithin = (
	actor: PermissionActor,
	role: Role,
	repository: RoleRepository,
): Promise<boolean> =>
	roleDefinition(role, repository).then((permissions) =>
		rolesWithinActor(actor, permissions),
	);
export const decision = (
	actor: PermissionActor,
	organizationIds: readonly string[],
) =>
	decidePermission(actor, {
		permissionCode: "user_invitation",
		operation: "view",
		target: {
			tenantId: actor.tenantId,
			organizationIds,
			createdByTenantUserId: null,
		},
	});
export const ok = <T>(value: T): DomainResult<T, never> => succeed(value);
export const bad = <T>(reason: string): DomainResult<T, { reason: string }> =>
	fail({ reason });
