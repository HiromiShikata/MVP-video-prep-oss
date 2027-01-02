import { describe, expect, it } from "vitest";
import { notUsedStyleGuideUploadMethods } from "../testDoubles";
import { getStyleGuide } from "./getStyleGuide";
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
const guide = {
	id: "guide-a",
	tenantId: "tenant-a",
	name: "Example Guide",
	updatedAt: "2026-01-01T00:00:00Z",
};
describe("getStyleGuide", () => {
	it("returns the guide", async () => {
		const result = await getStyleGuide(
			{
				styleGuides: {
					...notUsedStyleGuideUploadMethods,
					findById: async () => guide,
					findRules: async () => [],
					save: async () => undefined,
					saveRule: async () => undefined,
					findRule: async () => null,
					findAll: async () => [],
					saveReferenceVideo: async () => undefined,
					findReferenceVideos: async () => [],
					findReferenceVideo: async () => null,
				} satisfies StyleGuideRepository,
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
			},
			{ actor, tenantId: "tenant-a", styleGuideId: "guide-a" },
		);
		expect(result).toEqual({ ok: true, value: guide });
	});
	it("hides another tenant", async () => {
		const result = await getStyleGuide(
			{
				styleGuides: {
					...notUsedStyleGuideUploadMethods,
					findById: async () => null,
					findRules: async () => [],
					save: async () => undefined,
					saveRule: async () => undefined,
					findRule: async () => null,
					findAll: async () => [],
					saveReferenceVideo: async () => undefined,
					findReferenceVideos: async () => [],
					findReferenceVideo: async () => null,
				} satisfies StyleGuideRepository,
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
			},
			{ actor, tenantId: "tenant-a", styleGuideId: "guide-b" },
		);
		expect(result).toEqual({ ok: false, error: { reason: "not_found" } });
	});
});
