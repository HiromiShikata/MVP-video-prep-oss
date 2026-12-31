import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import type { PermissionActor } from "../entity/permissionDecision";
import { type DomainResult, fail, succeed } from "../result";
import { requirePermission } from "./permissionRequire";
export const RoleDeleteUseCase =
	(d: { roleRepository: RoleRepository }) =>
	async (input: {
		actor: PermissionActor;
		roleId: string;
	}): Promise<DomainResult<null, { reason: string }>> => {
		const p = requirePermission(input.actor, {
			permissionCode: "role_permission",
			operation: "delete",
			organizationIds: [],
		});
		if (!p.ok) return fail({ reason: p.error });
		const role = await d.roleRepository.findById(input.roleId);
		if (!role || role.tenantId !== input.actor.tenantId)
			return fail({ reason: "role_target_not_found" });
		if (role.kind !== "custom") return fail({ reason: "fixed_role" });
		if (((await d.roleRepository.countAssignments?.(role.id)) ?? 0) > 0)
			return fail({ reason: "role_in_use" });
		await d.roleRepository.delete(role.id);
		return succeed(null);
	};
