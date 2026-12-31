import type {
	PermissionCode,
	PermissionOperation,
} from "../../entity/permission";
import {
	decidePermission,
	type PermissionActor,
} from "../../entity/permissionDecision";

export const permitMediaAccess = (input: {
	actor: PermissionActor;
	tenantId: string;
	permissionCode: PermissionCode;
	operation: PermissionOperation;
	createdByTenantUserId: string | null;
}): boolean =>
	decidePermission(input.actor, {
		permissionCode: input.permissionCode,
		operation: input.operation,
		target: {
			tenantId: input.tenantId,
			organizationIds: [],
			createdByTenantUserId: input.createdByTenantUserId,
		},
	}).allowed;
