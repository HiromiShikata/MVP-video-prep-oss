import { describe, expect, it } from "vitest";
import { notUsedStyleGuideUploadMethods } from "../testDoubles";
import { listStyleGuideReferenceVideos } from "./listStyleGuideReferenceVideos";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { StyleGuideReferenceVideo } from "../../entity/styleGuideReferenceVideo";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import { InMemoryTenantUserOrganizationRepository } from "../testDoubles";

const guide = {
	id: "guide-a",
	tenantId: "tenant-a",
	name: "Example Guide",
	updatedAt: "2026-01-01T00:00:00Z" as const,
	createdByTenantUserId: "user-a",
};
const videos: readonly StyleGuideReferenceVideo[] = [
	{
		id: "video-a",
		styleGuideId: "guide-a",
		fileKey: "tenants/tenant-a/reference-videos/video-a",
		durationSeconds: 30,
		kind: "finished",
		contentType: "video/mp4",
	},
];

const makeActor = (
	grant: {
		visibleScope: "tenant" | "own" | "organization";
		operations?: "view"[];
	} | null,
	overrides: Partial<PermissionActor> = {},
): PermissionActor => ({
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "user-b",
	tenantUserStatus: "active",
	grants: grant
		? [
				{
					roleKind: "custom",
					permissionCode: "media",
					operations: grant.operations ?? ["view"],
					visibleScope: grant.visibleScope,
					roleOrganizationIds: ["organization-a"],
				},
			]
		: [],
	...overrides,
});

const makeRepository = (
	guideResult: typeof guide | null = guide,
): StyleGuideRepository => ({
	...notUsedStyleGuideUploadMethods,
	findById: async () => guideResult,
	findRules: async () => [],
	save: async () => undefined,
	saveRule: async () => undefined,
	findRule: async () => null,
	findAll: async () => [],
	saveReferenceVideo: async () => undefined,
	findReferenceVideos: async () => videos,
	findReferenceVideo: async () => null,
});

describe("listStyleGuideReferenceVideos", () => {
	it.each([
		{
			name: "without a view grant",
			actor: makeActor(null),
			expected: { ok: false, error: { reason: "forbidden" } },
		},
		{
			name: "for a suspended user",
			actor: makeActor(
				{ visibleScope: "tenant" },
				{ tenantUserStatus: "suspended" },
			),
			expected: { ok: false, error: { reason: "forbidden" } },
		},
		{
			name: "for an own-scope member viewing another user's guide",
			actor: makeActor({ visibleScope: "own" }),
			expected: { ok: false, error: { reason: "forbidden" } },
		},
	])("returns forbidden $name", async ({ actor, expected }) => {
		const result = await listStyleGuideReferenceVideos(
			{
				styleGuides: makeRepository(),
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
			},
			{ actor, tenantId: "tenant-a", styleGuideId: "guide-a" },
		);
		expect(result).toEqual(expected);
	});

	it("returns not found when the guide belongs to another tenant", async () => {
		const actor = makeActor({ visibleScope: "tenant" });
		const result = await listStyleGuideReferenceVideos(
			{
				styleGuides: makeRepository(null),
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
			},
			{ actor, tenantId: "tenant-b", styleGuideId: "guide-a" },
		);
		expect(result).toEqual({ ok: false, error: { reason: "not_found" } });
	});

	it("returns reference videos when the view grant allows access", async () => {
		const actor = makeActor({ visibleScope: "tenant" });
		const result = await listStyleGuideReferenceVideos(
			{
				styleGuides: makeRepository(),
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
			},
			{ actor, tenantId: "tenant-a", styleGuideId: "guide-a" },
		);
		expect(result).toEqual({ ok: true, value: videos });
	});
});
