import { describe, expect, it } from "vitest";
import type { PermissionActor } from "../entity/permissionDecision";
import {
	effectivePermissionsOfRole,
	requestedPermissionWithinActor,
	rolesWithinActor,
} from "./permissionWithinActor";
import type { Role } from "../entity/role";
import type { RoleOrganization } from "../entity/roleOrganization";
import type { RolePermission } from "../entity/rolePermission";

const actor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "tenant-user-a",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "custom",
			permissionCode: "user_invitation",
			operations: ["view", "invite"],
			visibleScope: "organization",
			roleOrganizationIds: ["org-a"],
		},
	],
};

describe("requestedPermissionWithinActor", () => {
	it("accepts equal scope, rejects wider scope, and lets SuperAdmin assign anything", () => {
		const equal = requestedPermissionWithinActor(actor, {
			permissionCode: "user_invitation",
			operations: ["view"],
			visibleScope: "organization",
			organizationIds: ["org-a"],
		});
		const wider = requestedPermissionWithinActor(actor, {
			permissionCode: "user_invitation",
			operations: ["view"],
			visibleScope: "tenant",
			organizationIds: [],
		});
		const superAdmin = requestedPermissionWithinActor(
			{ ...actor, isSuperAdmin: true },
			{
				permissionCode: "role_permission",
				operations: ["delete"],
				visibleScope: "tenant",
				organizationIds: [],
			},
		);
		expect({ equal, wider, superAdmin }).toEqual({
			equal: true,
			wider: false,
			superAdmin: true,
		});
	});
});

describe("effectivePermissionsOfRole and rolesWithinActor", () => {
	it("expands owner permissions, preserves custom organization scope, and checks every role", () => {
		const owner: Role = {
			id: "owner",
			tenantId: "tenant-a",
			name: "Owner",
			kind: "owner",
		};
		const custom: Role = {
			id: "custom",
			tenantId: "tenant-a",
			name: "Editor",
			kind: "custom",
		};
		const permissions: RolePermission[] = [
			{
				id: "permission",
				roleId: "custom",
				permissionCode: "user_invitation",
				operations: ["view"],
				visibleScope: "organization",
			},
		];
		const organizations: RoleOrganization[] = [
			{
				id: "role-organization",
				tenantId: "tenant-a",
				roleId: "custom",
				organizationId: "org-a",
			},
		];
		const ownerPermissions = effectivePermissionsOfRole(
			owner,
			permissions,
			organizations,
		);
		expect(ownerPermissions.length).toBeGreaterThan(1);
		expect(
			ownerPermissions.every(
				(permission) => permission.visibleScope === "tenant",
			),
		).toBe(true);
		expect(
			effectivePermissionsOfRole(custom, permissions, organizations),
		).toEqual([
			{
				permissionCode: "user_invitation",
				operations: ["view"],
				visibleScope: "organization",
				organizationIds: ["org-a"],
			},
		]);
		expect(
			rolesWithinActor(
				actor,
				effectivePermissionsOfRole(custom, permissions, organizations),
			),
		).toBe(true);
	});
});
