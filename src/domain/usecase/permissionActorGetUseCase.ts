import { permissionCodes, permissionDefinitions } from "../entity/permission";
import type {
	PermissionGrant,
	PermissionActor,
} from "../entity/permissionDecision";
import type { PermissionGrantRepository } from "./adapter-interface/repository/PermissionGrantRepository";
import type { TenantRepository } from "./adapter-interface/repository/TenantRepository";
import type { TenantUserRepository } from "./adapter-interface/repository/TenantUserRepository";
import type { User } from "../entity/user";
import { type DomainResult, fail, succeed } from "../result";

export type PermissionActorGetUseCaseDependencies = {
	tenantRepository: TenantRepository;
	tenantUserRepository: TenantUserRepository;
	permissionGrantRepository: PermissionGrantRepository;
};

export type PermissionActorGetInput = { user: User; tenantId: string };

export type PermissionActorGetError = {
	reason: "tenant_not_found" | "not_a_member";
};

const superAdminGrants = (): readonly PermissionGrant[] =>
	permissionCodes.map((permissionCode) => ({
		roleKind: "superAdmin",
		permissionCode,
		operations: permissionDefinitions[permissionCode].operations,
		visibleScope: "tenant",
		roleOrganizationIds: [],
	}));

export const PermissionActorGetUseCase =
	(dependencies: PermissionActorGetUseCaseDependencies) =>
	async (
		input: PermissionActorGetInput,
	): Promise<DomainResult<PermissionActor, PermissionActorGetError>> => {
		const tenant = await dependencies.tenantRepository.findById(input.tenantId);
		if (tenant === null) {
			return fail({ reason: "tenant_not_found" });
		}
		const isSuperAdmin = input.user.accountKind === "superAdmin";
		const membership = await dependencies.tenantUserRepository.findByUser(
			input.tenantId,
			input.user.id,
		);
		if (input.user.accountKind === "superAdmin") {
			// A SuperAdmin may act on any tenant; a suspended membership still blocks.
			return succeed({
				isSuperAdmin,
				tenantId: input.tenantId,
				tenantUserId: membership?.id ?? "",
				tenantUserStatus: membership?.status ?? "active",
				grants: superAdminGrants(),
			});
		}
		if (membership === null) {
			return fail({ reason: "not_a_member" });
		}
		const grants =
			await dependencies.permissionGrantRepository.findByTenantUser(
				input.tenantId,
				membership.id,
			);
		return succeed({
			isSuperAdmin,
			tenantId: input.tenantId,
			tenantUserId: membership.id,
			tenantUserStatus: membership.status,
			grants,
		});
	};
