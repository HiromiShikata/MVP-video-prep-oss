import { describe, expect, it } from "vitest";
import { listStyleGuides } from "./listStyleGuides";
import type { PermissionActor } from "../../entity/permissionDecision";
const actor: PermissionActor = {
	tenantId: "tenant-a",
	tenantUserId: "user-a",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "custom",
			permissionCode: "style_guide",
			operations: ["view"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};
const repository = {
	findAll: async () => [
		{
			id: "guide-a",
			tenantId: "tenant-a",
			name: "Example Guide",
			updatedAt: "2026-01-01T00:00:00Z",
		},
	],
	findById: async () => null,
	findRules: async () => [],
	save: async () => undefined,
	saveRule: async () => undefined,
};
describe("listStyleGuides", () => {
	it("lists guides for the tenant", async () => {
		const result = await listStyleGuides(
			{
				styleGuides: repository,
				grants: { findByTenantUser: async () => actor.grants },
			},
			{ actor, tenantId: "tenant-a" },
		);
		expect(result).toEqual({
			ok: true,
			value: [
				{
					id: "guide-a",
					tenantId: "tenant-a",
					name: "Example Guide",
					updatedAt: "2026-01-01T00:00:00Z",
				},
			],
		});
	});
});
