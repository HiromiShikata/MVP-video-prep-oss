import { describe, expect, it } from "vitest";
import {
	InMemoryTenantUserOrganizationRepository,
	notUsedStyleGuideUploadMethods,
} from "../testDoubles";
import { createStyleGuide } from "./createStyleGuide";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";

const actor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "user-a",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "custom",
			permissionCode: "style_guide",
			operations: ["create"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};
const deniedActor: PermissionActor = { ...actor, grants: [] };
const grants = { findByTenantUser: async () => actor.grants };
const tenantUserOrganizations = new InMemoryTenantUserOrganizationRepository();
const repository = {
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
} satisfies StyleGuideRepository;

describe("createStyleGuide", () => {
	it("creates a style guide for an allowed actor", async () => {
		const result = await createStyleGuide(
			{ styleGuides: repository, grants, tenantUserOrganizations },
			{
				actor,
				tenantId: "tenant-a",
				styleGuideId: "guide-a",
				name: "Example Guide",
				now: "2026-01-01T00:00:00Z",
			},
		);
		expect(result.ok && result.value).toMatchObject({
			id: "guide-a",
			tenantId: "tenant-a",
			name: "Example Guide",
		});
	});
	it("rejects an actor without create permission", async () => {
		const result = await createStyleGuide(
			{ styleGuides: repository, grants, tenantUserOrganizations },
			{
				actor: deniedActor,
				tenantId: "tenant-a",
				styleGuideId: "guide-a",
				name: "Example Guide",
				now: "2026-01-01T00:00:00Z",
			},
		);
		expect(result).toEqual({ ok: false, error: { reason: "forbidden" } });
	});
});
