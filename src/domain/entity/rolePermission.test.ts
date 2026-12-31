import { describe, expect, it } from "vitest";
import type { Role } from "./role";
import { createRolePermission, type RolePermission } from "./rolePermission";

const customRole: Role = {
	id: "role-1",
	tenantId: "tenant-1",
	name: "Editor",
	kind: "custom",
};
const ownerRole: Role = {
	id: "role-owner-1",
	tenantId: "tenant-1",
	name: "Owner",
	kind: "owner",
};
const superAdminRole: Role = {
	id: "role-super-admin",
	tenantId: null,
	name: "SuperAdmin",
	kind: "superAdmin",
};

const base: RolePermission = {
	id: "role-permission-1",
	roleId: "role-1",
	permissionCode: "media",
	operations: ["view", "register"],
	visibleScope: "organization",
};

const cases: readonly {
	name: string;
	role: Role;
	input: RolePermission;
	expectedReason: string | null;
}[] = [
	{
		name: "valid grant on a custom role",
		role: customRole,
		input: base,
		expectedReason: null,
	},
	{
		name: "no operation",
		role: customRole,
		input: { ...base, operations: [] },
		expectedReason: "no_operation",
	},
	{
		name: "duplicate operation",
		role: customRole,
		input: { ...base, operations: ["view", "view"] },
		expectedReason: "duplicate_operation",
	},
	{
		name: "operation outside the permission",
		role: customRole,
		input: { ...base, operations: ["edit"] },
		expectedReason: "operation_not_in_permission",
	},
	{
		name: "scope outside the permission",
		role: customRole,
		input: {
			...base,
			permissionCode: "tenant_setting",
			operations: ["view"],
			visibleScope: "own",
		},
		expectedReason: "scope_not_in_permission",
	},
	{
		name: "grant written onto the fixed Owner role",
		role: ownerRole,
		input: {
			...base,
			roleId: "role-owner-1",
			permissionCode: "tenant_setting",
			operations: ["edit"],
			visibleScope: "tenant",
		},
		expectedReason: "fixed_role",
	},
	{
		name: "grant written onto the fixed SuperAdmin role",
		role: superAdminRole,
		input: {
			...base,
			roleId: "role-super-admin",
			permissionCode: "tenant_setting",
			operations: ["edit"],
			visibleScope: "tenant",
		},
		expectedReason: "fixed_role",
	},
	{
		name: "grant for a role id other than the role written onto",
		role: customRole,
		input: { ...base, roleId: "role-2" },
		expectedReason: "role_mismatch",
	},
];

describe("createRolePermission", () => {
	it("accepts valid grants on custom roles and rejects the others with their reason", () => {
		const results = cases.map((testCase) => {
			const result = createRolePermission(testCase.role, testCase.input);
			return {
				name: testCase.name,
				reason: result.ok ? null : result.error.reason,
			};
		});
		expect(results).toEqual(
			cases.map((testCase) => ({
				name: testCase.name,
				reason: testCase.expectedReason,
			})),
		);
	});
});
