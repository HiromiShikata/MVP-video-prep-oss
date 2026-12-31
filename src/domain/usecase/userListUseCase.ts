import type { PermissionActor } from "../entity/permissionDecision";
import type { TenantUserRepository } from "./adapter-interface/repository/TenantUserRepository";
import type { UserRepository } from "./adapter-interface/repository/UserRepository";
import type { TenantUserRoleRepository } from "./adapter-interface/repository/TenantUserRoleRepository";
import type { TenantUserOrganizationRepository } from "./adapter-interface/repository/TenantUserOrganizationRepository";
import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import { type DomainResult, fail, succeed } from "../result";
import { decidePermission } from "../entity/permissionDecision";
import { userViewOf, type UserView } from "./managementHelpers";
export const UserListUseCase =
	(d: {
		tenantUserRepository: TenantUserRepository;
		userRepository: UserRepository;
		tenantUserRoleRepository: TenantUserRoleRepository;
		tenantUserOrganizationRepository: TenantUserOrganizationRepository;
		roleRepository: RoleRepository;
	}) =>
	async (input: {
		actor: PermissionActor;
	}): Promise<DomainResult<readonly UserView[], { reason: string }>> => {
		const memberships =
			(await d.tenantUserRepository.findAllByTenant?.(input.actor.tenantId)) ??
			[];
		const values: UserView[] = [];
		for (const membership of memberships) {
			const view = await userViewOf(
				membership,
				d.userRepository,
				d.tenantUserRoleRepository,
				d.tenantUserOrganizationRepository,
			);
			if (
				decidePermission(input.actor, {
					permissionCode: "user_invitation",
					operation: "view",
					target: {
						tenantId: input.actor.tenantId,
						organizationIds: view.organizationIds,
						createdByTenantUserId: null,
					},
				}).allowed
			)
				values.push(view);
		}
		if (values.length === 0 && !input.actor.isSuperAdmin)
			return fail({ reason: "not_granted" });
		return succeed(values);
	};
