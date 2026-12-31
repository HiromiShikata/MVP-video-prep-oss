import { describe, expect, it } from "vitest";
import { createRolePermission, type RolePermission } from "./rolePermission";

const base: RolePermission = {
	id: "role-permission-1",
	roleId: "role-1",
	permissionCode: "media",
	operations: ["view", "register"],
	visibleScope: "organization",
};

const cases: readonly {
	name: string;
	input: RolePermission;
	expectedReason: string | null;
}[] = [
	{ name: "valid grant", input: base, expectedReason: null },
	{
		name: "no operation",
		input: { ...base, operations: [] },
		expectedReason: "no_operation",
	},
	{
		name: "duplicate operation",
		input: { ...base, operations: ["view", "view"] },
		expectedReason: "duplicate_operation",
	},
	{
		name: "operation outside the permission",
		input: { ...base, operations: ["edit"] },
		expectedReason: "operation_not_in_permission",
	},
	{
		name: "scope outside the permission",
		input: {
			...base,
			permissionCode: "tenant_setting",
			operations: ["view"],
			visibleScope: "own",
		},
		expectedReason: "scope_not_in_permission",
	},
];

describe("createRolePermission", () => {
	it("accepts valid grants and rejects invalid ones with their reason", () => {
		const results = cases.map((testCase) => {
			const result = createRolePermission(testCase.input);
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
