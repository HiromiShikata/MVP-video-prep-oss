import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import type { PermissionActor } from "../entity/permissionDecision";
import { type DomainResult, fail, succeed } from "../result";
import { requirePermission } from "./permissionRequire";
import { effectivePermissionsOfRole } from "./permissionWithinActor";
import type { RoleView } from "./roleCreateUseCase";
export const RoleListUseCase =
	(d: { roleRepository: RoleRepository }) =>
	async (input: {
		actor: PermissionActor;
	}): Promise<DomainResult<readonly RoleView[], { reason: string }>> => {
		const p = requirePermission(input.actor, {
			permissionCode: "role_permission",
			operation: "view",
			organizationIds: [],
		});
		if (!p.ok) return fail({ reason: p.error });
		const roles = (
			(await d.roleRepository.findByTenant?.(input.actor.tenantId)) ?? []
		)
			.filter((role) => role.kind !== "superAdmin")
			.sort(
				(left, right) =>
					left.name.localeCompare(right.name) ||
					left.id.localeCompare(right.id),
			);
		const memberCounts =
			(await d.roleRepository.findActiveMemberCountsByTenant?.(
				input.actor.tenantId,
			)) ?? new Map<string, number>();
		const values = [];
		for (const role of roles) {
			const permissions = effectivePermissionsOfRole(
				role,
				(await d.roleRepository.findPermissions?.(role.id)) ?? [],
				(await d.roleRepository.findRoleOrganizations?.(role.id)) ?? [],
			);
			values.push({
				id: role.id,
				tenantId: input.actor.tenantId,
				name: role.name,
				kind: role.kind as "owner" | "custom",
				permissions: permissions.map(
					({ permissionCode, operations, visibleScope }) => ({
						permissionCode,
						operations,
						visibleScope,
					}),
				),
				organizationIds: permissions.flatMap(
					(permission) => permission.organizationIds,
				),
				memberCount: memberCounts.get(role.id) ?? 0,
			});
		}
		return succeed(values);
	};
