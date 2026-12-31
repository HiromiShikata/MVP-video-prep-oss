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
});
