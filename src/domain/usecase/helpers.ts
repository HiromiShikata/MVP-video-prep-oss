import {
	decidePermission,
	type PermissionActor,
} from "../entity/permissionDecision";
import type { PermissionCode, PermissionOperation } from "../entity/permission";
import type { PermissionGrantRepository } from "./adapter-interface/repository/PermissionGrantRepository";
import { fail, type DomainResult } from "../result";
import type { UseCaseError } from "./UseCaseError";
import type { TenantUserOrganizationRepository } from "./adapter-interface/repository/TenantUserOrganizationRepository";
import { resolveOrganizationIdsByTenantUser } from "./organizationScope";

export const organizationIdsFor = async (
	repository: TenantUserOrganizationRepository | undefined,
	tenantUserIds: readonly string[],
): Promise<ReadonlyMap<string, readonly string[]>> => {
	const findByTenantUserIds = repository?.findByTenantUserIds;
	if (findByTenantUserIds === undefined)
		return new Map(tenantUserIds.map((id) => [id, [] as readonly string[]]));
	return resolveOrganizationIdsByTenantUser(
		{
			tenantUserOrganizations: {
				findByTenantUserIds: (ids) => findByTenantUserIds.call(repository, ids),
			},
		},
		{ tenantUserIds },
	);
};
export const allowed = async (
	actor: PermissionActor,
	tenantId: string,
	code: PermissionCode,
	op: PermissionOperation,
	grants: PermissionGrantRepository,
	itemOrganizationIds: readonly string[] = [],
	createdByTenantUserId: string | null = null,
) => {
	if (actor.tenantUserStatus === "suspended") return false;
	const gs = await grants.findByTenantUser(actor.tenantId, actor.tenantUserId);
	return (
		actor.isSuperAdmin ||
		(decidePermission(actor, {
			permissionCode: code,
			operation: op,
			target: {
				tenantId,
				organizationIds: itemOrganizationIds,
				createdByTenantUserId,
			},
		}).allowed &&
			gs.length > 0)
	);
};
export const isTenantMismatch = (actor: PermissionActor, tenantId: string) =>
	!actor.isSuperAdmin && actor.tenantId !== tenantId;
export const denied = <T>(a: boolean): DomainResult<T, UseCaseError> | null =>
	a ? null : fail({ reason: "forbidden" });
