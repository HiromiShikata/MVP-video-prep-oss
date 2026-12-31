import { describe, expect, it } from "vitest";
import { getSourceMedia } from "./getSourceMedia";
import type { PermissionActor } from "../../entity/permissionDecision";
const actor: PermissionActor = {
	tenantId: "tenant-a",
	tenantUserId: "user-a",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "custom",
			permissionCode: "media",
			operations: ["view"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};
describe("getSourceMedia", () => {
	it("returns not_found for another tenant", async () => {
		const result = await getSourceMedia(
			{
				sourceMedia: { findById: async () => null },
				grants: { findByTenantUser: async () => actor.grants },
			},
			{ actor, tenantId: "tenant-a", sourceMediaId: "media-b" },
		);
		expect(result).toEqual({ ok: false, error: { reason: "not_found" } });
	});
});
