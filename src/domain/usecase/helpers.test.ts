import { describe, expect, it } from "vitest";
import type { PermissionActor } from "../entity/permissionDecision";
import {
	permissionCodes,
	permissionDefinitions,
	type PermissionCode,
	type PermissionOperation,
} from "../entity/permission";
import { allowed } from "./helpers";

const suspendedSuperAdmin: PermissionActor = {
	isSuperAdmin: true,
	tenantId: "tenant-a",
	tenantUserId: "user-a",
	tenantUserStatus: "suspended",
	grants: [],
};

const permissionCases = permissionCodes.flatMap((permissionCode) =>
	permissionDefinitions[permissionCode].operations.map((operation) => ({
		permissionCode,
		operation,
	})),
);

describe("allowed", () => {
	it("refuses suspended super admins for every permission code and operation", async () => {
		const results = await Promise.all(
			permissionCases.map(
				({
					permissionCode,
					operation,
				}: {
					permissionCode: PermissionCode;
					operation: PermissionOperation;
				}) =>
					allowed(suspendedSuperAdmin, "tenant-b", permissionCode, operation, {
						findByTenantUser: async () => [],
					}),
			),
		);

		expect(results).toHaveLength(permissionCases.length);
		expect(results.every((result) => result === false)).toBe(true);
	});
	it.each([
		{
			name: "allows an organization overlap",
			itemOrganizationIds: ["organization-a"],
			grantOrganizationIds: ["organization-a", "organization-b"],
			expected: true,
		},
		{
			name: "refuses when organizations do not overlap",
			itemOrganizationIds: ["organization-a"],
			grantOrganizationIds: ["organization-b"],
			expected: false,
		},
		{
			name: "refuses an item without organizations for an organization grant",
			itemOrganizationIds: [],
			grantOrganizationIds: ["organization-a"],
			expected: false,
		},
	])(
		"$name",
		async ({ itemOrganizationIds, grantOrganizationIds, expected }) => {
			const organizationActor: PermissionActor = {
				isSuperAdmin: false,
				tenantId: "tenant-a",
				tenantUserId: "user-a",
				tenantUserStatus: "active",
				grants: [
					{
						roleKind: "custom",
						permissionCode: "style_guide",
						operations: ["view"],
						visibleScope: "organization",
						roleOrganizationIds: grantOrganizationIds,
					},
				],
			};

			const result = await allowed(
				organizationActor,
				"tenant-a",
				"style_guide",
				"view",
				{ findByTenantUser: async () => organizationActor.grants },
				itemOrganizationIds,
				null,
			);

			expect(result).toBe(expected);
		},
	);
});
