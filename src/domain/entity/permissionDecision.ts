import type {
	PermissionCode,
	PermissionOperation,
	VisibleScope,
} from "./permission";
import type { MembershipStatus } from "./tenantUser";
import type { RoleKind } from "./role";

export type PermissionGrant = {
	roleKind: RoleKind;
	permissionCode: PermissionCode;
	operations: readonly PermissionOperation[];
	visibleScope: VisibleScope;
	roleOrganizationIds: readonly string[];
};

export type PermissionActor = {
	isSuperAdmin: boolean;
	tenantId: string;
	tenantUserId: string;
	tenantUserStatus: MembershipStatus;
	grants: readonly PermissionGrant[];
};

export type PermissionRequest = {
	permissionCode: PermissionCode;
	operation: PermissionOperation;
	target: {
		tenantId: string;
		organizationIds: readonly string[];
		createdByTenantUserId: string | null;
	};
};

export type PermissionDecision =
	{ allowed: true } | { allowed: false; reason: PermissionDenialReason };

export type PermissionDenialReason =
	"other_tenant" | "suspended_user" | "not_granted" | "out_of_visible_scope";

const isInVisibleScope = (
	grant: PermissionGrant,
	actor: PermissionActor,
	request: PermissionRequest,
): boolean => {
	if (grant.visibleScope === "tenant") {
		return true;
	}
	if (grant.visibleScope === "own") {
		return request.target.createdByTenantUserId === actor.tenantUserId;
	}
	return request.target.organizationIds.some((organizationId) =>
		grant.roleOrganizationIds.includes(organizationId),
	);
};

const isGrantFor = (
	grant: PermissionGrant,
	request: PermissionRequest,
): boolean =>
	grant.permissionCode === request.permissionCode &&
	(grant.roleKind === "owner" || grant.operations.includes(request.operation));

export const decidePermission = (
	actor: PermissionActor,
	request: PermissionRequest,
): PermissionDecision => {
	if (actor.tenantUserStatus === "suspended") {
		return { allowed: false, reason: "suspended_user" };
	}
	if (actor.isSuperAdmin) {
		return { allowed: true };
	}
	if (actor.tenantId !== request.target.tenantId) {
		return { allowed: false, reason: "other_tenant" };
	}
	const matching = actor.grants.filter((grant) => isGrantFor(grant, request));
	if (matching.length === 0) {
		return { allowed: false, reason: "not_granted" };
	}
	if (matching.some((grant) => isInVisibleScope(grant, actor, request))) {
		return { allowed: true };
	}
	return { allowed: false, reason: "out_of_visible_scope" };
};
