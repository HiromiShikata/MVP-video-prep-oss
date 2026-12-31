import {
	decidePermission,
	type PermissionActor,
} from "../entity/permissionDecision";
import type { PermissionCode, PermissionOperation } from "../entity/permission";
import type { PermissionGrantRepository } from "./adapter-interface/repository/PermissionGrantRepository";
import { fail, type DomainResult } from "../result";
import type { UseCaseError } from "./UseCaseError";
export const allowed = async (
	actor: PermissionActor,
	tenantId: string,
	code: PermissionCode,
	op: PermissionOperation,
	grants: PermissionGrantRepository,
) => {
	const gs = await grants.findByTenantUser(actor.tenantId, actor.tenantUserId);
	return (
		decidePermission(actor, {
			permissionCode: code,
			operation: op,
			target: { tenantId, organizationIds: [], createdByTenantUserId: null },
		}).allowed && gs.length > 0
	);
};
export const denied = <T>(a: boolean): DomainResult<T, UseCaseError> | null =>
	a ? null : fail({ reason: "forbidden" });
