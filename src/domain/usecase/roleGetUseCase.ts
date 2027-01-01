import type { PermissionActor } from "../entity/permissionDecision";
import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import { type DomainResult, fail, succeed } from "../result";
import { requirePermission } from "./permissionRequire";
import { effectivePermissionsOfRole } from "./permissionWithinActor";

type RoleDetail = {
	role: {
		id: string;
		name: string;
		kind: "owner" | "custom";
		memberCount: number;
	};
	permissions: {
		permissionCode: string;
		operations: readonly string[];
		visibleScope: string;
	}[];
	organizationIds: string[];
};

export const RoleGetUseCase =
	(d: { roleRepository: RoleRepository }) =>
	async (input: {
		actor: PermissionActor;
		roleId: string;
	}): Promise<DomainResult<RoleDetail, { reason: string }>> => {
		const permission = requirePermission(input.actor, {
			permissionCode: "role_permission",
			operation: "view",
			organizationIds: [],
		});
		if (!permission.ok) return fail({ reason: permission.error });

		const role = await d.roleRepository.findById(input.roleId);
		if (
			!role ||
			role.tenantId !== input.actor.tenantId ||
			role.kind === "superAdmin"
		)
			return fail({ reason: "role_target_not_found" });
		const memberCounts =
			(await d.roleRepository.findActiveMemberCountsByTenant?.(
				input.actor.tenantId,
			)) ?? new Map<string, number>();

		const roleOrganizations =
			(await d.roleRepository.findRoleOrganizations?.(role.id)) ?? [];
		const permissions = effectivePermissionsOfRole(
			role,
			(await d.roleRepository.findPermissions?.(role.id)) ?? [],
			roleOrganizations,
		);
		return succeed({
			role: {
				id: role.id,
				name: role.name,
				kind: role.kind,
				memberCount: memberCounts.get(role.id) ?? 0,
			},
			permissions: permissions.map(
				({ permissionCode, operations, visibleScope }) => ({
					permissionCode,
					operations,
					visibleScope,
				}),
			),
			organizationIds: roleOrganizations.map((row) => row.organizationId),
		});
	};
