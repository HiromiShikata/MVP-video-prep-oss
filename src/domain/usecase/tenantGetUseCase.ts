import type { TenantRepository } from "./adapter-interface/repository/TenantRepository";
import type {
	PermissionActor,
	PermissionDenialReason,
} from "../entity/permissionDecision";
import type { Tenant } from "../entity/tenant";
import { type DomainResult, fail, succeed } from "../result";
import { requirePermission } from "./permissionRequire";

export type TenantGetUseCaseDependencies = {
	tenantRepository: TenantRepository;
};

export type TenantGetError = {
	reason: PermissionDenialReason | "tenant_not_found";
};

export const TenantGetUseCase =
	(dependencies: TenantGetUseCaseDependencies) =>
	async (
		actor: PermissionActor,
	): Promise<DomainResult<Tenant, TenantGetError>> => {
		const permission = requirePermission(actor, {
			permissionCode: "tenant_setting",
			operation: "view",
			organizationIds: [],
		});
		if (!permission.ok) {
			return fail({ reason: permission.error });
		}
		const tenant = await dependencies.tenantRepository.findById(actor.tenantId);
		return tenant === null
			? fail({ reason: "tenant_not_found" })
			: succeed(tenant);
	};
