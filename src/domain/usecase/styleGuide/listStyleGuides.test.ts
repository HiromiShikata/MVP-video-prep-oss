import { describe, expect, it } from "vitest";
import { notUsedStyleGuideUploadMethods } from "../testDoubles";
import { listStyleGuides } from "./listStyleGuides";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import { InMemoryTenantUserOrganizationRepository } from "../testDoubles";
const actor: PermissionActor = {
	isSuperAdmin: false,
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
	...notUsedStyleGuideUploadMethods,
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
	findRule: async () => null,
	saveReferenceVideo: async () => undefined,
	findReferenceVideos: async () => [],
	findReferenceVideo: async () => null,
} satisfies StyleGuideRepository;
describe("listStyleGuides", () => {
	it("lists guides for the tenant", async () => {
		const result = await listStyleGuides(
			{
				styleGuides: repository,
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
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
