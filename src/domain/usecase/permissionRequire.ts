import type { PermissionCode, PermissionOperation } from "../entity/permission";
import {
	type PermissionActor,
	type PermissionDenialReason,
	decidePermission,
} from "../entity/permissionDecision";
import { type DomainResult, fail, succeed } from "../result";

export type PermissionRequirement = {
	permissionCode: PermissionCode;
	operation: PermissionOperation;
	organizationIds: readonly string[];
};

export const requirePermission = (
	actor: PermissionActor,
	requirement: PermissionRequirement,
): DomainResult<null, PermissionDenialReason> => {
	const decision = decidePermission(actor, {
		permissionCode: requirement.permissionCode,
		operation: requirement.operation,
		target: {
			tenantId: actor.tenantId,
			organizationIds: requirement.organizationIds,
			createdByTenantUserId: null,
		},
	});
	return decision.allowed ? succeed(null) : fail(decision.reason);
};
